import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders })
const encoder = new TextEncoder()
const base64url = (value: Uint8Array | string) => {
  const bytes = typeof value === 'string' ? encoder.encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

async function firebaseAccessToken(account: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = base64url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))
  const unsigned = `${header}.${claim}`
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '')
  const keyBytes = Uint8Array.from(atob(pem), (char) => char.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', keyBytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned)))
  const assertion = `${unsigned}.${base64url(signature)}`
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  const result = await response.json()
  if (!response.ok || !result.access_token) throw new Error(`Firebase authorization failed: ${result.error_description || result.error || response.status}`)
  return result.access_token as string
}

Deno.serve(async (request) => {
  try {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const serviceAccountText = Deno.env.get('FIREBASE_SERVICE_ACCOUNT')
    if (!url || !serviceKey || !anonKey || !serviceAccountText) return json({ error: 'Push notification server secrets are not configured' }, 500)

    const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    if (!bearer) return json({ error: 'Sign in to send this notification' }, 401)
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { data: auth, error: authError } = await userClient.auth.getUser()
    if (authError || !auth.user) {
      console.warn('Push request rejected: Supabase could not validate the user token', authError?.message || 'No user returned')
      return json({ error: 'Supabase could not validate this user session', detail: authError?.message || null }, 401)
    }
    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
    const actorId = auth.user.id
    let input: { type?: string; event_id?: string }
    try { input = await request.json() } catch { return json({ error: 'Invalid request body' }, 400) }
    const type = input.type
    const eventId = String(input.event_id || '')
    if (!['message', 'call'].includes(type || '') || !/^[0-9a-f-]{36}$/i.test(eventId)) return json({ error: 'Invalid notification event' }, 400)

    let recipientId: string
    let senderId = actorId
    let title = ''
    let body = ''
    if (type === 'message') {
      const { data: message, error } = await userClient.from('messages').select('id,sender_id,receiver_id,deleted_at,attachment_path').eq('id', eventId).maybeSingle()
      if (error) return json({ error: `Could not verify message: ${error.message}` }, 500)
      if (!message || message.sender_id !== actorId || message.deleted_at) return json({ error: 'Message is not eligible for notification' }, 403)
      recipientId = message.receiver_id
      title = 'New message'
      body = message.attachment_path ? 'Shared an attachment with you' : 'You received a message'
    } else {
      const { data: call, error } = await userClient.from('voice_calls').select('id,caller_id,callee_id,call_type,status').eq('id', eventId).maybeSingle()
      if (error) return json({ error: `Could not verify call: ${error.message}` }, 500)
      if (!call || call.caller_id !== actorId || call.status !== 'ringing') return json({ error: 'Call is not eligible for notification' }, 403)
      recipientId = call.callee_id
      title = call.call_type === 'video' ? 'Incoming video call' : 'Incoming voice call'
      body = 'Tap to open Vibesync and answer'
    }

    const { data: featureRow } = await service.from('admin_settings').select('value').eq('setting_key', 'features').maybeSingle()
    if (featureRow?.value?.push_notifications_enabled === false) return json({ sent: 0, reason: 'Push notifications are disabled by an administrator' })
    const [{ data: sender }, { data: devices, error: deviceError }] = await Promise.all([
      service.from('profiles').select('display_name').eq('id', senderId).maybeSingle(),
      service.from('push_devices').select('token').eq('user_id', recipientId),
    ])
    if (deviceError) return json({ error: `Could not load notification devices: ${deviceError.message}` }, 500)
    if (!devices?.length) return json({ sent: 0, reason: 'Recipient has no registered devices' })
    const account = JSON.parse(serviceAccountText)
    if (!account.project_id || !account.client_email || !account.private_key) return json({ error: 'Firebase service account secret is incomplete' }, 500)
    const accessToken = await firebaseAccessToken(account)
    const isCall = type === 'call'
    const senderName = String(sender?.display_name || 'Someone').slice(0, 60)
    const notificationTitle = isCall ? title : `${senderName} sent you a message`
    const notificationBody = body
    const results = await Promise.all(devices.map(async ({ token }) => {
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: {
          token,
          notification: { title: notificationTitle, body: notificationBody },
          data: { kind: type!, event_id: eventId, sender_id: senderId },
          android: { priority: isCall ? 'HIGH' : 'NORMAL', ttl: isCall ? '45s' : '300s' },
          webpush: {
            headers: { Urgency: isCall ? 'high' : 'normal', TTL: isCall ? '45' : '300' },
            notification: { title: notificationTitle, body: notificationBody, tag: `${type}-${eventId}`, requireInteraction: isCall, renotify: true },
            fcm_options: { link: Deno.env.get('APP_ORIGIN') || 'https://vibesync-cugp.onrender.com/' },
          },
        } }),
      })
      const responseBody = await response.json().catch(() => ({}))
      if (!response.ok) {
        const detail = String(responseBody?.error?.message || '')
        if (/UNREGISTERED|registration token is not a valid/i.test(detail)) {
          await service.from('push_devices').delete().eq('token', token)
          return { ok: false, stale: true }
        }
        console.error('FCM delivery failed', response.status, detail)
        return { ok: false }
      }
      return { ok: true }
    }))
    const sent = results.filter((result) => result.ok).length
    return json({ sent, failed: results.length - sent })
  } catch (error) {
    console.error('Push notification function failed', error)
    return json({ error: error instanceof Error ? error.message : 'Push notification failed' }, 500)
  }
})
