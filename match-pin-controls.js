// Cross-client enforcement and selection UI for Vibe Match and message pins.
// Loaded after app.js so it can replace the original handlers before chat-live.js binds events.
window.togglePinnedMessage = async function (messageId) {
  if (typeof authUser === 'undefined' || !authUser || typeof sb === 'undefined' || !sb) { toast('Sign in to pin messages'); return; }
  const ownerId = authUser.id;
  const { data: existing, error: existingError } = await sb.from('pinned_messages')
    .select('message_id,expires_at').eq('owner_id', ownerId).eq('message_id', messageId).maybeSingle();
  if (existingError) { toast(existingError.message); return; }
  const existingActive = existing && (!existing.expires_at || new Date(existing.expires_at).getTime() > Date.now());
  if (existingActive) {
    const { error } = await sb.from('pinned_messages').delete().eq('owner_id', ownerId).eq('message_id', messageId);
    if (error) { toast(error.message); return; }
    toast('Message unpinned');
    pinMarksKey = '';
    loadPinnedMessageMarks(true);
    return;
  }
  if (existing) {
    const { error: clearExpiredError } = await sb.from('pinned_messages').delete().eq('owner_id', ownerId).eq('message_id', messageId);
    if (clearExpiredError) { toast(clearExpiredError.message); return; }
  }

  const peerId = state.active;
  const { data: pins, error: pinsError } = await sb.from('pinned_messages')
    .select('message_id,expires_at,messages!inner(sender_id,receiver_id)').eq('owner_id', ownerId);
  if (pinsError) { toast(pinsError.message); return; }
  const activePins = (pins || []).filter(pin => {
    const message = pin.messages;
    const belongsToConversation = message && [message.sender_id, message.receiver_id].includes(ownerId) && [message.sender_id, message.receiver_id].includes(peerId);
    const active = !pin.expires_at || new Date(pin.expires_at).getTime() > Date.now();
    return belongsToConversation && active;
  });
  if (activePins.length >= 3) { toast('You can pin up to 3 messages in this chat'); return; }

  const options = [['24 hours', 1], ['7 days', 7], ['30 days', 30], ['Always', null]];
  modal(`<button class="modal-close" data-close aria-label="Close">×</button><div class="eyebrow">PIN MESSAGE</div><h2>How long should it stay pinned?</h2><p>Up to 3 messages can be pinned in this chat.</p><div style="display:grid;gap:8px">${options.map(([label, days]) => `<button type="button" class="${days === null ? 'secondary' : 'primary'}" data-pin-duration="${days === null ? 'always' : days}">${label}</button>`).join('')}</div>`);
  document.querySelectorAll('[data-pin-duration]').forEach(button => button.addEventListener('click', async () => {
    button.disabled = true;
    const days = button.dataset.pinDuration === 'always' ? null : Number(button.dataset.pinDuration);
    const expiresAt = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
    const { error } = await sb.from('pinned_messages').insert({ owner_id: ownerId, message_id: messageId, expires_at: expiresAt });
    if (error) { toast(error.message); button.disabled = false; return; }
    document.querySelector('.modal-backdrop')?.remove();
    toast('Message pinned');
    pinMarksKey = '';
    loadPinnedMessageMarks(true);
  }, { once: true }));
};

window.loadPinnedMessageMarks = async function (force = false) {
  if (!authUser) return;
  const chat = state.chats.find(item => item.id === state.active);
  if (!chat) return;
  const ids = chat.messages.map(message => message[3]).filter(Boolean);
  if (!ids.length) return;
  const key = `${state.active}:${ids.join(',')}`;
  if (!force && key === pinMarksKey) return;
  pinMarksKey = key;
  const { data, error } = await sb.from('pinned_messages').select('message_id,expires_at')
    .eq('owner_id', authUser.id).in('message_id', ids);
  if (error) return;
  for (const message of chat.messages) {
    if (!message[3]) continue;
    const pin = (data || []).find(item => item.message_id === message[3]);
    const pinned = !!pin && (!pin.expires_at || new Date(pin.expires_at).getTime() > Date.now());
    const button = document.querySelector(`[data-pin-message="${message[3]}"]`);
    if (button) {
      button.innerHTML = pinned ? '⌖ <span>Unpin message</span>' : '⌖ <span>Pin message</span>';
      button.title = pinned ? 'Unpin message' : 'Pin message';
    }
  }
};

window.breakVibeSync = async function () {
  const partner = state.active;
  if (typeof authUser === 'undefined' || !authUser || !state.matched.some(match => match.id === partner)) return;
  const a = authUser.id < partner ? authUser.id : partner;
  const b = authUser.id < partner ? partner : authUser.id;
  const { data: match, error: readError } = await sb.from('vibe_matches').select('created_at')
    .eq('user_a', a).eq('user_b', b).maybeSingle();
  if (readError || !match) { toast(readError?.message || 'This Vibe Match is no longer active'); return; }
  const unlockAt = new Date(new Date(match.created_at).getTime() + 15 * 86400000);
  if (Date.now() < unlockAt.getTime()) {
    const daysLeft = Math.max(1, Math.ceil((unlockAt.getTime() - Date.now()) / 86400000));
    toast(`Vibe Match can be removed in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`);
    return;
  }
  if (!confirm(`End your Vibe Sync with ${person(partner).display_name}? Your chat and messages will stay.`)) return;
  const { error } = await sb.from('vibe_matches').delete().eq('user_a', a).eq('user_b', b);
  if (error) { toast(error.message); return; }
  state.matched = state.matched.filter(item => item.id !== partner);
  save(); render(); toast('Vibe Sync ended. Your conversation is still here.');
};
