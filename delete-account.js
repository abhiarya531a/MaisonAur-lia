(() => {
  const URL = 'https://mzkabcahklvsjwgkebkg.supabase.co'
  const KEY = 'sb_publishable_Y7wG0adY3QzZF1WmyEmTnA_yWt7p5oR'
  const client = window.supabase?.createClient(URL, KEY)
  const form = document.querySelector('#deleteForm')
  const button = form?.querySelector('button')
  const result = document.querySelector('#deleteResult')
  if (!client || !form || !button || !result) return

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const email = String(form.elements.email.value || '').trim()
    const password = String(form.elements.password.value || '')
    if (!email || !password) return
    button.disabled = true
    button.textContent = 'Verifying and deleting…'
    result.dataset.error = 'false'
    result.textContent = ''
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password })
      if (error || !data.session) throw new Error('We could not verify that email and password. Check them and try again.')
      const { error: deleteError } = await client.functions.invoke('delete-account', { body: { password } })
      if (deleteError) {
        let detail = null
        try { detail = await deleteError.context?.json?.() } catch { /* use the SDK's error text */ }
        throw new Error(detail?.error || deleteError.message || 'Account deletion did not complete. Please try again.')
      }
      await client.auth.signOut().catch(() => {})
      form.hidden = true
      result.textContent = 'Your Vibesync account and associated active data have been deleted.'
    } catch (error) {
      result.dataset.error = 'true'
      result.textContent = error instanceof Error ? error.message : 'Account deletion did not complete. Please try again.'
    } finally {
      if (!form.hidden) {
        button.disabled = false
        button.textContent = 'Permanently delete account'
      }
    }
  })
})()
