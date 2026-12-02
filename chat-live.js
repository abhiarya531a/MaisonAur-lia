/* Live chat controls and per-message reaction synchronization. */
let reactionChannel=null;
const chatPanelBeforeLiveControls=chatPanel;
chatPanel=function(c){
 const p=person(c.id),pref=state.chatPrefs[c.id]||{},query=(state.messageSearch||'').toLowerCase();
 const visible=c.messages.filter(m=>!query||m[1].toLowerCase().includes(query));
 const messages=visible.map((m,i)=>{
  const id=m[3]||`local-${i}`,persisted=!!m[3],mine=m[0]==='out';
  const menu=`<div class="message-more-menu" data-message-menu="${esc(id)}" hidden>${persisted?`<button type="button" data-pin-message="${esc(id)}">⌖ <span>Pin message</span></button>`:''}${mine&&persisted&&!m[9]?`<button type="button" data-message-edit="${esc(id)}">✎ <span>Edit message</span></button><button type="button" data-message-delete="${esc(id)}">× <span>Delete message</span></button>`:''}<button type="button" data-reply="${i}">↩ <span>Reply</span></button></div>`;
  return `<div class="message ${mine?'out':'in'}" data-message-id="${esc(id)}"><div class="message-hover-tools"><button type="button" data-react-open="${esc(id)}" title="React" aria-label="Add reaction">☺</button><button type="button" class="message-more" data-message-more="${esc(id)}" title="More message actions" aria-label="More message actions">···</button>${menu}</div><div class="bubble">${esc(m[1])}${m[7]?`<div class="quoted">↪ ${esc(m[7])}</div>`:''}</div>${m[6]?.length?`<div class="reaction-strip">${m[6].map(r=>`<button type="button" class="reaction ${r.mine?'mine':''}" data-react="${esc(id)}" data-emoji="${esc(r.emoji)}" title="React with ${esc(r.emoji)}">${esc(r.emoji)} <span>${r.count||1}</span></button>`).join('')}</div>`:''}<time>${esc(m[2])}${mine&&m[4]?' · Seen':''}${m[8]?' · edited':''}</time></div>`
 }).join('');
 return `<header class="chat-header"><div class="person">${avatar(p,'sm')}<div><b>${esc(p.display_name)}${state.matched.some(x=>x.id===p.id)?' ✦':''}</b><small>${p.status?esc(p.status):'● Around and about'}</small></div></div><div class="head-actions"><button class="icon-btn" data-action="toggle-pin" title="Pin chat">${pref.pinned?'📌':'♧'}</button><button class="icon-btn" data-action="toggle-mute" title="Mute chat">${pref.muted?'🔕':'🔔'}</button><button class="icon-btn" data-action="toggle-archive" title="Archive chat">${pref.archived?'↩':'▣'}</button><button class="icon-btn" data-action="open-profile" title="View profile">◎</button><button class="icon-btn" data-action="games" title="Play a game">🎲</button></div></header><div class="message-search"><input id="messageSearch" placeholder="Search this chat" value="${esc(state.messageSearch||'')}"/><button class="secondary" data-action="clear-message-search">Clear</button></div><div class="messages" id="messages"><div class="day-stamp">TODAY · A GOOD DAY TO SAY HI</div>${state.matched.some(x=>x.id===p.id)?'<div class="game-chip">✦ Your vibes matched — you are paired up!</div>':''}${messages||'<div class="empty">No messages match your search.</div>'}</div>${state.replyTo?`<div class="reply-banner">Replying to: ${esc(state.replyTo.text)} <button data-action="cancel-reply">×</button></div>`:''}<form class="composer" id="sendForm"><button type="button" class="icon-btn emoji-open" title="Add emoji">☺</button><input id="messageInput" maxlength="4000" placeholder="Send a little something..." autocomplete="off"/><button class="send">Send ↗</button></form>`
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
