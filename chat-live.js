/* Live chat controls and per-message reaction synchronization. */
let reactionChannel=null;
const pendingAttachmentLinks=new Set();
function attachmentExpired(message){return !message[16]||new Date(message[16]).getTime()<=Date.now()||!!message[19]}
function attachmentMediaMarkup(message){
 const url=message[17],name=esc(message[13]||'Shared file'),type=message[14]||'';
 if(!url)return '<span class="attachment-loading">Preparing secure file link…</span>';
 if(type.startsWith('image/'))return `<a class="attachment-image-link" href="${esc(url)}" target="_blank" rel="noopener"><img class="chat-attachment-image" src="${esc(url)}" alt="${name}" loading="lazy"></a><a class="attachment-download" href="${esc(url)}" download="${name}">Download ${name}</a>`;
 if(type.startsWith('video/'))return `<video class="chat-attachment-video" src="${esc(url)}" controls playsinline preload="metadata"></video><a class="attachment-download" href="${esc(url)}" download="${name}">Download ${name}</a>`;
 return `<a class="chat-attachment-file" href="${esc(url)}" target="_blank" rel="noopener" download="${name}"><span aria-hidden="true">↧</span><span><b>${name}</b><small>${esc(type||'File')} · ${formatAttachmentSize(message[15])}</small></span></a>`;
}
function formatAttachmentSize(bytes){if(!Number(bytes))return 'File';const unit=bytes<1024*1024?'KB':'MB';return `${(bytes/(unit==='KB'?1024:1024*1024)).toFixed(1)} ${unit}`}
function requestAttachmentLink(message){
 const id=message[3],expiresAt=new Date(message[16]).getTime();if(!authUser||!sb||!id||attachmentExpired(message)||pendingAttachmentLinks.has(id)||(message[17]&&message[18]>Date.now()+15000))return;
 const seconds=Math.min(300,Math.floor((expiresAt-Date.now())/1000));if(seconds<1)return;pendingAttachmentLinks.add(id);
 sb.storage.from('chat-attachments').createSignedUrl(message[12],seconds).then(({data,error})=>{
  if(error||!data?.signedUrl){const holder=[...document.querySelectorAll('[data-attachment-for]')].find(el=>el.dataset.attachmentFor===id);if(holder)holder.innerHTML='<span class="attachment-loading">Could not open this attachment.</span>';return}message[17]=data.signedUrl;message[18]=Date.now()+seconds*1000;
  const holder=[...document.querySelectorAll('[data-attachment-for]')].find(el=>el.dataset.attachmentFor===id);if(holder&&state.active===messageChatId(message))holder.innerHTML=attachmentMediaMarkup(message);
 }).catch(error=>console.warn('Could not prepare attachment link',error)).finally(()=>pendingAttachmentLinks.delete(id));
}
function messageChatId(message){return state.chats.find(chat=>chat.messages.includes(message))?.id}
function renderAttachment(message){if(attachmentExpired(message))return `<div class="chat-attachment-expired">${message[19]?'This attachment was deleted after 24 hours.':'This attachment expired and is being deleted.'}</div>`;requestAttachmentLink(message);return `<div class="chat-attachment" data-attachment-for="${esc(message[3])}">${attachmentMediaMarkup(message)}</div><small class="attachment-privacy-countdown" data-attachment-expiry="${esc(message[16])}">Private attachment · deleted automatically after 24 hours</small>`}
setInterval(()=>{if(page!=='chats'||!state.active)return;const chat=state.chats.find(item=>item.id===state.active);if(!chat)return;const now=Date.now(),expired=chat.messages.some(message=>message[12]&&message[16]&&now>=new Date(message[16]).getTime()&&!message[20]);if(expired){for(const message of chat.messages)if(message[12]&&message[16]&&now>=new Date(message[16]).getTime())message[20]=true;render();return}const refresh=chat.messages.find(message=>message[12]&&message[17]&&message[18]<=now+45000&&new Date(message[16]).getTime()>now);if(refresh){refresh[17]=null;refresh[18]=0;render();return}document.querySelectorAll('[data-attachment-expiry]').forEach(label=>{const remaining=new Date(label.dataset.attachmentExpiry).getTime()-now;if(remaining<=0)return;const hours=Math.floor(remaining/3600000),minutes=Math.floor((remaining%3600000)/60000);label.textContent=`Private attachment · deletes in ${hours}h ${minutes}m (within 24 hours)`})},30000);
const chatPanelBeforeLiveControls=chatPanel;
chatPanel=function(c){
 const p=person(c.id),pref=state.chatPrefs[c.id]||{},query=(state.messageSearch||'').toLowerCase();
 const visible=c.messages.filter(m=>!query||m[1].toLowerCase().includes(query));
 const messages=visible.map((m,i)=>{
  const id=m[3]||`local-${i}`,persisted=!!m[3],mine=m[0]==='out';
  const menu=`<div class="message-more-menu" data-message-menu="${esc(id)}" hidden>${persisted?`<button type="button" data-pin-message="${esc(id)}">⌖ <span>Pin message</span></button>`:''}${mine&&persisted&&!m[9]?`<button type="button" data-message-edit="${esc(id)}">✎ <span>Edit message</span></button><button type="button" data-message-delete="${esc(id)}">× <span>Delete message</span></button>`:''}<button type="button" data-reply="${i}">↩ <span>Reply</span></button></div>`;
  return `<div class="message ${mine?'out':'in'} ${m[9]?'message-deleted':''}" data-message-id="${esc(id)}"><div class="message-hover-tools">${!m[9]?`<button type="button" data-react-open="${esc(id)}" title="React" aria-label="Add reaction">☺</button><button type="button" class="message-more" data-message-more="${esc(id)}" title="More message actions" aria-label="More message actions">···</button>${menu}`:''}</div><div class="bubble">${m[9]?'<div class="deleted-message">This message was deleted</div>':m[12]?renderAttachment(m):esc(m[1])}${!m[9]&&m[12]&&m[1]&&!/^Shared (an image|a video|a file)$/.test(m[1])?`<div class="attachment-caption">${esc(m[1])}</div>`:''}${!m[9]&&m[7]?`<div class="quoted">↪ ${esc(m[7])}</div>`:''}</div>${!m[9]&&m[6]?.length?`<div class="reaction-strip">${m[6].map(r=>`<button type="button" class="reaction ${r.mine?'mine':''}" data-react="${esc(id)}" data-emoji="${esc(r.emoji)}" title="React with ${esc(r.emoji)}">${esc(r.emoji)} <span>${r.count||1}</span></button>`).join('')}</div>`:''}<time>${esc(m[2])}${mine&&m[4]?' · Seen':''}${m[8]?' · edited':''}</time></div>`
 }).join('');
 return `<header class="chat-header"><div class="person">${avatar(p,'sm')}<div><b>${esc(p.display_name)}${state.matched.some(x=>x.id===p.id)?' ✦':''}</b><small>${p.status?esc(p.status):'● Around and about'}</small>${blockedUsers.includes(p.id)?'<button class="block-inline-unblock" data-durable="block">Unblock</button>':''}</div></div><div class="head-actions"><button class="icon-btn" data-action="toggle-pin" title="Pin chat">${pref.pinned?'📌':'♧'}</button><button class="icon-btn" data-action="toggle-mute" title="Mute chat">${pref.muted?'🔕':'🔔'}</button><button class="icon-btn" data-action="toggle-archive" title="Archive chat">${pref.archived?'↩':'▣'}</button><button class="icon-btn" data-action="open-profile" title="View profile">◎</button><button class="icon-btn" data-action="games" title="Play a game">🎲</button></div></header><div class="message-search"><input id="messageSearch" placeholder="Search this chat" value="${esc(state.messageSearch||'')}"/><button class="secondary" data-action="clear-message-search">Clear</button></div><div class="messages" id="messages"><div class="day-stamp">TODAY · A GOOD DAY TO SAY HI</div>${state.matched.some(x=>x.id===p.id)?'<div class="game-chip">✦ Your vibes matched — you are paired up!</div>':''}${messages||'<div class="empty">No messages match your search.</div>'}</div>${state.replyTo?`<div class="reply-banner">Replying to: ${esc(state.replyTo.text)} <button data-action="cancel-reply">×</button></div>`:''}<form class="composer" id="sendForm"><button type="button" class="icon-btn emoji-open" title="Add emoji">☺</button><input id="messageInput" maxlength="4000" placeholder="Send a little something..." autocomplete="off"/><label class="attachment-picker" title="Share an image, video, or file" aria-label="Share an image, video, or file">＋<input id="attachmentInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,video/mp4,video/webm,video/quicktime,video/ogg,application/pdf,text/plain,application/zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx"/></label><button class="send">Send ↗</button></form><div class="attachment-privacy-note">Images, videos, and files (up to 50 MB) are private to this chat and deleted automatically after 24 hours.</div>`
};
const chatPanelBeforeVoiceCalls=chatPanel;
chatPanel=function(chat){
 const html=chatPanelBeforeVoiceCalls(chat),canCall=!!authUser&&(state.people.some(person=>person.id===chat.id&&person.friend)||state.matched.some(person=>person.id===chat.id));
 return canCall?html.replace('<div class="head-actions">','<div class="head-actions"><button class="icon-btn voice-call-launch" type="button" data-voice-call="'+esc(chat.id)+'" title="Start voice call" aria-label="Start voice call">📞</button>'):html;
};

function rebuildMessageReactionSummary(message){
 const rows=(message[11]||[]).sort((a,b)=>a.emoji.localeCompare(b.emoji)||a.user_id.localeCompare(b.user_id)),emojis=[...new Set(rows.map(row=>row.emoji))];
 message[6]=emojis.map(emoji=>{const matches=rows.filter(row=>row.emoji===emoji);return {emoji,count:matches.length,mine:matches.some(row=>row.user_id===(authUser?.id||'me'))}});
}
function setMessageReactionRows(message,rows){message[11]=(rows||[]).filter(row=>row.message_id===message[3]).map(row=>({message_id:row.message_id,user_id:row.user_id,emoji:row.emoji}));rebuildMessageReactionSummary(message)}
function applyReactionEvent(payload){
 const row=payload.eventType==='DELETE'?payload.old:payload.new;if(!row?.message_id)return;
 let changed=false;
 for(const chat of state.chats){const message=chat.messages.find(item=>item[3]===row.message_id);if(!message)continue;
  const rows=message[11]||(message[11]=(message[6]||[]).flatMap(reaction=>Array.from({length:reaction.count||1},(_,index)=>({message_id:row.message_id,user_id:index===0&&reaction.mine?authUser?.id:`cached-${reaction.emoji}-${index}`,emoji:reaction.emoji}))));
  const match=rows.findIndex(item=>item.user_id===row.user_id&&item.emoji===row.emoji);
  if(payload.eventType==='DELETE'){if(match<0)continue;rows.splice(match,1)}else{if(match>=0)continue;rows.push({message_id:row.message_id,user_id:row.user_id,emoji:row.emoji})}
  rebuildMessageReactionSummary(message);changed=true;
 }
 if(changed){if(page==='chats')render();else save()}
}
async function refreshLiveReactionState(){
 if(!authUser||!sb||document.hidden)return;
 const chat=state.chats.find(item=>item.id===state.active),messages=chat?.messages||[],ids=messages.map(item=>item[3]).filter(Boolean);if(!ids.length)return;
 const {data,error}=await sb.from('message_reactions').select('message_id,user_id,emoji').in('message_id',ids);if(error||!data)return;
 let changed=false;for(const message of messages){const before=JSON.stringify(message[6]||[]);setMessageReactionRows(message,data);if(before!==JSON.stringify(message[6]||[]))changed=true}
 if(changed&&page==='chats')render();
}
const loadMessagesBeforeReactionRows=loadMessages;
loadMessages=async function(id){await loadMessagesBeforeReactionRows(id);const chat=state.chats.find(item=>item.id===id),messages=chat?.messages||[],ids=messages.map(item=>item[3]).filter(Boolean);if(!authUser||!ids.length)return;const {data,error}=await sb.from('message_reactions').select('message_id,user_id,emoji').in('message_id',ids);if(error||!data)return;for(const message of messages)setMessageReactionRows(message,data);if(page==='chats'&&state.active===id)render()};
toggleReaction=async function(messageId,emoji){
 const chat=state.chats.find(item=>item.id===state.active);if(!chat)return;
 let message=chat.messages.find(item=>item[3]===messageId);
 if(!message&&messageId.startsWith('local-')){const visible=chat.messages.filter(item=>!(state.messageSearch||'')||item[1].toLowerCase().includes(state.messageSearch.toLowerCase()));message=visible[Number(messageId.slice(6))]}
 if(!message)return;message[11]=message[11]||[];
  const reactionUserId=authUser?.id||'me',existing=message[11].find(row=>row.user_id===reactionUserId&&row.emoji===emoji);
 if(authUser&&message[3]){
  const result=existing?await sb.from('message_reactions').delete().eq('message_id',message[3]).eq('user_id',authUser.id).eq('emoji',emoji):await sb.from('message_reactions').upsert({message_id:message[3],user_id:authUser.id,emoji},{onConflict:'message_id,user_id,emoji'});
  if(result.error){toast(result.error.message);return}
  if(existing)message[11]=message[11].filter(row=>!(row.user_id===reactionUserId&&row.emoji===emoji));else if(!message[11].some(row=>row.user_id===reactionUserId&&row.emoji===emoji))message[11].push({message_id:message[3],user_id:reactionUserId,emoji});
 }else if(existing)message[11]=message[11].filter(row=>!(row.user_id===reactionUserId&&row.emoji===emoji));
 else message[11].push({message_id:message[3],user_id:reactionUserId,emoji});
 rebuildMessageReactionSummary(message);save();render();
};
showEmojiPicker=function(button,id,forComposer=false){
 document.querySelectorAll('.message-more-menu').forEach(menu=>menu.hidden=true);document.querySelectorAll('.message.menu-open').forEach(message=>message.classList.remove('menu-open'));document.querySelector('.emoji-picker')?.remove();const picker=document.createElement('div');picker.className='emoji-picker';picker.dataset.mid=id||'';
 picker.innerHTML=['❤️','😂','🙂','😑','😥','😭','😍','😮','👍','🔥','🥹','✨','🙏','👏','💀','🎉'].map(emoji=>`<button type="button" data-emoji-choice="${emoji}" aria-label="React with ${emoji}">${emoji}</button>`).join('');
 const host=forComposer?button.parentElement:button.closest('.message');host?.append(picker);
};

let liveReactionChannel=null;
const subscribeRealtimeBeforeReactions=subscribeRealtime;
subscribeRealtime=function(){subscribeRealtimeBeforeReactions();if(!sb||!authUser)return;liveReactionChannel?.unsubscribe();liveReactionChannel=sb.channel(`vibesync-reactions:${authUser.id}`).on('postgres_changes',{event:'*',schema:'public',table:'message_reactions'},applyReactionEvent).subscribe()};

const togglePinnedBeforeMessageMenu=togglePinnedMessage;
togglePinnedMessage=async function(id){document.querySelectorAll('.message.menu-open').forEach(node=>node.classList.remove('menu-open'));document.querySelectorAll('.message-more-menu').forEach(menu=>menu.hidden=true);return togglePinnedBeforeMessageMenu(id)};
const editOwnMessageBeforeMenu=editOwnMessage;
editOwnMessage=async function(id){document.querySelectorAll('.message.menu-open').forEach(node=>node.classList.remove('menu-open'));return editOwnMessageBeforeMenu(id)};
const deleteOwnMessageBeforeMenu=deleteOwnMessage;
deleteOwnMessage=async function(id){document.querySelectorAll('.message.menu-open').forEach(node=>node.classList.remove('menu-open'));return deleteOwnMessageBeforeMenu(id)};

document.addEventListener('click',event=>{
 const more=event.target.closest('[data-message-more]');
 if(more){event.preventDefault();event.stopImmediatePropagation();const message=more.closest('.message'),menu=message?.querySelector('.message-more-menu'),opening=menu?.hidden;document.querySelectorAll('.message-more-menu').forEach(item=>item.hidden=true);document.querySelectorAll('.message.menu-open').forEach(item=>item.classList.remove('menu-open'));if(menu){menu.hidden=!opening;message.classList.toggle('menu-open',!!opening)}return}
 if(!event.target.closest('.message-more-menu')){document.querySelectorAll('.message-more-menu').forEach(menu=>menu.hidden=true);document.querySelectorAll('.message.menu-open').forEach(message=>message.classList.remove('menu-open'))}
},true);

window.addEventListener('click',event=>{
 const reply=event.target.closest('[data-reply]');if(reply){reply.closest('.message')?.classList.remove('menu-open');const menu=reply.closest('.message-more-menu');if(menu)menu.hidden=true;return}
 if(event.target.closest('[data-message-more]'))return;
 if(!event.target.closest('.message-more-menu')){document.querySelectorAll('.message-more-menu').forEach(menu=>menu.hidden=true);document.querySelectorAll('.message.menu-open').forEach(message=>message.classList.remove('menu-open'))}
},true);

const pollMessagesBeforeReactionCheck=pollIncomingMessages;
pollIncomingMessages=async function(){await pollMessagesBeforeReactionCheck();await refreshLiveReactionState()};

let voiceCallChannel=null,activeVoiceCall=null,voicePeer=null,voiceLocalStream=null,voiceRemoteStream=null,voicePendingIce=[],voiceDurationTimer=null,voiceDisconnectTimer=null,voiceRingTimer=null,voiceConnectTimer=null,voiceHeartbeatTimer=null,voiceCallStatePollTimer=null,voiceOfferStarted=false,voiceCallClosing=false;
const voiceIceConfig={iceTransportPolicy:'all',iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
function voiceCanCall(peerId){return !!authUser&&!!peerId&&(state.people.some(p=>p.id===peerId&&p.friend)||state.matched.some(p=>p.id===peerId))}
function voiceStatusLabel(){if(!activeVoiceCall)return '';if(activeVoiceCall.connectedAt)return 'Connected · '+voiceDurationText();if(activeVoiceCall.role==='callee'&&activeVoiceCall.status==='ringing')return 'Incoming voice call';if(activeVoiceCall.status==='ringing')return 'Calling '+person(activeVoiceCall.peerId).display_name+'…';if(activeVoiceCall.status==='connecting')return 'Connecting directly…';if(activeVoiceCall.status==='reconnecting')return 'Connection interrupted · trying again';return 'Preparing your call…'}
function voiceDurationText(){const elapsed=Math.max(0,Math.floor((Date.now()-activeVoiceCall.connectedAt)/1000));return `${String(Math.floor(elapsed/60)).padStart(2,'0')}:${String(elapsed%60).padStart(2,'0')}`}
function startVoiceDuration(){clearInterval(voiceDurationTimer);voiceDurationTimer=setInterval(()=>{if(!activeVoiceCall?.connectedAt)return;const timer=document.querySelector('[data-voice-timer]');if(timer)timer.textContent=voiceDurationText();const label=document.querySelector('[data-voice-status]');if(label)label.textContent=voiceStatusLabel()},1000)}
function startVoiceHeartbeat(){if(voiceHeartbeatTimer)return;voiceHeartbeatTimer=setInterval(()=>{if(activeVoiceCall?.id)sb.from('voice_calls').update({updated_at:new Date().toISOString()}).eq('id',activeVoiceCall.id).eq('status','active')},20000)}
function startVoiceCallStatePolling(){if(voiceCallStatePollTimer)return;voiceCallStatePollTimer=setInterval(async()=>{const call=activeVoiceCall;if(!call||document.hidden)return;const {data,error}=await sb.from('voice_calls').select('*').eq('id',call.id).maybeSingle();if(error)return;if(!data){await finishVoiceCallUi(null,'Call ended');return}if(['declined','ended','missed','failed'].includes(data.status))await receiveVoiceCallRow(data,'UPDATE')},2000)}
function renderVoiceCall(){
 if(!activeVoiceCall)return;const incoming=activeVoiceCall.role==='callee'&&activeVoiceCall.status==='ringing',connected=!!activeVoiceCall.connectedAt,peer=person(activeVoiceCall.peerId);
 const controls=incoming?'<button class="voice-control decline" type="button" data-voice-decline aria-label="Decline call">×</button><button class="voice-control accept" type="button" data-voice-accept aria-label="Accept call">☎</button>':`<button class="voice-control mute ${activeVoiceCall.muted?'is-muted':''}" type="button" data-voice-mute aria-label="${activeVoiceCall.muted?'Unmute microphone':'Mute microphone'}">${activeVoiceCall.muted?'◌':'◉'}</button><button class="voice-control decline" type="button" data-voice-end aria-label="End call">×</button>`;
 modal(`<section class="voice-call-card ${incoming?'incoming':''}"><div class="voice-call-topline"><span class="voice-live-dot"></span><span>${incoming?'VIBESYNC CALL':'PRIVATE VOICE CALL'}</span></div><div class="voice-person-orb"><span>${esc(initials(peer.display_name))}</span><i></i></div><h2>${esc(peer.display_name)}</h2><p class="voice-call-status" data-voice-status>${esc(voiceStatusLabel())}</p><div class="voice-call-timer" data-voice-timer>${connected?voiceDurationText():''}</div><audio data-voice-remote autoplay playsinline></audio><div class="voice-call-controls">${controls}</div><p class="voice-call-note">Direct only · no TURN relay · your network address may be visible to the other caller</p></section>`);
 const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()};
 const audio=document.querySelector('[data-voice-remote]');if(audio&&voiceRemoteStream){audio.srcObject=voiceRemoteStream;audio.play?.().catch(()=>{})}
 startVoiceCallStatePolling();
 clearInterval(voiceDurationTimer);if(connected)startVoiceDuration();
}
function updateVoiceCallStatus(status){if(!activeVoiceCall)return;activeVoiceCall.status=status;const label=document.querySelector('[data-voice-status]');if(label)label.textContent=voiceStatusLabel()}
async function acquireVoiceMicrophone(){if(!window.isSecureContext&&!['localhost','127.0.0.1'].includes(location.hostname)){toast('Voice calls need a secure HTTPS connection');return null}if(!navigator.mediaDevices?.getUserMedia){toast('This browser does not support microphone calls');return null}try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})}catch(error){toast(error.name==='NotAllowedError'?'Allow microphone access to start a voice call':'Could not start your microphone');return null}}
async function startVoiceCall(peerId){
 if(!voiceCanCall(peerId)){toast('Voice calls are available between friends and Vibe matches');return}if(activeVoiceCall){toast('Finish your current call first');return}if(!window.RTCPeerConnection){toast('Voice calls are not supported in this browser');return}
 voiceLocalStream=await acquireVoiceMicrophone();if(!voiceLocalStream)return;if(activeVoiceCall){voiceLocalStream.getTracks().forEach(track=>track.stop());voiceLocalStream=null;toast('You already have an incoming call');return}const {data,error}=await sb.rpc('create_voice_call',{target:peerId});if(error){voiceLocalStream.getTracks().forEach(track=>track.stop());voiceLocalStream=null;toast(error.message);return}
 activeVoiceCall={id:data,peerId,role:'caller',status:'ringing',muted:false,connectedAt:null};voiceRemoteStream=new MediaStream();voicePendingIce=[];voiceOfferStarted=false;voiceCallClosing=false;renderVoiceCall();createVoicePeer();voiceRingTimer=setTimeout(()=>{if(activeVoiceCall?.id===data)endVoiceCall('missed','No answer')},50000);const {data:latestCall}=await sb.from('voice_calls').select('*').eq('id',data).maybeSingle();if(latestCall?.status==='active')receiveVoiceCallRow(latestCall,'UPDATE');else if(latestCall&&['ended','declined','missed','failed'].includes(latestCall.status))receiveVoiceCallRow(latestCall,'UPDATE');
}
function createVoicePeer(){
 if(voicePeer||!activeVoiceCall)return voicePeer;voicePeer=new RTCPeerConnection(voiceIceConfig);voiceRemoteStream=new MediaStream();for(const track of voiceLocalStream?.getAudioTracks()||[])voicePeer.addTrack(track,voiceLocalStream);
 voicePeer.ontrack=event=>{for(const track of event.streams?.[0]?.getTracks()||[event.track])if(!voiceRemoteStream.getTracks().some(existing=>existing.id===track.id))voiceRemoteStream.addTrack(track);const audio=document.querySelector('[data-voice-remote]');if(audio){audio.srcObject=voiceRemoteStream;audio.play?.().catch(()=>{})}};
 voicePeer.onicecandidate=event=>{if(!event.candidate||!activeVoiceCall)return;if(/\btyp relay\b/.test(event.candidate.candidate||'')){endVoiceCall('failed','A relay route was detected, so the call was stopped.');return}sendVoiceSignal('candidate',event.candidate.toJSON?.()||event.candidate)};
 voicePeer.onconnectionstatechange=()=>{if(!voicePeer||!activeVoiceCall)return;if(voicePeer.connectionState==='connected'){clearTimeout(voiceDisconnectTimer);clearTimeout(voiceConnectTimer);activeVoiceCall.connectedAt=activeVoiceCall.connectedAt||Date.now();updateVoiceCallStatus('active');startVoiceDuration();verifyVoiceRoute()}else if(voicePeer.connectionState==='failed'){endVoiceCall('failed','A direct connection could not be made. This app does not use TURN relays.')}else if(voicePeer.connectionState==='disconnected'){updateVoiceCallStatus('reconnecting');clearTimeout(voiceDisconnectTimer);voiceDisconnectTimer=setTimeout(()=>{if(voicePeer?.connectionState==='disconnected')endVoiceCall('failed','The direct connection was lost. No relay was used.')},8000)}else if(voicePeer.connectionState==='connecting')updateVoiceCallStatus('connecting')};
 voicePeer.oniceconnectionstatechange=()=>{if(voicePeer?.iceConnectionState==='failed')endVoiceCall('failed','Your networks could not connect directly. TURN relay is disabled.')};return voicePeer;
}
async function verifyVoiceRoute(){const peer=voicePeer,call=activeVoiceCall;if(!peer||!call||peer.connectionState!=='connected')return;try{const stats=await peer.getStats();let selected=null;stats.forEach(report=>{if(report.type==='transport'&&report.selectedCandidatePairId)selected=stats.get(report.selectedCandidatePairId);if(report.type==='candidate-pair'&&(report.selected||report.nominated&&report.state==='succeeded'))selected=report});if(selected){const local=stats.get(selected.localCandidateId),remote=stats.get(selected.remoteCandidateId);if(local?.candidateType==='relay'||remote?.candidateType==='relay')endVoiceCall('failed','A relay route was detected, so the call was stopped.')}}catch{}}
async function sendVoiceSignal(type,payload){if(!activeVoiceCall)return;const {error}=await sb.from('voice_call_signals').insert({call_id:activeVoiceCall.id,sender_id:authUser.id,signal_type:type,payload});if(error&&activeVoiceCall)endVoiceCall('failed','Could not connect the call. Please try again.')}
async function handleVoiceSignal(signal){
 const call=activeVoiceCall;if(!call||signal.call_id!==call.id||signal.sender_id===authUser.id||call.status==='ringing'&&call.role==='caller')return;
 try{if(signal.signal_type==='offer'&&call.role==='callee'){const peer=createVoicePeer();await peer.setRemoteDescription(signal.payload);await flushVoiceCandidates();const answer=await peer.createAnswer();await peer.setLocalDescription(answer);await sendVoiceSignal('answer',peer.localDescription.toJSON());return}if(signal.signal_type==='answer'&&call.role==='caller'&&voicePeer?.signalingState==='have-local-offer'){await voicePeer.setRemoteDescription(signal.payload);await flushVoiceCandidates();return}if(signal.signal_type==='candidate'){const candidate=new RTCIceCandidate(signal.payload);if(voicePeer?.remoteDescription)await voicePeer.addIceCandidate(candidate);else voicePendingIce.push(candidate)}}catch(error){console.warn('Voice call negotiation failed',error);endVoiceCall('failed','The direct call setup failed. No TURN relay was used.')}
}
async function flushVoiceCandidates(){if(!voicePeer?.remoteDescription)return;for(const candidate of voicePendingIce.splice(0))try{await voicePeer.addIceCandidate(candidate)}catch(error){console.warn('Could not add a voice network candidate',error)}}
async function beginVoiceOffer(){if(!activeVoiceCall||activeVoiceCall.role!=='caller'||voiceOfferStarted||!voicePeer)return;voiceOfferStarted=true;voiceConnectTimer=setTimeout(()=>{if(activeVoiceCall&&!activeVoiceCall.connectedAt)endVoiceCall('failed','A direct connection could not be made. TURN relay is disabled.')},25000);try{const offer=await voicePeer.createOffer();await voicePeer.setLocalDescription(offer);await sendVoiceSignal('offer',voicePeer.localDescription.toJSON())}catch(error){console.warn('Could not create voice offer',error);endVoiceCall('failed','Could not start the direct call.')}}
async function acceptVoiceCall(){if(!activeVoiceCall||activeVoiceCall.role!=='callee'||activeVoiceCall.status!=='ringing')return;const id=activeVoiceCall.id;voiceLocalStream=await acquireVoiceMicrophone();if(!voiceLocalStream)return;if(activeVoiceCall?.id!==id){voiceLocalStream.getTracks().forEach(track=>track.stop());voiceLocalStream=null;return}clearTimeout(voiceRingTimer);voiceConnectTimer=setTimeout(()=>{if(activeVoiceCall?.id===id&&!activeVoiceCall.connectedAt)endVoiceCall('failed','A direct connection could not be made. TURN relay is disabled.')},25000);voiceRemoteStream=new MediaStream();voicePendingIce=[];createVoicePeer();updateVoiceCallStatus('connecting');const {data,error}=await sb.from('voice_calls').update({status:'active',updated_at:new Date().toISOString()}).eq('id',id).eq('status','ringing').select('id').maybeSingle();if(error||!data){endVoiceCall(null,'This call is no longer available');return}startVoiceHeartbeat()}
async function finishVoiceCallUi(status,message){const call=activeVoiceCall;if(!call)return;activeVoiceCall=null;voiceCallClosing=true;clearInterval(voiceDurationTimer);clearInterval(voiceHeartbeatTimer);clearInterval(voiceCallStatePollTimer);voiceCallStatePollTimer=null;clearTimeout(voiceDisconnectTimer);clearTimeout(voiceRingTimer);clearTimeout(voiceConnectTimer);voicePeer?.close();voicePeer=null;voiceLocalStream?.getTracks().forEach(track=>track.stop());voiceLocalStream=null;voiceRemoteStream=null;voicePendingIce=[];voiceOfferStarted=false;document.querySelector('.modal-backdrop')?.remove();if(message)toast(message);if(status){const {error}=await sb.rpc('end_voice_call',{call_id:call.id,final_status:status});if(error)toast(`Could not sync the call ending: ${error.message}`)}await sb.from('voice_call_signals').delete().eq('call_id',call.id);setTimeout(()=>{voiceCallClosing=false},1000)}
async function endVoiceCall(status='ended',message='Call ended'){return finishVoiceCallUi(status,message)}
async function receiveVoiceCallRow(row,eventType){
 if(!row||!authUser)return;if(eventType==='INSERT'&&row.callee_id===authUser.id&&row.status==='ringing'&&!activeVoiceCall){activeVoiceCall={id:row.id,peerId:row.caller_id,role:'callee',status:'ringing',muted:false,connectedAt:null};renderVoiceCall();voiceRingTimer=setTimeout(()=>{if(activeVoiceCall?.id===row.id)endVoiceCall('missed','No answer')},50000);return}if(row.id!==activeVoiceCall?.id)return;
 if(row.status==='active'){clearTimeout(voiceRingTimer);startVoiceHeartbeat();if(activeVoiceCall.role==='caller'&&!voiceOfferStarted){activeVoiceCall.status='connecting';updateVoiceCallStatus('connecting');await beginVoiceOffer()}else if(activeVoiceCall.role==='callee')updateVoiceCallStatus('connecting');return}
 if(['declined','ended','missed','failed'].includes(row.status)&&!voiceCallClosing){const message=row.status==='declined'?'Call declined':row.status==='missed'?'No answer':row.status==='failed'?'Direct connection failed':'Call ended';await finishVoiceCallUi(null,message)}
}
function subscribeVoiceCalls(){if(!sb||!authUser)return;voiceCallChannel?.unsubscribe();voiceCallChannel=sb.channel(`vibesync-voice:${authUser.id}`).on('postgres_changes',{event:'*',schema:'public',table:'voice_calls'},payload=>receiveVoiceCallRow(payload.new,payload.eventType)).on('postgres_changes',{event:'INSERT',schema:'public',table:'voice_call_signals'},payload=>handleVoiceSignal(payload.new)).subscribe();sb.from('voice_calls').select('*').eq('callee_id',authUser.id).eq('status','ringing').order('created_at',{ascending:false}).limit(1).then(({data})=>{if(!activeVoiceCall&&data?.[0]){activeVoiceCall={id:data[0].id,peerId:data[0].caller_id,role:'callee',status:'ringing',muted:false,connectedAt:null};renderVoiceCall();voiceRingTimer=setTimeout(()=>{if(activeVoiceCall?.id===data[0].id)endVoiceCall('missed','No answer')},50000)}})}
const subscribeRealtimeBeforeVoiceCalls=subscribeRealtime;
subscribeRealtime=function(){subscribeRealtimeBeforeVoiceCalls();subscribeVoiceCalls()};
document.addEventListener('click',event=>{const start=event.target.closest('[data-voice-call]');if(start){event.preventDefault();event.stopImmediatePropagation();startVoiceCall(start.dataset.voiceCall);return}if(event.target.closest('[data-voice-accept]')){event.preventDefault();event.stopImmediatePropagation();acceptVoiceCall();return}if(event.target.closest('[data-voice-decline]')){event.preventDefault();event.stopImmediatePropagation();endVoiceCall('declined','Call declined');return}if(event.target.closest('[data-voice-end]')){event.preventDefault();event.stopImmediatePropagation();endVoiceCall('ended','Call ended');return}const mute=event.target.closest('[data-voice-mute]');if(mute){event.preventDefault();event.stopImmediatePropagation();if(!voiceLocalStream)return;activeVoiceCall.muted=!activeVoiceCall.muted;voiceLocalStream.getAudioTracks().forEach(track=>track.enabled=!activeVoiceCall.muted);renderVoiceCall()}},true);
if(sb)sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){voiceCallChannel?.unsubscribe();if(activeVoiceCall)finishVoiceCallUi(null,'Call ended')}});

/* Video calls share the existing direct WebRTC signaling and call lifecycle. */
let incomingVoiceCallType='voice';
const receiveVoiceCallRowBeforeVideo=receiveVoiceCallRow;
receiveVoiceCallRow=async function(row,eventType){incomingVoiceCallType=row?.call_type==='video'?'video':'voice';try{return await receiveVoiceCallRowBeforeVideo(row,eventType)}finally{incomingVoiceCallType='voice'}};
const voiceStatusLabelBeforeVideo=voiceStatusLabel;
voiceStatusLabel=function(){if(!activeVoiceCall)return '';const kind=activeVoiceCall.callType==='video'?'video':'voice';if(activeVoiceCall.connectedAt)return `Connected · ${voiceDurationText()}`;if(activeVoiceCall.role==='callee'&&activeVoiceCall.status==='ringing')return `Incoming ${kind} call`;if(activeVoiceCall.status==='ringing')return `Calling ${person(activeVoiceCall.peerId).display_name}…`;if(activeVoiceCall.status==='connecting')return 'Connecting directly…';if(activeVoiceCall.status==='reconnecting')return 'Connection interrupted · trying again';return `Preparing your ${kind} call…`};
acquireVoiceMicrophone=async function(callType=activeVoiceCall?.callType||'voice'){
 if(!window.isSecureContext&&!['localhost','127.0.0.1'].includes(location.hostname)){toast('Calls need a secure HTTPS connection');return null}
 if(!navigator.mediaDevices?.getUserMedia){toast('This browser does not support calls');return null}
 try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:callType==='video'?{facingMode:'user',width:{ideal:1280},height:{ideal:720}}:false})}
 catch(error){toast(error.name==='NotAllowedError'?'Allow camera and microphone access to start the call':error.name==='NotFoundError'?'No camera or microphone was found':'Could not access your camera or microphone');return null}
};
renderVoiceCall=function(){
 if(!activeVoiceCall)return;activeVoiceCall.callType=activeVoiceCall.callType||incomingVoiceCallType;const incoming=activeVoiceCall.role==='callee'&&activeVoiceCall.status==='ringing',connected=!!activeVoiceCall.connectedAt,peer=person(activeVoiceCall.peerId),video=activeVoiceCall.callType==='video';
 const controls=incoming?'<button class="voice-control decline" type="button" data-voice-decline aria-label="Decline call">×</button><button class="voice-control accept" type="button" data-voice-accept aria-label="Accept call">☎</button>':`<button class="voice-control mute ${activeVoiceCall.muted?'is-muted':''}" type="button" data-voice-mute aria-label="${activeVoiceCall.muted?'Unmute microphone':'Mute microphone'}">${activeVoiceCall.muted?'◌':'◉'}</button>${video?`<button class="voice-control camera ${activeVoiceCall.cameraMuted?'is-muted':''}" type="button" data-video-toggle aria-label="${activeVoiceCall.cameraMuted?'Turn camera on':'Turn camera off'}">${activeVoiceCall.cameraMuted?'▧':'▣'}</button>`:''}<button class="voice-control decline" type="button" data-voice-end aria-label="End call">×</button>`;
 const stage=video?`<div class="video-call-stage"><div class="video-remote-wrap"><video data-video-remote autoplay playsinline></video><div class="video-call-placeholder" data-video-placeholder><span>${esc(initials(peer.display_name))}</span><b>${esc(peer.display_name)}</b></div></div><video class="video-local-preview" data-video-local autoplay muted playsinline></video></div>`:`<div class="voice-person-orb"><span>${esc(initials(peer.display_name))}</span><i></i></div><audio data-voice-remote autoplay playsinline></audio>`;
 modal(`<section class="voice-call-card ${incoming?'incoming':''} ${video?'video-call-card':''}"><div class="voice-call-topline"><span class="voice-live-dot"></span><span>${incoming?'INCOMING':'PRIVATE'} ${video?'VIDEO':'VOICE'} CALL</span></div>${stage}<h2>${esc(peer.display_name)}</h2><p class="voice-call-status" data-voice-status>${esc(voiceStatusLabel())}</p><div class="voice-call-timer" data-voice-timer>${connected?voiceDurationText():''}</div><div class="voice-call-controls">${controls}</div><p class="voice-call-note">Direct only · no TURN relay · your network address may be visible to the other caller</p></section>`);
 const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()};
 const remote=document.querySelector(video?'[data-video-remote]':'[data-voice-remote]');if(remote&&voiceRemoteStream){remote.srcObject=voiceRemoteStream;remote.play?.().catch(()=>{})}
 const local=document.querySelector('[data-video-local]');if(local&&voiceLocalStream){local.srcObject=voiceLocalStream;local.play?.().catch(()=>{})}
 const placeholder=document.querySelector('[data-video-placeholder]');if(placeholder)placeholder.hidden=!!voiceRemoteStream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled);
 startVoiceCallStatePolling();clearInterval(voiceDurationTimer);if(connected)startVoiceDuration();
};
const createVoicePeerBeforeVideo=createVoicePeer;
createVoicePeer=function(){
 const peer=createVoicePeerBeforeVideo();if(!peer||!activeVoiceCall)return peer;
 for(const track of voiceLocalStream?.getTracks()||[])if(!peer.getSenders().some(sender=>sender.track?.id===track.id))peer.addTrack(track,voiceLocalStream);
 peer.ontrack=event=>{for(const track of event.streams?.[0]?.getTracks()||[event.track])if(!voiceRemoteStream.getTracks().some(existing=>existing.id===track.id))voiceRemoteStream.addTrack(track);renderVoiceCall()};
 return peer;
};
startVoiceCall=async function(peerId,callType='voice'){
 callType=callType==='video'?'video':'voice';if(!voiceCanCall(peerId)){toast('Calls are available between friends and Vibe matches');return}if(activeVoiceCall){toast('Finish your current call first');return}if(!window.RTCPeerConnection){toast('Calls are not supported in this browser');return}
 voiceLocalStream=await acquireVoiceMicrophone(callType);if(!voiceLocalStream)return;if(activeVoiceCall){voiceLocalStream.getTracks().forEach(track=>track.stop());voiceLocalStream=null;toast('You already have an incoming call');return}
 const {data,error}=await sb.rpc('create_voice_call',{target:peerId,requested_type:callType});if(error){voiceLocalStream.getTracks().forEach(track=>track.stop());voiceLocalStream=null;toast(error.message);return}
 activeVoiceCall={id:data,peerId,role:'caller',callType,status:'ringing',muted:false,cameraMuted:false,connectedAt:null};voiceRemoteStream=new MediaStream();voicePendingIce=[];voiceOfferStarted=false;voiceCallClosing=false;renderVoiceCall();createVoicePeer();voiceRingTimer=setTimeout(()=>{if(activeVoiceCall?.id===data)endVoiceCall('missed','No answer')},50000);const {data:latestCall}=await sb.from('voice_calls').select('*').eq('id',data).maybeSingle();if(latestCall?.status==='active')receiveVoiceCallRow(latestCall,'UPDATE');else if(latestCall&&['ended','declined','missed','failed'].includes(latestCall.status))receiveVoiceCallRow(latestCall,'UPDATE');
};
subscribeVoiceCalls=function(){
 if(!sb||!authUser)return;voiceCallChannel?.unsubscribe();voiceCallChannel=sb.channel(`vibesync-voice:${authUser.id}`).on('postgres_changes',{event:'*',schema:'public',table:'voice_calls'},payload=>receiveVoiceCallRow(payload.new,payload.eventType)).on('postgres_changes',{event:'INSERT',schema:'public',table:'voice_call_signals'},payload=>handleVoiceSignal(payload.new)).subscribe();
 sb.from('voice_calls').select('*').eq('callee_id',authUser.id).eq('status','ringing').order('created_at',{ascending:false}).limit(1).then(({data})=>{if(!activeVoiceCall&&data?.[0]){const row=data[0];activeVoiceCall={id:row.id,peerId:row.caller_id,role:'callee',callType:row.call_type==='video'?'video':'voice',status:'ringing',muted:false,cameraMuted:false,connectedAt:null};renderVoiceCall();voiceRingTimer=setTimeout(()=>{if(activeVoiceCall?.id===row.id)endVoiceCall('missed','No answer')},50000)}})
};
document.addEventListener('click',event=>{
 const videoCall=event.target.closest('[data-video-call]');if(videoCall){event.preventDefault();event.stopImmediatePropagation();startVoiceCall(videoCall.dataset.videoCall,'video');return}
 if(event.target.closest('[data-video-toggle]')){event.preventDefault();event.stopImmediatePropagation();if(!voiceLocalStream||!activeVoiceCall)return;activeVoiceCall.cameraMuted=!activeVoiceCall.cameraMuted;voiceLocalStream.getVideoTracks().forEach(track=>track.enabled=!activeVoiceCall.cameraMuted);renderVoiceCall()}
},true);
const chatPanelBeforeVideoCalls=chatPanel;
chatPanel=function(chat){const html=chatPanelBeforeVideoCalls(chat);if(!html.includes(`data-voice-call="${esc(chat.id)}"`))return html;const end=html.lastIndexOf('</div></header>');if(end<0)return html;const button=`<button class="icon-btn video-call-launch" type="button" data-video-call="${esc(chat.id)}" title="Start video call" aria-label="Start video call"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 10l5-3v10l-5-3M4 6h11v12H4z"/></svg></button>`;return html.slice(0,end)+button+html.slice(end)};
const compactChatToolbarBeforeVideoHeader=compactChatToolbar;
compactChatToolbar=function(){compactChatToolbarBeforeVideoHeader();const actions=$('.chat-header .head-actions');if(!actions)return;const button=actions.querySelector('.chat-more-panel [data-video-call]');if(!button)return;button.classList.remove('chat-menu-option','icon-btn');button.classList.add('video-call-header-button');button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 10l5-3v10l-5-3M4 6h11v12H4z"/></svg>';button.setAttribute('aria-label','Start video call');button.title='Video call';const anchor=actions.querySelector('.chat-play-button')||actions.querySelector('.chat-more-menu');if(anchor)actions.insertBefore(button,anchor)};
