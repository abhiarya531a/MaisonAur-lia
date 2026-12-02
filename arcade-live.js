/* Turn-based arcade sessions shared with one friend through game_sessions. */
const rematchMatchGameBase=rematchLiveGame;
function makeInitialGameState(kind,playerA,playerB){
 const players=[playerA,playerB];
 if(kind==='ludo')return {players,invited_players:[],turn_uid:playerA,positions:Object.fromEntries(players.map(id=>[id,0])),last_roll:null,winner_uid:null};
 if(kind==='math')return {players,invited_players:[],round:1,question:makeMathQuestion(),winner_uid:null,scores:Object.fromEntries(players.map(id=>[id,0]))};
 if(kind==='connect')return {players,invited_players:[],turn_uid:playerA,board:Array(42).fill(0),moves:0,winner_uid:null,winning_cells:[]};
 if(kind==='guess')return {players,invited_players:[],round:1,total_rounds:10,setter_uid:playerA,word:null,hint:null,attempts:{},scores:Object.fromEntries(players.map(id=>[id,0])),winner_uid:null,last_result:null};
 if(kind==='skribbl')return {players,invited_players:[],round:1,artist_uid:playerA,word:null,strokes:[],guessed:[],scores:Object.fromEntries(players.map(id=>[id,0])),winner_uid:null};
 if(kind==='mostlikely')return {players,invited_players:[],round:1,prompt_index:0,prompt:mostLikelyPrompts[0],votes:{},winner_uid:null};
 if(kind==='truth')return {players,invited_players:[],turn_uid:playerA,prompt_type:'',prompt:'Choose Truth or Dare',round:1,winner_uid:null};
 if(kind==='tictactoe')return {players,invited_players:[],turn_uid:playerA,board:Array(9).fill(''),winner_uid:null};
 if(kind==='connect')return {players,turn_uid:playerA,board:Array(42).fill(0),moves:0,winner_uid:null};
 if(kind==='memory'){const faces=[...memoryFaces,...memoryFaces];for(let i=faces.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[faces[i],faces[j]]=[faces[j],faces[i]]}return {players,invited_players:[],cards:faces,open:[],matched:[],moves:0,turn_uid:playerA,winner_uid:null,mismatch_until:null}}
 return {players,invited_players:[]};
}

const liveArcadeGamesPageBase=gamesPage;
gamesPage=function(){let html=liveArcadeGamesPageBase();html=html.replace(/<button class="arcade-card" data-open-freegame="word">[\s\S]*?<\/button>/,'').replace(/<button class="arcade-card" data-open-freegame="sudoku">[\s\S]*?<\/button>/,'').replace(/<section class="daily-feature">[\s\S]*?<\/section>/,'<section class="daily-feature"><div class="daily-stamp">PLAY TOGETHER</div><div><h2>Guess the word</h2><p>Set a word and hint for a friend. Take turns for ten rounds.</p></div><button class="daily-open" data-live-guess-lobby>Invite a friend <span>→</span></button></section>').replace(/<button class="arcade-card" data-open-freegame="daily">[\s\S]*?<\/button>/,'<button class="arcade-card" data-live-guess-lobby><span class="arcade-art daily-art">?</span><span class="arcade-copy"><b>Guess the word</b><small>Give a hint, guess the word, and score together.</small><em>LIVE · 10 ROUNDS</em></span><span class="arcade-arrow">↗</span></button>').replace('Five ways to pass the time','Live games and little breaks');return html.replace('<section class="daily-feature">','<section class="live-arcade-invite"><div><b>Bring friends into a game</b><small>Invite up to four players to an active room.</small></div><button class="primary" data-live-arcade-lobby>Choose a game</button></section><section class="daily-feature">')};
const gamesPageBeforeLiveCards=gamesPage;
gamesPage=function(){
 let html=gamesPageBeforeLiveCards();
 const liveCards=[['Skribbl.io','Draw while friends race to guess the word.','✎'],["Who’s Most Likely To",'Vote on the friend who fits each situation.','?'],['Truth or Dare','Take turns with a lighthearted prompt.','✦'],['Tic-Tac-Toe','A quick live one-on-one match.','×']].map(([title,description,icon])=>`<button class="arcade-card" data-live-arcade-lobby><span class="arcade-art memory-art">${icon}</span><span class="arcade-copy"><b>${title}</b><small>${description}</small><em>PLAY WITH FRIENDS</em></span><span class="arcade-arrow">↗</span></button>`).join('');
 return html.replace(/(<div class="arcade-grid">[\s\S]*?)(<\/div>)/,`$1${liveCards}$2`)
  .replace(/(<button class="arcade-card" data-open-freegame="connect">[\s\S]*?)<em>[^<]*<\/em>/,'$1<em>LIVE · UP TO 4 FRIENDS</em>')
  .replace(/(<button class="arcade-card" data-open-freegame="memory">[\s\S]*?)<em>[^<]*<\/em>/,'$1<em>LIVE · UP TO 4 FRIENDS</em>')
  .replace('data-open-freegame="connect"','data-live-arcade-lobby')
  .replace('data-open-freegame="memory"','data-live-arcade-lobby')
  .replace('2 PLAYERS · PASS & PLAY','LIVE · UP TO 4 FRIENDS')
  .replace('SOLO · PERSONAL BEST','LIVE · UP TO 4 FRIENDS');
};
function openLiveArcadeLobby(){
 const friends=gameBuddyList('arcade'),games=[['connect','Connect Four'],['guess','Guess the word'],['memory','Memory match'],['skribbl','Skribbl.io'],['mostlikely',"Who's Most Likely To"],['truth','Truth or Dare'],['tictactoe','Tic-Tac-Toe']];
 if(!friends.length){modal('<button class="modal-close" data-close>×</button><h2>Play with a friend</h2><p>Add a friend to invite them to a live arcade game.</p>');return}
 modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">VIBESYNC ARCADE</div><h2>Choose a friend and game</h2><p>Invite one friend to start. Most rooms can grow to four players.</p><div class="live-game-invite-list">${friends.map(p=>`<article class="live-game-invite arcade-invite"><div class="avatar">${esc(p.emoji||initials(p.display_name))}</div><div><b>${esc(p.display_name)}</b><small>@${esc(p.username)}</small></div><div class="live-arcade-choice">${games.map(([kind,label])=>`<button class="secondary" data-live-game-start="${kind}" data-id="${p.id}">${label}</button>`).join('')}</div></article>`).join('')}</div>`);
}
openGamesModal=function(){
 const matches=state.people.filter(p=>state.matched.some(m=>m.id===p.id));
 if(!matches.length){modal('<button class="modal-close" data-close>×</button><h2>Ludo and Math Duel</h2><p>These two games are only available with your active Match Vibe partner. Friends can join the other games from the Games tab.</p>');return}
 modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">MATCH VIBE · LIVE GAMES</div><h2>Play together</h2><p>Ludo and Math Duel are exclusive to your active Match Vibe partner.</p><div class="live-game-invite-list">${matches.map(p=>`<article class="live-game-invite"><div class="avatar">${esc(p.emoji||initials(p.display_name))}</div><div><b>${esc(p.display_name)}</b><small>@${esc(p.username)}</small></div><button class="primary" data-live-game-start="ludo" data-id="${p.id}">Ludo</button><button class="secondary" data-live-game-start="math" data-id="${p.id}">Math</button></article>`).join('')}</div>`);
};

let liveSudokuSelected=-1;
function replaceLiveGameMarkup(markup){
 const host=document.querySelector('.modal-backdrop .modal');
 if(host?.querySelector('.live-game-body')){const field=document.activeElement?.matches('[data-live-math-answer],[data-live-word-input],[data-live-daily-input]')?document.activeElement:null,value=field?.value;host.innerHTML=markup;if(field){const next=host.querySelector(`[data-live-math-answer],[data-live-word-input],[data-live-daily-input]`);if(next){next.value=value;next.focus()}}}
 else modal(markup);
}
function liveArcadeBody(row,partner){
 const s=row.state||{},me=authUser.id,waiting=row.status==='waiting',finished=row.status==='finished',opponent=person(partner),turn=s.turn_uid===me,head=`<div class="live-game-body"><p>${waiting?(row.player_b===me?`${esc(person(row.player_a).display_name)} invited you. Join to play.`:`Waiting for ${esc(opponent.display_name)} to join…`):finished?`${esc(person(s.winner_uid||me).display_name)} wins!`:turn?'Your turn.':`Waiting for ${esc(opponent.display_name)}…`}</p>${waiting&&row.player_b===me?'<button class="primary" data-live-game-join>Join game</button>':''}`;
 if(row.game_type==='connect')return `${head}${s.winner_uid==='draw'?'<p>It’s a draw!</p>':''}<div class="live-connect-board">${Array.from({length:7},(_,col)=>`<button type="button" data-live-connect-col="${col}" aria-label="Drop in column ${col+1}" ${!turn||waiting||finished?'disabled':''}>${Array.from({length:6},(_,r)=>{const value=s.board?.[r*7+col]||0;return `<i class="live-connect-hole ${value?'player-'+value:''}"></i>`}).join('')}</button>`).join('')}</div><small>Blue: ${esc(person(row.player_a).display_name)} · Coral: ${esc(person(row.player_b).display_name)}</small>${!waiting&&!finished?`<p>${turn?'Choose a column':`Waiting for ${esc(opponent.display_name)} to play`}</p>`:''}</div>`;
 if(row.game_type==='word')return `${head}<div class="live-word-chain">${(s.words||[]).map((word,i)=>`<span>${esc(word)}${i<s.words.length-1?' →':''}</span>`).join(' ')}</div>${!waiting&&!finished&&turn?`<form class="live-arcade-form" data-live-word-form><label>Enter a ${esc(s.theme)} word starting with <b>${esc((s.words?.at(-1)||'').at(-1)?.toUpperCase()||'?')}</b></label><div><input name="word" data-live-word-input maxlength="24" autocomplete="off" required/><button class="primary">Play word</button></div></form>`:''}<small>Theme: ${esc(s.theme||'')}</small></div>`;
 if(row.game_type==='daily'){
  const own=s.guesses?.[me]||[],other=s.guesses?.[partner]||[],board=(guesses,label)=>`<section class="live-daily-player"><b>${label}</b>${Array.from({length:6},(_,r)=>`<div class="word-guess-row">${Array.from({length:5},(_,c)=>{const word=guesses[r]||'',letter=word[c]||'',mark=word?letterMark(word,c,s.answer):'';return `<span class="guess-tile ${mark}">${esc(letter)}</span>`}).join('')}</div>`).join('')}</section>`;
  return `${head}<div class="live-daily-boards">${board(own,'Your guesses')}${board(other,`${esc(opponent.display_name)}’s guesses`)}</div>${!waiting&&!finished&&own.length<6?`<form class="live-arcade-form" data-live-daily-form><div><input name="guess" data-live-daily-input minlength="5" maxlength="5" pattern="[A-Za-z]{5}" autocomplete="off" placeholder="Five-letter word" required/><button class="primary">Guess</button></div></form>`:''}<small>${finished?(s.winner_uid===me?'You solved it first!':`${esc(opponent.display_name)} solved it first.`):'Same daily word for both players · six tries each'}</small></div>`;
 }
 if(row.game_type==='sudoku')return `${head}<div class="live-sudoku-board">${(s.cells||[]).map((n,i)=>`<button type="button" data-live-sudoku-cell="${i}" class="${liveSudokuSelected===i?'selected':''} ${n&&sudokuPuzzle[i]!=='0'?'given':''}" ${!turn||waiting||finished?'disabled':''}>${n||''}</button>`).join('')}</div>${turn&&!waiting&&!finished?`<div class="live-sudoku-numbers">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-live-sudoku-num="${n}">${n}</button>`).join('')}<button type="button" data-live-sudoku-clear>×</button></div>`:''}<small>Take turns filling the shared board. Your progress is saved live.</small></div>`;
 if(row.game_type==='memory')return `${head}<div class="live-memory-board">${(s.cards||[]).map((face,i)=>`<button type="button" data-live-memory-card="${i}" class="${s.matched?.includes(i)?'matched':''}" ${!turn||waiting||finished||s.matched?.includes(i)?'disabled':''}>${s.open?.includes(i)||s.matched?.includes(i)?esc(face):'✦'}</button>`).join('')}</div><small>${s.moves||0} turns · ${Math.floor((s.matched||[]).length/2)} of 8 pairs · ${turn?'Choose a card':`Waiting for ${esc(opponent.display_name)}`}</small></div>`;
 return '';
}
const renderMatchGameBeforeArcade=renderLiveGame;
renderLiveGame=function(){
 const row=liveGameRow;if(!row||['ludo','math'].includes(row.game_type)){renderMatchGameBeforeArcade();return}
 const partner=row.player_a===authUser.id?row.player_b:row.player_a,markup=`<button class="modal-close" data-close>×</button><div class="eyebrow">LIVE ARCADE · TWO PLAYERS</div><h2>${({connect:'Connect Four',word:'Word chain',daily:'Daily word',sudoku:'Sudoku',memory:'Memory match'})[row.game_type]||'Arcade game'}</h2>${liveArcadeBody(row,partner)}`;replaceLiveGameMarkup(markup);
};
document.addEventListener('click',event=>{
 if(event.target.closest('[data-live-arcade-lobby]')){event.preventDefault();event.stopImmediatePropagation();openLiveArcadeLobby();return}
 const col=event.target.closest('[data-live-connect-col]');if(col){event.preventDefault();event.stopImmediatePropagation();playLiveConnect(Number(col.dataset.liveConnectCol));return}
 const cell=event.target.closest('[data-live-sudoku-cell]');if(cell){event.preventDefault();event.stopImmediatePropagation();liveSudokuSelected=Number(cell.dataset.liveSudokuCell);renderLiveGame();return}
 const digit=event.target.closest('[data-live-sudoku-num]');if(digit){event.preventDefault();event.stopImmediatePropagation();playLiveSudoku(Number(digit.dataset.liveSudokuNum));return}
 if(event.target.closest('[data-live-sudoku-clear]')){event.preventDefault();event.stopImmediatePropagation();playLiveSudoku(0);return}
 const memory=event.target.closest('[data-live-memory-card]');if(memory){event.preventDefault();event.stopImmediatePropagation();playLiveMemory(Number(memory.dataset.liveMemoryCard))}
},true);
document.addEventListener('submit',event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;
 if(form.matches('[data-live-word-form]')){event.preventDefault();event.stopImmediatePropagation();playLiveWord(new FormData(form).get('word'))}
 if(form.matches('[data-live-daily-form]')){event.preventDefault();event.stopImmediatePropagation();playLiveDaily(new FormData(form).get('guess'))}
},true);
document.addEventListener('click',event=>{if(event.target.closest('[data-live-game-leave]')){event.preventDefault();event.stopImmediatePropagation();leaveCurrentGameRoom()}},true);

function playLiveConnect(col){
 const row=liveGameRow;if(!row||row.game_type!=='connect'||row.status!=='active'||row.state.turn_uid!==authUser.id)return;const s={...row.state,board:[...row.state.board]},players=gamePlayers(row),player=players.indexOf(authUser.id)+1;let target=-1;
 for(let r=5;r>=0;r--)if(!s.board[r*7+col]){target=r*7+col;break}if(target<0)return;s.board[target]=player;s.moves=(s.moves||0)+1;
 const line=liveConnectLine(s.board,target,player);if(line.length){s.winner_uid=authUser.id;s.winning_cells=line;writeLiveGameState(s,'finished');return}
 if(s.moves>=42){s.winner_uid='draw';s.winning_cells=[];writeLiveGameState(s,'finished');return}s.turn_uid=nextPlayer(players,authUser.id);writeLiveGameState(s,'active');
}
function liveCellPercent(canvas,event){const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))]}
function drawSkribblCanvas(strokes=[]){const canvas=document.querySelector('[data-skribbl-canvas]');if(!canvas)return;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);for(const stroke of strokes){const points=stroke.points||[];if(points.length<1)continue;ctx.beginPath();ctx.lineWidth=stroke.width||5;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=stroke.color||'#263e33';ctx.moveTo(points[0][0]*canvas.width,points[0][1]*canvas.height);for(const p of points.slice(1))ctx.lineTo(p[0]*canvas.width,p[1]*canvas.height);if(points.length===1){ctx.lineTo(points[0][0]*canvas.width+1,points[0][1]*canvas.height+1)}ctx.stroke()}}
function drawLocalSkribblSegment(from,to,color){const canvas=document.querySelector('[data-skribbl-canvas]');if(!canvas)return;const ctx=canvas.getContext('2d');ctx.beginPath();ctx.lineWidth=5;ctx.lineCap='round';ctx.strokeStyle=color;ctx.moveTo(from[0]*canvas.width,from[1]*canvas.height);ctx.lineTo(to[0]*canvas.width,to[1]*canvas.height);ctx.stroke()}
document.addEventListener('pointerdown',event=>{const canvas=event.target.closest('[data-skribbl-canvas]');if(!canvas||liveGameRow?.state?.artist_uid!==authUser.id||!liveGameRow.state.word)return;canvas.setPointerCapture?.(event.pointerId);const point=liveCellPercent(canvas,event);liveSkribblPointer={pointerId:event.pointerId,color:$('[data-skribbl-color]')?.value||'#263e33',points:[point],last:point};event.preventDefault()});
document.addEventListener('pointermove',event=>{if(!liveSkribblPointer||event.pointerId!==liveSkribblPointer.pointerId)return;const canvas=document.querySelector('[data-skribbl-canvas]');if(!canvas)return;const point=liveCellPercent(canvas,event);drawLocalSkribblSegment(liveSkribblPointer.last,point,liveSkribblPointer.color);liveSkribblPointer.points.push(point);liveSkribblPointer.last=point});
document.addEventListener('pointerup',async event=>{if(!liveSkribblPointer||event.pointerId!==liveSkribblPointer.pointerId)return;const stroke=liveSkribblPointer;liveSkribblPointer=null;const row=liveGameRow;if(!row||row.game_type!=='skribbl')return;await writeLiveGameState({...row.state,strokes:[...(row.state.strokes||[]),{points:stroke.points,color:stroke.color,width:5}]},row.status)});
async function startNewLiveSessionWithPlayers(row){
 const previous=gamePlayers(row),host=authUser.id,others=previous.filter(id=>id!==host),limit=gamePlayerLimit(row.game_type);
 if(!others.length){toast('Invite a friend before starting a rematch');return}
 const players=[host,...others].slice(0,limit),initial=makeInitialGameState(row.game_type,host,players[1]);initial.players=players;initial.invited_players=players.slice(1);
 const {data,error}=await sb.from('game_sessions').insert({player_a:host,player_b:players[1],game_type:row.game_type,state:initial,status:'waiting'}).select('*').single();
 if(error){toast(error.message);return}
 const participants=players.map((id,index)=>({game_id:data.id,user_id:id,invited_by:host,status:index===0?'joined':'invited'}));
 const {error:participantError}=await sb.from('game_participants').insert(participants);if(participantError){toast(participantError.message);return}
 liveGameRow=data;watchLiveGame(data.id);renderLiveGame();
}
async function inviteLiveGamePlayer(){
 const row=liveGameRow,target=$('[data-live-invite-user]')?.value;if(!row||!target)return;const s={...row.state,invited_players:[...(row.state.invited_players||[]),target]};
 if(!await writeLiveGameState(s,row.status))return;
 const {error}=await sb.from('game_participants').insert({game_id:row.id,user_id:target,invited_by:authUser.id,status:'invited'});
 if(error){const rollback={...liveGameRow.state,invited_players:(liveGameRow.state.invited_players||[]).filter(id=>id!==target)};await writeLiveGameState(rollback,row.status);toast(error.message);return}toast('Game invitation sent');
}
joinLiveGame=async function(){
 const row=liveGameRow;if(!row||!authUser)return;const initialInvite=row.player_b===authUser.id&&row.status==='waiting',additionalInvite=(row.state.invited_players||[]).includes(authUser.id);if(!initialInvite&&!additionalInvite)return;
 const {data,error}=await sb.from('game_participants').update({status:'joined'}).eq('game_id',row.id).eq('user_id',authUser.id).eq('status','invited').select('user_id').maybeSingle();if(error){toast(error.message);return}if(!data){toast('Getting your invitation ready…');setTimeout(()=>joinLiveGame(),400);return}
 const players=gamePlayers(row);if(!players.includes(authUser.id))players.push(authUser.id);const next={...row.state,players,invited_players:(row.state.invited_players||[]).filter(id=>id!==authUser.id),turn_uid:row.state.turn_uid||row.player_a};await writeLiveGameState(next,'active');
};
rematchLiveGame=async function(){const row=liveGameRow;if(!row)return;if(['ludo','math'].includes(row.game_type)){await rematchMatchGameBase();return}await startNewLiveSessionWithPlayers(row)};

function setGuessPrompt(form){const row=liveGameRow,s={...row.state},word=String(form.get('word')||'').trim().toLowerCase(),hint=String(form.get('hint')||'').trim();if(row.game_type!=='guess'||s.setter_uid!==authUser.id||!word||!hint)return;s.word=word;s.hint=hint;s.attempts={};s.round_result=null;writeLiveGameState(s,'active')}
function finishGuessRound(s,row,solvedBy){s.round_result={answer:s.word,solved_by:solvedBy||null};if(solvedBy){s.scores={...s.scores,[s.setter_uid]:(s.scores[s.setter_uid]||0)+1,[solvedBy]:(s.scores[solvedBy]||0)+1}}if(s.round>=10){const entries=Object.entries(s.scores),high=Math.max(...entries.map(([,score])=>score)),leaders=entries.filter(([,score])=>score===high).map(([id])=>id);s.winner_uid=leaders.length===1?leaders[0]:'draw';return 'finished'}return 'active'}
function submitGuess(value){const row=liveGameRow,s={...row.state,attempts:{...(row.state.attempts||{})}},me=authUser.id,guess=String(value||'').trim().toLowerCase();if(row.game_type!=='guess'||row.status!=='active'||!s.word||s.setter_uid===me||s.round_result||!guess)return;const attempts=s.attempts[me]||0;if(attempts>=3)return;s.attempts[me]=attempts+1;if(guess===s.word){const status=finishGuessRound(s,row,me);writeLiveGameState(s,status);return}const guessers=gamePlayers(row).filter(id=>id!==s.setter_uid),allOut=guessers.every(id=>(s.attempts[id]||0)>=3);const status=allOut?finishGuessRound(s,row,null):'active';writeLiveGameState(s,status)}
function nextGuessRound(){const row=liveGameRow,s=row?.state;if(!row||row.game_type!=='guess'||!s?.round_result||row.status==='finished')return;const players=gamePlayers(row),nextRound=s.round+1;writeLiveGameState({...s,round:nextRound,setter_uid:nextPlayer(players,s.setter_uid),word:null,hint:null,attempts:{},round_result:null},'active')}
function setSkribblWord(value){const row=liveGameRow,s={...row.state},word=String(value||'').trim();if(row.game_type!=='skribbl'||s.artist_uid!==authUser.id||!word)return;s.word=word;s.strokes=[];s.guessed=[];s.round_result=null;writeLiveGameState(s,'active')}
function submitSkribblGuess(value){const row=liveGameRow,s={...row.state,scores:{...row.state.scores},guessed:[...(row.state.guessed||[])]},guess=String(value||'').trim().toLowerCase();if(row.game_type!=='skribbl'||row.status!=='active'||!s.word||s.artist_uid===authUser.id||s.guessed.includes(authUser.id)||!guess)return;if(guess!==s.word.toLowerCase())return toast('Not quite; keep looking at the drawing.');s.guessed.push(authUser.id);s.scores[authUser.id]=(s.scores[authUser.id]||0)+1;const all=gamePlayers(row).filter(id=>id!==s.artist_uid).every(id=>s.guessed.includes(id));if(all){s.round_result=`The word was ${s.word}.`;if(s.round>=10){const high=Math.max(...Object.values(s.scores),0),leaders=Object.keys(s.scores).filter(id=>(s.scores[id]||0)===high);s.winner_uid=leaders.length===1?leaders[0]:'draw';writeLiveGameState(s,'finished');return}}writeLiveGameState(s,'active')}
function nextSkribblRound(){const row=liveGameRow,s=row?.state;if(!row||row.game_type!=='skribbl'||!s?.round_result||row.status==='finished')return;const players=gamePlayers(row),round=s.round+1;if(round>10){const scores=s.scores||{},high=Math.max(...Object.values(scores),0),leaders=Object.keys(scores).filter(id=>(scores[id]||0)===high);writeLiveGameState({...s,winner_uid:leaders.length===1?leaders[0]:'draw'},'finished');return}writeLiveGameState({...s,round,artist_uid:nextPlayer(players,s.artist_uid),word:null,strokes:[],guessed:[],round_result:null},'active')}
function castMostLikelyVote(id){const row=liveGameRow,s={...row.state,votes:{...(row.state.votes||{})}};if(row.game_type!=='mostlikely'||row.status!=='active'||s.votes[authUser.id]||!gamePlayers(row).includes(id))return;s.votes[authUser.id]=id;writeLiveGameState(s,'active')}
function nextMostLikelyRound(){const row=liveGameRow,s=row?.state;if(!row||row.game_type!=='mostlikely'||Object.keys(s.votes||{}).length<gamePlayers(row).length)return;const round=(s.round||1)+1;writeLiveGameState({...s,round,prompt:mostLikelyPrompts[(round-1)%mostLikelyPrompts.length],votes:{}},'active')}
function chooseTruthOrDare(type){const row=liveGameRow,s={...row?.state};if(!row||row.game_type!=='truth'||s.turn_uid!==authUser.id||!['truth','dare'].includes(type))return;const prompts=type==='truth'?truthPrompts:darePrompts;s.prompt_type=type;s.prompt=prompts[Math.floor(Math.random()*prompts.length)];writeLiveGameState(s,'active')}
function finishTruthOrDare(){const row=liveGameRow,s={...row?.state};if(!row||row.game_type!=='truth'||s.turn_uid!==authUser.id)return;if(!s.prompt_type){toast('Choose Truth or Dare first');return}s.turn_uid=nextPlayer(gamePlayers(row),authUser.id);s.round=(s.round||1)+1;s.prompt='Choose Truth or Dare';s.prompt_type='';writeLiveGameState(s,'active')}
const ticTacToeLines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function playLiveTicTacToe(index){const row=liveGameRow,s={...row.state,board:[...row.state.board]};if(row.game_type!=='tictactoe'||row.status!=='active'||s.turn_uid!==authUser.id||s.board[index])return;const players=gamePlayers(row),mark=authUser.id===players[0]?'X':'O';s.board[index]=mark;const line=ticTacToeLines.find(cells=>cells.every(cell=>s.board[cell]===mark));if(line){s.winner_uid=authUser.id;s.winning_cells=line;writeLiveGameState(s,'finished');return}if(s.board.every(Boolean)){s.winner_uid='draw';s.winning_cells=[];writeLiveGameState(s,'finished');return}s.turn_uid=nextPlayer(players,authUser.id);writeLiveGameState(s,'active')}
function playLiveMemory(index){
 const row=liveGameRow;if(!row||row.game_type!=='memory'||row.status!=='active'||row.state.turn_uid!==authUser.id)return;const s={...row.state,open:[...(row.state.open||[])],matched:[...(row.state.matched||[])]};if(s.matched.includes(index))return;if(s.open.length===2)return;s.open.push(index);
 if(s.open.length===2){s.moves=(s.moves||0)+1;const [a,b]=s.open;if(s.cards[a]===s.cards[b]){s.matched.push(a,b);s.open=[];s.turn_uid=nextPlayer(gamePlayers(row),authUser.id);if(s.matched.length===s.cards.length){s.winner_uid=authUser.id;writeLiveGameState(s,'finished');return}}else{s.mismatch_until=Date.now()+950;s.turn_uid=nextPlayer(gamePlayers(row),authUser.id)}}writeLiveGameState(s,'active');
}
document.addEventListener('click',event=>{
 const vote=event.target.closest('[data-mostlikely-vote]');if(vote){event.preventDefault();event.stopImmediatePropagation();castMostLikelyVote(vote.dataset.mostlikelyVote);return}
 if(event.target.closest('[data-skribbl-clear]')){event.preventDefault();event.stopImmediatePropagation();const row=liveGameRow;if(row?.game_type==='skribbl'&&row.state.artist_uid===authUser.id)writeLiveGameState({...row.state,strokes:[]},row.status);return}
 const type=event.target.closest('[data-truth-type]');if(type){event.preventDefault();event.stopImmediatePropagation();chooseTruthOrDare(type.dataset.truthType);return}
 if(event.target.closest('[data-truth-done]')){event.preventDefault();event.stopImmediatePropagation();finishTruthOrDare()}
},true);

async function playLiveConnect(col){
 const row=liveGameRow;if(!row||row.game_type!=='connect'||row.status!=='active'||row.state.turn_uid!==authUser.id)return;
 const s={...row.state,board:[...row.state.board]},player=authUser.id===row.player_a?1:2;let target=-1;for(let r=5;r>=0;r--)if(!s.board[r*7+col]){target=r*7+col;break}if(target<0)return;s.board[target]=player;s.moves=(s.moves||0)+1;
 if(connectWon(s.board,target,player)){s.winner_uid=authUser.id;await writeLiveGameState(s,'finished');return}if(s.moves>=42){s.winner_uid='draw';await writeLiveGameState(s,'finished');return}s.turn_uid=authUser.id===row.player_a?row.player_b:row.player_a;await writeLiveGameState(s,'active');
}
async function playLiveWord(value){
 const row=liveGameRow,s={...(row?.state||{})},word=String(value||'').trim().toLowerCase(),bank=chainThemes[s.theme]?.map(x=>x.toLowerCase())||[],last=s.words?.at(-1)?.at(-1);
 if(!row||row.game_type!=='word'||row.status!=='active'||s.turn_uid!==authUser.id)return;
 if(!word||!/^[a-z]+$/.test(word)||!bank.includes(word)||word[0]!==last||(s.used||[]).includes(word)){toast(`Use an unused ${s.theme} word beginning with ${String(last||'').toUpperCase()}`);return}
 s.words=[...s.words,word];s.used=[...s.used,word];s.turn_uid=authUser.id===row.player_a?row.player_b:row.player_a;await writeLiveGameState(s,'active');
}
async function playLiveDaily(value){
 const row=liveGameRow,s={...(row?.state||{}),guesses:{...(row?.state?.guesses||{})}},guess=String(value||'').trim().toLowerCase();if(!row||row.game_type!=='daily'||row.status!=='active'||guess.length!==5||!/^[a-z]{5}$/.test(guess))return;
 const own=[...(s.guesses[authUser.id]||[])];if(own.length>=6||s.winner_uid)return;own.push(guess);s.guesses[authUser.id]=own;if(guess===s.answer){s.winner_uid=authUser.id;await writeLiveGameState(s,'finished');return}await writeLiveGameState(s,'active');
}
async function playLiveSudoku(number){
 const row=liveGameRow;if(!row||row.game_type!=='sudoku'||row.status!=='active'||row.state.turn_uid!==authUser.id||liveSudokuSelected<0)return;const s={...row.state,cells:[...row.state.cells]},index=liveSudokuSelected;if(sudokuPuzzle[index]!=='0')return;s.cells[index]=number;liveSudokuSelected=-1;if(s.cells.every((v,i)=>v===Number(sudokuSolution[i]))){s.winner_uid=authUser.id;await writeLiveGameState(s,'finished');return}s.turn_uid=authUser.id===row.player_a?row.player_b:row.player_a;await writeLiveGameState(s,'active');
}
async function playLiveMemory(index){
 const row=liveGameRow;if(!row||row.game_type!=='memory'||row.status!=='active'||row.state.turn_uid!==authUser.id)return;const s={...row.state,open:[...(row.state.open||[])],matched:[...(row.state.matched||[])]};if(s.matched.includes(index))return;
 if(s.open.length===2)s.open=[];if(s.open.includes(index))return;s.open.push(index);
 if(s.open.length===2){s.moves=(s.moves||0)+1;const [a,b]=s.open;if(s.cards[a]===s.cards[b]){s.matched.push(a,b);s.open=[];if(s.matched.length===s.cards.length){s.winner_uid=authUser.id;await writeLiveGameState(s,'finished');return}}s.turn_uid=authUser.id===row.player_a?row.player_b:row.player_a}
 await writeLiveGameState(s,'active');
}
document.addEventListener('click',event=>{const start=event.target.closest('[data-live-game-start]');if(start&&['ludo','math'].includes(start.dataset.liveGameStart)&&!state.matched.some(p=>p.id===start.dataset.id)){event.preventDefault();event.stopImmediatePropagation();toast('Ludo and Math are only available with your active Match Vibe partner')}},true);

const mostLikelyPrompts=["Who is most likely to get lost using GPS?","Who is most likely to laugh at the wrong moment?","Who is most likely to plan a trip at midnight?","Who is most likely to become famous?","Who is most likely to forget why they entered a room?","Who is most likely to adopt every stray animal?","Who is most likely to start a group chat for one plan?","Who is most likely to bring snacks for everyone?","Who is most likely to reply three days later with a perfect answer?","Who is most likely to turn a small story into a long one?"];
const truthPrompts=["What is a small thing that always makes your day better?","What is a harmless thing you are surprisingly competitive about?","What is one promise you want to keep this year?","What is a memory that makes you laugh every time?","What is a skill you wish you had learned sooner?"];
const darePrompts=["Show the last photo in your camera roll and tell its story.","Send the group your best dramatic reading of a text message.","Draw your favorite food with your eyes closed.","Let the other player choose your next profile status for ten minutes.","Describe your day using only three emojis."];
function gamePlayers(row){return row?.state?.players?.length?row.state.players:[row.player_a,row.player_b].filter(Boolean)}
function nextPlayer(players,id){return players[(Math.max(0,players.indexOf(id))+1)%players.length]}
function gamePlayerLimit(type){return type==='tictactoe'?2:4}
function inviteSlotMarkup(row){const players=gamePlayers(row),invited=row.state?.invited_players||[],left=row.state?.left_players||[],limit=gamePlayerLimit(row.game_type);if(row.status==='finished'||!players.includes(authUser.id)||players.length+invited.length>=limit)return '';const choices=gameBuddyList('arcade').filter(p=>!players.includes(p.id)&&!invited.includes(p.id)&&!left.includes(p.id));if(!choices.length)return '';return `<div class="live-arcade-invite-control"><select data-live-invite-user><option value="">Invite a friend</option>${choices.map(p=>`<option value="${p.id}">${esc(p.display_name)}</option>`).join('')}</select><button class="secondary" data-live-invite>Invite</button><small>${players.length+invited.length}/${limit} players</small></div>`}
function liveWinnerText(row){const winner=row.state?.winner_uid;if(winner==='draw')return 'It is a draw.';return winner?`${esc(person(winner).display_name)} wins!`:''}
function liveConnectLine(board,index,player){const r=Math.floor(index/7),c=index%7;for(const[dr,dc]of [[0,1],[1,0],[1,1],[1,-1]]){const line=[index];for(const direction of [-1,1]){let y=r+dr*direction,x=c+dc*direction;while(y>=0&&y<6&&x>=0&&x<7&&board[y*7+x]===player){line.push(y*7+x);y+=dr*direction;x+=dc*direction}}if(line.length>=4)return line.slice(0,4)}return []}
let memoryFlipTimer=null,memoryAnimationUntil=new Map(),liveSkribblPointer=null;
function scheduleMemoryUnflip(row){clearTimeout(memoryFlipTimer);const s=row.state||{};if(!s.mismatch_until||!s.open?.length)return;const wait=Math.max(0,s.mismatch_until-Date.now());memoryFlipTimer=setTimeout(async()=>{const current=liveGameRow;if(!current||current.id!==row.id||current.state.mismatch_until!==s.mismatch_until||current.state.turn_uid!==authUser.id)return;await writeLiveGameState({...current.state,open:[],mismatch_until:null},current.status)},wait)}
function markMemoryAnimation(oldRow,newRow){if(oldRow?.id!==newRow?.id){memoryAnimationUntil.clear();return}const before=oldRow?.state?.open||[],after=newRow?.state?.open||[],oldMatches=oldRow?.state?.matched||[],newMatches=newRow?.state?.matched||[];for(const index of after)if(!before.includes(index)||newMatches.includes(index)&&!oldMatches.includes(index))memoryAnimationUntil.set(index,{kind:'flip',until:Date.now()+450});for(const index of before)if(!after.includes(index))memoryAnimationUntil.set(index,{kind:'unflip',until:Date.now()+450})}
const renderLiveArcadeBase=renderLiveGame;
liveArcadeBody=function(row,partner){
 const s=row.state||{},me=authUser.id,players=gamePlayers(row),initialInvite=row.status==='waiting'&&row.player_b===me,additionalInvite=(s.invited_players||[]).includes(me),waiting=row.status!=='finished'&&(row.status==='waiting'||additionalInvite),finished=row.status==='finished',turn=s.turn_uid===me,playerIndex=players.indexOf(me),winner=liveWinnerText(row),status=waiting?(initialInvite||additionalInvite?'Join the invitation to start.':'Waiting for your friend to join.'):(winner|| (turn?'Your turn.':`Waiting for ${esc(person(s.turn_uid).display_name)}.`)),head=`<div class="live-game-body"><p>${status}</p>${initialInvite||additionalInvite?'<button class="primary" data-live-game-join>Join game</button>':''}`;
 const invite=inviteSlotMarkup(row);
 if(row.game_type==='connect'){
  const winning=new Set(s.winning_cells||[]),colors=['player-1','player-2','player-3','player-4'];
  return `${head}<div class="live-connect-board">${Array.from({length:7},(_,col)=>`<button type="button" data-live-connect-col="${col}" aria-label="Drop in column ${col+1}" ${!turn||waiting||finished?'disabled':''}>${Array.from({length:6},(_,r)=>{const index=r*7+col,value=s.board?.[index]||0;return `<i class="live-connect-hole ${value?colors[value-1]:''} ${winning.has(index)?'winning':''}"></i>`}).join('')}</button>`).join('')}</div><small>${players.map((id,i)=>`${colors[i]} ${esc(person(id).display_name)}`).join(' · ')}</small>${finished?`<button class="primary" data-live-game-rematch>Play another</button>`:''}${invite}</div>`;
 }
 if(row.game_type==='guess'){
  const setter=s.setter_uid,attempts=s.attempts||{},guessed=me!==setter,tries=attempts[me]||0,roundDone=!!s.round_result;
  const prompt=waiting?(row.player_b===me?'<p>Join to begin the ten-round word game.</p>':''):!s.word&&me===setter?`<form class="live-arcade-form" data-guess-prompt><label>Choose a word and give a hint</label><input name="word" maxlength="24" required placeholder="Secret word"/><input name="hint" maxlength="100" required placeholder="Hint for the other players"/><button class="primary">Start round ${s.round} of 10</button></form>`:!s.word?`<p>${esc(person(setter).display_name)} is choosing a word and hint…</p>`:`<p><b>Hint:</b> ${esc(s.hint||'')}</p>${roundDone?`<p>${s.round_result.solved_by?`${esc(person(s.round_result.solved_by).display_name)} guessed it!`:`No one guessed it. The word was ${esc(s.word)}.`}</p>${finished?'<p>Ten rounds complete. Final scores are shown above.</p>':'<button class="primary" data-guess-next>Next round</button>'}`:guessed&&tries<3?`<form class="live-arcade-form" data-guess-answer><label>Guess ${tries+1} of 3</label><input name="guess" maxlength="24" required placeholder="Your guess"/><button class="primary">Submit guess</button></form>`:guessed?'<p>You used all three guesses. Waiting for the other players…</p>':`<p>Your word is hidden from you while friends guess. ${Object.values(attempts).reduce((a,b)=>a+b,0)} guesses so far.</p>`}`;
  return `${head}<div class="live-round-score">Round ${s.round||1} of 10 · ${players.map(id=>`${esc(person(id).display_name)} ${s.scores?.[id]||0}`).join(' · ')}</div>${prompt}${s.word&&!roundDone?`<small>${guessed?'Three chances per player.':'Your hint is visible to the guessers.'}</small>`:''}${invite}</div>`;
 }
 if(row.game_type==='skribbl'){
  const artist=s.artist_uid===me,ready=!!s.word,canGuess=ready&&!artist&&!s.guessed?.includes(me)&&!finished;
  return `${head}<div class="live-round-score">Round ${s.round||1} of 10 · ${players.map(id=>`${esc(person(id).display_name)} ${s.scores?.[id]||0}`).join(' · ')}</div>${!ready&&artist?'<form class="live-arcade-form" data-skribbl-word><label>Pick a word for everyone to draw</label><input name="word" maxlength="32" required placeholder="Word to draw"/><button class="primary">Start drawing</button></form>':''}${!ready&&!artist?`<p>${esc(person(s.artist_uid).display_name)} is choosing a word…</p>`:''}${ready?`<p>${artist?`Your word: <b>${esc(s.word)}</b> — draw it below.`:`${esc(person(s.artist_uid).display_name)} is drawing. Guess the word!`}</p><canvas class="live-skribbl-canvas" width="640" height="360" data-skribbl-canvas></canvas>${artist?'<div class="live-draw-tools"><label>Color <input type="color" data-skribbl-color value="#263e33"></label><button class="secondary" data-skribbl-clear>Clear drawing</button></div>':''}${canGuess?'<form class="live-arcade-form" data-skribbl-guess><input name="guess" required placeholder="Your guess"/><button class="primary">Guess</button></form>':''}${s.round_result?`<p>${esc(s.round_result)}</p>${finished?'<p>Ten rounds complete. Final scores are shown above.</p>':'<button class="primary" data-skribbl-next>Next round</button>'}`:''}`:''}${invite}</div>`;
 }
 if(row.game_type==='memory'){
  if(s.mismatch_until)scheduleMemoryUnflip(row);
  const cards=(s.cards||[]).map((face,i)=>{const open=s.open?.includes(i),matched=s.matched?.includes(i),anim=memoryAnimationUntil.get(i),animClass=anim&&anim.until>Date.now()?` ${anim.kind}`:'';return `<button type="button" data-live-memory-card="${i}" class="${matched?'matched':''}${open?' revealed':''}${animClass}" ${!turn||waiting||finished||matched||open?'disabled':''}><span class="live-memory-inner"><span class="live-memory-front">✦</span><span class="live-memory-back">${esc(face)}</span></span></button>`}).join('');
  return `${head}<div class="live-round-score">${s.moves||0} turns · ${Math.floor((s.matched||[]).length/2)} of 8 pairs · ${turn?'Choose a card':`Waiting for ${esc(person(s.turn_uid).display_name)}`}</div><div class="live-memory-board">${cards}</div>${finished?'<button class="primary" data-live-game-rematch>Play another</button>':''}${invite}</div>`;
 }
 if(row.game_type==='mostlikely'){
  const votes=s.votes||{},didVote=Object.hasOwn(votes,me),results=Object.values(votes).length===players.length;
  const tally={};for(const id of Object.values(votes))tally[id]=(tally[id]||0)+1;
  return `${head}<div class="live-round-score">Round ${s.round||1}</div><h3 class="live-mostlikely-prompt">${esc(s.prompt||mostLikelyPrompts[0])}</h3><div class="live-mostlikely-options">${players.map(id=>`<button type="button" data-mostlikely-vote="${id}" ${didVote||waiting||finished?'disabled':''}>${esc(person(id).display_name)}${results?` · ${tally[id]||0}`:''}</button>`).join('')}</div>${didVote&&!results?'<small>Vote saved. Waiting for everyone else…</small>':''}${results?'<button class="primary" data-mostlikely-next>Next situation</button>':''}${invite}</div>`;
 }
 if(row.game_type==='truth'){
  return `${head}<div class="live-round-score">${esc(person(s.turn_uid).display_name)}’s turn · Round ${s.round||1}</div><h3 class="live-truth-prompt">${esc(s.prompt||'Choose truth or dare')}</h3>${turn&&!waiting&&!finished?`<div class="live-truth-actions"><button class="secondary" data-truth-type="truth">Truth</button><button class="secondary" data-truth-type="dare">Dare</button><button class="primary" data-truth-done>Done</button></div>`:''}${invite}</div>`;
 }
 if(row.game_type==='tictactoe'){
  return `${head}<div class="live-tictactoe-board">${(s.board||Array(9).fill('')).map((v,i)=>`<button data-tictactoe-cell="${i}" class="${s.winning_cells?.includes(i)?'winning':''}" ${!turn||waiting||finished||v?'disabled':''}>${v||''}</button>`).join('')}</div><small>${esc(person(players[0]).display_name)}: X · ${esc(person(players[1]).display_name)}: O</small>${finished?'<button class="primary" data-live-game-rematch>Play another</button>':''}${invite}</div>`;
 }
 return '';
};
renderLiveGame=function(){
 const row=liveGameRow;if(!row)return;if(['ludo','math'].includes(row.game_type)){renderMatchGameBeforeArcade();return}
 const partner=row.player_a===authUser.id?row.player_b:row.player_a,title={connect:'Connect Four',guess:'Guess the word',memory:'Memory match',skribbl:'Skribbl.io',mostlikely:"Who's Most Likely To",truth:'Truth or Dare',tictactoe:'Tic-Tac-Toe'}[row.game_type]||'Arcade game';
 const old=window._lastArcadeRow;markMemoryAnimation(old,row);window._lastArcadeRow=row;
 const markup=`<button class="modal-close" data-close>×</button><div class="eyebrow">LIVE ARCADE · ${gamePlayers(row).length} PLAYER${gamePlayers(row).length===1?'':'S'}</div><h2>${title}</h2>${liveArcadeBody(row,partner)}`;replaceLiveGameMarkup(markup);
 if(row.game_type==='skribbl'&&row.state?.strokes)drawSkribblCanvas(row.state.strokes);
};
let liveRoomLeaveTimer=null,closingRoomIds=new Set();
function clearLiveRoomLeaveTimer(){clearInterval(liveRoomLeaveTimer);liveRoomLeaveTimer=null}
function finishClosingGameRoom(id){if(closingRoomIds.has(id))return;closingRoomIds.add(id);const close=async()=>{const {data,error}=await sb.rpc('close_left_game_room',{room_id:id});if(error){console.warn('Could not remove the closed game room',error);setTimeout(close,1000);return}if(!data){setTimeout(close,1000);return}closingRoomIds.delete(id);if(liveGameRow?.id===id)liveGameRow=null;document.querySelector('.modal-backdrop')?.remove()};close()}
function scheduleLiveRoomRemoval(row){clearLiveRoomLeaveTimer();const id=row.id,closeAt=Date.parse(row.state?.room_leave?.close_at||'');if(!Number.isFinite(closeAt))return;const tick=()=>{if(liveGameRow?.id!==id){clearLiveRoomLeaveTimer();return}const seconds=Math.max(0,Math.ceil((closeAt-Date.now())/1000));document.querySelectorAll('[data-room-close-countdown]').forEach(node=>node.textContent=String(seconds));if(seconds===0){clearLiveRoomLeaveTimer();finishClosingGameRoom(id)}};tick();liveRoomLeaveTimer=setInterval(tick,250)}
function gameRoomTitle(type){return ({ludo:'Ludo race',math:'First-answer math',connect:'Connect Four',guess:'Guess the word',memory:'Memory match',skribbl:'Skribbl.io',mostlikely:"Who's Most Likely To",truth:'Truth or Dare',tictactoe:'Tic-Tac-Toe'})[type]||'Arcade game'}
const renderGameBeforeLeaveRoom=renderLiveGame;
renderLiveGame=function(){
 const row=liveGameRow;if(!row)return;
 if(row.state?.room_leave){scheduleLiveRoomRemoval(row);if(row.state.room_leave.user_id===authUser.id){document.querySelector('.modal-backdrop')?.remove();return}const leaver=person(row.state.room_leave.user_id),closeAt=Date.parse(row.state.room_leave.close_at),seconds=Math.max(0,Math.ceil((closeAt-Date.now())/1000)),markup=`<button class="modal-close" data-close aria-label="Close notice">×</button><div class="eyebrow">ROOM CLOSING</div><div class="room-left-card"><div class="room-left-icon">↗</div><h2>${esc(leaver.display_name)} left the room</h2><p>This two-player room will be removed in <b><span data-room-close-countdown>${seconds}</span> seconds</b>.</p><div class="room-left-progress"><i></i></div><small>You can start a new game together later.</small></div>`;replaceLiveGameMarkup(markup);const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()};return}
 clearLiveRoomLeaveTimer();
 if(['ludo','math'].includes(row.game_type)){renderGameBeforeLeaveRoom();const host=document.querySelector('.modal-backdrop .modal');if(host){host.querySelector('.modal-close')?.removeAttribute('data-close');host.querySelector('.modal-close')?.setAttribute('data-live-game-leave','');const body=host.querySelector('.live-game-body');if(body&&!body.querySelector('[data-live-game-leave]'))body.insertAdjacentHTML('beforeend','<button class="secondary live-room-leave" data-live-game-leave>Leave room</button>');const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()}}return}
 const partner=row.player_a===authUser.id?row.player_b:row.player_a,title=gameRoomTitle(row.game_type),old=window._lastArcadeRow;markMemoryAnimation(old,row);window._lastArcadeRow=row;
 const body=liveArcadeBody(row,partner).replace(/<\/div>$/,'<button class="secondary live-room-leave" data-live-game-leave>Leave room</button></div>');
 const markup=`<button class="modal-close" data-live-game-leave aria-label="Leave game room">×</button><div class="eyebrow">LIVE ARCADE · ${gamePlayers(row).length} PLAYER${gamePlayers(row).length===1?'':'S'}</div><h2>${title}</h2>${body}`;replaceLiveGameMarkup(markup);const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()};if(row.game_type==='skribbl'&&row.state?.strokes)drawSkribblCanvas(row.state.strokes);
};
async function leaveCurrentGameRoom(){const row=liveGameRow;if(!row||!authUser)return;const {data,error}=await sb.rpc('leave_game_room',{room_id:row.id});if(error){toast(error.message);return}liveGameRow={...row,state:data?.state||row.state};if(data?.closing){scheduleLiveRoomRemoval(liveGameRow);document.querySelector('.modal-backdrop')?.remove();toast('You left the room. It will close in five seconds.');return}clearLiveRoomLeaveTimer();liveGameRow=null;document.querySelector('.modal-backdrop')?.remove();toast('You left the room. The remaining players can invite another friend.')}
function joinLiveGame(){
 const row=liveGameRow;if(!row||!authUser)return;
 const isFirstInvite=row.player_b===authUser.id&&row.status==='waiting',invited=row.state.invited_players?.includes(authUser.id);if(!isFirstInvite&&!invited)return;
 (async()=>{const {data,error}=await sb.from('game_participants').update({status:'joined'}).eq('game_id',row.id).eq('user_id',authUser.id).eq('status','invited').select('user_id').maybeSingle();if(error){toast(error.message);return}if(!data){toast('Getting your invitation ready…');setTimeout(()=>joinLiveGame(),400);return}const players=gamePlayers(row);if(!players.includes(authUser.id))players.push(authUser.id);const stateNext={...row.state,players,invited_players:(row.state.invited_players||[]).filter(id=>id!==authUser.id),turn_uid:row.state.turn_uid||row.player_a};await writeLiveGameState(stateNext,'active')})();
}
function rematchLiveGame(){const row=liveGameRow;if(!row)return;if(['ludo','math'].includes(row.game_type)){rematchMatchGameBase();return}startLiveGame(row.game_type,row.player_a===authUser.id?row.player_b:row.player_a)}
async function inviteLiveGamePlayer(){
 const row=liveGameRow,target=$('[data-live-invite-user]')?.value;if(!row||!target)return;const s={...row.state,invited_players:[...(row.state.invited_players||[]),target]};
 if(!await writeLiveGameState(s,row.status))return;
 const {error}=await sb.from('game_participants').insert({game_id:row.id,user_id:target,invited_by:authUser.id,status:'invited'});
 if(error){const rollback={...liveGameRow.state,invited_players:(liveGameRow.state.invited_players||[]).filter(id=>id!==target)};await writeLiveGameState(rollback,row.status);toast(error.message);return}toast('Game invitation sent');
}
document.addEventListener('click',event=>{
 const target=event.target.closest('[data-live-guess-lobby]');if(target){event.preventDefault();event.stopImmediatePropagation();openLiveArcadeLobby();return}
 if(event.target.closest('[data-live-invite]')){event.preventDefault();event.stopImmediatePropagation();inviteLiveGamePlayer();return}
 const connect=event.target.closest('[data-live-connect-col]');if(connect){event.preventDefault();event.stopImmediatePropagation();playLiveConnect(Number(connect.dataset.liveConnectCol));return}
 const cell=event.target.closest('[data-tictactoe-cell]');if(cell){event.preventDefault();event.stopImmediatePropagation();playLiveTicTacToe(Number(cell.dataset.tictactoeCell));return}
 const vote=event.target.closest('[data-mostlikely-vote]');if(vote){event.preventDefault();event.stopImmediatePropagation();castMostLikelyVote(vote.dataset.mostlikelyVote);return}
 if(event.target.closest('[data-mostlikely-next]')){event.preventDefault();event.stopImmediatePropagation();nextMostLikelyRound();return}
 const truth=event.target.closest('[data-truth-type]');if(truth){event.preventDefault();event.stopImmediatePropagation();chooseTruthOrDare(truth.dataset.truthType);return}
 if(event.target.closest('[data-truth-done]')){event.preventDefault();event.stopImmediatePropagation();finishTruthOrDare();return}
 if(event.target.closest('[data-guess-next]')){event.preventDefault();event.stopImmediatePropagation();nextGuessRound();return}
 if(event.target.closest('[data-skribbl-next]')){event.preventDefault();event.stopImmediatePropagation();nextSkribblRound();return}
 if(event.target.closest('[data-live-game-rematch]')){event.preventDefault();event.stopImmediatePropagation();rematchLiveGame()}
},true);
document.addEventListener('submit',event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;
 if(form.matches('[data-guess-prompt]')){event.preventDefault();event.stopImmediatePropagation();setGuessPrompt(new FormData(form))}
 if(form.matches('[data-guess-answer]')){event.preventDefault();event.stopImmediatePropagation();submitGuess(new FormData(form).get('guess'))}
 if(form.matches('[data-skribbl-word]')){event.preventDefault();event.stopImmediatePropagation();setSkribblWord(new FormData(form).get('word'))}
 if(form.matches('[data-skribbl-guess]')){event.preventDefault();event.stopImmediatePropagation();submitSkribblGuess(new FormData(form).get('guess'))}
},true);
