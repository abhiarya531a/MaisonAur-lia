/* Peer-to-peer multiparty video rooms. Maximum six participants; no media server/TURN is used. */
(() => {
  if (!window.supabase) return;
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  let room = null;
  let localMedia = null;
  let screenMedia = null;
  let peers = new Map();
  let participants = [];
  let cursor = 0;
  let pollTimer = 0;
  let signalBusy = false;
  let focusedTile = '';
  const tileCache = new Map();
  let muted = false;
  let cameraOff = false;
  const escHtml = value => typeof esc === 'function' ? esc(value) : String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labelFor = id => state?.people?.find(person => person.id === id)?.display_name || 'Vibesync user';
  const pictureFor = id => state?.people?.find(person => person.id === id)?.avatar_url || '';
  function taggedStream(tracks, id) {
    const stream = new MediaStream(tracks);
    try { Object.defineProperty(stream, 'id', { configurable: true, value: id }); } catch {}
    return stream;
  }
  function signal(to, type, payload) {
    if (!room || !authUser) return Promise.resolve();
    return sb.from('video_call_signals').insert({ room_id: room.id, sender_id: authUser.id, recipient_id: to, signal_type: type, payload });
  }
  function toastRoom(message) { if (typeof toast === 'function') toast(message); }
  function mountRoot() {
    let root = document.getElementById('video-room-root');
    if (!root) { root = document.createElement('div'); root.id = 'video-room-root'; document.body.appendChild(root); }
    return root;
  }
  function makeTile(id, title, stream, local = false, screen = false) {
    const key = `${id}:${screen ? 'screen' : 'camera'}`;
    let tile = tileCache.get(key);
    if (!tile) {
      const video = document.createElement('video'); video.autoplay = true; video.playsInline = true;
      tile = document.createElement('button'); tile.type = 'button'; tile.className = 'video-room-tile'; tile.dataset.tileKey = key;
      tile.append(video);
      const label = document.createElement('span'); label.className = 'video-room-tile-label'; tile.append(label);
      tile.addEventListener('click', () => { focusedTile = key; renderRoom(); });
      tileCache.set(key, tile);
    }
    tile.classList.toggle('is-screen', screen); tile.classList.toggle('is-focused', key === focusedTile);
    tile.setAttribute('aria-label', `Focus ${screen ? 'screen shared by ' : ''}${title}`);
    const video = tile.querySelector('video'); video.muted = local;
    if (video.srcObject !== stream) video.srcObject = stream;
    video.play?.().catch(() => {});
    tile.querySelector('.video-room-tile-label').textContent = `${screen ? 'Screen · ' : ''}${local ? 'You' : title}`;
    return tile;
  }
  function renderRoom() {
    if (!room) return;
    const root = mountRoot();
    const gallery = document.createElement('section'); gallery.className = 'video-room-gallery';
    const tiles = [];
    if (localMedia?.getVideoTracks().some(track => track.readyState === 'live')) tiles.push(makeTile(authUser.id, 'You', localMedia, true));
    if (screenMedia?.getVideoTracks().some(track => track.readyState === 'live')) tiles.push(makeTile(authUser.id, 'You', screenMedia, true, true));
    for (const item of participants.filter(person => person.state === 'joined' && person.user_id !== authUser.id)) {
      const connection = peers.get(item.user_id);
      if (connection?.cameraStream?.getVideoTracks().some(track => track.readyState === 'live')) tiles.push(makeTile(item.user_id, labelFor(item.user_id), connection.cameraStream));
      if (connection?.screenStream?.getVideoTracks().some(track => track.readyState === 'live')) tiles.push(makeTile(item.user_id, labelFor(item.user_id), connection.screenStream, false, true));
      if (!connection?.cameraStream?.getVideoTracks().some(track => track.readyState === 'live') && !connection?.screenStream?.getVideoTracks().some(track => track.readyState === 'live')) {
        const placeholder = document.createElement('div'); placeholder.className = `video-room-tile video-room-placeholder${focusedTile === `${item.user_id}:camera` ? ' is-focused' : ''}`;
        const photo = pictureFor(item.user_id); placeholder.innerHTML = `${photo ? `<img src="${escHtml(photo)}" alt=""/>` : `<span>${escHtml(labelFor(item.user_id).slice(0,1).toUpperCase())}</span>`}<b>${escHtml(labelFor(item.user_id))}</b><small>Connecting video…</small>`;
        placeholder.dataset.tileKey = `${item.user_id}:camera`; placeholder.onclick = () => { focusedTile = placeholder.dataset.tileKey; renderRoom(); }; tiles.push(placeholder);
      }
    }
    if (!tiles.some(tile => tile.dataset.tileKey === focusedTile)) focusedTile = tiles[0]?.dataset.tileKey || '';
    tiles.forEach(tile => { if (tile.dataset.tileKey === focusedTile) tile.classList.add('is-focused'); gallery.append(tile); });
    const liveKeys = new Set(tiles.map(tile => tile.dataset.tileKey));
    for (const [key, tile] of tileCache) if (!liveKeys.has(key)) { tile.querySelector('video')?.pause?.(); tile.querySelector('video').srcObject = null; tileCache.delete(key); }
    const controls = `<header class="video-room-header"><div><strong>Vibesync video room</strong><span>${participants.filter(item => item.state === 'joined').length}/6 people · direct connection</span></div><button type="button" data-room-leave class="video-room-leave">Leave</button></header><div class="video-room-controls"><button type="button" data-room-mute>${muted ? 'Unmute' : 'Mute'}</button><button type="button" data-room-camera>${cameraOff ? 'Camera on' : 'Camera off'}</button><button type="button" data-room-share>${screenMedia ? 'Stop sharing' : 'Share screen'}</button><button type="button" data-room-invite>Invite people</button></div>`;
    root.innerHTML = `<div class="video-room-shell">${controls}<main class="video-room-stage"></main><p class="video-room-note">Your browser shares a screen only after you choose it in the system picker. Screen sharing stops when you leave this room.</p></div>`;
    // Keep the live DOM nodes: serializing a video element with outerHTML drops srcObject.
    const stage = root.querySelector('.video-room-stage');
    if (gallery.childElementCount) stage.append(gallery);
    else stage.innerHTML = '<p class="video-room-waiting">Waiting for video…</p>';
    root.querySelector('[data-room-mute]').onclick = () => { muted = !muted; localMedia?.getAudioTracks().forEach(track => track.enabled = !muted); renderRoom(); };
    root.querySelector('[data-room-camera]').onclick = () => { cameraOff = !cameraOff; localMedia?.getVideoTracks().forEach(track => track.enabled = !cameraOff); renderRoom(); };
    root.querySelector('[data-room-share]').onclick = () => screenMedia ? stopScreenShare() : startScreenShare();
    root.querySelector('[data-room-invite]').onclick = () => openInvitePicker();
    root.querySelector('[data-room-leave]').onclick = () => leaveRoom();
  }
  function openPicker({ roomId = null, preset = [], upgradePeer = null } = {}) {
    const eligible = (state.people || []).filter(person => person.id !== authUser.id && (person.friend || state.matched?.some(match => match.id === person.id)));
    const overlay = document.createElement('div'); overlay.className = 'video-room-picker-backdrop'; overlay.innerHTML = `<section class="video-room-picker"><button class="video-room-picker-close" aria-label="Close">×</button><p class="eyebrow">VIBESYNC VIDEO</p><h2>${roomId ? 'Invite people' : 'Start a group video call'}</h2><p>Choose people you’re connected with. Up to six people can join.</p><div class="video-room-picker-list">${eligible.map(person => `<label><input type="checkbox" value="${escHtml(person.id)}" ${preset.includes(person.id) ? 'checked' : ''} ${roomId && participants.some(item => item.user_id === person.id && ['joined','invited'].includes(item.state)) ? 'disabled' : ''}/><span>${escHtml(person.display_name)}</span><small>@${escHtml(person.username)}</small></label>`).join('') || '<p>No eligible friends found.</p>'}</div><p class="video-room-picker-error" aria-live="polite"></p><button class="video-room-picker-submit">${roomId ? 'Send invites' : 'Start video call'}</button></section>`;
    document.body.append(overlay);
    if (upgradePeer) {
      overlay.querySelector('h2').textContent = 'Add people to this call';
      const description = overlay.querySelector('section > p:not(.eyebrow):not(.video-room-picker-error)');
      if (description) description.textContent = 'Your current call will briefly reconnect as a group room. Choose up to five people, including your current caller.';
      overlay.querySelector('.video-room-picker-submit').textContent = 'Add people';
      const currentCaller = [...overlay.querySelectorAll('input[type="checkbox"]')].find(input => input.value === upgradePeer);
      if (currentCaller) { currentCaller.checked = true; currentCaller.disabled = true; }
    }
    overlay.querySelector('.video-room-picker-close').onclick = () => overlay.remove();
    overlay.onclick = event => { if (event.target === overlay) overlay.remove(); };
    overlay.querySelector('.video-room-picker-submit').onclick = async buttonEvent => {
      const button = buttonEvent.currentTarget, chosen = [...overlay.querySelectorAll('input:checked')].map(input => input.value), errorBox = overlay.querySelector('.video-room-picker-error');
      if (!chosen.length) { errorBox.textContent = 'Select at least one person.'; return; }
      if (!roomId && chosen.length > 5) { errorBox.textContent = 'A room supports up to six people including you.'; return; }
      button.disabled = true; errorBox.textContent = '';
      try {
        if (roomId) {
          for (const id of chosen) { const result = await sb.rpc('invite_video_call_participant', { room: roomId, target: id }); if (result.error) throw result.error; }
          overlay.remove(); toastRoom('Invitations sent.');
        } else await createRoom(chosen, upgradePeer ? window.vibesyncEndDirectForRoom?.peek?.() : null, !!upgradePeer);
      } catch (error) { button.disabled = false; errorBox.textContent = error.message || 'Could not start the video room.'; }
    };
  }
  function openInvitePicker() { if (room) openPicker({ roomId: room.id }); }
  window.vibesyncInviteVideoPeople = peerId => {
    if (room) return openInvitePicker();
    if (typeof activeVoiceCall === 'undefined' || !activeVoiceCall || activeVoiceCall.callType !== 'video' || activeVoiceCall.peerId !== peerId) return toastRoom('There is no active video call to add people to.');
    openPicker({ preset: [peerId], upgradePeer: peerId });
  };
  window.vibesyncVideoRoomActive = () => !!room;
  async function startLocalMedia() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Video calls require HTTPS and a browser with camera support.');
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
  }
  async function createRoom(targets, carriedStream = null, upgradeDirect = false) {
    if (typeof activeVoiceCall !== 'undefined' && activeVoiceCall && !upgradeDirect) throw new Error('End your current direct call before starting a group video room.');
    let stream = carriedStream;
    try {
      if (!stream) stream = await startLocalMedia();
      const { data, error } = await sb.rpc('create_video_call_room', { targets });
      if (error) throw error;
      if (upgradeDirect) {
        const retained = await window.vibesyncEndDirectForRoom?.();
        if (!retained) throw new Error('Could not move your active call into the group room.');
        stream = retained;
      }
      await enterRoom(data, stream);
      document.querySelector('.video-room-picker-backdrop')?.remove();
      if (upgradeDirect) toastRoom('Group call is ready. Your friend will see the room invite shortly.');
    } catch (error) { if (!upgradeDirect) stream?.getTracks().forEach(track => track.stop()); throw error; }
  }
  async function respondInvite(roomId, accept) {
    if (!accept) { const { error } = await sb.rpc('respond_video_call_invite', { room: roomId, join_call: false }); if (error) toastRoom(error.message); document.querySelector(`[data-room-invite-card="${roomId}"]`)?.remove(); return; }
    if (typeof activeVoiceCall !== 'undefined' && activeVoiceCall) { toastRoom('End your current direct call before joining a group video room.'); return; }
    let stream;
    try {
      stream = await startLocalMedia();
      const { error } = await sb.rpc('respond_video_call_invite', { room: roomId, join_call: true });
      if (error) throw error;
      await enterRoom(roomId, stream);
      document.querySelector(`[data-room-invite-card="${roomId}"]`)?.remove();
    } catch (error) { stream?.getTracks().forEach(track => track.stop()); toastRoom(error.message || 'Could not join the room.'); }
  }
  async function enterRoom(roomId, stream) {
    if (room) await leaveRoom(false);
    room = { id: roomId, createdAt: Date.now() }; localMedia = stream; peers = new Map(); participants = []; cursor = 0; muted = false; cameraOff = false;
    renderRoom(); await pollRoom(); clearInterval(pollTimer); pollTimer = setInterval(pollRoom, 800);
  }
  function makePeer(remoteId, remoteJoinedAt) {
    if (peers.has(remoteId) || !room) return peers.get(remoteId);
    const pc = new RTCPeerConnection(ICE);
    const item = { pc, remoteId, remoteJoinedAt, cameraStream: new MediaStream(), screenStream: new MediaStream(), makingOffer: false, ignoreOffer: false, settingRemoteAnswer: false, polite: authUser.id.localeCompare(remoteId) > 0 };
    peers.set(remoteId, item);
    for (const track of localMedia?.getTracks() || []) {
      if (track.kind === 'audio' || track.kind === 'video') pc.addTrack(track, localMedia);
    }
    for (const track of screenMedia?.getVideoTracks() || []) pc.addTrack(track, screenMedia);
    pc.ontrack = event => {
      const stream = event.streams?.[0];
      const isScreen = stream?.id?.startsWith('vibesync-screen-') || event.track.contentHint === 'detail';
      const target = isScreen ? item.screenStream : item.cameraStream;
      if (!target.getTracks().some(track => track.id === event.track.id)) target.addTrack(event.track);
      event.track.onended = () => renderRoom(); renderRoom();
    };
    pc.onicecandidate = event => { if (event.candidate) signal(remoteId, 'candidate', event.candidate.toJSON()).catch(error => console.warn('Room ICE signal failed', error)); };
    pc.onnegotiationneeded = async () => {
      if (!room || pc.signalingState === 'closed') return;
      try { item.makingOffer = true; await pc.setLocalDescription(); await signal(remoteId, pc.localDescription.type, pc.localDescription.toJSON()); }
      catch (error) { console.warn('Room negotiation failed', error); }
      finally { item.makingOffer = false; }
    };
    pc.onconnectionstatechange = () => { if (['failed','closed'].includes(pc.connectionState)) { peers.delete(remoteId); renderRoom(); } };
    const remote = participants.find(person => person.user_id === remoteId);
    const localJoinedAt = participants.find(person => person.user_id === authUser.id)?.joined_at || '';
    const shouldOffer = remote && (localJoinedAt > (remote.joined_at || '') || (localJoinedAt === remote.joined_at && authUser.id.localeCompare(remoteId) > 0));
    // addTrack raises negotiationneeded. Explicitly firing it here creates duplicate offers.
    return item;
  }
  async function handleSignal(row) {
    const item = peers.get(row.sender_id); if (!item || row.recipient_id !== authUser.id) return;
    try {
      if (row.signal_type === 'candidate') {
        if (row.payload?.candidate) await item.pc.addIceCandidate(new RTCIceCandidate(row.payload));
        return;
      }
      const description = row.payload;
      if (!description || !['offer','answer'].includes(description.type)) return;
      const ready = !item.makingOffer && (item.pc.signalingState === 'stable' || item.settingRemoteAnswer);
      const collision = description.type === 'offer' && !ready;
      item.ignoreOffer = !item.polite && collision;
      if (item.ignoreOffer) return;
      item.settingRemoteAnswer = description.type === 'answer';
      if (collision) await item.pc.setLocalDescription({ type: 'rollback' });
      await item.pc.setRemoteDescription(description);
      item.settingRemoteAnswer = false;
      if (description.type === 'offer') { await item.pc.setLocalDescription(); await signal(row.sender_id, 'answer', item.pc.localDescription.toJSON()); }
    } catch (error) { if (!item.ignoreOffer) console.warn('Could not process room signal', error); }
  }
  async function pollRoom() {
    if (!room || signalBusy) return; signalBusy = true;
    try {
      const [{ data: roomRow, error: roomError }, { data: rows, error: peopleError }] = await Promise.all([
        sb.from('video_call_rooms').select('id,status').eq('id', room.id).maybeSingle(),
        sb.from('video_call_participants').select('room_id,user_id,state,joined_at,profiles(display_name,avatar_url)').eq('room_id', room.id),
      ]);
      if (roomError) throw roomError; if (peopleError) throw peopleError;
      if (!roomRow || roomRow.status !== 'active') { await leaveRoom(false); toastRoom('The video room ended.'); return; }
      participants = (rows || []).map(row => ({ ...row, display_name: row.profiles?.display_name, avatar_url: row.profiles?.avatar_url }));
      for (const person of participants.filter(person => person.state === 'joined' && person.user_id !== authUser.id)) makePeer(person.user_id, person.joined_at);
      for (const [id, peer] of peers) if (!participants.some(person => person.user_id === id && person.state === 'joined')) { peer.pc.close(); peers.delete(id); }
      const { data: signals, error: signalError } = await sb.from('video_call_signals').select('id,sender_id,recipient_id,signal_type,payload').eq('room_id', room.id).eq('recipient_id', authUser.id).gt('id', cursor).order('id');
      if (signalError) throw signalError;
      for (const signalRow of signals || []) { cursor = Math.max(cursor, signalRow.id); await handleSignal(signalRow); }
      renderRoom();
    } catch (error) { console.warn('Room sync failed', error); toastRoom(error.message || 'Video room sync interrupted.'); }
    finally { signalBusy = false; }
  }
  async function startScreenShare() {
    if (!navigator.mediaDevices?.getDisplayMedia) { toastRoom('Screen sharing is not supported by this browser.'); return; }
    try {
      screenMedia = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
      const stream = taggedStream(screenMedia.getVideoTracks(), `vibesync-screen-${authUser.id}`);
      screenMedia = stream;
      const track = stream.getVideoTracks()[0]; if (track) track.contentHint = 'detail';
      for (const peer of peers.values()) for (const videoTrack of stream.getVideoTracks()) peer.pc.addTrack(videoTrack, stream);
      track?.addEventListener('ended', stopScreenShare, { once: true }); renderRoom();
    } catch (error) { screenMedia?.getTracks().forEach(track => track.stop()); screenMedia = null; if (error.name !== 'NotAllowedError') toastRoom('Could not share this screen.'); }
  }
  function stopScreenShare() {
    if (!screenMedia) return;
    const stream = screenMedia; screenMedia = null;
    for (const peer of peers.values()) for (const sender of peer.pc.getSenders()) if (stream.getTracks().includes(sender.track)) peer.pc.removeTrack(sender);
    stream.getTracks().forEach(track => track.stop()); renderRoom();
  }
  async function leaveRoom(callRpc = true) {
    const oldRoom = room; room = null; clearInterval(pollTimer); pollTimer = 0;
    for (const peer of peers.values()) peer.pc.close(); peers.clear();
    for (const tile of tileCache.values()) { const video = tile.querySelector('video'); video?.pause?.(); if (video) video.srcObject = null; }
    tileCache.clear();
    screenMedia?.getTracks().forEach(track => track.stop()); screenMedia = null;
    localMedia?.getTracks().forEach(track => track.stop()); localMedia = null; participants = [];
    document.getElementById('video-room-root')?.remove();
    if (callRpc && oldRoom) { const { error } = await sb.rpc('leave_video_call_room', { room: oldRoom.id }); if (error) toastRoom(error.message); }
  }
  function showInvite(row, personName) {
    if (document.querySelector(`[data-room-invite-card="${row.room_id}"]`) || room) return;
    const card = document.createElement('aside'); card.className = 'video-room-invite'; card.dataset.roomInviteCard = row.room_id;
    card.innerHTML = `<b>${escHtml(personName)} invited you to a video call</b><div><button data-invite-answer>Join</button><button data-invite-decline>Decline</button></div>`;
    document.body.append(card);
    card.querySelector('[data-invite-answer]').onclick = () => respondInvite(row.room_id, true);
    card.querySelector('[data-invite-decline]').onclick = () => respondInvite(row.room_id, false);
  }
  async function pollInvites() {
    if (!authUser || !sb || room || (typeof activeVoiceCall !== 'undefined' && activeVoiceCall) || document.hidden) return;
    const { data, error } = await sb.from('video_call_participants').select('room_id,invited_by,video_call_rooms!inner(status)').eq('user_id', authUser.id).eq('state', 'invited').eq('video_call_rooms.status', 'active').order('invited_at', { ascending: false }).limit(1);
    if (error || !data?.length) return;
    const inviter = state.people.find(person => person.id === data[0].invited_by)?.display_name || 'A friend';
    showInvite(data[0], inviter);
  }
  function launch(roomPeer) { openPicker({ preset: roomPeer ? [roomPeer] : [] }); }
  const originalChatPanel = window.chatPanel;
  if (typeof originalChatPanel === 'function') window.chatPanel = function(chat) {
    let html = originalChatPanel(chat);
    const end = html.lastIndexOf('</div></header>');
    if (end >= 0 && (chat.friend || state.matched?.some(match => match.id === chat.id))) {
      html = html.slice(0, end) + `<button class="icon-btn video-room-launch" type="button" data-video-room-start="${escHtml(chat.id)}" title="Start group video call" aria-label="Start group video call"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 10l5-3v10l-5-3M4 6h11v12H4zM8 6l2-3h4l2 3"/></svg></button>` + html.slice(end);
    }
    return html;
  };
  document.addEventListener('click', event => {
    const start = event.target.closest('[data-video-room-start]');
    if (start) { event.preventDefault(); event.stopImmediatePropagation(); launch(start.dataset.videoRoomStart); }
  }, true);
  setInterval(pollInvites, 1800);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollInvites(); });
  window.addEventListener('beforeunload', () => { if (room) { sb.rpc('leave_video_call_room', { room: room.id }); localMedia?.getTracks().forEach(track => track.stop()); screenMedia?.getTracks().forEach(track => track.stop()); } });
})();
