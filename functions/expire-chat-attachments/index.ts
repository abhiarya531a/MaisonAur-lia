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
      const { data: featureRow, error: featureError } = await admin.from('admin_settings').select('value').eq('setting_key', 'features').maybeSingle()
      if (featureError) throw featureError
      if (featureRow?.value?.attachments_enabled === false) return json({ error: 'Image and file sharing is temporarily disabled' }, 403)
      const recipient = String(body.receiver_id || '')
      if (!/^[0-9a-f-]{36}$/i.test(recipient) || recipient === user.id) return json({ error: 'Invalid chat recipient' }, 400)
      const [{ data: recipientProfile, error: profileError }, { data: blocks, error: blocksError }] = await Promise.all([
        admin.from('profiles').select('id').eq('id', recipient).maybeSingle(),
        admin.from('user_blocks').select('user_id').or(`and(user_id.eq.${user.id},blocked_user_id.eq.${recipient}),and(user_id.eq.${recipient},blocked_user_id.eq.${user.id})`),
      ])
      if (profileError) throw profileError
      if (blocksError) throw blocksError
      if (!recipientProfile) return json({ error: 'Chat recipient was not found' }, 404)
      if (blocks?.length) return json({ error: 'Attachments are unavailable because this chat is blocked' }, 403)

      const publicId = `${user.id}/${crypto.randomUUID()}`
      const timestamp = Math.floor(Date.now() / 1000)
      const params = { public_id: publicId, timestamp, type: 'authenticated' }
      const signature = cloudinary.utils.api_sign_request(params, apiSecret)
      return json({ cloud_name: cloudName, api_key: apiKey, public_id: publicId, timestamp, type: 'authenticated', signature })
    }

    if (action === 'sign_avatar_upload') {
      const publicId = `${user.id}/avatar/${crypto.randomUUID()}`
      const timestamp = Math.floor(Date.now() / 1000)
      const params = { public_id: publicId, timestamp, type: 'upload' }
      const signature = cloudinary.utils.api_sign_request(params, apiSecret)
      return json({ cloud_name: cloudName, api_key: apiKey, public_id: publicId, timestamp, type: 'upload', signature })
    }

    if (action === 'save_avatar') {
      const publicId = String(body.public_id || '')
      if (!publicId.startsWith(`${user.id}/avatar/`) || publicId.length > 200) return json({ error: 'Invalid profile photo asset' }, 403)
      const resource = await cloudinary.api.resource(publicId, { resource_type: 'image', type: 'upload' })
      if (!resource.secure_url || Math.max(resource.width || 0, resource.height || 0) > 512 || (resource.bytes || Infinity) > 1_500_000) {
        return json({ error: 'Profile photos must be compressed to 512 px and under 1.5 MB' }, 400)
      }
      const { data: profile, error: profileError } = await admin.from('profiles').select('avatar_public_id').eq('id', user.id).maybeSingle()
      if (profileError) throw profileError
      if (!profile) return json({ error: 'Profile not found' }, 404)
      const { error: updateError } = await admin.from('profiles').update({ avatar_public_id: publicId, avatar_url: resource.secure_url }).eq('id', user.id)
      if (updateError) throw updateError
      const oldPublicId = profile.avatar_public_id
      if (oldPublicId && oldPublicId !== publicId && oldPublicId.startsWith(`${user.id}/avatar/`)) {
        try { await cloudinary.uploader.destroy(oldPublicId, { resource_type: 'image', type: 'upload', invalidate: true }) }
        catch (error) { console.error('Could not remove previous profile photo:', asMessage(error)) }
      }
      return json({ avatar_url: resource.secure_url, avatar_public_id: publicId })
    }

    if (action === 'delete_avatar_upload') {
      const publicId = String(body.public_id || '')
      if (!publicId.startsWith(`${user.id}/avatar/`) || publicId.length > 200) return json({ error: 'Invalid profile photo asset' }, 403)
      const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image', type: 'upload', invalidate: true })
      if (result.result !== 'ok' && result.result !== 'not found') throw new Error('Cloudinary did not confirm profile photo cleanup')
      return json({ deleted: true })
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
  const startedAt = new Date().toISOString()
  const cleanupBefore = new Date().toISOString()
  const { data: expired, error: queryError } = await admin
    .from('messages')
    .select('id,attachment_path,attachment_provider,attachment_resource_type')
    .not('attachment_path', 'is', null)
    .is('attachment_deleted_at', null)
    .or(`expires_at.lte.${cleanupBefore},deleted_at.not.is.null`)
    .order('expires_at', { ascending: true })
    .limit(100)

  if (queryError) {
    await admin.from('attachment_cleanup_runs').insert({ started_at: startedAt, finished_at: new Date().toISOString(), status: 'failed', details: queryError.message })
    return json({ error: queryError.message }, 500)
  }

  let deleted = 0
  let failed = 0
  const failures: string[] = []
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
      failed++
      failures.push(`${row.id}: ${asMessage(error)}`)
      console.error(`Attachment cleanup failed for ${row.id}:`, asMessage(error))
    }
  }
  const status = failed === 0 ? 'succeeded' : deleted === 0 ? 'failed' : 'partial'
  const { error: runError } = await admin.from('attachment_cleanup_runs').insert({
    started_at: startedAt, finished_at: new Date().toISOString(), status,
    checked: expired?.length || 0, deleted, failed, details: failures.slice(0, 20).join('\n').slice(0, 4000),
  })
  if (runError) console.error('Could not record cleanup run:', runError.message)
  return json({ deleted, checked: expired?.length || 0, failed, status })
}
