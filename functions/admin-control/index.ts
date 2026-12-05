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
  const { data: actorAdmin, error: accessError } = await service.from('vibesync_admins').select('user_id,role').eq('user_id', actorId).maybeSingle()
  if (accessError) return json({ error: `Could not verify admin access: ${accessError.message}` }, 500)
  if (!actorAdmin) return json({ error: 'Admin access required' }, 403)

  let body: { action?: string; user_id?: string; reason?: string; duration_minutes?: number | null }
  try { body = await request.json() } catch { return json({ error: 'Invalid request body' }, 400) }
  const action = String(body.action || '')
  const targetId = String(body.user_id || '')
  if (!['ban', 'unban', 'delete'].includes(action) || !/^[0-9a-f-]{36}$/i.test(targetId)) {
    return json({ error: 'Invalid account action' }, 400)
  }
  if (targetId === actorId) return json({ error: 'You cannot change or delete your own admin account' }, 400)
  const role = actorAdmin.role || 'full_admin'
  if (action === 'delete' && role !== 'full_admin') return json({ error: 'Only a full administrator can delete accounts' }, 403)
  if (action === 'ban' && !['moderator', 'full_admin'].includes(role)) return json({ error: 'Your admin role cannot ban accounts' }, 403)
  if (action === 'unban' && !['moderator', 'full_admin'].includes(role)) return json({ error: 'Your admin role cannot restore accounts' }, 403)

  const { data: targetAdmin, error: targetAdminError } = await service.from('vibesync_admins').select('user_id').eq('user_id', targetId).maybeSingle()
  if (targetAdminError) return json({ error: 'Could not verify target account role' }, 500)
  if (targetAdmin) return json({ error: 'Remove admin access before changing or deleting this account' }, 409)
  const { data: profile, error: profileError } = await service.from('profiles').select('id,username,display_name').eq('id', targetId).maybeSingle()
  if (profileError) return json({ error: 'Could not load target profile' }, 500)
  if (!profile && action !== 'delete') return json({ error: 'User profile not found' }, 404)

  try {
    if (action === 'ban' || action === 'unban') {
      const reason = String(body.reason || '').trim().slice(0, 500)
      const duration = body.duration_minutes == null || body.duration_minutes === 0 ? null : Number(body.duration_minutes)
      if (action === 'ban' && duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 43200)) return json({ error: 'Choose a ban duration from 1 minute to 30 days' }, 400)
      if (action === 'ban' && duration === null && role !== 'full_admin') return json({ error: 'Moderators can issue temporary bans only' }, 403)
      if (action === 'ban') {
        const expiresAt = duration === null ? null : new Date(Date.now() + duration * 60_000).toISOString()
        const { error } = await service.from('admin_user_bans').upsert({ user_id: targetId, reason, updated_by: actorId, updated_at: new Date().toISOString(), expires_at: expiresAt })
        if (error) return json({ error: `Could not save the account restriction: ${error.message}` }, 500)
      }
      let legacyAuthWarning = ''
      if (action === 'unban') {
        // Older releases also set a Supabase Auth ban. Clear that legacy flag
        // as well as the current database restriction.
        const { error: authUnbanError } = await service.auth.admin.updateUserById(targetId, { ban_duration: 'none' })
        if (authUnbanError) legacyAuthWarning = ` The database restriction was removed, but an older Auth ban could not be cleared: ${authUnbanError.message}`
        const { error } = await service.from('admin_user_bans').delete().eq('user_id', targetId)
        if (error) return json({ error: `Could not remove the account restriction: ${error.message}` }, 500)
      }
      const { error: logError } = await service.from('admin_action_logs').insert({ actor_id: actorId, action: action === 'ban' ? 'user.banned' : 'user.unbanned', details: { user_id: targetId, reason, duration_minutes: action === 'ban' ? duration : null } })
      if (logError) return json({ ok: true, action, user_id: targetId, warning: `Action applied, but audit logging failed: ${logError.message}${legacyAuthWarning}` })
      return json({ ok: true, action, user_id: targetId, ...(legacyAuthWarning ? { warning: legacyAuthWarning.trim() } : {}) })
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
