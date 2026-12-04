import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })

Deno.serve(async (request) => {
  try {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'Admin function is not configured' }, 500)

  const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!bearer) return json({ error: 'Sign in as an admin first' }, 401)
  const service = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { data: auth, error: authError } = await service.auth.getUser(bearer)
  if (authError || !auth.user) return json({ error: 'Session is invalid or expired' }, 401)
  const actorId = auth.user.id

  // Check the allowlist using the verified identity and the server-only client.
  const { data: actorAdmin, error: accessError } = await service.from('vibesync_admins').select('user_id').eq('user_id', actorId).maybeSingle()
  if (accessError) return json({ error: `Could not verify admin access: ${accessError.message}` }, 500)
  if (!actorAdmin) return json({ error: 'Admin access required' }, 403)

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
      const reason = String(body.reason || '').trim().slice(0, 500)
      if (action === 'ban') {
        const { error } = await service.from('admin_user_bans').upsert({ user_id: targetId, reason, updated_by: actorId, updated_at: new Date().toISOString() })
        if (error) return json({ error: `Could not save the account restriction: ${error.message}` }, 500)
      }
      const { error: authUpdateError } = await service.auth.admin.updateUserById(targetId, {
        ban_duration: action === 'ban' ? '876000h' : 'none',
      })
      if (authUpdateError) {
        // The database restriction remains authoritative even if Auth's optional
        // sign-in ban API is unavailable. Never roll back a ban that already landed.
        if (action === 'ban') {
          await service.from('admin_action_logs').insert({ actor_id: actorId, action: 'user.banned', details: { user_id: targetId, reason, auth_warning: authUpdateError.message } })
          return json({ ok: true, action, user_id: targetId, warning: `Vibesync access is blocked, but Supabase Auth could not block sign-in: ${authUpdateError.message}` })
        }
        return json({ error: `The database restriction remains active because Supabase Auth could not restore sign-in: ${authUpdateError.message}` }, 502)
      }
      if (action === 'unban') {
        const { error } = await service.from('admin_user_bans').delete().eq('user_id', targetId)
        if (error) return json({ error: `Sign-in was restored, but the database restriction could not be removed: ${error.message}` }, 500)
      }
      const { error: logError } = await service.from('admin_action_logs').insert({ actor_id: actorId, action: action === 'ban' ? 'user.banned' : 'user.unbanned', details: { user_id: targetId, reason } })
      if (logError) return json({ ok: true, action, user_id: targetId, warning: `Action applied, but audit logging failed: ${logError.message}` })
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
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected admin function failure'
    console.error('admin-control failed:', error)
    return json({ error: message }, 500)
  }
})
