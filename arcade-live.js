/* Turn-based arcade sessions shared with one friend through game_sessions. */
function makeInitialGameState(kind,playerA,playerB){
 if(kind==='ludo')return {turn_uid:playerA,positions:{[playerA]:0,[playerB]:0},last_roll:null,winner_uid:null};
 if(kind==='math')return {round:1,question:makeMathQuestion(),winner_uid:null,scores:{[playerA]:0,[playerB]:0}};
 if(kind==='connect')return {turn_uid:playerA,board:Array(42).fill(0),moves:0,winner_uid:null};
 if(kind==='word'){const themes=Object.keys(chainThemes),theme=themes[Math.floor(Math.random()*themes.length)],bank=chainThemes[theme].filter(w=>/^[a-z]+$/i.test(w)),start=bank[Math.floor(Math.random()*bank.length)].toLowerCase();return {theme,words:[start],used:[start],turn_uid:playerA,winner_uid:null}}
 if(kind==='daily'){const answer=dailyWordBank[Math.abs(dayHash(todayKey()))%dailyWordBank.length];return {answer,guesses:{[playerA]:[],[playerB]:[]},winner_uid:null}}
 if(kind==='sudoku')return {cells:[...sudokuPuzzle].map(Number),turn_uid:playerA,winner_uid:null};
 if(kind==='memory'){const faces=[...memoryFaces,...memoryFaces];for(let i=faces.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[faces[i],faces[j]]=[faces[j],faces[i]]}return {cards:faces,open:[],matched:[],moves:0,turn_uid:playerA,winner_uid:null}}
 return {};
}

const liveArcadeGamesPageBase=gamesPage;
gamesPage=function(){return liveArcadeGamesPageBase().replace('<section class="daily-feature">','<section class="live-arcade-invite"><div><b>Bring a friend into a game</b><small>Play arcade games together, live.</small></div><button class="primary" data-live-arcade-lobby>Invite a friend</button></section><section class="daily-feature">')};
function openLiveArcadeLobby(){
 const friends=gameBuddyList('arcade'),games=[['connect','Connect Four'],['word','Word chain'],['daily','Daily word'],['sudoku','Sudoku'],['memory','Memory match']];
 if(!friends.length){modal('<button class="modal-close" data-close>×</button><h2>Play with a friend</h2><p>Add a friend to invite them to a live arcade game.</p>');return}
 modal(`<button class="modal-close" data-close>×</button><div class="eyebrow">VIBESYNC ARCADE</div><h2>Choose a friend and game</h2><p>Each game room has two players. Moves update on both screens.</p><div class="live-game-invite-list">${friends.map(p=>`<article class="live-game-invite arcade-invite"><div class="avatar">${esc(p.emoji||initials(p.display_name))}</div><div><b>${esc(p.display_name)}</b><small>@${esc(p.username)}</small></div><div class="live-arcade-choice">${games.map(([kind,label])=>`<button class="secondary" data-live-game-start="${kind}" data-id="${p.id}">${label}</button>`).join('')}</div></article>`).join('')}</div>`);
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
