/* Live Snake Arena: host-authoritative movement with Realtime inputs/snapshots. */
const SNAKE_COLS = 60;
const SNAKE_ROWS = 40;
const SNAKE_STEP_MS = 110;
const SNAKE_MATCH_MS = 180000;
const SNAKE_COLORS = ['#35c98a', '#ff6b6b', '#64a6ff', '#ffd166', '#c084fc', '#ff9f43', '#4dd0e1', '#f472b6', '#a3e635', '#fb7185'];
const SNAKE_BOT_NAMES = ['Noodle', 'Pickle', 'Mochi', 'Wiggles', 'Bean', 'Zippy'];
let snakeChannel = null;
let snakeChannelRoom = null;
let snakeRuntime = null;
let snakeLatestSnapshot = null;
let snakeLastLocalDirection = null;
let snakeDirectionRoom = null;
let snakeLocalBoost = false;
let snakeBoostTimer = null;
let snakeInputAt = 0;
let snakePersistBusy = false;
let snakeVisualFrame = 0;
let snakeVisualPrevious = null;
let snakeVisualCurrent = null;
let snakeVisualStartedAt = 0;

function snakeClone(value) {
 return JSON.parse(JSON.stringify(value));
}
function snakeRandomFood(snapshot) {
 for(let tries=0;tries<200;tries++){
  const food={x:Math.floor(Math.random()*SNAKE_COLS),y:Math.floor(Math.random()*SNAKE_ROWS),value:1+Math.floor(Math.random()*3)};
  const occupied=(snapshot.food||[]).some(item=>item.x===food.x&&item.y===food.y)||(snapshot.snakes||[]).some(snake=>snake.alive&&snake.body.some(point=>point.x===food.x&&point.y===food.y));
  if(!occupied)return food;
 }
 return null;
}
function snakeMakePlayer(uid,name,isBot=false,snapshot=null) {
 const occupied=(snapshot?.snakes||[]).filter(snake=>snake.alive).flatMap(snake=>snake.body);
 let x=8+Math.floor(Math.random()*(SNAKE_COLS-16)),y=8+Math.floor(Math.random()*(SNAKE_ROWS-16));
 for(let tries=0;tries<60;tries++){
  x=8+Math.floor(Math.random()*(SNAKE_COLS-16));y=8+Math.floor(Math.random()*(SNAKE_ROWS-16));
  if(!occupied.some(point=>Math.abs(point.x-x)<8&&Math.abs(point.y-y)<8))break;
 }
 const directions=[{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}],direction=directions[Math.floor(Math.random()*directions.length)];
 return {uid,name,bot:isBot,color:SNAKE_COLORS[Math.floor(Math.random()*SNAKE_COLORS.length)],alive:true,body:Array.from({length:6},(_,index)=>({x:x-direction.x*index,y:y-direction.y*index})),direction,score:0,growth:0,boostUntil:0};
}
function snakeMakeSnapshot(hostId) {
 const snapshot={tick:0,startedAt:0,deadline:0,winnerUid:null,snakes:[],food:[]};
 snapshot.snakes.push(snakeMakePlayer(hostId,person(hostId).display_name,false,snapshot));
 for(let i=0;i<SNAKE_BOT_NAMES.length;i++)snapshot.snakes.push(snakeMakePlayer(`snake-bot-${i}`,SNAKE_BOT_NAMES[i],true,snapshot));
 for(let i=0;i<100;i++){const food=snakeRandomFood(snapshot);if(food)snapshot.food.push(food)}
 return snapshot;
}
const snakeMakeInitialGameStateBase=makeInitialGameState;
makeInitialGameState=function(kind,playerA,playerB) {
 if(kind==='snake')return {players:[playerA],invited_players:[playerB],snake_snapshot:snakeMakeSnapshot(playerA),scores:{}};
 return snakeMakeInitialGameStateBase(kind,playerA,playerB);
};

const snakeGamesPageBase=gamesPage;
gamesPage=function(){
 const card='<button class="arcade-card" data-live-arcade-lobby><span class="arcade-art game-art game-art-snake" aria-hidden="true"><span class="snake-art-coil">●</span><span class="snake-art-food">✦</span></span><span class="arcade-copy"><b>Snake Arena</b><small>Eat, grow, boost, and outlast your friends and bots.</small><em>LIVE · UP TO 10 FRIENDS</em></span><span class="arcade-arrow">↗</span></button>';
 return snakeGamesPageBase().replace(/(<div class="arcade-grid">[\s\S]*?)(<\/div>)/,`$1${card}$2`);
};
const snakeOpenLobbyBase=openLiveArcadeLobby;
openLiveArcadeLobby=function(){
 snakeOpenLobbyBase();
 document.querySelectorAll('.live-arcade-choice').forEach(choice=>{
  if(!choice.querySelector('[data-live-game-start="snake"]'))choice.insertAdjacentHTML('beforeend','<button class="secondary" data-live-game-start="snake" data-id="">Snake Arena</button>');
  const snakeButton=choice.querySelector('[data-live-game-start="snake"]');
  const row=choice.closest('.arcade-invite');
  const friendId=row?.querySelector('[data-live-game-start]')?.dataset.id;
  if(snakeButton&&friendId)snakeButton.dataset.id=friendId;
 });
};

function snakeCurrentSnapshot(row=liveGameRow) {
 if(row?.id===snakeRuntime?.roomId&&snakeRuntime.snapshot)return snakeRuntime.snapshot;
 if(row?.id===snakeChannelRoom&&snakeLatestSnapshot)return snakeLatestSnapshot;
 return row?.state?.snake_snapshot||null;
}
function snakeSetStatus(text) {
 const node=document.querySelector('[data-snake-status]');
 if(node)node.textContent=text;
}
function snakeFormatTime(milliseconds) {
 const seconds=Math.max(0,Math.ceil(milliseconds/1000));
 return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
}
function snakeLeaderboardMarkup(snapshot,players) {
 const humanRows=(players||[]).map(uid=>{
  const snake=snapshot?.snakes?.find(item=>item.uid===uid);
  return {uid,name:person(uid).display_name,score:snake?.score||0,length:snake?.body?.length||0,alive:!!snake?.alive};
 }).sort((a,b)=>Number(b.alive)-Number(a.alive)||b.score-a.score||b.length-a.length);
 const botRows=(snapshot?.snakes||[]).filter(item=>item.bot).map(item=>({uid:item.uid,name:item.name,score:item.score||0,length:item.body?.length||0,alive:!!item.alive}));
 return [...humanRows,...botRows].sort((a,b)=>Number(b.alive)-Number(a.alive)||b.score-a.score||b.length-a.length).slice(0,8).map((item,index)=>`<li class="${item.alive?'':'is-out'}"><span>${index+1}</span><b>${esc(item.name)}</b><small>${item.alive?`${item.score} food · ${item.length} long`:'Out'}</small></li>`).join('');
}
function snakeDraw(snapshot,previous=null,progress=1) {
 const canvas=document.querySelector('[data-snake-board]');
 if(!canvas||!snapshot)return;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 const width=canvas.width,height=canvas.height,cell=width/SNAKE_COLS;
 ctx.clearRect(0,0,width,height);
 ctx.fillStyle='#12251f';ctx.fillRect(0,0,width,height);
 ctx.strokeStyle='#ffffff0a';ctx.lineWidth=1;
 for(let x=0;x<=SNAKE_COLS;x+=2){ctx.beginPath();ctx.moveTo(x*cell,0);ctx.lineTo(x*cell,height);ctx.stroke()}
 for(let y=0;y<=SNAKE_ROWS;y+=2){ctx.beginPath();ctx.moveTo(0,y*cell);ctx.lineTo(width,y*cell);ctx.stroke()}
 ctx.strokeStyle='#77dba56b';ctx.lineWidth=4;ctx.strokeRect(2,2,width-4,height-4);
 for(const food of snapshot.food||[]){
  const radius=2.5+food.value*.8,x=(food.x+.5)*cell,y=(food.y+.5)*cell;
  ctx.beginPath();ctx.fillStyle=food.value===3?'#ffe27a':food.value===2?'#ff9b70':'#f6faf1';ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=8;ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
 }
 for(const snake of snapshot.snakes||[]){
  if(!snake.alive||!snake.body?.length)continue;
  const previousSnake=previous?.snakes?.find(item=>item.uid===snake.uid);
  const points=snake.body.map((point,index)=>{
   const from=previousSnake?.alive?previousSnake.body[Math.max(0,index-1)]:null;
   return from&&progress<1?{x:from.x+(point.x-from.x)*progress,y:from.y+(point.y-from.y)*progress}:point;
  });
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=cell*.72;ctx.strokeStyle=snake.color;ctx.globalAlpha=.72;
  ctx.beginPath();points.forEach((point,index)=>{const x=(point.x+.5)*cell,y=(point.y+.5)*cell;if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();ctx.globalAlpha=1;
  const head=points[0],x=(head.x+.5)*cell,y=(head.y+.5)*cell;
  ctx.beginPath();ctx.fillStyle=snake.color;ctx.shadowColor=snake.color;ctx.shadowBlur=10;ctx.arc(x,y,cell*.43,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
  ctx.fillStyle='#fff';ctx.font=`bold ${cell*.48}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(snake.name.slice(0,1).toUpperCase(),x,y);
 }
 const row=liveGameRow,leaderboard=document.querySelector('[data-snake-leaderboard]');
 if(leaderboard)leaderboard.innerHTML=snakeLeaderboardMarkup(snapshot,gamePlayers(row));
 const timer=document.querySelector('[data-snake-clock]');
 if(timer)timer.textContent=snapshot.deadline?snakeFormatTime(snapshot.deadline-Date.now()):'3:00';
}
function snakeDrawAnimationFrame(now) {
 const progress=Math.min(1,(now-snakeVisualStartedAt)/SNAKE_STEP_MS);
 snakeDraw(snakeVisualCurrent,snakeVisualPrevious,progress);
 if(progress<1){snakeVisualFrame=requestAnimationFrame(snakeDrawAnimationFrame);return}
 snakeVisualFrame=0;snakeVisualPrevious=null;
}
function snakeAnimateSnapshot(previous,current) {
 snakeVisualPrevious=previous;snakeVisualCurrent=current;snakeVisualStartedAt=performance.now();
 if(!snakeVisualFrame)snakeVisualFrame=requestAnimationFrame(snakeDrawAnimationFrame);
}
function snakeIsReverse(a,b){return a.x===-b.x&&a.y===-b.y}
function snakeInside(point){return point.x>=0&&point.x<SNAKE_COLS&&point.y>=0&&point.y<SNAKE_ROWS}
function snakeBotDirection(snake,snapshot) {
 const directions=[{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}].filter(direction=>!snakeIsReverse(direction,snake.direction));
 const head=snake.body[0],foods=snapshot.food||[];
 const ranked=directions.map(direction=>{
  const next={x:head.x+direction.x,y:head.y+direction.y};
  let blocked=!snakeInside(next);
  for(const other of snapshot.snakes){
   if(!other.alive)continue;
   const body=other.uid===snake.uid?other.body.slice(0,-1):other.body.slice(0,-1);
   if(body.some(point=>point.x===next.x&&point.y===next.y)){blocked=true;break}
  }
  const target=foods.reduce((best,food)=>Math.min(best,Math.abs(food.x-next.x)+Math.abs(food.y-next.y)),Infinity);
  const wall=Math.min(next.x,next.y,SNAKE_COLS-1-next.x,SNAKE_ROWS-1-next.y);
  return {direction,blocked,score:target-Math.min(wall,8)*.22+Math.random()*.5};
 }).filter(item=>!item.blocked).sort((a,b)=>a.score-b.score);
 return ranked[0]?.direction||directions[Math.floor(Math.random()*directions.length)]||snake.direction;
}
function snakeDropBody(snapshot,snake) {
 for(const point of snake.body.filter((_,index)=>index%2===0).slice(0,28))snapshot.food.push({x:point.x,y:point.y,value:1+Math.floor(Math.random()*2)});
}
function snakeStep(snapshot,players,now) {
 const active=snapshot.snakes.filter(snake=>snake.alive);
 for(const snake of active)if(snake.bot){snake.direction=snakeBotDirection(snake,snapshot);if(snake.body.length>9&&Math.random()<.035)snake.boostUntil=now+500}
 const counts=new Map(active.map(snake=>[snake.uid,snake.boostUntil>now&&snake.body.length>5?2:1]));
 for(let substep=0;substep<2;substep++){
  const moving=active.filter(snake=>snake.alive&&(counts.get(snake.uid)||0)>substep);
  if(!moving.length)continue;
  const plans=moving.map(snake=>({snake,head:{x:snake.body[0].x+snake.direction.x,y:snake.body[0].y+snake.direction.y},food:null,dead:false}));
  for(const plan of plans)plan.food=snapshot.food.find(food=>food.x===plan.head.x&&food.y===plan.head.y)||null;
  for(const plan of plans){
   const snake=plan.snake;
   if(!snakeInside(plan.head)){plan.dead=true;continue}
   const ownBody=snake.body.slice(0,plan.food?snake.body.length:Math.max(0,snake.body.length-1));
   if(ownBody.some(point=>point.x===plan.head.x&&point.y===plan.head.y)){plan.dead=true;continue}
   for(const other of snapshot.snakes){
    if(!other.alive||other.uid===snake.uid)continue;
    const otherMoves=moving.some(item=>item.uid===other.uid);
    const otherFood=plans.find(item=>item.snake.uid===other.uid)?.food;
    const body=otherMoves&&!otherFood?other.body.slice(0,-1):other.body;
    if(body.some(point=>point.x===plan.head.x&&point.y===plan.head.y)){plan.dead=true;break}
   }
  }
  for(let i=0;i<plans.length;i++)for(let j=i+1;j<plans.length;j++){
   const a=plans[i],b=plans[j],aHead=a.snake.body[0],bHead=b.snake.body[0];
   if(a.head.x===b.head.x&&a.head.y===b.head.y||(a.head.x===bHead.x&&a.head.y===bHead.y&&b.head.x===aHead.x&&b.head.y===aHead.y)){a.dead=true;b.dead=true}
  }
  const eaten=new Set();
  for(const plan of plans){
   const snake=plan.snake;
   if(plan.dead){snake.alive=false;snakeDropBody(snapshot,snake);continue}
   snake.body.unshift(plan.head);
   if(plan.food){snake.growth=(snake.growth||0)+plan.food.value;snake.score=(snake.score||0)+plan.food.value;eaten.add(plan.food)}
   if(snake.growth>0)snake.growth--;else snake.body.pop();
  }
  if(eaten.size)snapshot.food=snapshot.food.filter(food=>!eaten.has(food));
 }
 for(const snake of snapshot.snakes)if(snake.alive&&counts.get(snake.uid)===2&&snake.body.length>5&&(snapshot.tick+1)%5===0)snake.body.pop();
 while(snapshot.food.length<100){const food=snakeRandomFood(snapshot);if(!food)break;snapshot.food.push(food)}
 if(snapshot.food.length>180)snapshot.food.splice(0,snapshot.food.length-180);
 snapshot.tick=(snapshot.tick||0)+1;
 const humanAlive=snapshot.snakes.filter(snake=>players.includes(snake.uid)&&snake.alive);
 const elapsed=now-(snapshot.startedAt||now);
 if(elapsed>12000&&(humanAlive.length<=1||now>=snapshot.deadline)){
  const ranked=snapshot.snakes.filter(snake=>players.includes(snake.uid)).sort((a,b)=>Number(b.alive)-Number(a.alive)||(b.score||0)-(a.score||0)||(b.body?.length||0)-(a.body?.length||0));
  const top=ranked[0],ties=ranked.filter(item=>(item.alive===top?.alive)&&(item.score||0)===(top?.score||0)&&(item.body?.length||0)===(top?.body?.length||0));
  snapshot.winnerUid=ties.length>1?'draw':top?.uid||'draw';
 }
}
function snakeSnapshotEnvelope(runtime) {
 return snakeClone(runtime.snapshot);
}
function snakeSend(channel,event,payload) {
 if(!channel)return;
 channel.send({type:'broadcast',event,payload}).then(status=>{if(status!=='ok')console.warn('Snake Arena Realtime send failed',status)}).catch(error=>console.warn('Snake Arena Realtime send failed',error));
}
function snakeApplyInput(uid,payload) {
 const row=liveGameRow,runtime=snakeRuntime;
 if(!runtime||!row||row.status!=='active'||!gamePlayers(row).includes(uid)||uid!==payload.user_id)return;
 const snake=runtime.snapshot.snakes.find(item=>item.uid===uid&&item.alive);
 if(!snake)return;
 if(Date.now()-(runtime.lastInputAt?.[uid]||0)<35)return;
 runtime.lastInputAt=runtime.lastInputAt||{};runtime.lastInputAt[uid]=Date.now();
 const dx=Number(payload.dx),dy=Number(payload.dy);
 if(Math.abs(dx)+Math.abs(dy)===1){
  const next={x:dx,y:dy};
  if(!snakeIsReverse(next,snake.direction))snake.direction=next;
 }
 if(payload.boost===true)snake.boostUntil=Date.now()+700;
 else if(payload.boost===false)snake.boostUntil=0;
}
function snakeEnsureChannel(row) {
 if(!sb||!row?.id)return;
 if(snakeChannelRoom===row.id&&snakeChannel)return;
 if(snakeChannel)sb.removeChannel(snakeChannel);
 snakeChannelRoom=row.id;snakeLatestSnapshot=row.state?.snake_snapshot||null;
 snakeChannel=sb.channel(`snake-arena:${row.id}`,{config:{broadcast:{ack:false,self:false}}})
  .on('broadcast',{event:'snake-input'},message=>{if(snakeRuntime?.hostId===authUser?.id)snakeApplyInput(message.payload?.user_id,message.payload||{})})
  .on('broadcast',{event:'snake-snapshot'},message=>{
   const payload=message.payload;if(!payload||payload.host_id===authUser?.id)return;
   const previous=snakeLatestSnapshot;snakeLatestSnapshot=payload.snapshot;snakeAnimateSnapshot(previous,snakeLatestSnapshot);
   snakeSetStatus(payload.status||'Live · eat, grow, and survive');
  })
  .subscribe(status=>{if(status==='SUBSCRIBED'&&snakeRuntime?.hostId===authUser?.id)snakeSend(snakeChannel,'snake-snapshot',{host_id:authUser.id,snapshot:snakeSnapshotEnvelope(snakeRuntime),status:'Live · eat, grow, and survive'})});
}
function snakeStopAuthority() {
 if(snakeRuntime?.timer)clearInterval(snakeRuntime.timer);
 if(snakeRuntime)snakeRuntime.timer=null;
}
function snakeStopRoom() {
 snakeStopAuthority();
 snakeRuntime=null;snakeLatestSnapshot=null;snakeLocalBoost=false;snakeLastLocalDirection=null;snakeDirectionRoom=null;
 if(snakeBoostTimer){clearInterval(snakeBoostTimer);snakeBoostTimer=null}
 if(snakeVisualFrame)cancelAnimationFrame(snakeVisualFrame);
 snakeVisualFrame=0;snakeVisualPrevious=null;snakeVisualCurrent=null;
 if(snakeChannel&&sb)sb.removeChannel(snakeChannel);
 snakeChannel=null;snakeChannelRoom=null;
}
async function snakePersistSnapshot(runtime) {
 if(!isServerValidatedLiveGame('snake')||snakePersistBusy||!liveGameRow||liveGameRow.id!==runtime.roomId||liveGameRow.status!=='active')return;
 snakePersistBusy=true;
 try {
  const row=liveGameRow,state={...row.state,snake_snapshot:snakeSnapshotEnvelope(runtime)};
  const {data,error}=await sb.from('game_sessions').update({state,updated_at:new Date().toISOString()}).eq('id',row.id).eq('updated_at',row.updated_at).select('*').maybeSingle();
  if(error)console.warn('Could not persist Snake Arena snapshot',error);
  else if(data){liveGameRow=data}
  else await fetchLiveGame(row.id,false);
 } finally {snakePersistBusy=false}
}
async function snakeFinish(runtime) {
 if(!isServerValidatedLiveGame('snake')||runtime.finishing||!liveGameRow||liveGameRow.id!==runtime.roomId)return;
 runtime.finishing=true;snakeStopAuthority();
 const scores=Object.fromEntries(gamePlayers(liveGameRow).map(uid=>[uid,runtime.snapshot.snakes.find(item=>item.uid===uid)?.score||0]));
 const state={...liveGameRow.state,snake_snapshot:snakeSnapshotEnvelope(runtime),winner_uid:runtime.snapshot.winnerUid,scores};
 const {data,error}=await sb.from('game_sessions').update({state,status:'finished',updated_at:new Date().toISOString()}).eq('id',runtime.roomId).eq('updated_at',liveGameRow.updated_at).select('*').maybeSingle();
 if(error){runtime.finishing=false;toast(error.message);return}
 if(!data){runtime.finishing=false;await fetchLiveGame(runtime.roomId,false);if(liveGameRow?.id===runtime.roomId&&liveGameRow.status==='active')setTimeout(()=>snakeFinish(runtime),250);return}
 liveGameRow=data;renderLiveGame();
}
function snakeStartAuthority(row,snapshot) {
 if(!isServerValidatedLiveGame(row?.game_type)||!row||row.status!=='active'||!authUser||snakeRuntime?.roomId===row.id&&snakeRuntime.timer)return;
 if(snakeRuntime?.roomId!==row.id)snakeStopAuthority();
 const players=gamePlayers(row),runtime=snakeRuntime?.roomId===row.id?snakeRuntime:{roomId:row.id,snapshot:snakeClone(snapshot||snakeMakeSnapshot(players[0])),timer:null,lastInputAt:{}};
 runtime.hostId=players[0];runtime.snapshot=runtime.snapshot||snakeClone(snapshot||snakeMakeSnapshot(players[0]));runtime.lastInputAt=runtime.lastInputAt||{};
 const liveHumans=new Set(players);
 for(const snake of runtime.snapshot.snakes)if(!snake.bot&&!liveHumans.has(snake.uid)&&snake.alive){snake.alive=false;snakeDropBody(runtime.snapshot,snake)}
 for(const uid of players)if(!runtime.snapshot.snakes.some(snake=>snake.uid===uid)){
  const snake=snakeMakePlayer(uid,person(uid).display_name,false,runtime.snapshot);runtime.snapshot.snakes.push(snake)
 }
 if(!runtime.snapshot.startedAt)runtime.snapshot.startedAt=Date.now();
 if(!runtime.snapshot.deadline)runtime.snapshot.deadline=Date.now()+SNAKE_MATCH_MS;
 snakeRuntime=runtime;snakeLatestSnapshot=runtime.snapshot;
 runtime.timer=setInterval(()=>{
  const current=liveGameRow;
  if(!current||current.id!==runtime.roomId||current.status!=='active'||gamePlayers(current)[0]!==authUser.id){snakeStopAuthority();return}
  const joined=gamePlayers(current);
  for(const uid of joined)if(!runtime.snapshot.snakes.some(snake=>snake.uid===uid)){
   runtime.snapshot.snakes.push(snakeMakePlayer(uid,person(uid).display_name,false,runtime.snapshot))
  }
  const previous=snakeClone(runtime.snapshot);
  snakeStep(runtime.snapshot,joined,Date.now());
  snakeLatestSnapshot=runtime.snapshot;snakeAnimateSnapshot(previous,runtime.snapshot);
  snakeSend(snakeChannel,'snake-snapshot',{host_id:authUser.id,snapshot:snakeSnapshotEnvelope(runtime),status:runtime.snapshot.winnerUid?'Match complete':'Live · eat, grow, and survive'});
  if(runtime.snapshot.winnerUid){snakeFinish(runtime);return}
  if(runtime.snapshot.tick%10===0)snakePersistSnapshot(runtime);
 },SNAKE_STEP_MS);
}
function snakeEnsureSession(row) {
 if(!isServerValidatedLiveGame(row?.game_type)||!row||row.game_type!=='snake')return;
 if(snakeChannelRoom&&snakeChannelRoom!==row.id)snakeStopRoom();
 const snapshot=snakeCurrentSnapshot(row)||row.state?.snake_snapshot;
 snakeEnsureChannel(row);
 snakeLatestSnapshot=snapshot;
 if(snakeDirectionRoom!==row.id){snakeDirectionRoom=row.id;snakeLastLocalDirection=null}
 if(!snakeLastLocalDirection){const localSnake=snapshot?.snakes?.find(item=>item.uid===authUser?.id);if(localSnake?.direction)snakeLastLocalDirection={...localSnake.direction}}
 const players=gamePlayers(row),isPlayer=players.includes(authUser?.id),isHost=players[0]===authUser?.id;
 if(row.status==='active'&&isPlayer&&snapshot){
  if(isHost)snakeStartAuthority(row,snapshot);
  else if(snakeRuntime?.roomId===row.id&&snakeRuntime.timer)snakeStopAuthority();
 }
 if(snapshot)snakeDraw(snapshot);
}
function snakeRender(row) {
 const players=gamePlayers(row),invited=row.state?.invited_players||[],needsJoin=(row.status==='waiting'&&row.player_b===authUser?.id)||invited.includes(authUser?.id),snapshot=snakeCurrentSnapshot(row)||row.state?.snake_snapshot;
 const waiting=row.status==='waiting',finished=row.status==='finished';
 const playerState=snapshot?.snakes?.find(item=>item.uid===authUser?.id);
 const status=waiting?(needsJoin?`${esc(person(row.player_a).display_name)} invited you. Join to play.`:`Waiting for ${esc(person(row.player_b).display_name)} to join…`):finished?(row.state?.winner_uid==='draw'?'It’s a tie!':`${esc(person(row.state?.winner_uid||snapshot?.winnerUid||players[0]).display_name)} wins the arena!`):!playerState?.alive&&playerState?'You’re out — watch the rest of the match.':'Eat glowing pellets to grow. Avoid walls and every snake’s body.';
 const controls=`<div class="snake-controls"><div class="snake-dpad" aria-label="Steering controls"><button type="button" data-snake-dir="0,-1" aria-label="Steer up">↑</button><button type="button" data-snake-dir="-1,0" aria-label="Steer left">←</button><button type="button" data-snake-dir="1,0" aria-label="Steer right">→</button><button type="button" data-snake-dir="0,1" aria-label="Steer down">↓</button></div><button type="button" class="snake-boost" data-snake-boost>⚡ Boost <small>Hold Space</small></button><span class="snake-clock" data-snake-clock>3:00</span></div>`;
 const body=`<div class="live-game-body snake-game"><p class="snake-status" data-snake-status>${status}</p>${needsJoin?'<button class="primary" data-live-game-join>Join game</button>':''}<canvas class="snake-canvas" data-snake-board width="960" height="640" aria-label="Snake Arena game board"></canvas>${controls}<section class="snake-leaderboard"><header><b>Live standings</b><small>Food eaten · length</small></header><ol data-snake-leaderboard></ol></section><p class="snake-rules">Eat glowing pellets to grow. Hold boost to move faster while your snake is long enough; it costs length. Hitting a wall or any snake’s body knocks you out; the last surviving friend wins.</p>${finished?'<button class="primary" data-live-game-rematch>Play again</button>':''}${!finished&&row.status==='active'?inviteSlotMarkup(row):''}<button class="secondary live-room-leave" data-live-game-leave>Leave room</button></div>`;
 replaceLiveGameMarkup(`<button class="modal-close" data-live-game-leave aria-label="Leave game room">×</button><div class="eyebrow">LIVE SNAKE ARENA · ${players.length}/10 PLAYERS</div><h2>Snake Arena</h2>${body}`);
 const backdrop=document.querySelector('.modal-backdrop');if(backdrop)backdrop.onclick=event=>{if(event.target===backdrop)event.preventDefault()};
 snakeDraw(snapshot);
 applyArcadeRoomLayout(row);
}
const snakeRenderLiveGameBase=renderLiveGame;
renderLiveGame=function(){
 const row=liveGameRow;
 if(row?.state?.room_leave){if(snakeChannelRoom)snakeStopRoom();snakeRenderLiveGameBase();return}
 if(row?.game_type==='snake'){if(!isServerValidatedLiveGame(row.game_type)){if(snakeChannelRoom)snakeStopRoom();snakeRenderLiveGameBase();return}snakeEnsureSession(row);snakeRender(row);return}
 if(snakeChannelRoom)snakeStopRoom();
 snakeRenderLiveGameBase();
};
const snakeGamePlayerLimitBase=gamePlayerLimit;
gamePlayerLimit=function(type){return type==='snake'?10:snakeGamePlayerLimitBase(type)};
const snakeGameRoomTitleBase=gameRoomTitle;
gameRoomTitle=function(type){return type==='snake'?'Snake Arena':snakeGameRoomTitleBase(type)};
const snakeLiveArcadeBodyBase=liveArcadeBody;
liveArcadeBody=function(row,partner){return row?.game_type==='snake'?`<div class="live-game-body snake-game"><p>Snake Arena is live in its own game view.</p></div>`:snakeLiveArcadeBodyBase(row,partner)};

async function snakeJoinLiveGame() {
 const row=liveGameRow,me=authUser?.id;
 if(!row||row.game_type!=='snake'||!me||!isServerValidatedLiveGame(row.game_type)){toast('Snake Arena is paused until its moves are validated by the server.');return}
 const firstInvite=row.player_b===me&&row.status==='waiting',additionalInvite=(row.state?.invited_players||[]).includes(me);
 if(!firstInvite&&!additionalInvite)return;
 const {data,error}=await sb.from('game_participants').update({status:'joined'}).eq('game_id',row.id).eq('user_id',me).eq('status','invited').select('user_id').maybeSingle();
 if(error){toast(error.message);return}
 if(!data){toast('Getting your invitation ready…');setTimeout(snakeJoinLiveGame,400);return}
 for(let attempt=0;attempt<3;attempt++){
  const current=liveGameRow;if(!current||current.id!==row.id)return;
  const players=gamePlayers(current);if(!players.includes(me))players.push(me);
  const state={...current.state,players,invited_players:(current.state.invited_players||[]).filter(uid=>uid!==me)};
  let snapshot=state.snake_snapshot||snakeMakeSnapshot(players[0]);
  snapshot=snakeClone(snapshot);
  if(!snapshot.snakes.some(snake=>snake.uid===me))snapshot.snakes.push(snakeMakePlayer(me,person(me).display_name,false,snapshot));
  if(!snapshot.startedAt)snapshot.startedAt=Date.now();
  if(!snapshot.deadline)snapshot.deadline=Date.now()+SNAKE_MATCH_MS;
  state.snake_snapshot=snapshot;
  if(await writeLiveGameState(state,'active')){snakeEnsureSession(liveGameRow);return}
  await fetchLiveGame(row.id,false);
 }
 toast('Could not join this Snake Arena. Try again.');
}
const snakeJoinLiveGameBase=joinLiveGame;
joinLiveGame=function(){if(liveGameRow?.game_type==='snake')return snakeJoinLiveGame();return snakeJoinLiveGameBase()};

function snakeSendInput(direction,boost=snakeLocalBoost) {
 const row=liveGameRow,me=authUser?.id;
 if(!row||row.game_type!=='snake'||row.status!=='active'||!me)return;
 const snake=snakeCurrentSnapshot(row)?.snakes?.find(item=>item.uid===me);
 if(!snake?.alive)return;
 if(direction&&snakeLastLocalDirection&&snakeIsReverse(direction,snakeLastLocalDirection))return;
 if(direction)snakeLastLocalDirection=direction;
 if(snakeRuntime?.hostId===me)snakeApplyInput(me,{user_id:me,dx:direction?.x,dy:direction?.y,boost});
 else snakeSend(snakeChannel,'snake-input',{user_id:me,dx:direction?.x,dy:direction?.y,boost});
}
function snakeStartBoost() {
 if(snakeLocalBoost)return;
 snakeLocalBoost=true;snakeSendInput(null,true);
 clearInterval(snakeBoostTimer);snakeBoostTimer=setInterval(()=>{if(snakeLocalBoost)snakeSendInput(null,true)},300);
}
function snakeEndBoost() {
 if(!snakeLocalBoost)return;
 snakeLocalBoost=false;snakeSendInput(null,false);
 clearInterval(snakeBoostTimer);snakeBoostTimer=null;
}
function snakeHandleDirection(value) {
 const [dx,dy]=String(value||'').split(',').map(Number);
 if(Math.abs(dx)+Math.abs(dy)!==1)return;
 snakeSendInput({x:dx,y:dy});
}
document.addEventListener('click',event=>{
 const direction=event.target.closest('[data-snake-dir]');
 if(direction){event.preventDefault();event.stopImmediatePropagation();snakeHandleDirection(direction.dataset.snakeDir);return}
 if(event.target.closest('[data-snake-boost]')){event.preventDefault();snakeStartBoost()}
},true);
document.addEventListener('pointermove',event=>{
 const canvas=event.target.closest('[data-snake-board]');
 if(!canvas||event.pointerType!=='mouse'||liveGameRow?.game_type!=='snake')return;
 const snake=snakeCurrentSnapshot()?.snakes?.find(item=>item.uid===authUser?.id&&item.alive);
 if(!snake?.body?.length)return;
 const rect=canvas.getBoundingClientRect(),head=snake.body[0],dx=event.clientX-(rect.left+(head.x+.5)*rect.width/SNAKE_COLS),dy=event.clientY-(rect.top+(head.y+.5)*rect.height/SNAKE_ROWS);
 if(Math.abs(dx)+Math.abs(dy)<12)return;
 snakeSendInput(Math.abs(dx)>Math.abs(dy)?{x:Math.sign(dx),y:0}:{x:0,y:Math.sign(dy)});
},true);
document.addEventListener('pointerdown',event=>{
 const boost=event.target.closest('[data-snake-boost]');
 if(boost&&liveGameRow?.game_type==='snake'){event.preventDefault();boost.setPointerCapture?.(event.pointerId);snakeStartBoost()}
 const canvas=event.target.closest('[data-snake-board]');
 if(canvas&&liveGameRow?.game_type==='snake'){const point={x:event.clientX,y:event.clientY};canvas.dataset.snakeTouchX=String(point.x);canvas.dataset.snakeTouchY=String(point.y)}
},true);
document.addEventListener('pointerup',event=>{
 if(liveGameRow?.game_type==='snake'&&snakeLocalBoost)snakeEndBoost();
 const canvas=event.target.closest('[data-snake-board]');
 if(canvas&&canvas.dataset.snakeTouchX){const dx=event.clientX-Number(canvas.dataset.snakeTouchX),dy=event.clientY-Number(canvas.dataset.snakeTouchY);delete canvas.dataset.snakeTouchX;delete canvas.dataset.snakeTouchY;if(Math.hypot(dx,dy)>18)snakeHandleDirection(Math.abs(dx)>Math.abs(dy)?`${Math.sign(dx)},0`:`0,${Math.sign(dy)}`)}
},true);
document.addEventListener('keydown',event=>{
 if(liveGameRow?.game_type!=='snake'||event.target instanceof HTMLElement&&event.target.matches('input,textarea,select,[contenteditable="true"]'))return;
 const dirs={ArrowUp:'0,-1',w:'0,-1',W:'0,-1',ArrowDown:'0,1',s:'0,1',S:'0,1',ArrowLeft:'-1,0',a:'-1,0',A:'-1,0',ArrowRight:'1,0',d:'1,0',D:'1,0'};
 if(dirs[event.key]){event.preventDefault();snakeHandleDirection(dirs[event.key])}
 if(event.code==='Space'){event.preventDefault();snakeStartBoost()}
},true);
document.addEventListener('keyup',event=>{if(liveGameRow?.game_type==='snake'&&event.code==='Space')snakeEndBoost()},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)snakeEndBoost()});
if(sb)sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')snakeStopRoom()});
