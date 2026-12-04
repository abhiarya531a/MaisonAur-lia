import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !serviceKey || !publicKey) return json({ error: 'Admin function is not configured' }, 500)

  const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!bearer) return json({ error: 'Sign in as an admin first' }, 401)
  const service = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { data: auth, error: authError } = await service.auth.getUser(bearer)
  if (authError || !auth.user) return json({ error: 'Session is invalid or expired' }, 401)
  const actorId = auth.user.id

  // Verify allowlist membership with the caller's JWT, never from request data.
  const caller = createClient(url, publicKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${bearer}` } } })
  const { data: allowed, error: accessError } = await caller.rpc('is_vibesync_admin')
  if (accessError || allowed !== true) return json({ error: 'Admin access required' }, 403)

  let body: { action?: string; user_id?: string; reason?: string }
  try { body = await request.json() } catch { return json({ error: 'Invalid request body' }, 400) }
  const action = String(body.action || '')
  const targetId = String(body.user_id || '')
  if (!['ban', 'unban', 'delete'].includes(action) || !/^[0-9a-f-]{36}$/i.test(targetId)) {
    return json({ error: 'Invalid account action' }, 400)
  }
  if (targetId === actorId) return json({ error: 'You cannot change or delete your own admin account' }, 400)

  const { data: targetAdmin, error: targetAdminError } = await service.from('vibesync_admins').select('user_id').eq('user_id', targetId).maybeSingle()
  if (targetAdminError) return json({ error: 'Could not verify target account role' }, 500)
  if (targetAdmin) return json({ error: 'Remove admin access before changing or deleting this account' }, 409)
  const { data: profile, error: profileError } = await service.from('profiles').select('id,username,display_name').eq('id', targetId).maybeSingle()
  if (profileError) return json({ error: 'Could not load target profile' }, 500)
  if (!profile && action !== 'delete') return json({ error: 'User profile not found' }, 404)

  try {
    if (action === 'ban' || action === 'unban') {
      const { error } = await caller.rpc('admin_set_user_ban', {
        p_user_id: targetId,
        p_banned: action === 'ban',
        p_reason: String(body.reason || '').trim().slice(0, 500),
      })
      if (error) return json({ error: error.message }, 400)
      const { error: authUpdateError } = await service.auth.admin.updateUserById(targetId, {
        ban_duration: action === 'ban' ? '876000h' : 'none',
      })
      if (authUpdateError) {
        if (action === 'ban') await caller.rpc('admin_set_user_ban', { p_user_id: targetId, p_banned: false, p_reason: '' })
        return json({ error: `Could not update sign-in access: ${authUpdateError.message}` }, 500)
      }
      return json({ ok: true, action, user_id: targetId })
    }

    const { error: logError } = await service.from('admin_action_logs').insert({
      actor_id: actorId,
      action: 'user.deleted',
      details: { user_id: targetId, username: profile?.username || null, display_name: profile?.display_name || null },
    })
    if (logError) return json({ error: `Could not record the admin action: ${logError.message}` }, 500)
    const { error: deleteError } = await service.auth.admin.deleteUser(targetId)
    if (deleteError) return json({ error: deleteError.message }, 500)
    return json({ ok: true, action, user_id: targetId })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Account action failed' }, 500)
  }
})
