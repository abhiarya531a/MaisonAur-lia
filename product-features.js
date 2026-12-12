/* Additional product controls. Loaded after app.js; all reads remain scoped by RLS. */
(() => {
  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const privacyLabels = { everyone: 'Everyone', friends: 'Friends only', nobody: 'Nobody' };
  let privacyLoadedFor = '';
  let sessionDeviceId = '';
  let searchTimer = 0;
  let groupEventsChannel = null;
  let messageRequestsChannel = null;
  let storyChannel = null;
  let messageRequests = [];
  let messageRequestsLoadedAt = 0;
  let pendingSearchMessageId = '';
  let pendingSearchGroupMessageId = '';
  let searchFilters = { sender: '', from: '', to: '', kind: 'all' };
  let searchResultsCursor = null;
  let searchResultsLoading = false;
  let searchResultsRequest = 0;
  let savedMessagesRows = [];
  let savedMessagesCursor = null;
  let savedMessagesHasMore = false;
  let savedMessagesLoading = false;
  let savedMessagesError = '';
  let savedMessagesRequest = 0;
  const savedMessageKeys = new Set();
  let savedFlagsSignature = '';
  let savedFlagsRequest = 0;

  const navBeforeSavedMessages = window.nav;
  if (typeof navBeforeSavedMessages === 'function') window.nav = function (key, icon, label, count) {
    const item = navBeforeSavedMessages(key, icon, label, count);
    return key === 'chats' ? `${item}${navBeforeSavedMessages('saved', '☆', 'Saved')}` : item;
  };

  const renderPageBeforeSavedMessages = window.renderPage;
  if (typeof renderPageBeforeSavedMessages === 'function') window.renderPage = function (...args) {
    return page === 'saved'
      ? `<main class="view">${savedMessagesPageMarkup()}</main>`
      : renderPageBeforeSavedMessages.apply(this, args);
  };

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
      <label class="product-setting-row"><span><b>Read receipts</b></span><input type="checkbox" data-product-privacy="read_receipts_enabled" ${state.profile.read_receipts_enabled!==false?'checked':''}></label>
      ${[['who_can_see_online','Who can see your online status'],['who_can_message','Who can message you'],['who_can_call','Who can call you']].map(([key,label])=>`<label class="field"><span>${label}</span><select data-product-privacy="${key}">${Object.entries(privacyLabels).map(([value,text])=>`<option value="${value}" ${(state.profile[key]||'everyone')===value?'selected':''}>${text}</option>`).join('')}</select></label>`).join('')}
      
      </div></section><section class="profile-editor product-security-editor"><div class="profile-section-heading"><div><span class="profile-kicker">ACCOUNT SAFETY</span><h2>Devices &amp; sign-ins</h2></div></div><div id="product-device-list" class="product-device-list"><span class="field-note">Loading trusted devices…</span></div></section><section class="profile-editor product-game-records"><div class="profile-section-heading"><div><span class="profile-kicker">YOUR PLAY</span><h2>Game record</h2></div></div><div id="product-game-stats" class="product-game-stats"><span class="field-note">Loading your game record…</span></div></section>`;
    return markup.replace('<section class="profile-account-row">', `${control}<section class="profile-account-row">`);
  };

  async function loadMessageRequests() {
    if (!authUser?.id) return;
    const { data, error } = await sb.from('message_requests')
      .select('id,sender_id,initial_message,created_at')
      .eq('receiver_id',authUser.id).eq('status','pending').order('created_at',{ascending:false}).limit(100);
    if (error) {
      if (error.code !== '42P01' && error.code !== 'PGRST205') console.warn('Could not load message requests:',error.message);
      return;
    }
    messageRequests=data||[];
    messageRequestsLoadedAt=Date.now();
    if (page==='requests') render();
  }

  async function respondToMessageRequest(id,decision,reason='') {
    const {data,error}=await sb.rpc('respond_to_message_request',{target_request:id,decision,report_reason:reason||null});
    if(error){toast(error.message||'Could not update this message request');return}
    const request=messageRequests.find(item=>item.id===id);
    messageRequests=messageRequests.filter(item=>item.id!==id);
    if(decision==='accept'&&request){
      await loadSocial();
      openChat(request.sender_id);
      toast('Request accepted. The conversation is ready.');
      return;
    }
    if(decision==='block')await loadBlockedUsers();
    if(page==='requests')render();
    toast(decision==='report'?'Request reported. Thank you.':decision==='block'?'Sender blocked.':'Request ignored.');
  }

  const requestsPageBase=window.requestsPage;
  if(typeof requestsPageBase==='function')window.requestsPage=function(...args){
    const markup=requestsPageBase.apply(this,args);
    const cards=messageRequests.map(row=>{
      const sender=person(row.sender_id);
      const unsafeLink=/(https?:\/\/|www\.)/i.test(row.initial_message||'');
      return `<article class="card message-request-card"><div class="message-request-profile">${avatar(sender)}<div><b>${escHtml(sender.display_name||'Vibesync user')}</b><small>@${escHtml(sender.username||'member')} · ${new Date(row.created_at).toLocaleString()}</small></div></div><p class="message-request-preview">${escHtml(row.initial_message)}</p><p class="message-request-safety">${unsafeLink?'This request includes a link. Only open links if you trust the sender.':'You are not friends yet. Accept only if you recognize this person.'}</p><div class="message-request-actions"><button class="primary" data-message-request="accept" data-request-id="${escHtml(row.id)}">Accept</button><button class="secondary" data-message-request="ignore" data-request-id="${escHtml(row.id)}">Ignore</button><button class="secondary" data-message-request="block" data-request-id="${escHtml(row.id)}">Block</button><button class="danger" data-message-request="report" data-request-id="${escHtml(row.id)}">Report</button></div></article>`;
    }).join('')||'<div class="card message-request-empty">No message requests right now. Requests from people you are not friends with stay here until you accept them.</div>';
    return markup.replace('<h3 style="font-size:13px;margin:22px 0 12px">Friend requests</h3>',`<h3 style="font-size:13px;margin:22px 0 12px">Message requests · ${messageRequests.length}</h3><div class="view-grid">${cards}</div><h3 style="font-size:13px;margin:26px 0 12px">Friend requests</h3>`);
  };

  document.addEventListener('click',event=>{
    const action=event.target.closest('[data-message-request]');
    if(!action)return;
    event.preventDefault();
    const decision=action.dataset.messageRequest,id=action.dataset.requestId;
    if(decision==='report'){
      modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">Help keep Vibesync safe</div><h2>Report this request</h2><p>Tell us why this message looks suspicious or inappropriate.</p><form id="messageRequestReportForm" class="share-form"><textarea name="reason" minlength="3" maxlength="450" required placeholder="Add a short reason"></textarea><button class="danger">Submit report</button></form>`);
      $('#messageRequestReportForm')?.addEventListener('submit',async e=>{e.preventDefault();const reason=String(new FormData(e.currentTarget).get('reason')||'').trim();await respondToMessageRequest(id,'report',reason);document.querySelector('.modal-backdrop')?.remove()});
      return;
    }
    if(decision==='block'&&!confirm('Block this sender? They will not be able to contact you.'))return;
    respondToMessageRequest(id,decision);
  },true);

  function subscribeMessageRequests(){
    if(!sb||!authUser?.id)return;
    messageRequestsChannel?.unsubscribe();
    messageRequestsChannel=sb.channel(`message-requests:${authUser.id}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'message_requests',filter:`receiver_id=eq.${authUser.id}`},()=>loadMessageRequests())
      .subscribe();
  }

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
      form.insertAdjacentHTML('afterbegin',`<label class="product-chat-receipt-setting"><input type="checkbox" name="read_receipts_enabled" ${pref.read_receipts_enabled!==false?'checked':''}><span><b>Read receipts in this chat</b></span></label>`);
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
    const { data, error } = await sb.from('device_sessions').select('id,device_key,device_name,platform,created_at,last_seen_at,revoked_at,auth_session_id').eq('user_id',authUser.id).order('last_seen_at',{ascending:false}).limit(30);
    if (error) { root.innerHTML = '<span class="field-note">Device management is available after the database update is applied.</span>'; return; }
    const { data: alerts } = await sb.from('account_security_alerts').select('device_name,platform,created_at').eq('user_id',authUser.id).order('created_at',{ascending:false}).limit(5);
    const active = (data||[]).filter(row=>!row.revoked_at);
    root.innerHTML = active.map(row=>`<div class="product-device-row"><span class="product-device-icon">${row.platform==='android'?'▣':'⌘'}</span><div><b>${escHtml(row.device_name)}${row.device_key===sessionDeviceId?' · This device':''}</b><small>${escHtml(row.platform)} · active ${new Date(row.last_seen_at).toLocaleString()}</small></div>${row.device_key===sessionDeviceId?'<small>Current</small>':row.auth_session_id?`<button class="secondary" data-revoke-device="${escHtml(row.id)}">Sign out</button>`:'<small>Update and reconnect to enable remote sign-out</small>'}</div>`).join('')||'<span class="field-note">No device sessions registered yet.</span>';
    if (alerts?.length) root.insertAdjacentHTML('beforeend',`<h3>Recent sign-ins</h3>${alerts.map(item=>`<div class="product-device-row"><span>↗</span><div><b>New sign-in · ${escHtml(item.device_name)}</b><small>${escHtml(item.platform)} · ${new Date(item.created_at).toLocaleString()}</small></div></div>`).join('')}`);
  }

  async function registerDevice() {
    if (!authUser?.id) return;
    try { sessionDeviceId = typeof webDeviceKey === 'function' ? webDeviceKey() : crypto.randomUUID(); } catch { sessionDeviceId = crypto.randomUUID?.() || ''; }
    if (!sessionDeviceId) return;
    const ua = navigator.userAgent, platform = /Android/i.test(ua) ? 'android' : /iPhone|iPad/i.test(ua) ? 'ios' : 'web', name = /Android/i.test(ua) ? 'Android device' : /iPhone|iPad/i.test(ua) ? 'Apple device' : /Windows/i.test(ua) ? 'Windows browser' : 'Web browser';
    const { data: revoked, error } = await sb.rpc('register_device_session', { p_device_key: sessionDeviceId, p_device_name: name, p_platform: platform });
    if (error) {
      if (/DEVICE_SESSION_REVOKED|device has been signed out/i.test(error.message || '')) {
        await sb.auth.signOut();
        toast('This device was signed out from your account.');
      } else console.warn('Could not register this device session:', error.message);
      return;
    }
    if (revoked) {
      await sb.auth.signOut();
      toast('This device was signed out from your account.');
    }
  }

  document.addEventListener('click', async event => {
    const savedNav = event.target.closest('[data-page="saved"]');
    if (savedNav) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!authUser?.id) { toast('Sign in to use Saved messages.'); return; }
      page = 'saved'; savedMessagesError = ''; render(); loadSavedMessages();
      return;
    }
    const savedMore = event.target.closest('[data-saved-more]');
    if (savedMore) { event.preventDefault(); event.stopImmediatePropagation(); loadSavedMessages(true); return; }
    const savedRefresh = event.target.closest('[data-saved-refresh]');
    if (savedRefresh) { event.preventDefault(); event.stopImmediatePropagation(); loadSavedMessages(); return; }
    const removeSaved = event.target.closest('[data-remove-saved]');
    if (removeSaved) {
      event.preventDefault(); event.stopImmediatePropagation();
      try {
        const { error } = await sb.rpc('remove_saved_message', {
          p_message_id: removeSaved.dataset.removeSaved,
          p_conversation_type: removeSaved.dataset.removeSavedType,
        });
        if (error) { toast(error.message || 'Could not remove this saved message.'); return; }
        savedMessageKeys.delete(`${removeSaved.dataset.removeSavedType}:${removeSaved.dataset.removeSaved}`);
        savedMessagesRows = savedMessagesRows.filter(row =>
          !(row.id === removeSaved.dataset.removeSaved && row.conversation_type === removeSaved.dataset.removeSavedType));
        render(); toast('Removed from Saved.');
      } catch (error) { toast(error.message || 'Could not remove this saved message.'); }
      return;
    }
    const saveMessage = event.target.closest('[data-save-message]');
    if (saveMessage) {
      event.preventDefault(); event.stopImmediatePropagation();
      saveChatMessage(saveMessage.dataset.saveMessage, saveMessage.dataset.saveType || 'dm');
      return;
    }
    const revoke = event.target.closest('[data-revoke-device]');
    if (revoke) {
      const { error } = await sb.rpc('revoke_device_session', { p_device_session_id: revoke.dataset.revokeDevice });
      if (error) toast(error.message || 'Could not sign out that device.'); else loadDevices();
      return;
    }
    const result = event.target.closest('[data-product-search-result]');
    if (result) {
      document.querySelector('[data-product-search]')?.remove();
      if (result.dataset.conversationType==='group'&&result.dataset.group) {
        pendingSearchGroupMessageId=result.dataset.messageId||'';
        activeGroupTopic=null;
        page='groups';
        openGroup(result.dataset.group);
        return;
      }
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
    modal(`<button class="modal-close" data-close>×</button><h2>Group events</h2><form id="productGroupEventForm" class="share-form"><input name="title" required maxlength="120" placeholder="Event name"/><textarea name="description" maxlength="1000" placeholder="Details (optional)"></textarea><input name="starts_at" type="datetime-local" required/><input name="location" maxlength="240" placeholder="Place or video link (optional)"/><button class="primary">Create event</button></form><div class="product-group-event-list">${list.map(item=>{const own=rsvps.find(x=>x.event_id===item.id&&x.user_id===authUser.id)?.status;const count=key=>rsvps.filter(x=>x.event_id===item.id&&x.status===key).length;return `<article class="product-group-event"><div class="eyebrow">${new Date(item.starts_at).toLocaleString()}</div><h3>${escHtml(item.title)}</h3>${item.description?`<p>${escHtml(item.description)}</p>`:''}${item.location?`<small>${escHtml(item.location)}</small>`:''}<div class="product-event-actions"><button class="${own==='going'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="going">Going · ${count('going')}</button><button class="${own==='maybe'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="maybe">Maybe · ${count('maybe')}</button><button class="${own==='not_going'?'primary':'secondary'}" data-event-rsvp="${item.id}" data-response="not_going">Can't go · ${count('not_going')}</button></div></article>`}).join('')||'<div class="empty">No plans yet. Start one for your group.</div>'}</div>`);
    document.querySelector('#productGroupEventForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form),startsAt=new Date(f.get('starts_at'));if(!Number.isFinite(startsAt.getTime())||startsAt<=new Date()){toast('Choose a future start time.');return}const {error:saveError}=await sb.rpc('create_group_event',{room:id,event_title:String(f.get('title')).trim(),event_description:String(f.get('description')||'').trim(),event_start:startsAt.toISOString(),event_location:String(f.get('location')||'').trim()});if(saveError){toast('Could not create this group event.');return}openGroupEvents()});
    groupEventsChannel=sb.channel(`product-group-events:${id}`).on('postgres_changes',{event:'*',schema:'public',table:'group_events',filter:`group_id=eq.${id}`},()=>openGroupEvents()).on('postgres_changes',{event:'*',schema:'public',table:'group_event_rsvps'},()=>openGroupEvents()).subscribe();
  }

  let storyRows=[];
  let storyObjectUrl='';
  let storyLoadAt=0;
  let storyViewerAuthor='';
  let storyViewerIndex=0;
  let storyViewerRows=[];
  let storyMediaToken=0;
  const storyReactions=['❤️','😂','😮','😢','👏','🔥'];

  async function loadStories(force=false) {
    if(!authUser?.id||(!force&&Date.now()-storyLoadAt<30000))return;
    storyLoadAt=Date.now();
    const {data,error}=await sb.from('stories')
      .select('id,author_id,media_type,media_mime_type,caption,audience_mode,created_at,expires_at')
      .gt('expires_at',new Date().toISOString()).is('deleted_at',null).is('media_deleted_at',null)
      .order('created_at',{ascending:true}).limit(300);
    if(error){if(error.code!=='42P01'&&error.code!=='PGRST205')console.warn('Could not load Stories:',error.message);return}
    storyRows=data||[];
    if(page==='chats')render();
  }

  function subscribeStories(){
    if(!sb||!authUser?.id)return;
    storyChannel?.unsubscribe();
    storyChannel=sb.channel(`stories:${authUser.id}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'stories'},()=>loadStories(true))
      .on('postgres_changes',{event:'*',schema:'public',table:'story_audience'},()=>loadStories(true))
      .subscribe();
  }

  function storyRailMarkup(){
    const own=storyRows.filter(row=>row.author_id===authUser?.id);
    const others=new Map();
    for(const row of storyRows.filter(item=>item.author_id!==authUser?.id)){
      if(!others.has(row.author_id))others.set(row.author_id,[]);
      others.get(row.author_id).push(row);
    }
    const chips=[...others.entries()].map(([author,rows])=>{
      const profile=person(author),latest=rows.at(-1);
      return `<button class="story-person" data-story-open="${escHtml(author)}" title="View ${escHtml(profile.display_name)}'s Instance"><span class="story-avatar-ring">${avatar(profile)}</span><b>${escHtml((profile.display_name||'Friend').split(' ')[0])}</b><i data-story-id="${escHtml(latest.id)}"></i></button>`;
    }).join('');
    const ownLatest=own.at(-1);
    return `<section class="story-rail" aria-label="Friends' Instances"><div class="story-rail-heading"><div><b>Instances</b></div><button class="story-create" data-story-create>＋ Add instance</button></div><div class="story-rail-items"><button class="story-person story-own" data-story-own ${ownLatest?`data-story-open="${escHtml(authUser.id)}"`:''}><span class="story-avatar-ring">${avatar(state.profile)}<i class="story-add-dot">+</i></span><b>Your instance</b></button>${chips||''}</div></section>`;
  }
  const notesShelfBase=window.notesShelfMarkup;
  if(typeof notesShelfBase==='function')window.notesShelfMarkup=function(...args){return storyRailMarkup()+notesShelfBase.apply(this,args)};

  async function storyMediaBlob(story){
    const {data:{session}}=await sb.auth.getSession();
    if(!session?.access_token)throw new Error('Sign in again to view this Instance');
    const response=await fetch(`${SUPABASE_URL}/functions/v1/expire-chat-attachments?story_id=${encodeURIComponent(story.id)}`,{
      headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${session.access_token}`}
    });
    if(!response.ok){let message='This Instance is unavailable';try{message=(await response.json()).error||message}catch{}throw new Error(message)}
    return URL.createObjectURL(await response.blob());
  }

  function closeStoryViewer(){
    storyMediaToken++;
    if(storyObjectUrl){URL.revokeObjectURL(storyObjectUrl);storyObjectUrl=''}
    document.querySelector('.story-viewer-overlay')?.remove();
    storyViewerRows=[];storyViewerAuthor='';
  }

  async function showStoryAt(index){
    const token=++storyMediaToken;
    if(storyObjectUrl){URL.revokeObjectURL(storyObjectUrl);storyObjectUrl=''}
    storyViewerIndex=index;
    const story=storyViewerRows[index];
    if(!story)return closeStoryViewer();
    const author=person(story.author_id);
    const overlay=document.querySelector('.story-viewer-overlay');
    if(!overlay)return;
    overlay.innerHTML=`<button class="story-viewer-close" data-story-close aria-label="Close Instance">×</button><div class="story-viewer-card"><div class="story-viewer-progress">${storyViewerRows.map((_,i)=>`<span class="${i<=index?'active':''}"></span>`).join('')}</div><header>${avatar(author)}<div><b>${escHtml(author.display_name||'Friend')}</b><small>${new Date(story.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})} · ${story.audience_mode==='selected'?'Custom audience':'Friends'}</small></div><button data-story-menu="${escHtml(story.author_id)}" title="Instance options">•••</button></header><div class="story-media" data-story-media><span class="story-loading">Loading Instance…</span></div>${story.caption?`<p class="story-caption">${escHtml(story.caption)}</p>`:''}<div class="story-viewer-footer">${story.author_id===authUser.id?`<span class="story-view-count" data-story-views="${escHtml(story.id)}">Loading views…</span><button class="danger" data-story-delete="${escHtml(story.id)}">Delete Instance</button>`:`<div class="story-reaction-actions">${storyReactions.map(emoji=>`<button data-story-react="${escHtml(story.id)}" data-emoji="${emoji}" aria-label="React ${emoji}">${emoji}</button>`).join('')}</div><form data-story-reply="${escHtml(story.id)}"><input name="body" maxlength="1000" required placeholder="Reply privately…"/><button>Send</button></form>`}</div><div class="story-viewer-navigation">${index>0?'<button data-story-previous>‹</button>':''}${index<storyViewerRows.length-1?'<button data-story-next>›</button>':''}</div></div>`;
    const media=overlay.querySelector('[data-story-media]');
    try{
      const objectUrl=await storyMediaBlob(story);
      if(token!==storyMediaToken||!media.isConnected){URL.revokeObjectURL(objectUrl);return}
      storyObjectUrl=objectUrl;
      media.innerHTML=story.media_type==='video'
        ?`<video src="${storyObjectUrl}" controls autoplay playsinline></video>`
        :`<img src="${storyObjectUrl}" alt="Instance from ${escHtml(author.display_name||'friend')}"/>`;
    }catch(error){if(media.isConnected)media.innerHTML=`<span class="story-loading">${escHtml(error.message||'Could not load Instance')}</span>`;return}
    if(story.author_id===authUser.id){
      const {count,error}=await sb.from('story_views').select('viewer_id',{count:'exact',head:true}).eq('story_id',story.id);
      const counter=overlay.querySelector(`[data-story-views="${CSS.escape(story.id)}"]`);
      if(counter)counter.textContent=error?'Views unavailable':`${count||0} view${count===1?'':'s'}`;
    }else{
      const {error}=await sb.from('story_views').upsert({story_id:story.id,viewer_id:authUser.id,viewed_at:new Date().toISOString()},{onConflict:'story_id,viewer_id'});
      if(error)console.warn('Could not record story view:',error.message);
    }
  }

  async function openStory(authorId){
    storyViewerAuthor=authorId;
    storyViewerRows=storyRows.filter(row=>row.author_id===authorId);
    const start=authorId===authUser.id?Math.max(0,storyViewerRows.length-1):0;
    if(!storyViewerRows.length)return;
    document.body.insertAdjacentHTML('beforeend','<div class="story-viewer-overlay" role="dialog" aria-modal="true" aria-label="Instance viewer"></div>');
    await showStoryAt(start);
  }

  function openStoryComposer(){
    const friends=(state.people||[]).filter(p=>p.friend);
    modal(`<button class="modal-close" data-close>×</button><h2>Add an Instance</h2><form id="storyCreateForm" class="share-form"><label>Photo or video</label><input name="media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" required/><label>Caption <small>(optional)</small></label><textarea name="caption" maxlength="500"></textarea><label>Who can see it?</label><select name="audience_mode"><option value="friends">All friends</option><option value="selected">Selected friends</option></select><div class="story-audience-options" hidden>${friends.slice(0,100).map(p=>`<label><input type="checkbox" name="viewer_ids" value="${escHtml(p.id)}"/> ${escHtml(p.display_name)}</label>`).join('')}</div><div class="story-upload-status" aria-live="polite"></div><button class="primary">Share Instance</button></form>`);
    const form=$('#storyCreateForm');
    form?.querySelector('[name="audience_mode"]')?.addEventListener('change',event=>{form.querySelector('.story-audience-options').hidden=event.target.value!=='selected'});
    form?.addEventListener('submit',async event=>{
      event.preventDefault();
      const button=form.querySelector('button.primary'),status=form.querySelector('.story-upload-status'),fields=new FormData(form);
      const file=fields.get('media');
      if(!(file instanceof File)||!file.size)return;
      const mediaType=file.type.startsWith('video/')?'video':file.type.startsWith('image/')?'image':'';
      if(!mediaType){toast('Choose a supported photo or video');return}
      if(file.size>(mediaType==='image'?20:50)*1024*1024){toast(mediaType==='image'?'Photos must be 20 MB or smaller before compression':'Videos must be 50 MB or smaller');return}
      const audienceMode=String(fields.get('audience_mode')||'friends');
      const viewerIds=fields.getAll('viewer_ids').map(String).slice(0,100);
      if(audienceMode==='selected'&&!viewerIds.length){toast('Choose at least one friend for a custom audience');return}
      button.disabled=true;button.textContent='Preparing…';
      let uploadId='';
      try{
        let uploadFile=file;
        if(mediaType==='image'){
          const compressed=await compressImageBeforeUpload(file,.78);
          uploadFile=compressed.file;
          if(uploadFile.size>10*1024*1024)throw new Error('Compressed photos must be 10 MB or smaller');
        }
        status.textContent=mediaType==='image'?'Uploading compressed photo…':'Uploading video…';
        const {data:signature,error:signError}=await sb.functions.invoke('expire-chat-attachments',{body:{action:'sign_story_upload',resource_type:mediaType}});
        if(signError||!signature?.signature)throw signError||new Error('Could not authorize Instance upload');
        const uploadForm=new FormData();
        uploadForm.append('file',uploadFile,uploadFile.name);uploadForm.append('api_key',signature.api_key);
        uploadForm.append('timestamp',String(signature.timestamp));uploadForm.append('public_id',signature.public_id);
        uploadForm.append('type',signature.type);uploadForm.append('signature',signature.signature);
        const uploaded=await uploadCloudinaryImage(signature.cloud_name,uploadForm,()=>{},mediaType);
        uploadId=uploaded.public_id;
        const {data:saved,error:saveError}=await sb.functions.invoke('expire-chat-attachments',{body:{
          action:'save_story',public_id:uploadId,media_type:mediaType,caption:String(fields.get('caption')||'').trim(),
          audience_mode:audienceMode,viewer_ids:viewerIds,
        }});
        if(saveError||!saved?.story)throw saveError||new Error('Could not publish Instance');
        document.querySelector('.modal-backdrop')?.remove();
        await loadStories(true);toast('Your Instance is live for 24 hours');
      }catch(error){
        console.error('Story upload failed:',error);
        if(uploadId)await sb.functions.invoke('expire-chat-attachments',{body:{action:'delete_orphan',public_id:uploadId,resource_type:mediaType}}).catch(()=>{});
        status.textContent=error.message||'Could not share this Instance';
        button.disabled=false;button.textContent='Try again';
      }
    });
  }

  document.addEventListener('click',async event=>{
    if(event.target.closest('[data-story-create]')){openStoryComposer();return}
    const own=event.target.closest('[data-story-own]');
    if(own&&!own.dataset.storyOpen){openStoryComposer();return}
    const open=event.target.closest('[data-story-open]');
    if(open){await loadStories(true);await openStory(open.dataset.storyOpen);return}
    if(event.target.closest('[data-story-close]')||event.target.classList?.contains('story-viewer-overlay')){closeStoryViewer();return}
    if(event.target.closest('[data-story-next]')){await showStoryAt(storyViewerIndex+1);return}
    if(event.target.closest('[data-story-previous]')){await showStoryAt(storyViewerIndex-1);return}
    const reaction=event.target.closest('[data-story-react]');
    if(reaction){const {error}=await sb.from('story_reactions').upsert({story_id:reaction.dataset.storyReact,viewer_id:authUser.id,emoji:reaction.dataset.emoji},{onConflict:'story_id,viewer_id'});if(error)toast(error.message||'Could not send reaction');else toast('Reaction sent');return}
    const reply=event.target.closest('[data-story-reply]');
    const remove=event.target.closest('[data-story-delete]');
    if(remove){if(!confirm('Delete this Instance now? Its media will be permanently removed.'))return;const {error}=await sb.functions.invoke('expire-chat-attachments',{body:{action:'delete_story',story_id:remove.dataset.storyDelete}});if(error){toast(error.message||'Could not delete Instance media');return}closeStoryViewer();await loadStories(true);toast('Instance permanently deleted');return}
    const menu=event.target.closest('[data-story-menu]');
    if(menu&&menu.dataset.storyMenu!==authUser.id){
      const author=menu.dataset.storyMenu;
      if(!confirm(`Mute ${person(author).display_name}'s Instances?`))return;
      const {error}=await sb.from('story_mutes').insert({owner_id:authUser.id,muted_author_id:author});
      if(error&&error.code!=='23505'){toast(error.message||'Could not mute Instances');return}
      closeStoryViewer();await loadStories(true);toast('Instances muted');
    }
  },true);

  document.addEventListener('submit',async event=>{
    const reply=event.target.closest('[data-story-reply]');
    if(!reply)return;
    event.preventDefault();
    const body=String(new FormData(reply).get('body')||'').trim();
    if(!body)return;
    const {error}=await sb.rpc('reply_to_story',{target_story:reply.dataset.storyReply,reply_body:body});
    if(error)toast(error.message||'Could not send Instance reply');else{reply.reset();toast('Private reply sent')}
  },true);

  const storyStyle=document.createElement('style');
  storyStyle.textContent=`.story-rail{padding:14px 0 12px;border-bottom:1px solid rgba(30,55,44,.09)}.story-rail-heading,.story-rail-items{display:flex;align-items:center;gap:12px}.story-rail-heading{justify-content:space-between;margin:0 12px 12px}.story-rail-heading>div{display:grid;gap:0}.story-rail-heading span,.story-person small{font-size:10px;color:#79837c}.story-create{border:0;border-radius:20px;padding:8px 12px;background:#e8f4e9;color:#245639;font-weight:700;cursor:pointer}.story-rail-items{overflow-x:auto;padding:0 12px 3px}.story-person{position:relative;display:grid;justify-items:center;gap:3px;min-width:61px;border:0;background:none;color:inherit;cursor:pointer}.story-person>b{max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}.story-person>i{display:none}.story-avatar-ring{position:relative;display:grid;place-items:center;width:52px;height:52px;padding:3px;border:2px solid #61a977;border-radius:50%}.story-avatar-ring .avatar{width:42px;height:42px;border-radius:50%;overflow:hidden}.story-avatar-ring .avatar-image{border-radius:50%;object-fit:cover}.story-own .story-avatar-ring{border-color:#d5ddd6}.story-add-dot{position:absolute;right:-2px;bottom:-2px;width:20px;height:20px;border:2px solid var(--surface,#fff);border-radius:50%;background:#4b9b6a;color:white;font-style:normal;text-align:center;line-height:16px}.story-rail-empty{font-size:11px;color:#79837c;padding:12px}.story-viewer-overlay{position:fixed;inset:0;z-index:2500;display:grid;place-items:center;background:rgba(12,18,15,.86);padding:18px}.story-viewer-close{position:absolute;right:24px;top:18px;border:0;background:none;color:white;font-size:30px;cursor:pointer}.story-viewer-card{position:relative;width:min(410px,100%);height:min(760px,92vh);display:flex;flex-direction:column;overflow:hidden;border-radius:24px;background:#131714;color:white;box-shadow:0 20px 70px #0008}.story-viewer-progress{display:flex;gap:4px;padding:12px 12px 4px}.story-viewer-progress span{height:3px;flex:1;background:#ffffff55;border-radius:5px}.story-viewer-progress span.active{background:#fff}.story-viewer-card header{display:flex;align-items:center;gap:10px;padding:10px 14px}.story-viewer-card header .avatar{width:38px;height:38px}.story-viewer-card header>div:not(.avatar){display:grid;flex:1;gap:3px}.story-viewer-card header small{font-size:10px;color:#c5ccc6}.story-viewer-card header button{border:0;background:none;color:white;cursor:pointer}.story-media{flex:1;min-height:0;display:grid;place-items:center;background:#080a09}.story-media img,.story-media video{width:100%;height:100%;object-fit:contain}.story-loading{color:#d5ddd6;padding:20px}.story-caption{padding:10px 16px;margin:0;font-size:13px}.story-viewer-footer{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:10px 12px}.story-reaction-actions{display:flex;gap:3px}.story-reaction-actions button{border:0;background:#ffffff1a;border-radius:50%;width:32px;height:32px;cursor:pointer}.story-viewer-footer form{display:flex;min-width:0;flex:1;gap:5px}.story-viewer-footer input{min-width:0;flex:1;border:1px solid #ffffff44;border-radius:18px;padding:8px 11px;background:#ffffff12;color:white}.story-viewer-footer form button{border:0;background:#4b9b6a;color:white;border-radius:15px;padding:0 12px}.story-view-count{font-size:12px}.story-viewer-navigation{position:absolute;inset:50% 8px auto;display:flex;justify-content:space-between;pointer-events:none}.story-viewer-navigation button{pointer-events:auto;border:0;border-radius:50%;width:34px;height:34px;background:#0006;color:white;font-size:25px;cursor:pointer}.story-viewer-footer .danger{border:0;border-radius:14px;padding:8px 10px}.message-request-card{max-width:680px}.message-request-profile{display:flex;align-items:center;gap:10px}.message-request-profile>div:last-child{display:grid;gap:3px}.message-request-profile small,.message-request-safety{font-size:11px;color:#79837c}.message-request-preview{padding:13px;border-radius:12px;background:rgba(75,155,106,.08);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}.message-request-actions{display:flex;flex-wrap:wrap;gap:7px}.message-request-empty{font-size:12px;color:#79837c}.message-request-pending{padding:10px 16px;background:#f4f7f1;color:#58665b;font-size:12px;text-align:center}@media(max-width:600px){.story-viewer-overlay{padding:0}.story-viewer-card{height:100dvh;width:100%;border-radius:0}.story-viewer-close{z-index:1}.message-request-actions>*{flex:1}}`;
  document.head.append(storyStyle);

  const groupObserver = new MutationObserver(() => {
    if (page !== 'groups' || !activeGroup) return;
    const manage = document.querySelector('.view [data-group-manage]');
    if (manage && !document.querySelector('.view [data-group-events]')) manage.insertAdjacentHTML('afterend','<button class="secondary group-events-button" data-group-events>Group events</button>');
  });
  groupObserver.observe(document.body,{childList:true,subtree:true});

  async function globalMessageSearch(query, append = false) {
    if (!authUser?.id) return;
    const safeQuery = query.trim().slice(0,100);
    if (safeQuery.length < 2 || (append && searchResultsLoading)) return;
    let panel = document.querySelector('[data-product-search]');
    if (!append) {
      document.querySelector('[data-product-search]')?.remove();
      panel = document.createElement('div'); panel.dataset.productSearch=''; panel.className='product-search-results';
      document.querySelector('.people-head')?.append(panel); if (!panel.isConnected) return;
      searchResultsCursor = null;
    } else if (!panel?.isConnected || !searchResultsCursor) return;
    const senderMap=new Map((state.people||[]).map(p=>[p.id,p]));
    for(const group of groups||[])for(const member of group.members||[])if(!senderMap.has(member.id))senderMap.set(member.id,member);
    const senderOptions = `<option value="">Anyone</option><option value="${escHtml(authUser.id)}" ${searchFilters.sender===authUser.id?'selected':''}>You</option>${[...senderMap.values()].map(p=>`<option value="${escHtml(p.id)}" ${searchFilters.sender===p.id?'selected':''}>${escHtml(p.display_name)}</option>`).join('')}`;
    if (!append) {
      panel.innerHTML=`<div class="product-search-filters"><select data-search-sender aria-label="Filter by sender">${senderOptions}</select><input type="date" data-search-from aria-label="From date" value="${escHtml(searchFilters.from)}"/><input type="date" data-search-to aria-label="To date" value="${escHtml(searchFilters.to)}"/><select data-search-kind aria-label="Message type"><option value="all" ${searchFilters.kind==='all'?'selected':''}>All messages</option><option value="media" ${searchFilters.kind==='media'?'selected':''}>Media &amp; files</option><option value="file" ${searchFilters.kind==='file'?'selected':''}>Files only</option><option value="link" ${searchFilters.kind==='link'?'selected':''}>Links</option></select></div><div data-search-results></div><div class="field-note" data-search-status>Searching…</div>`;
      const runFilters=()=>{searchFilters={sender:panel.querySelector('[data-search-sender]').value,from:panel.querySelector('[data-search-from]').value,to:panel.querySelector('[data-search-to]').value,kind:panel.querySelector('[data-search-kind]').value};globalMessageSearch(safeQuery)};
      panel.querySelectorAll('.product-search-filters select,.product-search-filters input').forEach(input=>input.addEventListener('change',runFilters));
    }
    const requestId=++searchResultsRequest;
    searchResultsLoading=true;
    const status=panel.querySelector('[data-search-status]');
    if(status)status.textContent=append?'Loading more…':'Searching…';
    const from=searchFilters.from?new Date(`${searchFilters.from}T00:00:00`).toISOString():null;
    const to=searchFilters.to?new Date(`${searchFilters.to}T23:59:59.999`).toISOString():null;
    const cursor=append?searchResultsCursor:null;
    let data,error;
    try {
      ({data,error}=await sb.rpc('search_all_messages',{p_query:safeQuery,p_sender:searchFilters.sender||null,p_from:from,p_to:to,p_kind:searchFilters.kind,p_limit:31,p_before_at:cursor?.created_at||null,p_before_type:cursor?.conversation_type||null,p_before_id:cursor?.id||null}));
    } catch (requestError) {
      if(requestId===searchResultsRequest)searchResultsLoading=false;
      if(requestId===searchResultsRequest&&panel.isConnected)panel.querySelector('[data-search-status]').textContent='Message search is temporarily unavailable.';
      return;
    }
    if(requestId===searchResultsRequest)searchResultsLoading=false;
    if (requestId!==searchResultsRequest||!panel.isConnected) return;
    if (error) { if(status)status.textContent='Message search is temporarily unavailable. Apply the P2 search migration and try again.'; return; }
    const pageRows=data||[],hasMore=pageRows.length>30,visibleRows=pageRows.slice(0,30);
    searchResultsCursor=visibleRows.at(-1)||cursor;
    const results=visibleRows.map(row=>{
      const peer=row.conversation_type==='dm'?(row.sender_id===authUser.id?row.conversation_id:row.sender_id):'';
      const group=(groups||[]).find(g=>g.id===row.conversation_id);
      const title=row.conversation_type==='group'?`${group?.name||'Group'} · ${person(row.sender_id)?.display_name||'Member'}`:person(peer)?.display_name||'Conversation';
      const preview=row.attachment_name?`Attachment · ${row.attachment_name}`:row.body||'Shared attachment';
      const subtitle=row.attachment_name?`${preview} · ${row.attachment_type||'file'}`:preview;
      return `<button data-product-search-result data-conversation-type="${escHtml(row.conversation_type)}" ${peer?`data-peer="${escHtml(peer)}"`:''} ${group?`data-group="${escHtml(row.conversation_id)}"`:''} data-message-id="${escHtml(row.id)}"><b>${escHtml(title)}</b><span>${escHtml(subtitle)}</span><time>${new Date(row.created_at).toLocaleString()}</time></button>`;
    });
    const resultsElement=panel.querySelector('[data-search-results]');
    if(!append)resultsElement.replaceChildren();
    if(results.length)resultsElement.insertAdjacentHTML('beforeend',results.join(''));
    panel.querySelector('[data-search-more]')?.remove();
    if(hasMore){const more=document.createElement('button');more.type='button';more.dataset.searchMore='';more.className='secondary product-search-more';more.textContent='Load more';more.onclick=()=>globalMessageSearch(safeQuery,true);panel.append(more)}
    if(status)status.textContent=resultsElement.childElementCount?(hasMore?'Showing 30 results · load more to continue':'End of results'):append?'No more matching messages.':'No matching messages.';
  }

  function savedMessagesPageMarkup() {
    const rows = savedMessagesRows.map(row => {
      const peer = row.conversation_type === 'dm'
        ? (row.sender_id === authUser.id ? row.conversation_id : row.sender_id)
        : '';
      const group = row.conversation_type === 'group' ? (groups || []).find(item => item.id === row.conversation_id) : null;
      const title = row.conversation_type === 'group'
        ? `${group?.name || 'Group'} · ${person(row.sender_id)?.display_name || 'Member'}`
        : person(peer)?.display_name || 'Conversation';
      const preview = row.attachment_name ? `Attachment · ${row.attachment_name}` : row.body || 'Shared attachment';
      return `<article class="saved-message-row"><button class="saved-message-open" data-product-search-result data-conversation-type="${escHtml(row.conversation_type)}" ${peer ? `data-peer="${escHtml(peer)}"` : ''} ${group ? `data-group="${escHtml(row.conversation_id)}"` : ''} data-message-id="${escHtml(row.id)}"><b>${escHtml(title)}</b><span>${escHtml(preview)}</span><time>Saved ${escHtml(new Date(row.saved_at).toLocaleString())}</time></button><button type="button" class="saved-message-remove" data-remove-saved="${escHtml(row.id)}" data-remove-saved-type="${escHtml(row.conversation_type)}" aria-label="Remove saved message">Remove</button></article>`;
    }).join('');
    return `<section class="saved-messages-page"><header><div><div class="eyebrow">PERSONAL</div><h1>Saved messages</h1></div><button type="button" class="secondary" data-saved-refresh>Refresh</button></header><div class="saved-message-list">${rows || (savedMessagesLoading ? '<div class="field-note">Loading…</div>' : savedMessagesError ? `<div class="field-note">${escHtml(savedMessagesError)}</div>` : '<div class="empty">No saved messages yet.</div>')}</div>${savedMessagesError && rows ? `<div class="field-note">${escHtml(savedMessagesError)}</div>` : ''}${savedMessagesLoading && rows ? '<div class="field-note">Loading…</div>' : ''}${savedMessagesHasMore ? '<button type="button" class="secondary saved-message-more" data-saved-more>Load more</button>' : ''}</section>`;
  }

  async function loadSavedMessages(append = false) {
    if (!authUser?.id || savedMessagesLoading) return;
    if (!append) {
      savedMessagesRows = [];
      savedMessagesCursor = null;
      savedMessagesHasMore = false;
    } else if (!savedMessagesCursor) return;
    const requestId = ++savedMessagesRequest;
    savedMessagesLoading = true;
    savedMessagesError = '';
    if (page === 'saved') render();
    const cursor = append ? savedMessagesCursor : null;
    try {
      const { data, error } = await sb.rpc('list_saved_messages', {
        p_limit: 31,
        p_before_at: cursor?.saved_at || null,
        p_before_type: cursor?.conversation_type || null,
        p_before_id: cursor?.id || null,
      });
      if (requestId !== savedMessagesRequest) return;
      if (error) throw error;
      const rows = data || [];
      const visibleRows = rows.slice(0, 30);
      savedMessagesRows = append ? [...savedMessagesRows, ...visibleRows] : visibleRows;
      savedMessagesCursor = visibleRows.at(-1) || cursor;
      savedMessagesHasMore = rows.length > 30;
    } catch (error) {
      if (requestId === savedMessagesRequest) savedMessagesError = error.message || 'Could not load saved messages.';
    } finally {
      if (requestId === savedMessagesRequest) {
        savedMessagesLoading = false;
        if (page === 'saved') render();
      }
    }
  }

  async function saveChatMessage(messageId, conversationType) {
    try {
      const { data, error } = await sb.rpc('save_chat_message', {
        p_message_id: messageId,
        p_conversation_type: conversationType,
      });
      if (error) { toast(error.message || 'Could not save this message.'); return; }
      if (data) savedMessageKeys.add(`${conversationType}:${messageId}`);
      document.querySelectorAll('[data-save-message]').forEach(button => {
        if (button.dataset.saveMessage !== messageId || button.dataset.saveType !== conversationType) return;
        button.textContent = data ? (conversationType === 'dm' ? '★' : '★ Saved privately') : (conversationType === 'dm' ? '★' : 'Already saved');
        button.title = data ? 'Saved privately' : 'Already saved';
        button.disabled = true;
      });
      toast(data ? 'Saved privately.' : 'This message is already saved.');
    } catch (error) {
      toast(error.message || 'Could not save this message.');
    }
  }

  async function syncSavedMessageButtons() {
    if (!authUser?.id || !sb) return;
    const type = page === 'groups' && activeGroup ? 'group' : page === 'chats' && state.active ? 'dm' : '';
    const messages = type === 'group'
      ? (groupMessages || []).filter(message => !message._hidden && !message.deleted_at)
      : type === 'dm'
        ? (state.chats.find(chat => chat.id === state.active)?.messages || []).filter(message => !message[9] && (!(state.messageSearch || '') || (message[1] || '').toLowerCase().includes(state.messageSearch.toLowerCase())))
        : [];
    const ids = messages.map(message => type === 'group' ? message.id : message[3]).filter(Boolean);
    if (!type || !ids.length) return;
    if (type === 'dm') {
      const visible = (state.chats.find(chat => chat.id === state.active)?.messages || []).filter(message => !message[9] && (!(state.messageSearch || '') || (message[1] || '').toLowerCase().includes(state.messageSearch.toLowerCase())));
      document.querySelectorAll('.message-tools').forEach((tools,index) => {
        const id = visible[index]?.[3];
        if (!id) return;
        if (!tools.querySelector('[data-save-message]')) tools.insertAdjacentHTML('beforeend',`<button data-save-message="${escHtml(id)}" data-save-type="dm" title="Save privately">☆</button>`);
        const button = tools.querySelector('[data-save-message]'), saved = savedMessageKeys.has(`dm:${id}`);
        button.textContent = saved ? '★' : '☆'; button.title = saved ? 'Saved privately' : 'Save privately'; button.disabled = saved;
      });
    }
    const signature = `${type}:${ids.join(',')}`;
    if (signature === savedFlagsSignature) return;
    const requestId = ++savedFlagsRequest;
    savedFlagsSignature = signature;
    const { data, error } = await sb.from('saved_messages').select('message_id').eq('owner_id',authUser.id).eq('conversation_type',type).in('message_id',ids);
    if (error) {
      if (requestId === savedFlagsRequest) savedFlagsSignature = '';
      console.warn('Could not load saved-message marks:', error.message);
      return;
    }
    if (requestId !== savedFlagsRequest) return;
    for (const id of ids) savedMessageKeys.delete(`${type}:${id}`);
    for (const row of data || []) savedMessageKeys.add(`${type}:${row.message_id}`);
    if (type === 'dm') {
      const visible = (state.chats.find(chat => chat.id === state.active)?.messages || []).filter(message => !message[9] && (!(state.messageSearch || '') || (message[1] || '').toLowerCase().includes(state.messageSearch.toLowerCase())));
      document.querySelectorAll('.message-tools').forEach((tools,index) => {
        const message = visible[index], id = message?.[3];
        if (!id) return;
        if (!tools.querySelector('[data-save-message]')) tools.insertAdjacentHTML('beforeend',`<button data-save-message="${escHtml(id)}" data-save-type="dm" title="Save privately">☆</button>`);
        const button = tools.querySelector('[data-save-message]');
        const saved = savedMessageKeys.has(`dm:${id}`);
        button.textContent = saved ? '★' : '☆'; button.title = saved ? 'Saved privately' : 'Save privately'; button.disabled = saved;
      });
    } else {
      document.querySelectorAll('[data-group-message-menu]').forEach(menu => {
        const id = menu.dataset.groupMessageMenu;
        const message = (groupMessages || []).find(item => item.id === id);
        if (!id || !message || message.deleted_at) return;
        if (!menu.querySelector('[data-save-message]')) menu.insertAdjacentHTML('afterbegin',`<button type="button" data-save-message="${escHtml(id)}" data-save-type="group"><span>☆ Save privately</span></button>`);
        const button = menu.querySelector('[data-save-message]'), saved = savedMessageKeys.has(`group:${id}`);
        button.innerHTML = saved ? '<span>★ Saved privately</span>' : '<span>☆ Save privately</span>'; button.disabled = saved;
      });
    }
  }

  const applyDurableUiBeforeSavedMessages = window.applyDurableUi;
  if (typeof applyDurableUiBeforeSavedMessages === 'function') window.applyDurableUi = function (...args) {
    const result = applyDurableUiBeforeSavedMessages.apply(this,args);
    if (page === 'groups' && activeGroup) {
      document.querySelectorAll('[data-group-message-menu]').forEach(menu => {
        const id = menu.dataset.groupMessageMenu, message = (groupMessages || []).find(item => item.id === id);
        if (id && message && !message.deleted_at && !menu.querySelector('[data-save-message]')) {
          menu.insertAdjacentHTML('afterbegin',`<button type="button" data-save-message="${escHtml(id)}" data-save-type="group"><span>☆ Save privately</span></button>`);
        }
      });
    }
    syncSavedMessageButtons();
    return result;
  };

  const savedMessagesStyle = document.createElement('style');
  savedMessagesStyle.textContent = `.saved-messages-page{width:min(820px,100%);margin:0 auto}.saved-messages-page>header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}.saved-message-list{display:grid;gap:10px}.saved-message-row{display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid rgba(30,55,44,.1);border-radius:16px;background:var(--surface,#fff)}.saved-message-open{display:grid;flex:1;min-width:0;gap:5px;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer}.saved-message-open span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#526157}.saved-message-open time{font-size:11px;color:#79837c}.saved-message-remove{border:0;border-radius:12px;padding:8px 10px;background:#f7eeee;color:#9a4036;cursor:pointer}.saved-message-more{display:block;margin:16px auto}.product-search-more{display:block;width:100%;margin-top:8px}.message-tools [data-save-message]{min-width:32px}`;
  document.head.append(savedMessagesStyle);

  if(typeof openGroup==='function'){
    const openGroupBase=openGroup;
    openGroup=async function(id,...args){
      const targetId=pendingSearchGroupMessageId;
      const result=await openGroupBase.apply(this,[id,...args]);
      if(!targetId||activeGroup!==id)return result;
      pendingSearchGroupMessageId='';
      if(!groupMessages.some(message=>message.id===targetId)){
        const {data:target,error}=await sb.from('group_messages').select('*').eq('group_id',id).eq('id',targetId).maybeSingle();
        if(error){toast('Could not open the matching group message.');return result}
        if(target){
          const {data:sender}=await sb.from('profiles').select('display_name').eq('id',target.sender_id).maybeSingle();
          groupMessages=[...groupMessages,{...target,sender_name:sender?.display_name||'Friend'}].sort((a,b)=>a.created_at.localeCompare(b.created_at));
          await loadGroupParityData(id);
          await loadGroupAttachmentUrls();
          render();
        }
      }
      requestAnimationFrame(()=>{
        const target=document.querySelector(`[data-group-message="${CSS.escape(targetId)}"]`);
        target?.scrollIntoView({behavior:'smooth',block:'center'});
        target?.classList.add('group-message-highlight');
        setTimeout(()=>target?.classList.remove('group-message-highlight'),2500);
      });
      return result;
    };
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
    if (authUser?.id && page==='requests' && Date.now()-messageRequestsLoadedAt>10000) loadMessageRequests();
    if (authUser?.id && page==='profile') {
      loadPrivacy();
      loadDevices(); loadGameRecord();
    }
    return result;
  };
  const originalInitAfterProfile = window.initAfterProfile;
  if (typeof originalInitAfterProfile === 'function') window.initAfterProfile = async function (...args) { const value=await originalInitAfterProfile.apply(this,args); await registerDevice(); await loadMessageRequests(); subscribeMessageRequests(); await loadStories(true); subscribeStories(); return value; };
  sb?.auth?.onAuthStateChange?.((event,session)=>{
    if(event==='SIGNED_OUT'){
      messageRequestsChannel?.unsubscribe();messageRequestsChannel=null;storyChannel?.unsubscribe();storyChannel=null;
      messageRequests=[];messageRequestsLoadedAt=0;storyRows=[];storyLoadAt=0;pendingSearchMessageId='';pendingSearchGroupMessageId='';closeStoryViewer();
      savedMessageKeys.clear();savedFlagsSignature='';savedMessagesRows=[];savedMessagesCursor=null;savedMessagesHasMore=false;savedMessagesError='';
    }
    if(session?.user)setTimeout(registerDevice,0);
  });
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible' && authUser?.id) registerDevice(); });
  const style=document.createElement('style'); style.textContent=`.product-privacy-editor,.product-security-editor,.product-game-records{margin-top:22px}.product-setting-row,.product-chat-receipt-setting,.product-device-row,.product-leader-row{display:flex;align-items:center;gap:14px;padding:13px 0;border-bottom:1px solid rgba(30,55,44,.09)}.product-setting-row span,.product-chat-receipt-setting span,.product-device-row>div{display:grid;gap:4px;flex:1}.product-setting-row small,.product-chat-receipt-setting small,.product-device-row small,.product-stat-grid small,.product-leader-row small{color:#79837c;font-size:12px}.product-setting-row input[type=checkbox],.product-chat-receipt-setting input{width:20px;height:20px;accent-color:#4b9b6a}.product-setting-row select,.product-privacy-editor select{padding:11px 14px;border:1px solid #d9ded8;border-radius:12px;background:var(--surface,#fff);color:inherit}.product-device-icon{font-size:22px}.product-game-stats h3{font-size:14px;margin:18px 0 6px}.product-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.product-stat-grid>div{display:grid;padding:15px;border-radius:14px;background:rgba(75,155,106,.09)}.product-stat-grid b{font-size:22px}.product-achievements{display:flex;gap:8px;flex-wrap:wrap}.product-achievements span{padding:7px 10px;border-radius:99px;background:rgba(75,155,106,.1);font-size:12px}.product-leader-row>span{color:#4b9b6a;width:22px}.product-search-results{position:absolute;z-index:40;top:calc(100% - 3px);left:0;right:0;max-height:55vh;overflow:auto;background:var(--surface,#fff);border:1px solid rgba(30,55,44,.12);border-radius:14px;box-shadow:0 16px 40px #18291c24;padding:8px}.people-head{position:relative}.product-search-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:5px 5px 10px}.product-search-filters select,.product-search-filters input{min-width:0;padding:8px;border:1px solid rgba(30,55,44,.14);border-radius:9px;background:var(--surface,#fff);color:inherit}.product-search-results button{display:grid;width:100%;grid-template-columns:1fr auto;gap:4px 10px;padding:12px;border:0;border-radius:10px;background:transparent;text-align:left;color:inherit;cursor:pointer}.product-search-results button:hover{background:rgba(75,155,106,.09)}.product-search-results button span{grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.product-search-results button time{font-size:11px;color:#79837c}.product-search-highlight .bubble{animation:productSearchFlash 2.5s ease-out}@keyframes productSearchFlash{0%,35%{box-shadow:0 0 0 5px rgba(83,169,117,.52)}100%{box-shadow:none}}`; document.head.append(style);
})();
