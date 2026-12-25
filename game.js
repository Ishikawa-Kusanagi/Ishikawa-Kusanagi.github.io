'use strict';
const canvas=document.getElementById('arena'), ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
const W=1000,H=600, home=[{x:70,y:510},{x:930,y:90}];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const images=HEROES.map(h=>{if(!h.photo)return null;const i=new Image();i.src=h.photo;return i;});
let selected=0,mode='menu',units=[],towers=[],minions=[],summons=[],toxins=[],notices=[],icons=[],effects=[],shots=[],clock=0,wave=0,player=null;
let keys=new Set(),pointer=null,destination=null,focus=null,attackHeld=false,soundOn=false,audioCtx=null,last=0,zoom=1,cam={x:0,y:0};
const teamColors=['#64e4dc','#ff817e'];
function beep(freq=420){
 if(!soundOn)return;
 try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
 if(audioCtx.state==='suspended')audioCtx.resume();
 const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime;
 o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);
 o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+.14);}catch(e){}
}
function circle(c,x,y,r,fill,stroke){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}}
function ellipse(c,x,y,rx,ry,fill){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();}
function poly(c,points,fill){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle=fill;c.fill();}
function heroArt(c,h,idx,x,y,s,face=1){
 c.save();c.translate(x,y);c.scale(s,s);
 ellipse(c,0,3,17,7,'#08151e80');
 c.save();c.scale(face,1);
 // Boots, cape, coat and a bright weapon make the silhouette readable at game scale.
 poly(c,[[-10,-25],[-18,1],[-5,-4],[4,-23]],h.hair);
 poly(c,[[-9,-9],[-10,2],[-3,3],[0,-9]],'#29334b');
 poly(c,[[2,-9],[5,3],[12,2],[9,-11]],'#29334b');
 poly(c,[[-9,-26],[8,-26],[13,-9],[4,-6],[0,-12],[-7,-6],[-13,-11]],h.color);
 poly(c,[[-10,-24],[-15,-13],[-11,-10],[-5,-20]],h.color);
 poly(c,[[7,-24],[15,-15],[12,-12],[4,-18]],h.color);
 c.strokeStyle='#e7e8f5';c.lineWidth=2;c.beginPath();c.moveTo(12,-13);c.lineTo(22,-30);c.stroke();
 circle(c,22,-30,3,h.color);
 ellipse(c,-1,-34,13,16,h.hair);
 ellipse(c,-1,-30,11,12,h.hair);
 if(images[idx]&&images[idx].complete&&images[idx].naturalWidth){
   c.save();c.beginPath();c.ellipse(0,-35,9,10,0,0,Math.PI*2);c.clip();
   const im=images[idx],size=Math.min(im.naturalWidth,im.naturalHeight);
   c.drawImage(im,(im.naturalWidth-size)/2,(im.naturalHeight-size)/2,size,size,-10,-46,20,22);c.restore();
 }else{
   ellipse(c,1,-35,9,10,'#f3c5a5');
   poly(c,[[-10,-38],[-7,-47],[4,-49],[11,-42],[4,-43],[-3,-37]],h.hair);
   circle(c,5,-35,1.3,'#313043');circle(c,-2,-35,1.3,'#313043');
 }
 circle(c,-10,-36,2.4,h.color);c.restore();c.restore();
}
function portrait(c,h,i,w,hh){
 const g=c.createLinearGradient(0,0,w,hh);g.addColorStop(0,h.hair);g.addColorStop(1,'#202a3c');c.fillStyle=g;c.fillRect(0,0,w,hh);
 circle(c,w*.74,hh*.3,w*.28,h.color+'55');
 if(images[i]&&images[i].complete&&images[i].naturalWidth){
  const im=images[i],ratio=Math.max(w/im.naturalWidth,hh/im.naturalHeight);
  c.drawImage(im,(w-im.naturalWidth*ratio)/2,(hh-im.naturalHeight*ratio)/2,im.naturalWidth*ratio,im.naturalHeight*ratio);
 }else heroArt(c,h,i,w*.47,hh*.96,hh/57);
}
function choose(){
 $('choices').innerHTML='';
 const details=$('details');details.innerHTML='';details.style.display='block';
 HEROES[selected].skills.forEach((s,i)=>{
  const row=document.createElement('div'),label=document.createElement('b');
  label.textContent=['Q','E','R'][i]+' · '+s.name+' — ';row.appendChild(label);
  const desc=document.createElement('span');desc.textContent=s.desc;row.appendChild(desc);details.appendChild(row);
 });
 HEROES.forEach((h,i)=>{
  const b=document.createElement('button');b.className='choice'+(selected===i?' active':'');
  const p=document.createElement('canvas');p.width=180;p.height=115;b.appendChild(p);
  portrait(p.getContext('2d'),h,i,180,115);
  const name=document.createElement('b');name.textContent=h.name;b.appendChild(name);
  const role=document.createElement('span');role.textContent=h.role;b.appendChild(role);
  b.onclick=()=>{selected=i;choose();};$('choices').appendChild(b);
 });
}
images.forEach(im=>{if(im)im.onload=()=>{if(mode==='menu'||mode==='end')choose();};});
function makeHero(i,team,controlled){
 const h=HEROES[i],b=home[team],offset=(i-1)*25;
 return {kind:'hero',i,team,controlled,x:b.x+offset*(team?-1:1),y:b.y+offset*.45,hp:h.hp,max:h.hp,
 speed:h.speed,atk:h.attack,range:105,cd:0,skills:[0,0,0],respawn:0,stun:0,banish:0,coins:300,face:team?-1:1};
}
function start(){
 units=[];minions=[];summons=[];toxins=[];notices=[];icons=[];effects=[];shots=[];clock=0;wave=0;keys.clear();focus=null;destination=null;pointer=null;attackHeld=false;
 for(let team=0;team<2;team++)for(let i=0;i<3;i++){
  const u=makeHero(i,team,team===0&&i===selected);units.push(u);if(u.controlled)player=u;
 }
 towers=[{kind:'tower',team:0,x:245,y:423,hp:850,max:850,cd:0},
 {kind:'tower',team:1,x:755,y:177,hp:850,max:850,cd:0},
 ...home.map((p,team)=>({kind:'core',team,x:p.x,y:p.y,hp:1250,max:1250,cd:0}))];
 mode='play';$('overlay').hidden=true;$('pause').textContent='Пауза';buildSkills();spawnWave();beep(580);
}
function spawnWave(){
 for(let team=0;team<2;team++)for(let i=0;i<3;i++){
  const p=home[team],sign=team?-1:1;
  minions.push({kind:'minion',team,x:p.x+sign*(25+i*12),y:p.y+sign*(i-1)*15,
   hp:110,max:110,atk:12,range:55,speed:57,cd:0,stun:0});
 }
}
function all(){return units.concat(minions,summons,towers);}
function alive(u){return u.hp>0&&!(u.banish>0);}
function nearest(u,list,max=Infinity){
 let best=null,bd=max;
 for(const v of list){if(!alive(v))continue;const d=dist(u,v);if(d<bd){bd=d;best=v;}}
 return best;
}
function enemies(u){return all().filter(v=>v.team!==u.team&&alive(v));}
function protectedCore(v){return v.kind==='core'&&towers.some(t=>t.team===v.team&&t.kind==='tower'&&alive(t));}
function fx(x,y,color,r=40){effects.push({x,y,color,r,life:.48,max:.48});}
function announce(x,y,text,color='#fff0b0',life=1.5){notices.push({x,y,text,color,life,max:life});}
function icon(x,y,type){icons.push({x,y,type,life:1.1});}
function damage(v,n,source){
 if(!alive(v)||protectedCore(v))return;
 v.hp=Math.max(0,v.hp-n);
 if(v.hp===0){
  fx(v.x,v.y,teamColors[v.team],45);
  const owner=source&&(source.owner||source);
  if(owner&&owner.kind==='hero')owner.coins+=v.kind==='hero'?100:v.kind==='minion'?25:40;
  if(v.kind==='hero'){v.respawn=7; if(v===player){destination=null;focus=null;}}
  if(v.kind==='core')finish(v.team===1);
 }
}
function shoot(u,v,n){
 if(!alive(v))return;
 shots.push({x:u.x,y:u.y-13,tx:v.x,ty:v.y-12,life:.22,color:teamColors[u.team]});
 damage(v,n,u);
}
function move(u,x,y,dt){
 const dx=x-u.x,dy=y-u.y,d=Math.hypot(dx,dy);if(d<1)return;
 const step=Math.min(d,u.speed*dt);u.x=clamp(u.x+dx/d*step,18,W-18);u.y=clamp(u.y+dy/d*step,38,H-18);
 if(Math.abs(dx)>2)u.face=dx>0?1:-1;
}
function cast(u,k,aim){
 if(!u||!alive(u)||u.skills[k]>0)return;
 const sk=HEROES[u.i].skills[k];let target=nearest(aim||u,enemies(u),10000);
 const nearby=nearest(u,enemies(u),310);
 if(!target||dist(u,target)>310)target=nearby;
 u.skills[k]=sk.cd;beep(360+k*170);
 icon(u.x,u.y-46,sk.type);
 if(sk.type==='summon'){
  summons.push({kind:'summon',team:u.team,owner:u,x:u.x+22,y:u.y+8,hp:240,max:240,
   speed:115,atk:sk.power,range:90,cd:0,life:12,face:u.face});
  fx(u.x,u.y,'#f9d487',75);announce(u.x,u.y-50,'Воздухан на подмоге!');return;
 }
 if(sk.type==='poison'){
  if(target){shoot(u,target,sk.power);fx(target.x,target.y,'#a2ed70',42);icon(target.x,target.y-30,'poison');
   if(alive(target)&&target.kind!=='tower'&&target.kind!=='core')
    toxins.push({target,source:u,life:4,next:1});
   announce(target.x,target.y-45,'Яд','#baf578');}
  return;
 }
 if(sk.type==='dance'){
  fx(u.x,u.y,'#d7a3ff',120);announce(u.x,u.y-55,'Танцуют все!','#edc8ff');
  for(const v of enemies(u))if(dist(u,v)<120){damage(v,sk.power,u);if(v.kind==='hero')v.stun=1.2;}
  return;
 }
 if(sk.type==='city'){
  const victim=nearest(u,enemies(u).filter(v=>v.kind==='hero'),310);
  if(victim){
   fx(victim.x,victim.y,'#ffb96c',110);
   const group=enemies(u).filter(v=>v.kind==='hero'&&dist(v,victim)<165);
   for(const v of group){damage(v,sk.power,u);if(alive(v))v.banish=2.5;}
   announce(-1,-1,'Телепортация в Челябинск','#ffd79a',2.5);
  }else announce(u.x,u.y-50,'Нет героев в радиусе','#ffd79a');
  return;
 }
 if(sk.type==='invoice'){
  const v=nearest(u,enemies(u).filter(v=>v.kind==='hero'),310)||target;
  if(v){
   const fee=Math.min(120,v.coins||0);if(v.kind==='hero')v.coins-=fee;
   shoot(u,v,sk.power);fx(v.x,v.y,'#fff0b0',85);icon(v.x,v.y-30,'invoice');
   announce(v.x,v.y-55,'Счёт: −'+fee+' монет','#ffe29c');
  }return;
 }
 if(sk.type==='heal'){
  const ally=units.filter(v=>v!==u&&v.team===u.team&&alive(v)&&v.hp<v.max&&dist(u,v)<250)
   .sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
  if(ally){shots.push({x:u.x,y:u.y,tx:ally.x,ty:ally.y,life:.22,color:'#76efb0'});u.x=ally.x;u.y=ally.y;}
  const allies=units.filter(v=>v.team===u.team&&alive(v)&&dist(u,v)<180);
  for(const a of allies){a.hp=Math.min(a.max,a.hp+sk.power);fx(a.x,a.y,'#76efb0',35);}
  announce(u.x,u.y-52,'Яна уже едет','#aaf5cd');return;
 }
 if(sk.type==='dash'){
  const from={x:u.x,y:u.y},toward=target||aim||{x:u.x+(u.face||1)*100,y:u.y};
  const d=dist(u,toward)||1;
  u.x=clamp(u.x+(toward.x-u.x)*Math.min(1,100/d),18,982);
  u.y=clamp(u.y+(toward.y-u.y)*Math.min(1,100/d),38,582);
  fx(u.x,u.y,HEROES[u.i].color,70);announce(u.x,u.y-50,'Снегоход!','#d0f4ff',.9);
  for(const v of enemies(u)){
   const dx=u.x-from.x,dy=u.y-from.y;
   const t=clamp(((v.x-from.x)*dx+(v.y-from.y)*dy)/(dx*dx+dy*dy||1),0,1);
   if(dist(v,{x:from.x+t*dx,y:from.y+t*dy})<55)damage(v,sk.power,u);
  }return;
 }
 if(sk.type==='area'||sk.type==='ultimate'){
  const radius=sk.type==='ultimate'?180:100;
  const center=sk.type==='ultimate'&&target?target:u;
  fx(center.x,center.y,HEROES[u.i].color,radius);
  for(const v of enemies(u))if(dist(center,v)<radius)damage(v,sk.power,u);
  return;
 }
 if(target){shoot(u,target,sk.power);fx(target.x,target.y,HEROES[u.i].color,35);
 if(sk.type==='stun')target.stun=1.5;}
 else fx(u.x,u.y,HEROES[u.i].color,35);
}
function finish(won){
 mode='end';$('heading').textContent=won?'Победа!':'Поражение';
 $('subtitle').textContent=won?'Вражеское ядро уничтожено.':'Ваше ядро разрушено. Можно попробовать снова.';
 $('start').textContent='Ещё раз →';$('choices').style.display='grid';$('overlay').hidden=false;choose();
}
function tick(dt){
 clock+=dt;wave-=dt;if(wave<=0){spawnWave();wave=12;}
 for(const p of toxins){
  p.life-=dt;p.next-=dt;
  if(p.next<=0&&alive(p.target)){damage(p.target,9,p.source);fx(p.target.x,p.target.y,'#a2ed70',20);p.next=1;}
 }
 toxins=toxins.filter(p=>p.life>0&&alive(p.target));
 for(const u of units){
  if(u.banish>0){u.banish=Math.max(0,u.banish-dt);if(u.banish===0)fx(u.x,u.y,'#ffb96c',65);continue;}
  if(!alive(u)){
   u.respawn-=dt;if(u.respawn<=0){const p=home[u.team];u.hp=u.max;u.x=p.x;u.y=p.y;u.stun=0;}continue;
  }
  u.cd=Math.max(0,u.cd-dt);u.skills=u.skills.map(c=>Math.max(0,c-dt));u.stun=Math.max(0,u.stun-dt);
  if(u.stun>0)continue;
  if(u.controlled){
   let dx=0,dy=0;
   if(keys.has('KeyW')||keys.has('ArrowUp'))dy--;
   if(keys.has('KeyS')||keys.has('ArrowDown'))dy++;
   if(keys.has('KeyA')||keys.has('ArrowLeft'))dx--;
   if(keys.has('KeyD')||keys.has('ArrowRight'))dx++;
   if(dx||dy){destination=null;focus=null;const l=Math.hypot(dx,dy);move(u,u.x+dx/l*100,u.y+dy/l*100,dt);}
   else if(focus&&alive(focus)){if(dist(u,focus)>u.range)move(u,focus.x,focus.y,dt);}
   else if(destination){if(dist(u,destination)<5)destination=null;else move(u,destination.x,destination.y,dt);}
   const v=focus&&alive(focus)?focus:(attackHeld?nearest(u,enemies(u),u.range):null);
   if(v&&dist(u,v)<=u.range&&u.cd<=0){shoot(u,v,u.atk);u.cd=.75;}
  }else{
   const v=nearest(u,enemies(u),250);
   if(v){
    if(dist(u,v)>u.range*.9)move(u,v.x,v.y,dt);
    else if(u.cd<=0){shoot(u,v,u.atk);u.cd=.85;}
    if(v.kind==='hero'&&dist(u,v)<220&&u.skills[0]<=0)cast(u,0,v);
    if(u.skills[1]<=0&&((u.i===2&&u.hp<u.max*.7)||(u.i!==2&&dist(u,v)<115)))cast(u,1,v);
    if(v.kind==='hero'&&dist(u,v)<170&&u.skills[2]<=0&&clock>15)cast(u,2,v);
   }else move(u,home[1-u.team].x,home[1-u.team].y,dt);
  }
 }
 for(const u of minions){
  if(!alive(u))continue;u.cd=Math.max(0,u.cd-dt);
  const v=nearest(u,enemies(u),150);
  if(v){if(dist(u,v)>u.range)move(u,v.x,v.y,dt);else if(u.cd<=0){shoot(u,v,u.atk);u.cd=1;}}
  else move(u,home[1-u.team].x,home[1-u.team].y,dt);
 }
 for(const u of summons){
  if(!alive(u))continue;
  u.life-=dt;u.cd=Math.max(0,u.cd-dt);
  const v=nearest(u,enemies(u),250);
  if(v){if(dist(u,v)>u.range)move(u,v.x,v.y,dt);else if(u.cd<=0){shoot(u,v,u.atk);u.cd=.8;}}
  else if(alive(u.owner))move(u,u.owner.x,u.owner.y,dt);
 }
 summons=summons.filter(u=>alive(u)&&u.life>0);
 for(const u of towers){
  if(!alive(u))continue;u.cd=Math.max(0,u.cd-dt);
  const v=nearest(u,enemies(u).filter(v=>v.kind!=='tower'&&v.kind!=='core'),175);
  if(v&&u.cd<=0){shoot(u,v,38);u.cd=1.15;}
 }
 minions=minions.filter(alive);
 effects.forEach(e=>e.life-=dt);effects=effects.filter(e=>e.life>0);
 shots.forEach(e=>e.life-=dt);shots=shots.filter(e=>e.life>0);
 notices.forEach(e=>e.life-=dt);notices=notices.filter(e=>e.life>0);
 icons.forEach(e=>e.life-=dt);icons=icons.filter(e=>e.life>0);
}
// A seeded map is drawn once, so the game needs no external art assets.
const terrain=document.createElement('canvas');terrain.width=W;terrain.height=H;
{
 const c=terrain.getContext('2d');let seed=90210;
 function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
 const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#234941');g.addColorStop(.5,'#30594a');g.addColorStop(1,'#213d42');
 c.fillStyle=g;c.fillRect(0,0,W,H);
 for(let i=0;i<3200;i++){
  const x=rand()*W,y=rand()*H;
  ellipse(c,x,y,1+rand()*3,.7+rand()*1.5,rand()>.5?'#82a77828':'#102e3029');
 }
 const path=[[70,510],[240,425],[390,340],[520,300],[650,235],[790,165],[930,90]];
 function lane(width,color){c.beginPath();path.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.lineJoin='round';c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();}
 lane(125,'#243b37');lane(113,'#68725a');lane(98,'#77765e');lane(84,'#817d64');
 for(let i=0;i<700;i++){
  const t=rand()*(path.length-1),k=Math.floor(t),f=t-k;
  const x=path[k][0]*(1-f)+path[k+1][0]*f+(rand()-.5)*68;
  const y=path[k][1]*(1-f)+path[k+1][1]*f+(rand()-.5)*68;
  ellipse(c,x,y,1+rand()*3,1+rand(),rand()>.5?'#a29a754d':'#4a514334');
 }
 function laneDistance(x,y){
  let d=Infinity;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1];
   const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);
   d=Math.min(d,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));
  }return d;
 }
 for(let i=0;i<210;i++){
  const x=rand()*W,y=rand()*H;
  if(laneDistance(x,y)<76||dist({x,y},home[0])<70||dist({x,y},home[1])<70)continue;
  if(rand()<.24){
   ellipse(c,x+3,y+3,12,5,'#142d2a88');
   poly(c,[[x-11,y],[x-8,y-10],[x+2,y-14],[x+12,y-6],[x+10,y+1]],'#59685d');
   poly(c,[[x-8,y-10],[x+2,y-14],[x+7,y-7],[x-2,y-5]],'#788376');
  }else{
   ellipse(c,x,y+2,12,5,'#17372d70');
   for(let j=0;j<4;j++)ellipse(c,x+(rand()-.5)*13,y-rand()*7,4+rand()*4,5+rand()*4,['#376e49','#457953','#52875b'][Math.floor(rand()*3)]);
   if(rand()<.23)circle(c,x,y-7,1.7,'#e5c785');
  }
 }
 for(const p of home){ellipse(c,p.x,p.y,51,29,'#374644');ellipse(c,p.x,p.y,45,24,'#59645a');}
}
function bar(x,y,w,h,ratio,color){
 ctx.fillStyle='#111b28dd';ctx.fillRect(x-w/2-1,y-1,w+2,h+2);
 ctx.fillStyle=color;ctx.fillRect(x-w/2,y,w*clamp(ratio,0,1),h);
}
function structure(u){
 const x=u.x,y=u.y,col=teamColors[u.team];
 if(!alive(u)){
  ellipse(ctx,x,y,20,8,'#394840');poly(ctx,[[x-13,y],[x-8,y-7],[x+4,y-8],[x+14,y]],'#626c60');return;
 }
 ellipse(ctx,x,y+3,25,11,'#172a3088');
 ellipse(ctx,x,y,22,10,'#4c585a');ellipse(ctx,x,y-3,18,8,col);
 if(u.kind==='core'){
  poly(ctx,[[x,y-58],[x+15,y-33],[x+9,y-12],[x-9,y-12],[x-15,y-33]],col);
  poly(ctx,[[x,y-58],[x+2,y-30],[x-9,y-12],[x-15,y-33]],'#ffffff60');
 }else{
  poly(ctx,[[x-13,y-4],[x-9,y-32],[x+9,y-32],[x+13,y-4]],'#788284');
  poly(ctx,[[x-15,y-32],[x,y-44],[x+15,y-32],[x,y-23]],col);
  circle(ctx,x,y-34,5,'#e3f6f0');
 }
 bar(x,y-(u.kind==='core'?64:50),43,4,u.hp/u.max,col);
}
function drawUnit(u){
 if(!alive(u))return;
 const col=teamColors[u.team];
 if(u.kind==='summon'){
  ellipse(ctx,u.x,u.y+2,15,6,'#142a3488');
  poly(ctx,[[u.x-8,u.y],[u.x-6,u.y-21],[u.x+6,u.y-21],[u.x+10,u.y]],col);
  circle(ctx,u.x,u.y-27,8,'#e5b994');
  bar(u.x,u.y-39,25,3,u.hp/u.max,col);
  ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffedb9';ctx.fillText('Воздухан',u.x,u.y-43);return;
 }
 if(u.kind==='minion'){
  ellipse(ctx,u.x,u.y+2,8,4,'#10232d88');
  poly(ctx,[[u.x-6,u.y],[u.x-5,u.y-11],[u.x+5,u.y-11],[u.x+7,u.y]],col);
  circle(ctx,u.x,u.y-14,5,'#c7c8b1');
  bar(u.x,u.y-22,17,2,u.hp/u.max,col);return;
 }
 if(u.controlled){
  ctx.lineWidth=2;ctx.strokeStyle='#e3ff91';ctx.beginPath();ctx.ellipse(u.x,u.y,21,9,0,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;
 }else ellipse(ctx,u.x,u.y+1,19,8,u.team?'#ff817e66':'#64e4dc66');
 const bob=Math.sin(clock*7+u.i*2+u.team)*1.1;
 heroArt(ctx,HEROES[u.i],u.i,u.x,u.y+bob,1.05,u.face||1);
 bar(u.x,u.y-57,37,4,u.hp/u.max,col);
 ctx.font='bold '+(zoom>1?16:10)+'px system-ui';ctx.textAlign='center';ctx.fillStyle='#f4f6ed';
 ctx.fillText(u.controlled?'Ты · '+HEROES[u.i].name:HEROES[u.i].name,u.x,u.y-62);
 if(u===focus){ctx.lineWidth=2;circle(ctx,u.x,u.y,22,null,'#ffb17a');ctx.lineWidth=1;}
 if(u.stun>0)circle(ctx,u.x,u.y-70,3,'#ffdf67');
}
function skillIcon(p){
 ctx.save();ctx.translate(p.x,p.y-(1-p.life/1.1)*22);
 const scale=1+Math.sin((1-p.life/1.1)*Math.PI)*.25;ctx.scale(scale,scale);
 const t=p.type;
 if(t==='poison'){
  ellipse(ctx,0,0,13,7,'#a8b7a3');circle(ctx,8,-3,6,'#a8b7a3');
  circle(ctx,7,-8,3,'#e1a3b6');circle(ctx,12,-4,1.5,'#18262b');
  ctx.strokeStyle='#e1a3b6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-12,1);ctx.quadraticCurveTo(-23,-4,-20,-10);ctx.stroke();
 }else if(t==='area'||t==='dance'){
  ctx.rotate(-.16);poly(ctx,[[-5,-17],[5,-17],[5,-8],[9,-4],[9,12],[-9,12],[-9,-4],[-5,-8]],'#94552f');
  ctx.fillStyle='#f0d7a4';ctx.fillRect(-6,-19,12,4);ctx.fillRect(-8,-2,16,9);
  if(t==='dance'){ctx.fillStyle='#e9b5ff';ctx.font='bold 23px system-ui';ctx.fillText('♪',13,-6);ctx.fillText('♫',-22,-12);}
 }else if(t==='dash'){
  poly(ctx,[[-18,4],[-11,-4],[5,-5],[13,2],[8,6],[-15,7]],'#79d7ec');
  poly(ctx,[[-7,-4],[-4,-13],[1,-13],[5,-5]],'#d9faff');
  ctx.strokeStyle='#e3f6ff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-21,10);ctx.lineTo(13,10);ctx.lineTo(19,5);ctx.stroke();
 }else if(t==='bolt'){
  ctx.rotate(-.6);ctx.fillStyle='#afc7cf';ctx.fillRect(-5,-15,10,26);
  ctx.fillStyle='#eafaff';ctx.fillRect(-3,-20,6,6);ctx.fillStyle='#69ddc6';ctx.fillRect(-6,-5,12,9);
 }else if(t==='invoice'){
  poly(ctx,[[-11,-16],[7,-16],[12,-10],[12,16],[-11,16]],'#fff0c8');
  ctx.fillStyle='#836344';for(let i=0;i<4;i++)ctx.fillRect(-7,-8+i*5,14,2);
 }else if(t==='heal'){
  ctx.fillStyle='#a5f3ce';ctx.fillRect(-4,-13,8,26);ctx.fillRect(-13,-4,26,8);
 }else if(t==='summon'){
  circle(ctx,0,-8,7,'#ffe0ae');poly(ctx,[[-10,13],[-7,0],[7,0],[10,13]],'#f5c46e');
 }else{circle(ctx,0,0,10,'#ffb96c');}
 ctx.restore();
}
function camera(){
 const mobile=window.matchMedia('(max-width:680px)').matches;
 const height=mobile?750:600;
 if(canvas.height!==height)canvas.height=height;
 zoom=mobile?1.65:1;
 const p=player&&alive(player)&&mode!=='menu'?player:{x:W/2,y:H/2};
 cam.x=clamp(p.x-W/(2*zoom),0,Math.max(0,W-W/zoom));
 cam.y=clamp(p.y-height/(2*zoom),0,Math.max(0,H-height/zoom));
}
function mapHud(){
 const mobile=zoom>1, w=mobile?180:155,h=w*.6,x=W-w-13,y=13;
 ctx.fillStyle='#10212be8';ctx.fillRect(x-4,y-4,w+8,h+8);
 ctx.drawImage(terrain,x,y,w,h);
 const mark=(u,r)=>circle(ctx,x+u.x/W*w,y+u.y/H*h,r,teamColors[u.team]);
 towers.filter(alive).forEach(u=>mark(u,3));
 units.filter(alive).forEach(u=>mark(u,u.controlled?4:3));
 if(player&&alive(player)){ctx.strokeStyle='#eaffab';ctx.lineWidth=2;
  ctx.strokeRect(x+cam.x/W*w,y+cam.y/H*h,w/zoom,h/zoom);ctx.lineWidth=1;}
 const seconds=Math.floor(clock),time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 ctx.font='bold '+(mobile?30:19)+'px system-ui';ctx.textAlign='center';
 if(mobile){
  ctx.fillStyle='#10212bdc';ctx.fillRect(13,13,150,45);
  ctx.fillStyle='#f2f1e4';ctx.fillText(time,88,46);
 }else{
  ctx.fillStyle='#10212bdc';ctx.fillRect(410,12,180,35);
  ctx.fillStyle=teamColors[0];ctx.fillText('Союз',445,36);
  ctx.fillStyle='#f2f1e4';ctx.fillText(time,500,36);
  ctx.fillStyle=teamColors[1];ctx.fillText('Враг',555,36);
 }
}
function render(){
 camera();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#203a34';ctx.fillRect(0,0,W,canvas.height);
 ctx.save();ctx.scale(zoom,zoom);ctx.translate(-cam.x,-cam.y);ctx.drawImage(terrain,0,0);
 if(destination&&mode==='play'){ctx.lineWidth=2;circle(ctx,destination.x,destination.y,9,null,'#a3f4dc');ctx.lineWidth=1;}
 const objects=[...towers,...minions,...summons,...units].sort((a,b)=>a.y-b.y);
 for(const u of objects){if(u.kind==='tower'||u.kind==='core')structure(u);else drawUnit(u);}
 for(const s of shots){
  ctx.globalAlpha=clamp(s.life/.22,0,1);ctx.strokeStyle=s.color;ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.tx,s.ty);ctx.stroke();circle(ctx,s.tx,s.ty,4,s.color);
 }
 for(const e of effects){
  const t=1-e.life/e.max;ctx.globalAlpha=(1-t)*.8;ctx.lineWidth=4*(1-t)+1;
  circle(ctx,e.x,e.y-8,Math.max(3,e.r*(.25+.75*t)),null,e.color);
 }
 ctx.globalAlpha=1;
 for(const n of notices){
  if(n.x<0)continue;
  ctx.font='bold 15px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#142331';
  const y=n.y-(1-n.life/n.max)*18;ctx.strokeText(n.text,n.x,y);ctx.fillStyle=n.color;ctx.fillText(n.text,n.x,y);
 }
 for(const p of icons)skillIcon(p);
 ctx.globalAlpha=1;ctx.lineWidth=1;ctx.restore();mapHud();
 if(notices.some(n=>n.x<0)){
  const n=notices.find(n=>n.x<0),y=canvas.height*.2;
  ctx.fillStyle='#172238ed';ctx.fillRect(245,y,510,84);
  ctx.fillStyle='#f6cc85';ctx.font='bold 27px system-ui';ctx.textAlign='center';ctx.fillText(n.text,500,y+36);
  ctx.fillStyle='#d5dfed';ctx.font='18px system-ui';ctx.fillText('Челябинск · '+Math.ceil(n.life)+' с',500,y+64);
 }
}
function buildSkills(){
 const box=$('skills');box.innerHTML='';
 const names=['Атака',...HEROES[selected].skills.map(s=>s.name)],labels=['Пробел','Q','E','R · Ульта'];
 names.forEach((name,i)=>{
  const b=document.createElement('button');b.className='skill';
  const strong=document.createElement('b');strong.textContent=name;b.appendChild(strong);
  if(i>0)b.title=HEROES[selected].skills[i-1].desc||'';
  const sub=document.createElement('span');sub.textContent=labels[i];b.appendChild(sub);
  const fill=document.createElement('i');fill.className='fill';b.appendChild(fill);
  b.onclick=()=>{if(mode!=='play')return;if(i===0){const v=nearest(player,enemies(player),player.range);
   if(v&&player.cd<=0&&alive(player)){shoot(player,v,player.atk);player.cd=.75;beep(270);}}
   else cast(player,i-1,pointer);};
  box.appendChild(b);
 });
}
function updateHud(){
 if(!player)return;
 $('status').textContent=HEROES[selected].name+' · '+Math.ceil(player.hp)+' / '+player.max+' HP · '+player.coins+' монет'+(player.banish>0?' · В Челябинске':!alive(player)?' · Возрождение '+Math.ceil(player.respawn)+' с':'');
 [...$('skills').children].forEach((b,i)=>{
  const cd=i===0?player.cd:player.skills[i-1],total=i===0?.75:HEROES[selected].skills[i-1].cd;
  b.disabled=cd>0||!alive(player)||mode!=='play';
  b.querySelector('span').textContent=cd>0?Math.ceil(cd)+' с':['Пробел','Q','E','R · Ульта'][i];
  b.querySelector('.fill').style.width=(100*(1-cd/total))+'%';
 });
}
function showMenu(){
 mode='menu';keys.clear();attackHeld=false;destination=null;focus=null;player=null;units=[];towers=[];minions=[];summons=[];toxins=[];notices=[];shots=[];effects=[];clock=0;
 $('heading').textContent='Выбери героиню';$('subtitle').textContent='Две союзницы помогут тебе снести вражеское ядро.';
 $('start').textContent='В бой →';$('choices').hidden=false;$('choices').style.display='grid';
 $('overlay').hidden=false;$('pause').textContent='Пауза';$('status').textContent='Готово к бою';choose();
}
function togglePause(){
 if(mode==='play'){
  mode='pause';keys.clear();attackHeld=false;$('heading').textContent='Пауза';$('subtitle').textContent='Матч приостановлен.';
  $('choices').style.display='none';$('details').style.display='none';$('start').textContent='Продолжить →';$('overlay').hidden=false;$('pause').textContent='Продолжить';
 }else if(mode==='pause'){mode='play';$('overlay').hidden=true;$('pause').textContent='Пауза';}
}
$('start').onclick=()=>{if(mode==='pause')togglePause();else start();};
$('restart').onclick=showMenu;$('pause').onclick=togglePause;
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent='Звук: '+(soundOn?'вкл.':'выкл.');if(soundOn)beep();};
function point(e){
 const r=canvas.getBoundingClientRect();
 return {x:clamp((e.clientX-r.left)*W/r.width/zoom+cam.x,0,W),
 y:clamp((e.clientY-r.top)*canvas.height/r.height/zoom+cam.y,0,H)};
}
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')pointer=point(e);});
canvas.addEventListener('pointerdown',e=>{
 if(mode!=='play')return;e.preventDefault();pointer=point(e);
 const v=nearest(pointer,enemies(player),32);
 if(v&&e.button!==2){focus=v;destination=null;}else{focus=null;destination={...pointer};}
 if(e.pointerType!=='mouse')pointer=null;
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 if(e.repeat){keys.add(e.code);return;}
 if(e.code==='KeyP'){togglePause();return;}
 if(mode!=='play')return;keys.add(e.code);
 if(e.code==='Space'){attackHeld=true;focus=null;}
 const k=['KeyQ','KeyE','KeyR'].indexOf(e.code);if(k>=0)cast(player,k,pointer);
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='Space')attackHeld=false;});
window.addEventListener('blur',()=>{keys.clear();attackHeld=false;if(mode==='play')togglePause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')togglePause();});
let hudTime=0;
function frame(t){
 const dt=last?Math.min(.04,(t-last)/1000):0;last=t;
 if(mode==='play'){tick(dt);hudTime+=dt;if(hudTime>.12){updateHud();hudTime=0;}}
 render();requestAnimationFrame(frame);
}
showMenu();requestAnimationFrame(frame);
