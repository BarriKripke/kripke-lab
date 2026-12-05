'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('bubble-board'), ctx = canvas.getContext('2d');
  const scoreEl=$('score'), bestEl=$('best'), comboEl=$('combo'), timeEl=$('time'), status=$('status');
  const startBtn=$('start'), pauseBtn=$('pause'), timeBar=$('bubble-time-fill'), timeTrack=$('bubble-time-track');
  const SIZE=480, ROUND_SECONDS=45, BEST_KEY='bubble-pop.best';
  const palettes=[['#6df0ff','#278dff'],['#ffd3fb','#c43fe8'],['#a7ffb5','#08ae7f'],['#fff1a1','#ff9b37']];
  let bubbles=[], particles=[], running=false, paused=false, frameId=0, last=0;
  let spawnAcc=0, score=0, streak=0, timeLeft=ROUND_SECONDS;
  let best=Math.max(0,Number(Arcade.get(BEST_KEY,0))||0);
  bestEl.textContent=String(best);

  function resize(){
    const w=canvas.getBoundingClientRect().width || 480;
    const dpr=Math.min(2,window.devicePixelRatio || 1);
    canvas.width=Math.max(1,Math.round(w*dpr));
    canvas.height=canvas.width;
    ctx.setTransform(canvas.width/SIZE,0,0,canvas.width/SIZE,0,0);
    render(performance.now());
  }
  addEventListener('resize',resize,{passive:true});
  const text = s => {status.textContent=s;};
  const updateMetrics = () => {scoreEl.textContent=String(score);comboEl.textContent='x'+(1+Math.min(5,Math.floor(streak/3)));timeEl.textContent=String(Math.ceil(timeLeft));timeBar.style.width=(100*Math.min(1,timeLeft/ROUND_SECONDS))+'%';timeTrack.setAttribute('aria-valuenow',String(Math.ceil(timeLeft)));};
  function freshBubble(){
    const type=Math.random()<.14?'bonus':Math.random()<.12?'dark':'normal';
    const [c1,c2]=palettes[Math.floor(Math.random()*palettes.length)];
    const r=type==='bonus'?23:type==='dark'?25:22+Math.random()*13;
    return {x:r+6+Math.random()*(SIZE-2*r-12),y:SIZE+r+12,r,type,c1,c2,
      speed:55+Math.random()*70+(ROUND_SECONDS-timeLeft)*1.3, wob:Math.random()*Math.PI*2, born:0};
  }
  function spark(b){for(let j=0;j<20;j++){const a=j*Math.PI/10, speed=70+Math.random()*110;particles.push({x:b.x,y:b.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,ttl:.55,max:.55,c:b.type==='dark'?'#ff8daa':b.type==='bonus'?'#ffe9a7':b.c1});}}
  function pop(x,y,isTouch=false){
    if(!running||paused)return;
    // Select nearest visible bubble, not just its exact mathematical circle.
    // Touch needs an enlarged target and nearest-hit selection for overlapping sprites.
    let picked=-1,nearest=Infinity;
    for(let i=bubbles.length-1;i>=0;i--){const b=bubbles[i], dx=x-b.x,dy=y-b.y;
      const tolerance=isTouch?18:11;const effectiveRadius=b.r+tolerance;
      const ratio=(dx*dx+dy*dy)/(effectiveRadius*effectiveRadius);
      if(ratio<=1&&ratio<nearest){nearest=ratio;picked=i;}
    }
    if(picked>=0){const b=bubbles.splice(picked,1)[0];spark(b);
      if(b.type==='dark'){score=Math.max(0,score-20);streak=0;text('Осторожно! Тёмный пузырь: −20 очков.');}
      else{
        streak++;
        let gained=(b.type==='bonus'?30:10)*(1+Math.min(5,Math.floor((streak-1)/3)));
        score+=gained;
        if(b.type==='bonus'){timeLeft=Math.min(60,timeLeft+3);text('Золотой бонус! +'+gained+' очков и 3 секунды.');}
        else text('Попадание! +'+gained+' очков. Комбо растёт!');
      }
      if(score>best){best=score;Arcade.save(BEST_KEY,best);Arcade.track('bubble-pop','best',best);bestEl.textContent=String(best);}
      updateMetrics();return true;
    }
    // Empty taps do not silently reset the combo.
    text('Чуть мимо! Нажми ближе к центру пузыря.');return false;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.cancelable)e.preventDefault();
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    // Use independent X/Y scales: some browsers apply max-height to replaced elements.
    const x=(e.clientX-rect.left)*SIZE/rect.width;
    const y=(e.clientY-rect.top)*SIZE/rect.height;
    pop(x,y,e.pointerType==='touch'||e.pointerType==='pen');
  },{passive:false});
  function start(){
    cancelAnimationFrame(frameId);bubbles=[];particles=[];running=true;paused=false;
    last=0;spawnAcc=0;score=0;streak=0;timeLeft=ROUND_SECONDS;
    for(let j=0;j<7;j++){const b=freshBubble();b.y=80+Math.random()*340;b.r*=.86;bubbles.push(b);}
    pauseBtn.disabled=false;pauseBtn.textContent='Пауза';updateMetrics();
    Arcade.track('bubble-pop','play');text('Раунд начался! Лопай пузыри.');
    frameId=requestAnimationFrame(loop);
  }
  function finish(){
    running=false;paused=false;pauseBtn.disabled=true;cancelAnimationFrame(frameId);
    Arcade.track('bubble-pop','complete');
    if(score>=180)Arcade.track('bubble-pop','win');
    text('Раунд завершён! '+score+' очков. Сыграй ещё раз и побей свой рекорд.');
  }
  function pause(){
    if(!running)return;
    paused=!paused;pauseBtn.textContent=paused?'Продолжить':'Пауза';
    text(paused?'Пауза.':'Продолжаем!');
    if(paused)cancelAnimationFrame(frameId);
    else{last=0;frameId=requestAnimationFrame(loop);}
  }
  function drawBubble(b){
    ctx.save();
    const r=b.r;
    const g=ctx.createRadialGradient(b.x-r*.32,b.y-r*.40,r*.06,b.x,b.y,r);
    if(b.type==='dark'){g.addColorStop(0,'#67798d');g.addColorStop(.50,'#35445e');g.addColorStop(1,'#192a42');}
    else if(b.type==='bonus'){g.addColorStop(0,'#fff7d1');g.addColorStop(.33,'#f3d87a');g.addColorStop(1,'#b5762b');}
    else{g.addColorStop(0,'#eaf6ffcc');g.addColorStop(.28,b.c1+'bd');g.addColorStop(.82,b.c2+'cc');g.addColorStop(1,b.c2);}
    ctx.shadowColor=b.type==='bonus'?'#ffcd68':b.type==='dark'?'#1a2734':b.c2;ctx.shadowBlur=b.type==='bonus'?10:5;
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(b.x,b.y,r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=b.type==='dark'?'#839cb177':'#d6f5ffd6';ctx.lineWidth=1.5;ctx.stroke();
    ctx.beginPath();ctx.arc(b.x-r*.06,b.y-r*.03,r*.80,-2.62,-1.02);ctx.strokeStyle='#ffffffb9';ctx.lineWidth=2.1;ctx.stroke();
    ctx.fillStyle='#ffffff99';ctx.beginPath();ctx.ellipse(b.x-r*.33,b.y-r*.40,r*.19,r*.10,-.6,0,Math.PI*2);ctx.fill();
    if(b.type==='bonus'||b.type==='dark'){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`800 ${Math.floor(r*.8)}px system-ui`;ctx.fillStyle=b.type==='bonus'?'#7b5427':'#ffc1bf';ctx.fillText(b.type==='bonus'?'✦':'×',b.x,b.y+1)}
    ctx.restore();
  }
  function backdrop(now){
    const grad=ctx.createLinearGradient(0,0,450,480);
    grad.addColorStop(0,'#102b41');grad.addColorStop(.55,'#163c58');grad.addColorStop(1,'#1d334b');ctx.fillStyle=grad;ctx.fillRect(0,0,480,480);
    // Underwater magic-laboratory glass window and softly layered mountains.
    const halo=ctx.createRadialGradient(260,146,20,260,146,340);
    halo.addColorStop(0,'#6eb6b82c');halo.addColorStop(1,'#6eb6b800');ctx.fillStyle=halo;ctx.fillRect(0,0,480,480);
    ctx.fillStyle='#b4c8ad10';ctx.beginPath();ctx.arc(362,75,72,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#142d40';ctx.beginPath();ctx.moveTo(0,345);ctx.quadraticCurveTo(85,278,168,348);ctx.quadraticCurveTo(232,389,305,335);ctx.quadraticCurveTo(390,288,480,341);ctx.lineTo(480,480);ctx.lineTo(0,480);ctx.fill();
    ctx.fillStyle='#102b3c';ctx.beginPath();ctx.moveTo(0,404);ctx.quadraticCurveTo(148,334,290,407);ctx.quadraticCurveTo(400,370,480,417);ctx.lineTo(480,480);ctx.lineTo(0,480);ctx.fill();
    // Faint laboratory pillars and translucent flasks.
    for(const x of [44,150,338,441]){ctx.fillStyle='#7faeb61b';ctx.fillRect(x-9,290,18,125);ctx.fillStyle='#a5dcd31d';ctx.fillRect(x-5,300,10,110)}
    for(const [x,y,rr] of [[85,402,26],[417,393,31]]){
      ctx.strokeStyle='#97c8bb44';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-7,y-31);ctx.lineTo(x-7,y-8);ctx.bezierCurveTo(x-rr,y,x-rr,y+rr,x,y+rr);ctx.bezierCurveTo(x+rr,y+rr,x+rr,y,x+7,y-8);ctx.lineTo(x+7,y-31);ctx.stroke();
      ctx.fillStyle='#6cc7c028';ctx.beginPath();ctx.ellipse(x,y+13,rr*.76,rr*.38,0,0,2*Math.PI);ctx.fill();
    }
    for(let i=0;i<19;i++){const x=(i*89+17)%480,y=(i*37+now*.004*(1+i%3))%480;ctx.fillStyle=i%4?'#d7f0e144':'#fbe5be88';ctx.beginPath();ctx.arc(x,y,i%3===0?1.6:.9,0,2*Math.PI);ctx.fill()}
    ctx.fillStyle='#122739c4';ctx.fillRect(0,443,480,37);
    ctx.font='600 13px system-ui';ctx.fillStyle='#cde6e3';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('✦ Золотой +3 сек.       × Тёмный −20',240,461);
  }
  function render(now){backdrop(now);bubbles.forEach(drawBubble);
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.ttl/p.max);ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,3.8,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  }
  function loop(now){
    if(!running||paused)return;
    if(!last)last=now;
    const raw=Math.max(0,now-last),dt=Math.min(.05,raw/1000);last=now;
    timeLeft=Math.max(0,timeLeft-raw/1000);spawnAcc+=raw;
    if(spawnAcc>=440){spawnAcc%=440;if(bubbles.length<16)bubbles.push(freshBubble());if(Math.random()<.25&&bubbles.length<16)bubbles.push(freshBubble());}
    for(const b of bubbles){b.born+=dt;b.y-=b.speed*dt;b.x+=Math.sin(b.born*2.7+b.wob)*18*dt;}
    bubbles=bubbles.filter(b=>b.y+b.r>0);
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=220*dt;p.ttl-=dt;}
    particles=particles.filter(p=>p.ttl>0);
    timeEl.textContent=String(Math.ceil(timeLeft));timeBar.style.width=(100*Math.min(1,timeLeft/ROUND_SECONDS))+'%';timeTrack.setAttribute('aria-valuenow',String(Math.ceil(timeLeft)));render(now);
    if(timeLeft<=0)finish();else frameId=requestAnimationFrame(loop);
  }
  startBtn.addEventListener('click',start);pauseBtn.addEventListener('click',pause);pauseBtn.disabled=true;
  // Static preview before pressing Play; actual game still begins only after the user starts a round.
  for(let i=0;i<6;i++){const b=freshBubble();b.y=115+(i%3)*115+(i*29%36);b.x=82+(i%3)*147+(i%2)*18;b.r=22+(i%3)*4;bubbles.push(b)}
  resize();updateMetrics();
})();
