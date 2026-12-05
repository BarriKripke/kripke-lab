'use strict';
(() => {
  const Core=window.Match3Core, $=id=>document.getElementById(id);
  const canvas=$('match3-board'), ctx=canvas.getContext('2d',{alpha:false}), overlay=$('match3-overlay');
  const scoreEl=$('match3-score'),movesEl=$('match3-moves'),levelEl=$('match3-level'),targetEl=$('match3-target'),barEl=$('match3-progress-bar'),bestEl=$('match3-best');
  const message=$('match3-message'),hintBtn=$('match3-hint'),newBtn=$('match3-new'),nextBtn=$('match3-next');
  const modalTitle=$('match3-modal-title'),modalIcon=$('match3-modal-icon'),modalDesc=$('match3-modal-description');
  const submitArea=$('match3-submit'),submitButton=$('match3-submit-button'),submitStatus=$('match3-submit-status');
  const nickname=$('match3-nickname'),consent=$('match3-public-consent'),leaderList=$('match3-leader-list'),leaderStatus=$('match3-leader-status');
  const endpoint=(window.KRIPKE_LEADERBOARD_ENDPOINT||'').trim().replace(/\/$/,'');
  const N=Core.SIZE, CELL=68, LEFT=42,TOP=41, bestKey='match3.best', saveKey='match3.save';
  const atlas=new Image();let atlasReady=false;atlas.onload=()=>{atlasReady=true;render()};atlas.src='match3-gems.webp';
  const colors=[['#efb1bf','#c45e79','#74344c'],['#afe1c4','#4ba987','#275d4b'],['#b1ceef','#5c91c5','#314e78'],['#ffe2a6','#daa45a','#865a30'],['#d7c5ed','#a282ce','#5e4788'],['#b6e0e0','#5caeb5','#326e78']];
  let best=Number(Arcade.get(bestKey,0))||0, state, events=[],session=null,started=0, selected=-1, hint=[],hints=2,particles=[],painting=false,down=null,submitting=false;
  const shown = (id,t)=>$(id).textContent=t;
  bestEl.textContent=String(best);
  function seed(){const v=new Uint32Array(1);crypto.getRandomValues(v);return v[0]}
  function load(){const saved=Arcade.get(saveKey,null);if(saved&&saved.seed!==undefined&&Array.isArray(saved.events)){
    const restored=Core.replay(saved.seed,saved.events);if(restored){state=restored;events=saved.events;session=saved.engine==='v15'?(saved.session||null):null;started=Number(saved.started)||Date.now();return}}
    state=Core.newGame(seed());events=[];session=null;started=Date.now();
  }
  function save(){Arcade.save(saveKey,{seed:state.seed,events,session,started,engine:'v15'})}
  function setStatus(s){message.textContent=s}
  function metrics(){const goal=Core.LEVELS[state.level-1].target;shown('match3-score',state.score.toLocaleString('ru-RU'));shown('match3-moves',state.movesLeft);shown('match3-level',`${state.level} / ${Core.LEVELS.length}`);shown('match3-target',`${state.stageScore.toLocaleString('ru-RU')} / ${goal.toLocaleString('ru-RU')}`);barEl.style.width=Math.max(0,Math.min(100,100*state.stageScore/goal))+'%';bestEl.textContent=best.toLocaleString('ru-RU');hintBtn.textContent=`Подсказка (${hints})`;hintBtn.disabled=state.status!=='playing'||hints<=0}
  function rounded(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
  /* V13: carved gemstone collection. No neon strokes, glow filters or white-hot highlights. */
  function polygon(points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath()}
  function backdrop(){
    const bg=ctx.createLinearGradient(0,0,560,560);
    bg.addColorStop(0,'#1c2b3d');bg.addColorStop(.58,'#172436');bg.addColorStop(1,'#0e1b2b');
    ctx.fillStyle=bg;ctx.fillRect(0,0,560,560);
    // Fine-grain etched corner details, almost invisible during play.
    ctx.strokeStyle='#acc1cb18';ctx.lineWidth=1;
    for(let i=0;i<4;i++){const x=i%2?545:15,y=i>1?545:15;ctx.save();ctx.translate(x,y);ctx.rotate(i*Math.PI/2);
      ctx.beginPath();ctx.moveTo(0,23);ctx.lineTo(0,0);ctx.lineTo(23,0);ctx.stroke();ctx.restore()}
    rounded(LEFT-15,TOP-15,N*CELL+30,N*CELL+30,22);
    ctx.fillStyle='#0a1623';ctx.fill();ctx.strokeStyle='#627584';ctx.lineWidth=2;ctx.stroke();
    rounded(LEFT-10,TOP-10,N*CELL+20,N*CELL+20,17);
    ctx.fillStyle='#0d1a2a';ctx.fill();ctx.strokeStyle='#ffffff13';ctx.lineWidth=1;ctx.stroke();
  }
  function gemShape(type,r){
    ctx.beginPath();
    if(type===0){ctx.moveTo(0,-r);ctx.lineTo(r*.86,-r*.25);ctx.lineTo(r*.60,r*.60);ctx.lineTo(0,r);ctx.lineTo(-r*.60,r*.60);ctx.lineTo(-r*.86,-r*.25)}
    else if(type===1){const side=r*.93,cut=r*.34;ctx.moveTo(-side+cut,-side);ctx.lineTo(side-cut,-side);ctx.lineTo(side,-side+cut);ctx.lineTo(side,side-cut);ctx.lineTo(side-cut,side);ctx.lineTo(-side+cut,side);ctx.lineTo(-side,side-cut);ctx.lineTo(-side,-side+cut)}
    else if(type===2){for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2;const px=Math.cos(a)*r,py=Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}}
    else if(type===3){for(let i=0;i<6;i++){const a=i*Math.PI/3-Math.PI/2;const px=Math.cos(a)*r,py=Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}}
    else if(type===4){ctx.moveTo(0,-r*1.12);ctx.lineTo(r*.89,0);ctx.lineTo(0,r*1.12);ctx.lineTo(-r*.89,0)}
    else{ctx.moveTo(-r,-r*.13);ctx.lineTo(-r*.38,-r*.83);ctx.lineTo(r*.40,-r*.83);ctx.lineTo(r,r*.12);ctx.lineTo(r*.40,r*.83);ctx.lineTo(-r*.38,r*.83)}
    ctx.closePath();
  }
  function gem(x,y,type,scale=1){
    const r=24*scale,[light,mid,dark]=colors[type];ctx.save();ctx.translate(x,y);
    // The stone is raised 2 px from the matte tile, not floating.
    ctx.save();ctx.translate(0,3.8);gemShape(type,r);ctx.fillStyle='#020b15aa';ctx.fill();ctx.restore();
    const fill=ctx.createLinearGradient(-r,-r,r,r);
    fill.addColorStop(0,light);fill.addColorStop(.40,mid);fill.addColorStop(1,dark);
    gemShape(type,r);ctx.fillStyle=fill;ctx.fill();
    ctx.save();gemShape(type,r);ctx.clip();
    // Precisely drawn facets: distinct shape and contrast without glare.
    polygon([[-r*1.08,-r*1.10],[r*.24,-r*.96],[-r*.10,-r*.08],[-r*.98,r*.28]]);
    ctx.fillStyle='rgba(255,255,255,.18)';ctx.fill();
    polygon([[r*.32,-r*.98],[r*1.14,-r*.18],[r*.84,r*.92],[-r*.08,r*.13]]);
    ctx.fillStyle='rgba(12,21,41,.19)';ctx.fill();
    polygon([[-r*.72,r*.60],[-r*.10,r*.08],[r*.80,r*.93],[-r*.02,r*1.16]]);
    ctx.fillStyle='rgba(0,9,23,.20)';ctx.fill();
    const inner=ctx.createLinearGradient(-r*.5,-r*.45,r*.6,r*.75);
    inner.addColorStop(0,'rgba(255,255,255,.27)');inner.addColorStop(.5,'rgba(255,255,255,.08)');inner.addColorStop(1,'rgba(0,0,0,.10)');
    polygon([[-r*.22,-r*.53],[r*.38,-r*.33],[r*.57,r*.30],[-r*.11,r*.57],[-r*.50,r*.12]]);
    ctx.fillStyle=inner;ctx.fill();ctx.strokeStyle='rgba(244,250,255,.18)';ctx.lineWidth=1;ctx.stroke();
    ctx.restore();
    gemShape(type,r);ctx.strokeStyle='rgba(7,17,29,.56)';ctx.lineWidth=2;ctx.stroke();
    ctx.restore();
  }
  function render(){if(!state)return;backdrop();for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const i=y*N+x,cx=LEFT+x*CELL+CELL/2,cy=TOP+y*CELL+CELL/2;
      const special=state.specials?.[i];
      if(atlasReady){
        let sprite=special==='rainbow'?6:(special==='row'||special==='col')?7:state.board[i];
        ctx.save();if(special==='col'){ctx.translate(cx,cy);ctx.rotate(Math.PI/2);ctx.drawImage(atlas,sprite*92,0,92,92,-31,-31,62,62)}
        else ctx.drawImage(atlas,sprite*92,0,92,92,cx-31,cy-31,62,62);ctx.restore();
      }else{
        rounded(cx-31,cy-31,62,62,10);ctx.fillStyle=(x+y)%2===0?'#1d3043':'#203448';ctx.fill();
        ctx.strokeStyle='#ffffff12';ctx.lineWidth=1;ctx.stroke();gem(cx,cy,state.board[i]);
        if(special){ctx.fillStyle='#ffeca5';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 30px system-ui';ctx.fillText(special==='rainbow'?'✦':special==='col'?'↕':'↔',cx,cy)}
      }
      if(hint.includes(i)||selected===i){rounded(cx-31,cy-31,62,62,10);ctx.fillStyle=selected===i?'#69f7ff24':'#f9d79324';ctx.fill();ctx.strokeStyle=selected===i?'#89e9f4':'#e9c983';ctx.lineWidth=3;ctx.stroke();}
    }
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life)*.6;ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(p.x,p.y,p.r*.65,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1}
  }
  function spawnBurst(cells){for(const i of cells){const x=LEFT+(i%N)*CELL+CELL/2,y=TOP+Math.floor(i/N)*CELL+CELL/2;for(let j=0;j<4;j++)particles.push({x,y,vx:(Math.random()-.5)*8,vy:(Math.random()-.5)*8,life:1,r:2+Math.random()*3,color:colors[Math.floor(Math.random()*6)][0]})}}
  function animate(){if(painting)return;painting=true;function tick(){for(const p of particles){p.x+=p.vx;p.y+=p.vy;p.vy+=.12;p.life-=.045}particles=particles.filter(p=>p.life>0);render();if(particles.length)requestAnimationFrame(tick);else painting=false}requestAnimationFrame(tick)}
  function endScreen(){if(state.status==='playing'){overlay.hidden=true;return}overlay.hidden=false;modalIcon.textContent=state.status==='lost'?'💎':state.status==='won'?'🏆':'✨';modalTitle.textContent=state.status==='lost'?'Попробуй ещё!':state.status==='won'?'Все уровни пройдены!':'Уровень пройден!';modalDesc.textContent=state.status==='lost'?'Ходы закончились. Очки останутся в личном рекорде.':state.status==='won'?`Ты набрал ${state.score.toLocaleString('ru-RU')} очков. Отличный результат!`:`Уровень ${state.level} завершён. Бонус за оставшиеся ходы уже начислен.`;nextBtn.textContent=state.status==='cleared'?'Следующий уровень →':'Новая партия';
    submitArea.hidden=!(state.status==='won'&&Boolean(endpoint)&&Boolean(session)&&!Arcade.get('match3.submitted.'+session.nonce,false));
    if(state.status==='won'&&!endpoint)leaderStatus.textContent='Общий рейтинг пока не подключён. Твой результат сохранён на этом устройстве.';
  }
  function persistProgress(){if(state.score>best){best=state.score;Arcade.save(bestKey,best);Arcade.track('match3','best',best)}}
  function after(){persistProgress();metrics();save();endScreen();render()}
  function move(a,b){if(state.status!=='playing')return;if(!Number.isInteger(a)||!Number.isInteger(b))return;
    const oldBoard=state.board.slice();const result=Core.move(state,a,b);selected=-1;hint=[];
    if(!result.ok){setStatus(result.reason==='no-match'?'Нужна комбинация минимум из трёх одинаковых.':'Выбирай соседние камни.');render();return}
    events.push([a,b]);hints=Math.min(hints,2);const changed=[];for(let i=0;i<N*N;i++)if(oldBoard[i]!==state.board[i])changed.push(i);
    spawnBurst(changed.length?changed:[a,b]);const casc=result.cascades>1?` · Каскад x${result.cascades}`:'';
    const born=result.bonuses?.filter(x=>x.kind==='created')||[],used=result.bonuses?.filter(x=>x.kind==='activated')||[];
    const bonusMessage=born.some(x=>x.type==='rainbow')?' · ✦ Радужный кристалл!':born.length?' · ⚡ Линейный кристалл!':used.length?' · Бонус сработал!':'';
    if(state.status==='cleared'){Arcade.track('match3','complete');setStatus(`Уровень ${state.level} пройден! +${result.gained} очков${casc}`)}
    else if(state.status==='won'){Arcade.track('match3','win');setStatus(`Победа! Все три уровня пройдены, общий счёт — ${state.score}.`)}
    else if(state.status==='lost'){setStatus('Ходы закончились. Начни новую партию!')}
    else setStatus(`Отлично! +${result.gained} очков${casc}${bonusMessage}${state.reshuffled?' · Поле перемешано':''}`);
    after();animate();}
  function cellOf(e){const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*560/r.width,y=(e.clientY-r.top)*560/r.height;const col=Math.floor((x-LEFT)/CELL),row=Math.floor((y-TOP)/CELL);if(col<0||row<0||col>=N||row>=N)return -1;return row*N+col}
  canvas.addEventListener('pointerdown', e=>{if(state.status!=='playing')return;down={idx:cellOf(e),x:e.clientX,y:e.clientY};if(down.idx>=0)canvas.setPointerCapture?.(e.pointerId)});
  canvas.addEventListener('pointerup',e=>{if(!down)return;const start=down;down=null;const end=cellOf(e);if(start.idx<0||end<0)return;if(start.idx!==end&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10){move(start.idx,end);return}
    if(selected>=0&&selected!==end){if(Math.abs(selected%N-end%N)+Math.abs(Math.floor(selected/N)-Math.floor(end/N))===1){move(selected,end);return}}
    selected=end;hint=[];setStatus('Камень выбран. Нажми соседний камень для обмена.');render();});
  canvas.addEventListener('pointercancel',()=>down=null);
  canvas.addEventListener('keydown',e=>{if(state.status!=='playing')return;const dirs={ArrowLeft:-1,ArrowRight:1,ArrowUp:-N,ArrowDown:N};if(dirs[e.key]!==undefined){e.preventDefault();if(selected<0)selected=24;else{let n=selected+dirs[e.key];if(n>=0&&n<N*N&&!(e.key==='ArrowLeft'&&selected%N===0)&&!(e.key==='ArrowRight'&&selected%N===N-1))selected=n}render()}else if(e.key==='Enter'||e.key===' '){e.preventDefault();const p=Core.legal(state.board);if(p&&selected===p[0])move(...p)}});
  function transition(){if(state.status==='cleared'){if(Core.nextLevel(state)){events.push([-1,-1]);selected=-1;hints=2;setStatus(`Уровень ${state.level}: собери ${Core.LEVELS[state.level-1].target} очков за ${state.movesLeft} ходов.`);after()}}
    else newGame();}
  async function newGame(){newBtn.disabled=true;submitting=false;submitStatus.textContent='';submitArea.hidden=true;overlay.hidden=true;leaderStatus.textContent=endpoint?'Загрузка общего рейтинга...':'Общий рейтинг не подключён. Личный рекорд хранится в браузере.';
    let inputSeed=seed(),proof=null;
    if(endpoint){try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'start'}),signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('server unavailable');const data=await response.json();if(!Number.isInteger(data.seed)||!data.session)throw Error('invalid session');inputSeed=data.seed;proof=data.session}catch{leaderStatus.textContent='Общий рейтинг временно недоступен. Игра остаётся доступной, но результат будет только локальным.'}}
    state=Core.newGame(inputSeed);events=[];session=proof;started=Date.now();selected=-1;hint=[];hints=2;particles=[];Arcade.track('match3','play');setStatus('Собери 4 в ряд для бонуса-линии или 5 в ряд для радужного кристалла!');after();newBtn.disabled=false;}
  function hintMove(){if(state.status!=='playing'||hints<=0)return;let m=Core.legal(state.board);if(!m&&state.specials){let i=state.specials.findIndex(Boolean);if(i>=0)m=[i,i%N===N-1?i-1:i+1]}if(!m)return;hints--;hint=m;setStatus('Подсветил возможный ход. Выбирай эти два камня!');metrics();render()}
  newBtn.onclick=()=>newGame();hintBtn.onclick=hintMove;nextBtn.onclick=transition;
  $('match3-refresh').onclick=refreshLeaders;
  function leaderRow(rank,row){const el=document.createElement('div');el.className='match3-leader-row';const a=document.createElement('span');a.textContent=rank+'.';const b=document.createElement('strong');b.textContent=row.nickname;const c=document.createElement('span');c.textContent=Number(row.score).toLocaleString('ru-RU');el.append(a,b,c);return el}
  async function refreshLeaders(){leaderList.replaceChildren();if(!endpoint){leaderStatus.textContent='Общий рейтинг пока не подключён. Сохраняются только личные рекорды на этом устройстве.';return}leaderStatus.textContent='Получаем результаты...';try{const r=await fetch(endpoint+'?action=top&limit=10',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('network');const result=await r.json();if(!Array.isArray(result.scores))throw Error('bad response');leaderStatus.textContent=result.scores.length?'Лучшие завершённые партии:':'Пока никто не занял первое место. Ты можешь стать первым!';result.scores.forEach((v,i)=>leaderList.append(leaderRow(i+1,v)))}catch{leaderStatus.textContent='Не удалось загрузить общий рейтинг. Попробуй позже.'}}
  async function submitResult(){if(submitting||state.status!=='won'||!session)return;let name=nickname.value.trim();if(!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,19}$/u.test(name)){submitStatus.textContent='Введите псевдоним от 2 до 20 символов, без ссылок и контактов.';return}if(!consent.checked){submitStatus.textContent='Нужно подтвердить публикацию псевдонима и результата.';return}
    submitting=true;submitButton.disabled=true;submitStatus.textContent='Проверяем результат...';try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'submit',nickname:name,seed:state.seed,session,events,score:state.score}),signal:AbortSignal.timeout(12000)});const result=await r.json();if(!r.ok||!result.ok)throw Error(result.error||'Ошибка сервера');submitStatus.textContent='Готово! Результат принят в общий рейтинг.';Arcade.save('match3.submitted.'+session.nonce,true);await refreshLeaders()}catch(e){submitStatus.textContent='Не удалось отправить результат: '+(e.message||'ошибка сети')}finally{submitting=false;submitButton.disabled=false}}
  submitButton.onclick=submitResult;
  load();if(state.status==='won')session=null;metrics();endScreen();render();if(!state.turns){setStatus('Поменяй два соседних кристалла местами — нажатием или свайпом.')}else if(state.status==='playing')setStatus('Продолжай партию — прогресс восстановлен.');
  if(endpoint&&state.turns===0&&!session)newGame();
  if(endpoint&&state.turns>0&&!session&&state.status==='playing')setStatus('Это локальная партия. Для участия в общем рейтинге начни новую партию.');
  refreshLeaders();
})();
