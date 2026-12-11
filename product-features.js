/* Additional product controls. Loaded after app.js; all reads remain scoped by RLS. */
(() => {
  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const privacyLabels = { everyone: 'Everyone', friends: 'Friends only', nobody: 'Nobody' };
  let privacyLoadedFor = '';
  let sessionDeviceId = '';
  let searchTimer = 0;
  let groupEventsChannel = null;
  let pendingSearchMessageId = '';
  let searchFilters = { sender: '', from: '', to: '', kind: 'all' };

  async function loadPrivacy() {
    if (!sb || !authUser?.id || privacyLoadedFor === authUser.id) return;
    privacyLoadedFor = authUser.id;
    const { data, error } = await sb.from('profiles').select('read_receipts_enabled,who_can_message,who_can_call,who_can_see_online').eq('id', authUser.id).maybeSingle();
    if (!error && data) {
      Object.assign(state.profile, data);
      document.querySelectorAll('[data-product-privacy]').forEach(input => {
        const value = data[input.dataset.productPrivacy];
        if (input.type === 'checkbox') input.checked = value !== false;
        else if (value) input.value = value;
      });
    }
  }

  const originalProfilePage = window.profilePage;
  if (typeof originalProfilePage === 'function') window.profilePage = function () {
    const markup = originalProfilePage();
    const control = `<section class="profile-editor product-privacy-editor"><div class="profile-section-heading"><div><span class="profile-kicker">YOUR BOUNDARIES</span><h2>Privacy &amp; contact</h2></div></div><div class="profile-form">
      <label class="product-setting-row"><span><b>Read receipts</b><small>Let people see when you have read their messages.</small></span><input type="checkbox" data-product-privacy="read_receipts_enabled" ${state.profile.read_receipts_enabled!==false?'checked':''}></label>
      ${[['who_can_see_online','Who can see your online status'],['who_can_message','Who can message you'],['who_can_call','Who can call you']].map(([key,label])=>`<label class="field"><span>${label}</span><select data-product-privacy="${key}">${Object.entries(privacyLabels).map(([value,text])=>`<option value="${value}" ${(state.profile[key]||'everyone')===value?'selected':''}>${text}</option>`).join('')}</select></label>`).join('')}
      <p class="field-note">Existing conversations remain available. New messages and calls follow these preferences.</p>
      </div></section><section class="profile-editor product-security-editor"><div class="profile-section-heading"><div><span class="profile-kicker">ACCOUNT SAFETY</span><h2>Devices &amp; sign-ins</h2></div></div><div id="product-device-list" class="product-device-list"><span class="field-note">Loading trusted devices…</span></div></section><section class="profile-editor product-game-records"><div class="profile-section-heading"><div><span class="profile-kicker">YOUR PLAY</span><h2>Game record</h2></div></div><div id="product-game-stats" class="product-game-stats"><span class="field-note">Loading your game record…</span></div></section>`;
    return markup.replace('<section class="profile-account-row">', `${control}<section class="profile-account-row">`);
  };

  if (typeof window.loadChatExtras === 'function') {
    const loadChatExtrasBase = window.loadChatExtras;
    window.loadChatExtras = async function (...args) {
      await loadChatExtrasBase.apply(this,args);
      if (!authUser?.id) return;
      const {data} = await sb.from('chat_preferences').select('partner_id,read_receipts_enabled').eq('owner_id',authUser.id);
      for (const row of data||[]) (state.chatPrefs[row.partner_id] ||= {}).read_receipts_enabled = row.read_receipts_enabled !== false;
    };
  }
  if (typeof window.openChatSettings === 'function') {
    const openChatSettingsBase = window.openChatSettings;
    window.openChatSettings = function (...args) {
      const value = openChatSettingsBase.apply(this,args);
      const form = document.querySelector('#chatSettingsForm');
      if (!form || form.querySelector('[name="read_receipts_enabled"]')) return value;
      const pref = state.chatPrefs[state.active] || {};
      form.insertAdjacentHTML('afterbegin',`<label class="product-chat-receipt-setting"><input type="checkbox" name="read_receipts_enabled" ${pref.read_receipts_enabled!==false?'checked':''}><span><b>Read receipts in this chat</b><small>Show when you have read messages from this person.</small></span></label>`);
      form.onsubmit = async event => {
        event.preventDefault(); const fields=new FormData(form), current=state.chatPrefs[state.active]||{};
        Object.assign(current,{nickname:String(fields.get('nickname')||'').trim(),quiet_start:fields.get('quiet_start')||null,quiet_end:fields.get('quiet_end')||null,pinned:fields.has('pin_chat'),muted:fields.has('mute_chat'),archived:fields.has('archive_chat'),read_receipts_enabled:fields.has('read_receipts_enabled')});
        const {error}=await sb.from('chat_preferences').upsert({owner_id:authUser.id,partner_id:state.active,pinned:!!current.pinned,muted:!!current.muted,archived:!!current.archived,nickname:current.nickname||'',quiet_start:current.quiet_start,quiet_end:current.quiet_end,read_receipts_enabled:current.read_receipts_enabled},{onConflict:'owner_id,partner_id'});
        if(error){toast('Could not save chat settings.');return} state.chatPrefs[state.active]=current; save(); document.querySelector('.modal-backdrop')?.remove(); render();
      };
      return value;
    };
  }

  document.addEventListener('change', async event => {
    const input = event.target.closest('[data-product-privacy]');
    if (!input || !authUser?.id) return;
    const key = input.dataset.productPrivacy, value = input.type === 'checkbox' ? input.checked : input.value;
    const { error } = await sb.from('profiles').update({ [key]: value }).eq('id', authUser.id);
    if (error) { toast('Could not save that privacy setting.'); await loadPrivacy(); render(); return; }
    state.profile[key] = value;
    if (key === 'read_receipts_enabled') state.profile[key] = value;
    if (key === 'who_can_see_online' && value === 'nobody') { onlineUsers.clear(); if (typeof updateOnlineIndicators === 'function') updateOnlineIndicators(); }
  }, true);

  async function loadGameRecord() {
    const root = document.querySelector('#product-game-stats');
    if (!root || !authUser?.id) return;
    const [{ data: rows, error }, { data: leaderboard }, { data: achievements }] = await Promise.all([
      sb.from('game_leaderboard').select('games_played,wins,losses,draws,score').eq('user_id', authUser.id).maybeSingle(),
      sb.from('game_leaderboard').select('user_id,games_played,wins,score').order('wins', { ascending: false }).limit(100),
      sb.from('game_achievements').select('achievement_key,awarded_at').eq('user_id',authUser.id).order('awarded_at',{ascending:false})
    ]);
    if (error) { root.innerHTML = '<span class="field-note">Game records will appear after the database update is applied.</span>'; return; }
    const result = rows || { games_played: 0, wins: 0, losses: 0, draws: 0, score: 0 };
    const friendIds = new Set((state.people || []).filter(person => person.friend).map(person => person.id)); friendIds.add(authUser.id);
    const top = (leaderboard || []).filter(row => friendIds.has(row.user_id)).sort((a,b)=>b.wins-a.wins||b.score-a.score).slice(0,5);
    const titles={first_win:'First win',ten_wins:'Ten wins',ten_games:'10 games played',fifty_games:'50 games played'};
    root.innerHTML = `<div class="product-stat-grid"><div><b>${result.games_played}</b><small>Games</small></div><div><b>${result.wins}</b><small>Wins</small></div><div><b>${result.score}</b><small>Score</small></div></div><h3>Achievements</h3><div class="product-achievements">${(achievements||[]).map(item=>`<span>✦ ${titles[item.achievement_key]||escHtml(item.achievement_key)}</span>`).join('')||'<small>Play and finish a game to earn your first badge.</small>'}</div><h3>Friend leaderboard</h3>${top.map((row,index)=>`<div class="product-leader-row"><span>${index+1}</span><b>${escHtml(row.user_id===authUser.id?'You':person(row.user_id)?.display_name||'Friend')}</b><small>${row.wins} wins</small></div>`).join('')||'<span class="field-note">Play a completed game to start your leaderboard.</span>'}`;
  }

  async function loadDevices() {
    const root = document.querySelector('#product-device-list'); if (!root || !authUser?.id) return;
    const { data, error } = await sb.from('device_sessions').select('id,device_key,device_name,platform,created_at,last_seen_at,revoked_at').eq('user_id',authUser.id).order('last_seen_at',{ascending:false}).limit(30);
    if (error) { root.innerHTML = '<span class="field-note">Device management is available after the database update is applied.</span>'; return; }
    const { data: alerts } = await sb.from('account_security_alerts').select('device_name,platform,created_at').eq('user_id',authUser.id).order('created_at',{ascending:false}).limit(5);
    const active = (data||[]).filter(row=>!row.revoked_at);
    root.innerHTML = active.map(row=>`<div class="product-device-row"><span class="product-device-icon">${row.platform==='android'?'▣':'⌘'}</span><div><b>${escHtml(row.device_name)}${row.device_key===sessionDeviceId?' · This device':''}</b><small>${escHtml(row.platform)} · active ${new Date(row.last_seen_at).toLocaleString()}</small></div>${row.device_key!==sessionDeviceId?`<button class="secondary" data-revoke-device="${escHtml(row.id)}">Sign out</button>`:'<small>Current</small>'}</div>`).join('')||'<span class="field-note">No device sessions registered yet.</span>';
    if (alerts?.length) root.insertAdjacentHTML('beforeend',`<h3>Recent sign-ins</h3>${alerts.map(item=>`<div class="product-device-row"><span>↗</span><div><b>New sign-in · ${escHtml(item.device_name)}</b><small>${escHtml(item.platform)} · ${new Date(item.created_at).toLocaleString()}</small></div></div>`).join('')}`);
  }

  async function registerDevice() {
    if (!authUser?.id) return;
    try { sessionDeviceId = localStorage.getItem('vibesync-device-key') || crypto.randomUUID(); localStorage.setItem('vibesync-device-key',sessionDeviceId); } catch { sessionDeviceId = crypto.randomUUID?.() || ''; }
    if (!sessionDeviceId) return;
    const ua = navigator.userAgent, platform = /Android/i.test(ua) ? 'android' : 'web', name = /Android/i.test(ua) ? 'Android device' : /iPhone|iPad/i.test(ua) ? 'Apple device' : /Windows/i.test(ua) ? 'Windows browser' : 'Web browser';
    const { data: current } = await sb.from('device_sessions').select('id,revoked_at').eq('user_id',authUser.id).eq('device_key',sessionDeviceId).maybeSingle();
    if (current?.revoked_at) { await sb.auth.signOut(); toast('This device was signed out from your account.'); return; }
    await sb.from('device_sessions').upsert({user_id:authUser.id,device_key:sessionDeviceId,device_name:name,platform,last_seen_at:new Date().toISOString()},{onConflict:'user_id,device_key'});
  }

  document.addEventListener('click', async event => {
    const revoke = event.target.closest('[data-revoke-device]');
    if (revoke) {
      const { error } = await sb.from('device_sessions').update({revoked_at:new Date().toISOString()}).eq('id',revoke.dataset.revokeDevice).eq('user_id',authUser.id);
      if (error) toast('Could not sign out that device.'); else loadDevices();
      return;
    }
    const result = event.target.closest('[data-product-search-result]');
    if (result) {
      document.querySelector('[data-product-search]')?.remove();
      if (result.dataset.group) { openGroup(result.dataset.group); return; }
      pendingSearchMessageId = result.dataset.messageId || ''; openChat(result.dataset.peer);
    }
    if (event.target.closest('[data-group-events]')) { event.preventDefault(); openGroupEvents(); }
    const rsvp = event.target.closest('[data-event-rsvp]');
    if (rsvp) {
      const { error } = await sb.rpc('rsvp_group_event',{target_event:rsvp.dataset.eventRsvp,response:rsvp.dataset.response});
      if (error) toast('Could not update your event response.'); else openGroupEvents();
    }
  }, true);

  async function openGroupEvents() {
    const id = activeGroup; if (!id) return;
    groupEventsChannel?.unsubscribe(); groupEventsChannel = null;
    const [{data:events,error},{data:responses}] = await Promise.all([
      sb.from('group_events').select('id,title,description,starts_at,location,cancelled_at').eq('group_id',id).is('cancelled_at',null).order('starts_at',{ascending:true}),
      sb.from('group_event_rsvps').select('event_id,user_id,status').limit(500)
    ]);
    if (error) { toast('Group events are temporarily unavailable.'); return; }
    const list = events || [], rsvps = responses || [];
    modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">Make a plan together</div><h2>Group events</h2><form id="productGroupEventForm" class="share-form"><input name="title" required maxlength="120" placeholder="Event name"/><textarea name="description" maxlength="1000" placeholder="Details (optional)"></textarea><input name="starts_at" type="datetime-local" required/><input name="location" maxlength="240" placeholder="Place or video link (optional)"/><button class="primary">Create event</button></form><div class="product-group-event-list">${list.map(item=>{const own=rsvps.find(x=>x.event_id===item.id&&x.user_id===authUser.id)?.status;const count=key=>rsvps.filter(x=>x.event_id===item.id&&x.status===key).length;return `<article class="product-group-event"><div class="eyebrow">${new Date(item.starts_at).toLocaleString()}</div><h3>${escHtml(item.title)}</h3>${item.description?`<p>${escHtml(item.description)}</p>`:''}${item.location?`<small>${escHtml(item.location)}</small>`:''}<div class="product-event-actions"><button class="${own==='going'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="going">Going · ${count('going')}</button><button class="${own==='maybe'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="maybe">Maybe · ${count('maybe')}</button><button class="${own==='not_going'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="not_going">Can't go · ${count('not_going')}</button></div></article>`}).join('')||'<div class="empty">No plans yet. Start one for your group.</div>'}</div>`);
    document.querySelector('#productGroupEventForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form),startsAt=new Date(f.get('starts_at'));if(!Number.isFinite(startsAt.getTime())||startsAt<=new Date()){toast('Choose a future start time.');return}const {error:saveError}=await sb.rpc('create_group_event',{room:id,event_title:String(f.get('title')).trim(),event_description:String(f.get('description')||'').trim(),event_start:startsAt.toISOString(),event_location:String(f.get('location')||'').trim()});if(saveError){toast('Could not create this group event.');return}openGroupEvents()});
    groupEventsChannel=sb.channel(`product-group-events:${id}`).on('postgres_changes',{event:'*',schema:'public',table:'group_events',filter:`group_id=eq.${id}`},()=>openGroupEvents()).on('postgres_changes',{event:'*',schema:'public',table:'group_event_rsvps'},()=>openGroupEvents()).subscribe();
  }

  const groupObserver = new MutationObserver(() => {
    if (page !== 'groups' || !activeGroup) return;
    const manage = document.querySelector('.view [data-group-manage]');
    if (manage && !document.querySelector('.view [data-group-events]')) manage.insertAdjacentHTML('afterend','<button class="secondary group-events-button" data-group-events>Group events</button>');
  });
  groupObserver.observe(document.body,{childList:true,subtree:true});

  async function globalMessageSearch(query) {
    if (!authUser?.id) return;
    const old = document.querySelector('[data-product-search]'); old?.remove();
    const panel = document.createElement('div'); panel.dataset.productSearch=''; panel.className='product-search-results'; panel.innerHTML='<div class="field-note">Searching messages…</div>';
    document.querySelector('.people-head')?.append(panel); if (!panel.isConnected) return;
    const safeQuery = query.replace(/[%_,().]/g,' ').trim();
    const people = (state.people||[]).filter(person => person.friend);
    const senderOptions = `<option value="">Anyone</option><option value="${escHtml(authUser.id)}" ${searchFilters.sender===authUser.id?'selected':''}>You</option>${people.map(p=>`<option value="${escHtml(p.id)}" ${searchFilters.sender===p.id?'selected':''}>${escHtml(p.display_name)}</option>`).join('')}`;
    panel.innerHTML=`<div class="product-search-filters"><select data-search-sender aria-label="Filter by sender">${senderOptions}</select><input type="date" data-search-from aria-label="From date" value="${escHtml(searchFilters.from)}"/><input type="date" data-search-to aria-label="To date" value="${escHtml(searchFilters.to)}"/><select data-search-kind aria-label="Message type"><option value="all" ${searchFilters.kind==='all'?'selected':''}>All</option><option value="media" ${searchFilters.kind==='media'?'selected':''}>Shared media &amp; files</option></select></div><div class="field-note">Searching…</div>`;
    const runFilters=()=>{searchFilters={sender:panel.querySelector('[data-search-sender]').value,from:panel.querySelector('[data-search-from]').value,to:panel.querySelector('[data-search-to]').value,kind:panel.querySelector('[data-search-kind]').value};globalMessageSearch(query)};
    panel.querySelectorAll('.product-search-filters select,.product-search-filters input').forEach(input=>input.addEventListener('change',runFilters));
    let dmQuery = sb.from('messages').select('id,sender_id,receiver_id,body,created_at,attachment_name,attachment_path').or(`and(sender_id.eq.${authUser.id},receiver_id.neq.${authUser.id}),and(receiver_id.eq.${authUser.id},sender_id.neq.${authUser.id})`).or(`body.ilike.%${safeQuery}%,attachment_name.ilike.%${safeQuery}%`).order('created_at',{ascending:false}).limit(50);
    if(searchFilters.sender) dmQuery=dmQuery.eq('sender_id',searchFilters.sender);
    if(searchFilters.from) dmQuery=dmQuery.gte('created_at',new Date(`${searchFilters.from}T00:00:00`).toISOString());
    if(searchFilters.to) dmQuery=dmQuery.lte('created_at',new Date(`${searchFilters.to}T23:59:59.999`).toISOString());
    if(searchFilters.kind==='media') dmQuery=dmQuery.not('attachment_path','is',null);
    const [{data,error},{data:groupData,error:groupError}] = await Promise.all([
      dmQuery,
      (groups||[]).length && searchFilters.kind!=='media' ? (()=>{let q=sb.from('group_messages').select('id,group_id,sender_id,body,created_at').in('group_id',groups.map(g=>g.id)).ilike('body',`%${safeQuery}%`).order('created_at',{ascending:false}).limit(30);if(searchFilters.sender)q=q.eq('sender_id',searchFilters.sender);if(searchFilters.from)q=q.gte('created_at',new Date(`${searchFilters.from}T00:00:00`).toISOString());if(searchFilters.to)q=q.lte('created_at',new Date(`${searchFilters.to}T23:59:59.999`).toISOString());return q})() : Promise.resolve({data:[],error:null})
    ]);
    if (!panel.isConnected) return;
    if (error || groupError) { panel.querySelector('.field-note').textContent='Message search is temporarily unavailable.'; return; }
    const dmResults=(data||[]).map(row=>{const peer=row.sender_id===authUser.id?row.receiver_id:row.sender_id;return `<button data-product-search-result data-peer="${escHtml(peer)}" data-message-id="${escHtml(row.id)}"><b>${escHtml(person(peer)?.display_name||'Conversation')}</b><span>${escHtml(row.body||row.attachment_name||'Shared attachment')}</span><time>${new Date(row.created_at).toLocaleDateString()}</time></button>`});
    const groupResults=(groupData||[]).map(row=>{const group=(groups||[]).find(g=>g.id===row.group_id);return `<button data-product-search-result data-group="${escHtml(row.group_id)}"><b>${escHtml(group?.name||'Group')} · ${escHtml(person(row.sender_id)?.display_name||'Member')}</b><span>${escHtml(row.body)}</span><time>${new Date(row.created_at).toLocaleDateString()}</time></button>`});
    panel.innerHTML=panel.querySelector('.product-search-filters').outerHTML+(dmResults.concat(groupResults).join('')||'<div class="field-note">No matching messages.</div>');
    panel.querySelectorAll('.product-search-filters select,.product-search-filters input').forEach(input=>input.addEventListener('change',runFilters));
  }

  if (typeof loadMessages === 'function') {
    const loadMessagesBase = loadMessages;
    loadMessages = async function (...args) {
      const result = await loadMessagesBase.apply(this,args);
      const messageId = pendingSearchMessageId;
      if (messageId && state.active === args[0]) {
        pendingSearchMessageId = '';
        requestAnimationFrame(() => {
          const target = document.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
          target?.scrollIntoView({behavior:'smooth',block:'center'});
          target?.classList.add('product-search-highlight');
          setTimeout(() => target?.classList.remove('product-search-highlight'),2500);
        });
      }
      return result;
    };
  }

  document.addEventListener('input', event => {
    if (event.target.id !== 'searchChats') return;
    const query = event.target.value.trim(); clearTimeout(searchTimer);
    document.querySelector('[data-product-search]')?.remove();
    if (query.length < 2) return;
    searchTimer = setTimeout(()=>globalMessageSearch(query),350);
  }, true);

  const originalRender = window.render;
  if (typeof originalRender === 'function') window.render = function (...args) {
    const result = originalRender.apply(this,args);
    if (authUser?.id && page==='profile') {
      loadPrivacy();
      loadDevices(); loadGameRecord();
    }
    return result;
  };
  const originalInitAfterProfile = window.initAfterProfile;
  if (typeof originalInitAfterProfile === 'function') window.initAfterProfile = async function (...args) { const value=await originalInitAfterProfile.apply(this,args); await registerDevice(); return value; };
  sb?.auth?.onAuthStateChange?.((_event,session)=>{ if(session?.user) setTimeout(registerDevice,0); });
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible' && authUser?.id) registerDevice(); });
  const style=document.createElement('style'); style.textContent=`.product-privacy-editor,.product-security-editor,.product-game-records{margin-top:22px}.product-setting-row,.product-chat-receipt-setting,.product-device-row,.product-leader-row{display:flex;align-items:center;gap:14px;padding:13px 0;border-bottom:1px solid rgba(30,55,44,.09)}.product-setting-row span,.product-chat-receipt-setting span,.product-device-row>div{display:grid;gap:4px;flex:1}.product-setting-row small,.product-chat-receipt-setting small,.product-device-row small,.product-stat-grid small,.product-leader-row small{color:#79837c;font-size:12px}.product-setting-row input[type=checkbox],.product-chat-receipt-setting input{width:20px;height:20px;accent-color:#4b9b6a}.product-setting-row select,.product-privacy-editor select{padding:11px 14px;border:1px solid #d9ded8;border-radius:12px;background:var(--surface,#fff);color:inherit}.product-device-icon{font-size:22px}.product-game-stats h3{font-size:14px;margin:18px 0 6px}.product-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.product-stat-grid>div{display:grid;padding:15px;border-radius:14px;background:rgba(75,155,106,.09)}.product-stat-grid b{font-size:22px}.product-achievements{display:flex;gap:8px;flex-wrap:wrap}.product-achievements span{padding:7px 10px;border-radius:99px;background:rgba(75,155,106,.1);font-size:12px}.product-leader-row>span{color:#4b9b6a;width:22px}.product-search-results{position:absolute;z-index:40;top:calc(100% - 3px);left:0;right:0;max-height:55vh;overflow:auto;background:var(--surface,#fff);border:1px solid rgba(30,55,44,.12);border-radius:14px;box-shadow:0 16px 40px #18291c24;padding:8px}.people-head{position:relative}.product-search-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:5px 5px 10px}.product-search-filters select,.product-search-filters input{min-width:0;padding:8px;border:1px solid rgba(30,55,44,.14);border-radius:9px;background:var(--surface,#fff);color:inherit}.product-search-results button{display:grid;width:100%;grid-template-columns:1fr auto;gap:4px 10px;padding:12px;border:0;border-radius:10px;background:transparent;text-align:left;color:inherit;cursor:pointer}.product-search-results button:hover{background:rgba(75,155,106,.09)}.product-search-results button span{grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.product-search-results button time{font-size:11px;color:#79837c}.product-search-highlight .bubble{animation:productSearchFlash 2.5s ease-out}@keyframes productSearchFlash{0%,35%{box-shadow:0 0 0 5px rgba(83,169,117,.52)}100%{box-shadow:none}}`; document.head.append(style);
})();
