import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { v2 as cloudinary } from 'npm:cloudinary@2.5.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cleanup-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders })
}

function configureCloudinary() {
  const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')
  const apiKey = Deno.env.get('CLOUDINARY_API_KEY')
  const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')
  if (!cloudName || !apiKey || !apiSecret) throw new Error('Cloudinary server secrets are not configured')
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true })
  return { cloudName, apiKey, apiSecret }
}

function asMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Request failed'
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'Server is not configured' }, 500)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  // Existing pg_cron/pg_net job calls this branch using its private cleanup secret.
  const expectedSecret = Deno.env.get('ATTACHMENT_CLEANUP_SECRET')
  if (expectedSecret && request.headers.get('x-cleanup-secret') === expectedSecret) {
    return cleanupExpiredAttachments(admin)
  }

  const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!bearer) return json({ error: 'Sign in to manage attachments' }, 401)
  const { data: authData, error: authError } = await admin.auth.getUser(bearer)
  if (authError || !authData.user) return json({ error: 'Session is invalid or expired' }, 401)
  const user = authData.user

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return json({ error: 'Invalid request body' }, 400) }
  const action = String(body.action || '')

  try {
    const { cloudName, apiKey, apiSecret } = configureCloudinary()

    if (action === 'sign_upload') {
      const recipient = String(body.receiver_id || '')
      if (!/^[0-9a-f-]{36}$/i.test(recipient) || recipient === user.id) return json({ error: 'Invalid chat recipient' }, 400)
      const a = user.id < recipient ? user.id : recipient
      const b = user.id < recipient ? recipient : user.id
      const [{ data: friend }, { data: match }, { data: blocks }] = await Promise.all([
        admin.from('friendships').select('status').eq('user_a', a).eq('user_b', b).eq('status', 'accepted').maybeSingle(),
        admin.from('vibe_matches').select('user_a').eq('user_a', a).eq('user_b', b).maybeSingle(),
        admin.from('user_blocks').select('user_id').or(`and(user_id.eq.${a},blocked_user_id.eq.${b}),and(user_id.eq.${b},blocked_user_id.eq.${a})`),
      ])
      if ((!friend && !match) || blocks?.length) return json({ error: 'Attachments are only available in an active friend or Vibe chat' }, 403)

      const publicId = `${user.id}/${crypto.randomUUID()}`
      const timestamp = Math.floor(Date.now() / 1000)
      const params = { public_id: publicId, timestamp, type: 'authenticated' }
      const signature = cloudinary.utils.api_sign_request(params, apiSecret)
      return json({ cloud_name: cloudName, api_key: apiKey, public_id: publicId, timestamp, type: 'authenticated', signature })
    }

    if (action === 'delivery') {
      const messageId = String(body.message_id || '')
      const { data: message, error } = await admin.from('messages')
        .select('sender_id,receiver_id,attachment_path,attachment_provider,attachment_resource_type,expires_at,deleted_at,attachment_deleted_at')
        .eq('id', messageId).maybeSingle()
      if (error) throw error
      if (!message || (message.sender_id !== user.id && message.receiver_id !== user.id)) return json({ error: 'Attachment not found' }, 404)
      if (message.attachment_provider !== 'cloudinary' || message.attachment_resource_type !== 'image' || message.deleted_at || message.attachment_deleted_at || !message.expires_at || new Date(message.expires_at).getTime() <= Date.now()) return json({ error: 'Attachment has expired or was deleted' }, 410)
      const signedUrl = cloudinary.url(message.attachment_path, { secure: true, resource_type: 'image', type: 'authenticated', sign_url: true })
      return json({ url: signedUrl })
    }

    if (action === 'delete_message') {
      const messageId = String(body.message_id || '')
      const { data: message, error } = await admin.from('messages')
        .select('sender_id,attachment_path,attachment_provider,attachment_resource_type')
        .eq('id', messageId).maybeSingle()
      if (error) throw error
      if (!message || message.sender_id !== user.id) return json({ error: 'Message not found or not owned by you' }, 404)
      if (message.attachment_provider === 'cloudinary' && message.attachment_resource_type === 'image' && message.attachment_path) {
        const result = await cloudinary.uploader.destroy(message.attachment_path, { resource_type: 'image', type: 'authenticated', invalidate: true })
        if (result.result !== 'ok' && result.result !== 'not found') throw new Error('Cloudinary did not confirm image deletion')
      }
      return json({ deleted: true })
    }

    if (action === 'delete_orphan') {
      const publicId = String(body.public_id || '')
      if (!publicId.startsWith(`${user.id}/`) || publicId.length > 180) return json({ error: 'Invalid asset identifier' }, 403)
      const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image', type: 'authenticated', invalidate: true })
      if (result.result !== 'ok' && result.result !== 'not found') throw new Error('Cloudinary did not confirm image deletion')
      return json({ deleted: true })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (error) {
    console.error('Cloudinary attachment operation failed:', asMessage(error))
    return json({ error: asMessage(error) }, 500)
  }
})

async function cleanupExpiredAttachments(admin: ReturnType<typeof createClient>) {
  const cleanupBefore = new Date().toISOString()
  const { data: expired, error: queryError } = await admin
    .from('messages')
    .select('id,attachment_path,attachment_provider,attachment_resource_type')
    .not('attachment_path', 'is', null)
    .is('attachment_deleted_at', null)
    .or(`expires_at.lte.${cleanupBefore},deleted_at.not.is.null`)
    .order('expires_at', { ascending: true })
    .limit(100)

  if (queryError) return json({ error: queryError.message }, 500)
  if (!expired?.length) return json({ deleted: 0 })

  let deleted = 0
  for (const row of expired) {
    try {
      if (row.attachment_provider === 'cloudinary') {
        if (row.attachment_resource_type !== 'image') throw new Error('Unsupported Cloudinary resource type')
        configureCloudinary()
        const result = await cloudinary.uploader.destroy(row.attachment_path, { resource_type: 'image', type: 'authenticated', invalidate: true })
        if (result.result !== 'ok' && result.result !== 'not found') throw new Error('Cloudinary deletion was not confirmed')
      } else {
        const { error } = await admin.storage.from('chat-attachments').remove([row.attachment_path])
        if (error) throw error
      }
      const { error: markError } = await admin.from('messages')
        .update({ attachment_deleted_at: new Date().toISOString() }).eq('id', row.id)
      if (markError) throw markError
      deleted++
    } catch (error) {
      console.error(`Attachment cleanup failed for ${row.id}:`, asMessage(error))
    }
  }
  return json({ deleted, checked: expired.length })
}
