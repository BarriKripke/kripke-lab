/* Kripke Games deterministic Match-3 core, V15. Keep identical to server verifier. */
(function(root){
'use strict';
const SIZE=7,TYPES=6;
const LEVELS=Object.freeze([{target:750,moves:25},{target:1200,moves:27},{target:1800,moves:30}]);
function rnd(s){let x=s.rng|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x|0;return (x>>>0)/4294967296}
function gem(s){return Math.floor(rnd(s)*TYPES)}
function matches(board){let sets=[];for(let y=0;y<SIZE;y++){for(let x=0;x<SIZE;){let start=x,t=board[y*SIZE+x];while(x<SIZE&&board[y*SIZE+x]===t)x++;if(t>=0&&x-start>=3){let g=[];for(let z=start;z<x;z++)g.push(y*SIZE+z);sets.push(g)}}}for(let x=0;x<SIZE;x++){for(let y=0;y<SIZE;){let start=y,t=board[y*SIZE+x];while(y<SIZE&&board[y*SIZE+x]===t)y++;if(t>=0&&y-start>=3){let g=[];for(let z=start;z<y;z++)g.push(z*SIZE+x);sets.push(g)}}}return sets}
function adjacent(a,b){if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=SIZE*SIZE||b>=SIZE*SIZE)return false;return Math.abs(a%SIZE-b%SIZE)+Math.abs(Math.floor(a/SIZE)-Math.floor(b/SIZE))===1}
function legal(board){for(let i=0;i<board.length;i++){for(const j of [i+1,i+SIZE]){if(j>=board.length||!adjacent(i,j)||board[i]===board[j])continue;[board[i],board[j]]=[board[j],board[i]];const found=matches(board).length>0;[board[i],board[j]]=[board[j],board[i]];if(found)return [i,j]}}return null}
function makeBoard(s){for(let attempts=0;attempts<250;attempts++){const a=[];for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){let types=[];for(let t=0;t<TYPES;t++){if(x>1&&a[y*SIZE+x-1]===t&&a[y*SIZE+x-2]===t)continue;if(y>1&&a[(y-1)*SIZE+x]===t&&a[(y-2)*SIZE+x]===t)continue;types.push(t)}a.push(types[Math.floor(rnd(s)*types.length)])}if(legal(a))return a}throw Error('board generation failed')}
function newGame(seed){if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('invalid seed');const s={seed,rng:(seed||0x12345678)|0,board:[],specials:Array(SIZE*SIZE).fill(null),level:1,stageScore:0,score:0,movesLeft:LEVELS[0].moves,turns:0,status:'playing',lastGain:0,lastMatches:[],cascades:0,reshuffled:false,lastBonuses:[]};s.board=makeBoard(s);return s}
function gravity(s,removed){for(let x=0;x<SIZE;x++){const kept=[];for(let y=SIZE-1;y>=0;y--){let i=y*SIZE+x;if(!removed.has(i))kept.push([s.board[i],s.specials[i]])}for(let y=SIZE-1;y>=0;y--){const i=y*SIZE+x,k=SIZE-1-y;if(k<kept.length){s.board[i]=kept[k][0];s.specials[i]=kept[k][1]}else{s.board[i]=gem(s);s.specials[i]=null}}}}
function expand(s,removed,notes){let queue=[...removed],seen=new Set();while(queue.length){const i=queue.pop();if(seen.has(i))continue;seen.add(i);const type=s.specials[i];if(!type)continue;s.specials[i]=null;notes.push({kind:'activated',type,cell:i});let affected=[];
if(type==='row'){const y=Math.floor(i/SIZE);for(let x=0;x<SIZE;x++)affected.push(y*SIZE+x)}
else if(type==='col'){const x=i%SIZE;for(let y=0;y<SIZE;y++)affected.push(y*SIZE+x)}
else if(type==='rainbow'){const color=s.board[i];for(let j=0;j<SIZE*SIZE;j++)if(s.board[j]===color)affected.push(j)}
for(const j of affected){if(!removed.has(j)){removed.add(j);queue.push(j)}}
}return notes.filter(n=>n.kind==='activated').length}
function settle(s,initialRemoved,initialPoints,notes,initialMatches){let gained=0,all=[],cascades=0,removed=initialRemoved,groups=initialMatches;
for(let wave=0;wave<40;wave++){
 if(!removed){groups=matches(s.board);if(!groups.length)break;removed=new Set(groups.flat())}
 if(groups&&groups.length){for(const group of groups){const len=group.length;if(len<4)continue;const dir=group[1]-group[0]===1?'row':'col';const kind=len>=5?'rainbow':dir;
 // A swapped endpoint is the natural location of the new gem; a cascade uses its centre.
 const preferred=wave===0?[s.lastSwap?.[1],s.lastSwap?.[0]]:[];let anchor=preferred.find(i=>group.includes(i));if(anchor===undefined)anchor=group[Math.floor(group.length/2)];
 const prev=notes.find(n=>n.kind==='created'&&n.cell===anchor);
 if(!prev||kind==='rainbow'){
  removed.delete(anchor);s.specials[anchor]=kind;notes.push({kind:'created',type:kind,cell:anchor});
 }
 }}
 const activations=expand(s,removed,notes);
 let points=wave===0?initialPoints:0;
 if(groups?.length){for(const g of groups)points+=g.length*25+(g.length-3)*45}
 points+=Math.max(0,removed.size-(groups?.flat().length||0))*24 + activations*120;
 points=Math.round(points*(1+wave*.45));gained+=points;
 all.push([...removed]);gravity(s,removed);removed=null;groups=null;cascades++;
 }
 s.stageScore+=gained;s.score+=gained;s.lastGain=gained;s.lastMatches=all;s.cascades=cascades;s.lastBonuses=notes;s.reshuffled=false;
 if(s.stageScore>=LEVELS[s.level-1].target){const bonus=s.movesLeft*20;s.stageScore+=bonus;s.score+=bonus;s.lastGain+=bonus;s.status=s.level===LEVELS.length?'won':'cleared'}
 else if(s.movesLeft<=0)s.status='lost';
 else if(!legal(s.board)&&!s.specials.some(Boolean)){s.board=makeBoard(s);s.specials.fill(null);s.reshuffled=true}
 return {ok:true,gained:s.lastGain,cascades:s.cascades,status:s.status,bonuses:notes};
}
function move(s,a,b){if(s.status!=='playing'||!adjacent(a,b))return {ok:false,reason:'invalid'};
 const hasSpecial=Boolean(s.specials[a]||s.specials[b]);if(s.board[a]===s.board[b]&&!hasSpecial)return {ok:false,reason:'invalid'};
 [s.board[a],s.board[b]]=[s.board[b],s.board[a]];[s.specials[a],s.specials[b]]=[s.specials[b],s.specials[a]];
 const groups=matches(s.board);
 if(!groups.length&&!hasSpecial){[s.board[a],s.board[b]]=[s.board[b],s.board[a]];[s.specials[a],s.specials[b]]=[s.specials[b],s.specials[a]];return {ok:false,reason:'no-match'}}
 s.movesLeft--;s.turns++;s.lastSwap=[a,b];let notes=[],removed=new Set(groups.flat()),extra=0;
 if(hasSpecial){
 const rainbowA=s.specials[a]==='rainbow',rainbowB=s.specials[b]==='rainbow';
 if(rainbowA&&rainbowB){for(let i=0;i<SIZE*SIZE;i++)removed.add(i);extra+=250}
 else if(rainbowA||rainbowB){const i=rainbowA?a:b,color=s.board[rainbowA?b:a];removed.add(i);for(let j=0;j<SIZE*SIZE;j++)if(s.board[j]===color)removed.add(j);extra+=180}
 // Striped gems can be activated by swapping with any neighbour.
 if(s.specials[a]&&s.specials[a]!=='rainbow')removed.add(a);
 if(s.specials[b]&&s.specials[b]!=='rainbow')removed.add(b);
 }
 return settle(s,removed,extra,notes,groups)
}
function nextLevel(s){if(s.status!=='cleared'||s.level>=LEVELS.length)return false;s.level++;s.stageScore=0;s.movesLeft=LEVELS[s.level-1].moves;s.board=makeBoard(s);s.specials=Array(SIZE*SIZE).fill(null);s.lastGain=0;s.lastMatches=[];s.lastBonuses=[];s.cascades=0;s.reshuffled=false;s.status='playing';return true}
function replay(seed,events){if(!Array.isArray(events)||events.length>120)return null;let s;try{s=newGame(seed);for(const e of events){if(!Array.isArray(e)||e.length!==2||!e.every(Number.isInteger))return null;if(e[0]===-1&&e[1]===-1){if(!nextLevel(s))return null;continue}if(!move(s,e[0],e[1]).ok)return null}return s}catch{return null}}
root.Match3Core={SIZE,TYPES,LEVELS,newGame,move,nextLevel,replay,legal,matches};
if(typeof module==='object'&&module.exports)module.exports=root.Match3Core;
})(globalThis);
