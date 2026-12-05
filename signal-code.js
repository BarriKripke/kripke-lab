'use strict';
(() => {
  const $=id=>document.getElementById(id),pads=[...document.querySelectorAll('.signal-pad')];
  const startBtn=$('start'),replayBtn=$('replay'),levelEl=$('level'),bestEl=$('best'),lenEl=$('length'),status=$('status'),stepEl=$('signal-step'),sequenceEl=$('signal-sequence');
  let sequence=[],position=0,level=1,token=0,phase='idle';
  let best=Math.max(0,Number(Arcade.get('signal-code.best',0))||0);bestEl.textContent=best;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const setStatus=s=>{status.textContent=s;};
  const refresh=()=>{levelEl.textContent=String(level);lenEl.textContent=String(sequence.length);bestEl.textContent=String(best);};
  function progress(mode){
    stepEl.textContent=mode==='watch'?'Запоминай последовательность':mode==='tap'?`Повтори: ${position} / ${sequence.length}`:mode==='fail'?'Сигнал потерян':'Пульт готов';
    sequenceEl.replaceChildren();
    for(let i=0;i<Math.min(16,sequence.length);i++){const dot=document.createElement('span');dot.className='signal-light'+(mode==='tap'&&i<position?' seen':'')+(mode==='watch'?' pending':'');sequenceEl.append(dot)}
  }
  function setPhase(name){phase=name; document.body.dataset.signalPhase=name;progress(name==='show'?'watch':name==='input'?'tap':name==='fail'?'fail':'idle');}

  const randomStep=()=>Math.floor(Math.random()*4);
  async function pulse(idx,duration,myToken){
    if(myToken!==token)return false;
    pads[idx].classList.add('active');
    await sleep(duration);
    if(myToken!==token)return false;
    pads[idx].classList.remove('active');return true;
  }
  async function show(){
    const id=++token;position=0;setPhase('show');replayBtn.disabled=true;
    setStatus('Смотри внимательно! Запомни порядок свечения.');
    await sleep(450);if(id!==token)return;
    for(const step of sequence){if(!await pulse(step,460,id))return;await sleep(210);if(id!==token)return;}
    setPhase('input');replayBtn.disabled=false;setStatus('Твоя очередь: повтори '+sequence.length+' сигнал'+(sequence.length===1?'':'а')+'.');
  }
  function newGame(){++token;sequence=[randomStep()];level=1;position=0;setPhase('idle');
    pads.forEach(p=>p.classList.remove('active'));Arcade.track('signal-code','play');refresh();show();
  }
  async function tap(idx){
    if(phase!=='input')return;
    const id=token;setPhase('tap');replayBtn.disabled=true;
    await pulse(idx,155,id);if(id!==token)return;
    if(sequence[position]!==idx){setPhase('fail');replayBtn.disabled=true;setStatus('Ошибка на уровне '+level+'. Достигнут уровень '+(level-1)+'. Нажми «Начать раунд».');return;}
    position++;
    if(position===sequence.length){
      if(level>best){best=level;Arcade.save('signal-code.best',best);Arcade.track('signal-code','best',best);}
      Arcade.track('signal-code','complete');if(level===4)Arcade.track('signal-code','win');
      refresh();setStatus('Уровень '+level+' пройден! Следующий сигнал сложнее.');
      setPhase('next');await sleep(950);if(id!==token)return;
      level++;sequence.push(randomStep());refresh();show();
    }else{setPhase('input');replayBtn.disabled=false;setStatus('Верно! Осталось сигналов: '+(sequence.length-position)+'.');}
  }
  pads.forEach((pad,i)=>pad.addEventListener('click',()=>tap(i)));
  startBtn.addEventListener('click',newGame);
  replayBtn.addEventListener('click',()=>{if(phase==='input')show();});
  replayBtn.disabled=true;
  document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;const map={'1':0,'2':1,'3':2,'4':3};if(map[e.key]!==undefined){e.preventDefault();tap(map[e.key]);}});
  refresh();setPhase('idle');
})();
