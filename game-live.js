/* Account, social and multiplayer game Realtime wiring. */
let appLiveChannel=null,appLiveRefreshTimer=null,appLiveRefreshBusy=false;
let liveGameRow=null,liveGameChannel=null,liveGameDraft='';
function isServerValidatedLiveGame(type){return type==='ludo'||type==='uno'}

function liveRender(){if(authUser)render();if(typeof updateNotificationBadges==='function')updateNotificationBadges()}
function liveSocialKey(){return JSON.stringify({profile:[state.profile?.username,state.profile?.display_name,state.profile?.bio,state.profile?.status],people:state.people.map(p=>[p.id,p.username,p.display_name,p.bio,p.status,p.friend,p.friend_since]),requests:state.requests,vibes:state.vibeRequests,matched:state.matched})}
function mergeLiveProfile(row){
 if(!row?.id)return;
 if(row.id===authUser?.id)state.profile={...state.profile,...row,email:authUser.email};
 const existing=state.people.find(p=>p.id===row.id);
 if(existing)Object.assign(existing,row,{emoji:initials(row.display_name||existing.display_name)});
 else if(row.id!==authUser?.id)state.people.push({...row,friend:false,emoji:initials(row.display_name)});
 liveRender();
}
async function refreshLiveFriends(renderIfChanged=true){
 if(!authUser||!sb)return;
 const before=liveSocialKey();
 const {data,error}=await sb.from('friendships').select('user_a,user_b,created_at').eq('status','accepted').or(`user_a.eq.${authUser.id},user_b.eq.${authUser.id}`);
 if(error)return;
 const friends=new Map((data||[]).map(row=>[row.user_a===authUser.id?row.user_b:row.user_a,row.created_at]));
 for(const p of state.people){p.friend=friends.has(p.id);p.friend_since=friends.get(p.id)||null}
 if(typeof refreshSocialRequests==='function')await refreshSocialRequests();
 if(renderIfChanged&&before!==liveSocialKey())liveRender();
}
let socialRefreshTimer=null;
function scheduleLiveSocialRefresh(){clearTimeout(socialRefreshTimer);socialRefreshTimer=setTimeout(async()=>{if(!authUser)return;const before=liveSocialKey();if(typeof refreshSocialRequests==='function')await refreshSocialRequests();if((page==='requests'||page==='discover')&&before!==liveSocialKey())liveRender()},180)}
function liveGroupRefresh(){if(!authUser||typeof loadGroupRooms!=='function')return;loadGroupRooms().then(()=>{if(page==='groups')render()})}
function appTableEvent(table,payload){
 if(table==='profiles'){mergeLiveProfile(payload.new);return}
 if(table==='friend_requests'||table==='vibe_requests'){scheduleLiveSocialRefresh();return}
 if(table==='friendships'){refreshLiveFriends();return}
 if(table==='chat_preferences'){const r=payload.new;if(r?.owner_id===authUser?.id){state.chatPrefs[r.partner_id]={pinned:r.pinned,muted:r.muted,archived:r.archived,nickname:r.nickname,theme:r.theme,quiet_start:r.quiet_start,quiet_end:r.quiet_end};liveRender()}return}
 if(table==='chat_themes'){const r=payload.eventType==='DELETE'?payload.old:payload.new;if(!r||!authUser)return;const partner=r.user_a===authUser.id?r.user_b:r.user_b===authUser.id?r.user_a:null;if(!partner)return;if(payload.eventType==='DELETE')delete state.chatThemes[partner];else state.chatThemes[partner]=r.theme;if(page==='chats'&&state.active===partner)liveRender();else save();return}
 if(table==='pinned_messages'){pinMarksKey='';if(state.active)loadPinnedMessageMarks(true);return}
 if(['group_rooms','group_members','group_invites'].includes(table)){liveGroupRefresh();return}
 if(['group_polls','group_poll_votes','group_poll_events'].includes(table)){if(document.querySelector('.modal .group-poll-list'))openGroupPolls();return}
 if(['shared_items','shared_votes','shared_item_events'].includes(table)){if(document.querySelector('.modal .shared-items'))openSharedTools();return}
 if(table==='pair_journal_entries'&&document.querySelector('.modal .journal-timeline'))openPairJournal();
}
function subscribeAppRealtime(){
 if(!sb||!authUser)return;appLiveChannel?.unsubscribe();appLiveChannel=sb.channel(`vibesync-app:${authUser.id}`);
 for(const table of ['profiles','friend_requests','friendships','vibe_requests','group_rooms','group_members','group_invites','group_polls','group_poll_votes','group_poll_events','shared_items','shared_votes','shared_item_events','pair_journal_entries','chat_preferences','chat_themes','pinned_messages'])appLiveChannel=appLiveChannel.on('postgres_changes',{event:'*',schema:'public',table},payload=>appTableEvent(table,payload));
 appLiveChannel=appLiveChannel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'messages',filter:`sender_id=eq.${authUser.id}`},payload=>receiveOwnMessageUpdate(payload.new));appLiveChannel.subscribe();subscribeLiveGames();
}
function receiveOwnMessageUpdate(row){
 if(!row||!authUser)return;const chat=state.chats.find(c=>c.id===row.receiver_id),message=chat?.messages.find(m=>m[3]===row.id),raw=chat?.dbMessages?.find(m=>m[3]===row.id);if(!message&&!raw)return;
 if(message){message[1]=row.body;message[4]=!!row.read_at;message[8]=!!row.edited_at;message[9]=!!row.deleted_at}if(raw){raw[1]=row.body;raw[4]=!!row.read_at}
 if(message&&chat.messages.at(-1)===message)chat.last=row.body;if(page==='chats')render();else save();
}
async function refreshLiveSnapshot(){
 if(!authUser||!sb||document.hidden||appLiveRefreshBusy)return;appLiveRefreshBusy=true;
 try{
  const before=liveSocialKey();
  const {data:profiles}=await sb.from('profiles').select('*');
  for(const row of profiles||[]){if(row.id===authUser.id)state.profile={...state.profile,...row,email:authUser.email};else{const p=state.people.find(x=>x.id===row.id);if(p)Object.assign(p,row,{emoji:initials(row.display_name)});else state.people.push({...row,friend:false,emoji:initials(row.display_name)})}}
  await refreshLiveFriends(false);
  if(activeGroup&&page==='groups')await openGroupLiveSync();
  if(liveGameRow?.id&&liveGameRow.status!=='finished')await fetchLiveGame(liveGameRow.id,false);
  if(!liveGameRow||liveGameRow.status==='finished'){const {data:pending}=await sb.from('game_sessions').select('*').eq('player_b',authUser.id).eq('status','waiting').order('created_at',{ascending:false}).limit(1);if(pending?.length){liveGameRow=pending[0];toast(`${person(liveGameRow.player_a).display_name} invited you to a game`);renderLiveGame()}}
  if(before!==liveSocialKey())liveRender();
 }catch(error){console.warn('Vibesync live refresh failed',error)}finally{appLiveRefreshBusy=false}
}
async function openGroupLiveSync(){
 if(!activeGroup||page!=='groups'||!sb)return;const {data}=await sb.from('group_messages').select('*').eq('group_id',activeGroup).order('created_at');if(!data)return;
 const ids=[...new Set(data.map(m=>m.sender_id))],{data:ps}=ids.length?await sb.from('profiles').select('id,display_name').in('id',ids):{data:[]},names=Object.fromEntries((ps||[]).map(p=>[p.id,p.display_name])),next=data.map(m=>({...m,sender_name:names[m.sender_id]||'Friend'}));if(JSON.stringify(next)!==JSON.stringify(groupMessages)){groupMessages=next;render()}
}
const subscribeBeforeAppLive=subscribeRealtime;subscribeRealtime=function(){subscribeBeforeAppLive();subscribeAppRealtime()};
const initBeforeAppLive=initAfterProfile;initAfterProfile=async function(){await initBeforeAppLive();clearInterval(appLiveRefreshTimer);appLiveRefreshTimer=setInterval(refreshLiveSnapshot,20000)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLiveSnapshot()});
if(sb)sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){clearInterval(appLiveRefreshTimer);appLiveChannel?.unsubscribe();liveGameChannel?.unsubscribe();liveGameRow=null}});

function gameBuddyList(kind='arcade'){return state.people.filter(p=>kind==='ludo'||kind==='math'?state.matched.some(m=>m.id===p.id):p.friend||state.matched.some(m=>m.id===p.id))}
openGamesModal=function(){const buddies=gameBuddyList('ludo');if(!buddies.length){modal('<button class="modal-close" data-close>×</button><h2>Play with a friend</h2><p>Add a Match Vibe partner first. Live Ludo is currently available; other live games are paused until their moves are validated by the server.</p>');return}modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">PLAY TOGETHER</div><h2>Invite your Match Vibe partner</h2><p>Ludo turns are validated by the server. Other shared live games are temporarily paused while server validation is added.</p><div class="live-game-invite-list">${buddies.map(p=>`<article class="live-game-invite">${avatar(p)}<div><b>${esc(p.display_name)}</b><small>@${esc(p.username)}</small></div><button class="primary" data-live-game-start="ludo" data-id="${p.id}">Ludo</button></article>`).join('')}</div>`)};
function makeMathQuestion(){const op=['+','−','×','÷'][Math.floor(Math.random()*4)],a=1+Math.floor(Math.random()*18),b=1+Math.floor(Math.random()*12);if(op==='+')return {a,b,op,answer:a+b};if(op==='−')return {a:a+b,b,op,answer:a};if(op==='×')return {a,b,op,answer:a*b};return {a:a*b,b,op,answer:a}}
async function startLiveGame(kind,partnerId){
 if(!isServerValidatedLiveGame(kind)){toast('This live game is paused until its moves are validated by the server.');return}
 if(!authUser||!sb){toast('Sign in to play live games');return}if(!gameBuddyList(kind).some(p=>p.id===partnerId)){toast(kind==='ludo'||kind==='math'?'Ludo and Math are only available with your active Match Vibe partner':'Choose a friend to play this game');return}
 const {data:existing,error:findError}=await sb.from('game_sessions').select('*').or(`and(player_a.eq.${authUser.id},player_b.eq.${partnerId}),and(player_a.eq.${partnerId},player_b.eq.${authUser.id})`).eq('game_type',kind).in('status',['waiting','active']).order('created_at',{ascending:false}).limit(1);
 if(findError){toast(findError.message);return}if(existing?.length){const reusable=existing.find(row=>!row.state?.room_leave&&(row.state?.players||[row.player_a,row.player_b]).includes(authUser.id)&&(row.state?.players||[row.player_a,row.player_b]).includes(partnerId));if(reusable){liveGameRow=reusable;watchLiveGame(liveGameRow.id);renderLiveGame();return}}
 const initial=makeInitialGameState(kind,authUser.id,partnerId);
 const {data,error}=await sb.from('game_sessions').insert({player_a:authUser.id,player_b:partnerId,game_type:kind,state:initial,status:'waiting'}).select('*').single();if(error){toast(error.message);return}liveGameRow=data;
 const {error:participantError}=await sb.from('game_participants').insert([{game_id:data.id,user_id:authUser.id,invited_by:authUser.id,status:'joined'},{game_id:data.id,user_id:partnerId,invited_by:authUser.id,status:'invited'}]);if(participantError){toast(participantError.message);return}notifyAndroidPush('game_invite',data.id);
 watchLiveGame(data.id);renderLiveGame();
}
function subscribeLiveGames(){
 if(!sb||!authUser)return;liveGameChannel?.unsubscribe();liveGameChannel=sb.channel(`vibesync-games:${authUser.id}`).on('postgres_changes',{event:'*',schema:'public',table:'game_participants',filter:`user_id=eq.${authUser.id}`},async payload=>{const entry=payload.new;if(!entry||entry.status!=='invited')return;await fetchLiveGame(entry.game_id,true);toast('You have a game invitation')}).on('postgres_changes',{event:'*',schema:'public',table:'game_sessions'},payload=>{
  const row=payload.new||payload.old;if(!row)return;
  if(payload.eventType==='DELETE'&&liveGameRow?.id===row.id){liveGameRow=null;document.querySelector('.modal-backdrop')?.remove();toast('Game room closed');return}
  const visiblePlayers=[...(row.state?.players||[]),...(row.state?.invited_players||[])];if(![row.player_a,row.player_b].includes(authUser.id)&&!visiblePlayers.includes(authUser.id)&&row.state?.room_leave?.user_id!==authUser.id)return;
  if(payload.eventType==='INSERT'&&row.player_b===authUser.id&&row.status==='waiting'&&row.id!==liveGameRow?.id){liveGameRow=row;toast(`${person(row.player_a).display_name} invited you to a game`);renderLiveGame();return}
  if(row.id===liveGameRow?.id){liveGameRow=row;renderLiveGame()}
 }).subscribe();loadPendingLiveGameInvite();
}
async function loadPendingLiveGameInvite(){if(!sb||!authUser||liveGameRow)return;const {data:joined,error:joinedError}=await sb.from('game_participants').select('game_id').eq('user_id',authUser.id).eq('status','joined').order('created_at',{ascending:false}).limit(10);if(joinedError)console.warn('Could not restore active game rooms',joinedError.message);for(const member of joined||[]){const {data,error:gameError}=await sb.from('game_sessions').select('*').eq('id',member.game_id).in('status',['waiting','active']).maybeSingle();if(gameError){console.warn('Could not restore active game room',gameError.message);continue}if(data){liveGameRow=data;renderLiveGame();return}}const {data:invites,error}=await sb.from('game_participants').select('game_id').eq('user_id',authUser.id).eq('status','invited').limit(5);if(error){console.warn('Could not load pending game invitations',error.message);return}for(const invite of invites||[]){const {data,error:inviteError}=await sb.from('game_sessions').select('*').eq('id',invite.game_id).maybeSingle();if(inviteError){console.warn('Could not open invited game',inviteError.message);continue}if(data&&data.status!=='finished'){liveGameRow=data;renderLiveGame();toast('You have a game invitation');return}}}
function watchLiveGame(id){if(id&&sb)fetchLiveGame(id,false)}
async function fetchLiveGame(id,show=true){if(!sb||!id)return;const {data,error}=await sb.from('game_sessions').select('*').eq('id',id).maybeSingle();if(error||!data)return;liveGameRow=data;if(show||document.querySelector('.modal .live-game-body'))renderLiveGame()}
function renderLiveGame(){
 const row=liveGameRow;if(!row)return;const partner=row.player_a===authUser.id?row.player_b:row.player_a,me=authUser.id,s=row.state||{},waiting=row.status==='waiting',finished=row.status==='finished';let content='';
 if(row.game_type==='ludo'){
  const players=s.players||[row.player_a,row.player_b],spots=Array.from({length:40},(_,i)=>{const tokens=players.filter(id=>Number(s.positions?.[id]||0)===i+1).map(id=>id===me?'You':person(id).display_name);return `<span class="live-ludo-cell ${tokens.length?'occupied':''}">${i+1}${tokens.length?`<i>${tokens.map(esc).join(' + ')}</i>`:''}</span>`}).join('');const canRoll=!waiting&&!finished&&s.turn_uid===me&&!s.winner_uid;
  content=`<div class="live-game-body"><p>${waiting?(row.player_b===me?`${esc(person(row.player_a).display_name)} invited you. Join to start.`:`Waiting for ${esc(person(row.player_b).display_name)} to join…`):finished?`${esc(person(s.winner_uid).display_name)} wins!`:s.turn_uid===me?'Your turn. Roll the dice.':`Waiting for ${esc(person(s.turn_uid).display_name)} to roll…`}</p><div class="live-ludo-track">${spots}</div><div class="live-game-status">${s.last_roll?`Last roll: ${s.last_roll}`:'Roll a six to leave home. First to 40 spaces wins.'}</div>${waiting&&row.player_b===me?'<button class="primary" data-live-game-join>Join game</button>':''}${canRoll?'<button class="primary" data-live-game-roll>Roll dice</button>':''}${finished?'<button class="primary" data-live-game-rematch>Play again</button>':''}</div>`;
 }else{
  const q=s.question||{},winner=s.winner_uid;content=`<div class="live-game-body"><p>${waiting?(row.player_b===me?`${esc(person(row.player_a).display_name)} invited you. Join to start.`:`Waiting for ${esc(person(row.player_b).display_name)} to join…`):winner?`${esc(person(winner).display_name)} got it first!`:'Solve it first to win this round.'}</p><div class="live-math-question">${q.a??'?'} ${esc(q.op||'')} ${q.b??'?'} = ?</div>${waiting&&row.player_b===me?'<button class="primary" data-live-game-join>Join game</button>':''}${!waiting&&!winner&&!finished?`<form class="live-math-answer" data-live-math-form><input type="number" inputmode="numeric" value="${esc(liveGameDraft)}" data-live-math-answer placeholder="Your answer" autocomplete="off" required/><button class="primary">Answer</button></form>`:''}${winner||finished?`<p class="live-game-status">Score · You ${s.scores?.[me]||0} : ${s.scores?.[partner]||0} ${esc(person(partner).display_name)}</p><button class="primary" data-live-game-next>Next round</button>`:''}</div>`;
 }
 const full=`<button class="modal-close" data-close>×</button><div class="eyebrow">LIVE · MULTIPLAYER</div><h2>${row.game_type==='ludo'?'Ludo race':'First-answer math'}</h2>${content}`,host=document.querySelector('.modal-backdrop .modal');
 if(host?.querySelector('.live-game-body')){const focused=document.activeElement?.matches('[data-live-math-answer]'),value=focused?document.activeElement.value:liveGameDraft;host.innerHTML=full;if(focused){const input=host.querySelector('[data-live-math-answer]');if(input){input.value=value;input.focus()}}}else modal(full);
}
async function writeLiveGameState(next,status=liveGameRow?.status){const row=liveGameRow;if(!row||!authUser)return false;toast('Game state changes must use server-validated game actions.');return false}
async function joinLiveGame(){const row=liveGameRow;if(!row||!isServerValidatedLiveGame(row.game_type)){toast('This live game is paused until its moves are validated by the server.');return}if(row.player_b!==authUser.id||row.status!=='waiting')return;await writeLiveGameState({...row.state,turn_uid:row.player_a},'active')}
async function rollLiveLudo(){const row=liveGameRow,s={...(row?.state||{})};if(!row||row.game_type!=='ludo'||row.status!=='active'||s.turn_uid!==authUser.id||s.winner_uid)return;const players=s.players||[row.player_a,row.player_b],roll=1+Math.floor(Math.random()*6),position=Number(s.positions?.[authUser.id]||0),next=position===0?(roll===6?1:0):Math.min(40,position+roll);s.positions={...s.positions,[authUser.id]:next};s.last_roll=roll;if(next>=40){s.winner_uid=authUser.id;await writeLiveGameState(s,'finished');return}s.turn_uid=players[(players.indexOf(authUser.id)+1)%players.length];await writeLiveGameState(s,'active')}
async function answerLiveMath(event){event.preventDefault();const form=event.target;if(!(form instanceof HTMLFormElement))return;const row=liveGameRow,s={...(row?.state||{})},q=s.question;if(!row||row.game_type!=='math'||row.status!=='active'||s.winner_uid)return;if(Number(new FormData(form).get('answer'))!==Number(q.answer)){toast('Not quite—try again.');return}s.winner_uid=authUser.id;s.scores={...(s.scores||{}),[authUser.id]:(s.scores?.[authUser.id]||0)+1};liveGameDraft='';await writeLiveGameState(s,'active')}
async function nextLiveMathRound(){const row=liveGameRow;if(!row||row.game_type!=='math'||!row.state?.winner_uid)return;await writeLiveGameState({...row.state,round:(row.state.round||1)+1,question:makeMathQuestion(),winner_uid:null},'active')}
async function rematchLiveGame(){const row=liveGameRow;if(!row||!isServerValidatedLiveGame(row.game_type)){toast('This live game is paused until its moves are validated by the server.');return}if(row.game_type==='uno'){const {data,error}=await sb.rpc('uno_rematch',{p_room_id:row.id});if(error){toast(error.message);return}liveGameRow=cacheUnoSnapshot(data);renderLiveGame();return}const {error}=await sb.rpc('ludo_rematch',{p_room_id:row.id});if(error){toast(error.message);return}await fetchLiveGame(row.id,true)}
document.addEventListener('click',event=>{const start=event.target.closest('[data-live-game-start]');if(start){event.preventDefault();event.stopImmediatePropagation();startLiveGame(start.dataset.liveGameStart,start.dataset.id);return}if(event.target.closest('[data-live-game-join]')){event.preventDefault();event.stopImmediatePropagation();joinLiveGame();return}if(event.target.closest('[data-live-game-roll]')){event.preventDefault();event.stopImmediatePropagation();rollLiveLudo();return}if(event.target.closest('[data-live-game-next]')){event.preventDefault();event.stopImmediatePropagation();nextLiveMathRound();return}if(event.target.closest('[data-live-game-rematch]')){event.preventDefault();event.stopImmediatePropagation();rematchLiveGame()}},true);
document.addEventListener('submit',event=>{if(event.target.matches('[data-live-math-form]')){event.preventDefault();event.stopImmediatePropagation();answerLiveMath(event)}},true);
document.addEventListener('input',event=>{if(event.target.matches('[data-live-math-answer]'))liveGameDraft=event.target.value});
