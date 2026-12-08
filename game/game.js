// "נגמרו הטוקנים": a catch game from the book "באגים בהייטק".
// The global record lives in the checkout worker (checkout-worker/worker.js, routes /game/*).
(function(){
'use strict';
const ESHEL="/game/img/eshel.jpg";
const cv=document.getElementById('cv'),ctx=cv.getContext('2d'),stage=document.getElementById('stage');
const fillEl=document.getElementById('fill'),tkEl=document.getElementById('tk'),timeEl=document.getElementById('time');
const intro=document.getElementById('intro'),over=document.getElementById('over');
const $=id=>document.getElementById(id);
const C={ink:'#2b2a38',lime:'#b7e04a',err:'#e8457a',warn:'#ffd43b',blue:'#2f55e0',pink:'#f4a9c8',paper:'#fffdf8'};
const img=new Image();img.src=ESHEL;const BUGS={"warn1": ["/game/img/warn1.jpg", 84, 94], "x1": ["/game/img/x1.jpg", 111, 118], "bang": ["/game/img/bang.jpg", 81, 90], "warn2": ["/game/img/warn2.jpg", 119, 119], "x2": ["/game/img/x2.jpg", 84, 92], "e404": ["/game/img/e404.jpg", 123, 73], "win": ["/game/img/win.jpg", 290, 185]};const bugImg={};for(const k in BUGS){const im=new Image();im.src=BUGS[k][0];bugImg[k]=im;if(k==='win')im.onload=()=>{buildWinHalo();if(!running)pose();};}
const SNK={"bamba": ["/game/img/bamba.jpg", 71, 130], "snick": ["/game/img/snick.jpg", 41, 130], "gum": ["/game/img/gum.jpg", 80, 130]};for(const k in SNK){const im=new Image();im.src=SNK[k][0];bugImg[k]=im;BUGS[k]=SNK[k];if(k==='gum')im.onload=()=>{buildGumHalo();if(!running)pose();};}
const boss=[1,2].map(n=>{const im=new Image();im.src='/game/img/boss'+n+'.jpg';im.onload=()=>{if(!running)pose();};return im;});
const tok=new Image();tok.src='/game/img/token.jpg';
let W=0,H=0,dpr=1;
function size(){dpr=Math.min(2,window.devicePixelRatio||1);W=stage.clientWidth;H=stage.clientHeight;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);if(!running)pose();}
const ro=new ResizeObserver(size);ro.observe(stage);
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
let best=0;try{best=+localStorage.getItem('tokens-best')||0}catch(e){}
const P={x:0.5,face:1,tx:null};
const MAXT=128;let paused=false,happy=0,gumNext=16;const pz=document.getElementById('pz'),pauseEl=document.getElementById('pause');
let items=[],pops=[],tokens=MAXT,t=0,running=false,last=0,spawnT=0,shake=0,bubble=null,keys={};
const LINES_BUG=['אין באג ✅','זה פיצ\'ר','עובד אצלי','תשאל את הצ\'אט','למה כל הבאגים ההזויים עליי?','מה שלום המשימה?'];
const LINES_TOK=['שפע','אני אלפא','10x','מיינדסט','עוד טוקן!','פרמפטת ושכחת','שייקספיר של פרומפטים'];
function eshelBox(){const h=Math.min(H*0.32,260),w=h*336/640;const cx=P.x*W;return{x:cx-w/2,y:H-h-8,w,h};}
function wob(n,r){const a=[];for(let i=0;i<n;i++)a.push(r*(0.9+rnd()*0.2));return a;}
function spawn(){
  const bugShare=Math.min(0.55,0.28+t/220);
  const bug=rnd()<bugShare;const r=Math.max(16,Math.min(W,H)*0.035);
  const BK=['warn1','x1','bang','warn2','x2','x1','warn1','e404','win'];let kind='tok';if(!bug){const q=rnd();if(t>=gumNext&&q<0.35){kind='gum';gumNext=t+32;}else if(q<0.085)kind=rnd()<0.5?'bamba':'snick';}if(bug){const q=rnd();kind=q<0.07?'boss':q<0.16?'win':BK[Math.floor(rnd()*8)];}
  items.push({bug,kind,x:r+rnd()*(W-2*r),y:-r,r,vy:(H*0.22+rnd()*H*0.12)*(1+t/90),rot:rnd()*6,vr:(rnd()-.5)*2,w:wob(12,r)});
}
function blob(it){ctx.beginPath();for(let i=0;i<=12;i++){const a=i/12*Math.PI*2,rr=it.w[i%12];const px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();}
function drawItem(it){
  ctx.save();ctx.translate(it.x,it.y);ctx.rotate(Math.sin(it.rot)*0.25);ctx.lineWidth=2.5;ctx.lineJoin='round';ctx.strokeStyle=C.ink;
  const r=it.r;
  if(it.kind==='tok'){const th=r*3.4,tw=th*153/242;ctx.globalCompositeOperation='multiply';ctx.drawImage(tok,-tw/2,-th/2,tw,th);ctx.globalCompositeOperation='source-over';}
  else if(it.kind==='boss'){const bh=r*5,bw=bh*190/218,fr=boss[Math.floor((running?t:0)*5+it.rot)%2];ctx.globalCompositeOperation='multiply';ctx.drawImage(fr,-bw/2,-bh/2,bw,bh);ctx.globalCompositeOperation='source-over';}
  else if(bugImg[it.kind]){const [,bw,bh]=BUGS[it.kind];const s=(it.kind==='win'?r*5.2:it.kind==='e404'?r*3.2:SNK[it.kind]?r*3.1:r*2.3)/Math.max(bw,bh);const gh=it.kind==='gum'&&gumHalo;if(gh)glowBehind(gh,-bw*s/2,-bh*s/2,bw*s,0.85);
    if(it.kind==='win'){const tt=(running?t:0)+it.rot;ctx.translate(Math.sin(tt*47)*1.6,Math.sin(tt*31)*1.1);if(winHalo)glowBehind(winHalo,-bw*s/2,-bh*s/2,bw*s,0.45+0.45*Math.abs(Math.sin(tt*5)),'#ff2d55');}ctx.globalCompositeOperation='multiply';ctx.drawImage(bugImg[it.kind],-bw*s/2,-bh*s/2,bw*s,bh*s);if(gh){sheenOn(gh,-bw*s/2,-bh*s/2,bw*s,bh*s,0.5);const f=((running?t:0)*0.9+it.rot)%1,e=Math.sin(f*Math.PI),sz=4.5*e,pt=gh.pts[(Math.floor((running?t:0)*0.9+it.rot)*7919)%gh.pts.length],x=-bw*s/2+bw*s*pt[0],y=-bh*s/2+bh*s*pt[1];ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=0.85*e;ctx.fillStyle='#fff';ctx.shadowColor='hsl('+(((running?t:0)*60)%360)+',90%,72%)';ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(x,y-sz);ctx.quadraticCurveTo(x,y,x+sz,y);ctx.quadraticCurveTo(x,y,x,y+sz);ctx.quadraticCurveTo(x,y,x-sz,y);ctx.quadraticCurveTo(x,y,x,y-sz);ctx.fill();ctx.restore();}ctx.globalCompositeOperation='source-over';}
  else if(it.kind==='x'){blob(it);ctx.fillStyle=C.err;ctx.fill();ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=r*0.22;ctx.lineCap='round';const k=r*0.38;ctx.beginPath();ctx.moveTo(-k,-k);ctx.lineTo(k,k);ctx.moveTo(k,-k);ctx.lineTo(-k,k);ctx.stroke();}
  else{ctx.beginPath();ctx.moveTo(0,-r*1.05);ctx.lineTo(r*1.05,r*0.8);ctx.lineTo(-r*1.05,r*0.8);ctx.closePath();ctx.fillStyle=C.warn;ctx.fill();ctx.stroke();ctx.fillStyle=C.ink;ctx.font=`700 ${r*0.95}px Heebo,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',0,r*0.2);}
  ctx.restore();
}
// happy hour glow: a rainbow rim around Eshel's own outline (upper body, above the monitor)
let halo=null;const off=document.createElement('canvas'),ox=off.getContext('2d');
function makeHalo(img){try{const iw=img.naturalWidth,ih=img.naturalHeight,m=document.createElement('canvas');m.width=iw;m.height=ih;const mx=m.getContext('2d');mx.drawImage(img,0,0);
  const d=mx.getImageData(0,0,iw,ih),a=d.data,N=iw*ih,ink=new Uint8Array(N),out=new Uint8Array(N),q=[];
  for(let p=0;p<N;p++)ink[p]=Math.min(a[4*p],a[4*p+1],a[4*p+2])<225?1:0;
  // close small gaps in the pencil lines so the inside of the drawing stays inside
  {const R=4,t1=new Uint8Array(N);for(let y=0;y<ih;y++)for(let x=0;x<iw;x++){let v=0;for(let k=-R;k<=R&&!v;k++){const xx=x+k;if(xx>=0&&xx<iw&&ink[y*iw+xx])v=1;}t1[y*iw+x]=v;}
   for(let y=0;y<ih;y++)for(let x=0;x<iw;x++){let v=0;for(let k=-R;k<=R&&!v;k++){const yy=y+k;if(yy>=0&&yy<ih&&t1[yy*iw+x])v=1;}ink[y*iw+x]=v;}}
  // Eshel and the computer are one figure: everything not reachable from the edges is inside
  for(let x=0;x<iw;x++)q.push(x,(ih-1)*iw+x);for(let y=0;y<ih;y++)q.push(y*iw,y*iw+iw-1);
  while(q.length){const p=q.pop();if(out[p]||ink[p])continue;out[p]=1;const x=p%iw;if(x>0)q.push(p-1);if(x<iw-1)q.push(p+1);if(p>=iw)q.push(p-iw);if(p<N-iw)q.push(p+iw);}
  for(let p=0;p<N;p++){a[4*p]=a[4*p+1]=a[4*p+2]=0;a[4*p+3]=out[p]?0:255;}mx.putImageData(d,0,0);
  const P=44,h0=document.createElement('canvas');h0.width=iw+2*P;h0.height=ih+2*P;const h0x=h0.getContext('2d');
  // many faint rings: strongest at the outline, fading to nothing outward
  for(let rr=17;rr>=1;rr--){h0x.globalAlpha=0.03+0.07*Math.pow(1-rr/17,1.5);for(let k=0;k<24;k++){const an=(k+rr*0.37)/24*Math.PI*2;h0x.drawImage(m,P+Math.cos(an)*rr,P+Math.sin(an)*rr);}}
  const h=document.createElement('canvas');h.width=h0.width;h.height=h0.height;const hx=h.getContext('2d');
  hx.filter='blur(3px)';hx.drawImage(h0,0,0);hx.filter='none';if(hx.filter!=='none'||!('filter' in hx))hx.drawImage(h0,0,0);
  // keep it attached to the outline
  for(let rr=6;rr>=1;rr--){hx.globalAlpha=0.1;for(let k=0;k<20;k++){const an=(k+rr*0.37)/20*Math.PI*2;hx.drawImage(m,P+Math.cos(an)*rr,P+Math.sin(an)*rr);}}hx.globalAlpha=1;
  // cut the figure out of the glow, a few pixels inside its edge, so no pale paper rim shows between them
  {const R=4,t1=new Uint8Array(N),o2=new Uint8Array(N);for(let y=0;y<ih;y++)for(let x=0;x<iw;x++){let v=0;for(let k=-R;k<=R&&!v;k++){const xx=x+k;if(xx>=0&&xx<iw&&out[y*iw+xx])v=1;}t1[y*iw+x]=v;}
   for(let y=0;y<ih;y++)for(let x=0;x<iw;x++){let v=0;for(let k=-R;k<=R&&!v;k++){const yy=y+k;if(yy>=0&&yy<ih&&t1[yy*iw+x])v=1;}o2[y*iw+x]=v;}
   const e=document.createElement('canvas');e.width=iw;e.height=ih;const ex=e.getContext('2d'),ed=ex.createImageData(iw,ih);for(let p=0;p<N;p++)ed.data[4*p+3]=o2[p]?0:255;ex.putImageData(ed,0,0);
   hx.globalCompositeOperation='destination-out';hx.drawImage(e,P,P);}
  const pts=[];for(let y=6;y<ih-6;y+=7)for(let x=6;x<iw-6;x+=7)if(!out[y*iw+x])pts.push([x/iw,y/ih]);
  return {c:h,m,P,pts};}catch(e){return null;}}
function buildHalo(){halo=makeHalo(img);}
let gumHalo=null,winHalo=null;
function buildWinHalo(){const g=bugImg.win;if(g&&g.complete&&g.naturalWidth&&!winHalo)winHalo=makeHalo(g);}
function buildGumHalo(){const g=bugImg.gum;if(g&&g.complete&&g.naturalWidth&&!gumHalo)gumHalo=makeHalo(g);}
const off2=document.createElement('canvas'),ox2=off2.getContext('2d');
const offG=document.createElement('canvas'),oxG=offG.getContext('2d'),offG2=document.createElement('canvas'),oxG2=offG2.getContext('2d');
// the same holographic look for any small drawing (used for the gumball): halo behind, sheen on top
function glowBehind(hl,x,y,w,a,col){const sc=w/(hl.c.width-2*hl.P),ow=Math.ceil(hl.c.width*sc),oh=Math.ceil(hl.c.height*sc);if(offG.width!==ow||offG.height!==oh){offG.width=ow;offG.height=oh;}
  oxG.globalCompositeOperation='source-over';oxG.clearRect(0,0,ow,oh);oxG.drawImage(hl.c,0,0,ow,oh);oxG.globalCompositeOperation='source-in';oxG.fillStyle=col||rainbow(oxG,ow,oh);oxG.fillRect(0,0,ow,oh);
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=a;ctx.drawImage(offG,x-hl.P*sc,y-hl.P*sc);ctx.restore();}
function sheenOn(hl,x,y,w,h,a){const W2=Math.ceil(w),H2=Math.ceil(h);if(offG2.width!==W2||offG2.height!==H2){offG2.width=W2;offG2.height=H2;}
  oxG2.globalCompositeOperation='source-over';oxG2.clearRect(0,0,W2,H2);oxG2.drawImage(hl.m,0,0,W2,H2);oxG2.globalCompositeOperation='source-in';oxG2.fillStyle=sheen(oxG2,W2,H2);oxG2.fillRect(0,0,W2,H2);
  ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=a;ctx.drawImage(offG2,x,y);ctx.restore();}
function rainbow(c,w,h){const g=c.createLinearGradient(0,h,w,0);for(let n=0;n<=6;n++)g.addColorStop(n/6,'hsl('+((t*60+n*60)%360)+',80%,86%)');return g;}
// a soft iridescent band (pink to pale blue) that slides slowly across the figure
function sheen(c,w,h){const p=((t*0.35)%1.6)-0.3,g=c.createLinearGradient(0,0,w,h);const st=(o,col)=>{const v=p+o;if(v>=0&&v<=1)g.addColorStop(v,col);};
  g.addColorStop(0,'rgba(255,255,255,0)');st(-0.22,'rgba(255,255,255,0)');st(-0.1,'rgba(255,190,230,.9)');st(0,'rgba(225,215,255,1)');st(0.1,'rgba(185,230,255,.9)');st(0.22,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(255,255,255,0)');return g;}
function drawEshel(){
  const b=eshelBox();
  const glow=happy>0&&halo?(happy<2?0.35+0.5*Math.abs(Math.sin(t*8)):1):0;
  if(glow){const iw=img.naturalWidth,sc=b.w/iw,ow=Math.ceil(halo.c.width*sc),oh=Math.ceil(halo.c.height*sc);
    if(off.width!==ow||off.height!==oh){off.width=ow;off.height=oh;}
    ox.globalCompositeOperation='source-over';ox.clearRect(0,0,ow,oh);ox.drawImage(halo.c,0,0,ow,oh);ox.globalCompositeOperation='source-in';ox.fillStyle=rainbow(ox,ow,oh);ox.fillRect(0,0,ow,oh);
    ctx.save();ctx.globalAlpha=0.75*glow;ctx.drawImage(off,b.x-halo.P*sc,b.y-halo.P*sc);ctx.restore();}
  ctx.save();ctx.globalCompositeOperation='multiply';
  const iw=img.naturalWidth||1,ih=img.naturalHeight||1,cut=0.546,tt=running?t:0;const bob=running?Math.sin(tt*26)*1.6:0;ctx.drawImage(img,0,ih*cut,iw,ih*(1-cut),b.x,b.y+b.h*cut,b.w,b.h*(1-cut));ctx.drawImage(img,0,0,iw,ih*cut+5,b.x,b.y+bob,b.w,(ih*cut+5)*b.h/ih);ctx.globalCompositeOperation='source-over';if(running){const side=Math.floor(tt*7)%2,phase=(tt*7)%1;if(phase<0.6){const sx=side?b.x+b.w*0.31:b.x+b.w*0.87,sy=b.y+b.h*cut-4;ctx.strokeStyle=C.ink;ctx.lineWidth=2;ctx.lineCap='round';ctx.globalAlpha=1-phase/0.6;for(const a of[-0.7,0,0.7]){ctx.beginPath();ctx.moveTo(sx+Math.sin(a)*8,sy-Math.cos(a)*8);ctx.lineTo(sx+Math.sin(a)*15,sy-Math.cos(a)*15);ctx.stroke();}ctx.globalAlpha=1;}}
  ctx.restore();
  if(glow){const w=Math.ceil(b.w),h=Math.ceil(b.h);if(off2.width!==w||off2.height!==h){off2.width=w;off2.height=h;}
    ox2.globalCompositeOperation='source-over';ox2.clearRect(0,0,w,h);ox2.drawImage(halo.m,0,0,w,h);ox2.globalCompositeOperation='source-in';ox2.fillStyle=sheen(ox2,w,h);ox2.fillRect(0,0,w,h);
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=0.45*glow;ctx.drawImage(off2,b.x,b.y);ctx.restore();
    ctx.save();for(let n=0;n<3;n++){const ph=t*1.1+n/3,cyc=Math.floor(ph),f=ph-cyc,pt=halo.pts[(cyc*7919+n*104729)%halo.pts.length],x=b.x+b.w*pt[0],y=b.y+b.h*pt[1],e=Math.sin(f*Math.PI),sz=5*e;
      ctx.globalAlpha=0.85*e*glow;ctx.fillStyle='#fff';ctx.shadowColor='hsl('+((t*140+n*120)%360)+',95%,70%)';ctx.shadowBlur=10;ctx.beginPath();ctx.moveTo(x,y-sz);ctx.quadraticCurveTo(x,y,x+sz,y);ctx.quadraticCurveTo(x,y,x,y+sz);ctx.quadraticCurveTo(x,y,x-sz,y);ctx.quadraticCurveTo(x,y,x,y-sz);ctx.fill();}
    ctx.restore();}
  if(bubble&&!(bubble.delay>0)){ctx.save();ctx.font='700 17px Heebo,sans-serif';const tw=ctx.measureText(bubble.text).width+24;const bx=Math.min(Math.max(b.x+b.w/2,tw/2+8),W-tw/2-8),by=b.y-14;ctx.fillStyle='#fff';ctx.strokeStyle=C.ink;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(bx-tw/2,by-34,tw,30,15);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(bx-6,by-5);ctx.lineTo(bx+2,by+6);ctx.lineTo(bx+8,by-5);ctx.fill();ctx.fillStyle=bubble.c;ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='rtl';ctx.fillText(bubble.text,bx,by-19);ctx.restore();}
}
function drawPaper(){ctx.fillStyle=C.paper;ctx.fillRect(0,0,W,H);}
function render(){
  ctx.save();if(shake>0){ctx.translate((rnd()-.5)*shake,(rnd()-.5)*shake);}
  drawPaper();items.forEach(drawItem);drawEshel();
  pops.forEach(p=>{ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.direction=/[א-ת]/.test(p.text)?'rtl':'ltr';ctx.font='700 22px Heebo,sans-serif';ctx.fillStyle=p.c;ctx.textAlign='center';ctx.fillText(p.text,p.x,p.y);ctx.restore();});

  ctx.restore();
}
function hud(){const v=Math.max(0,tokens);fillEl.style.width=(v/MAXT*100)+'%';fillEl.classList.toggle('low',v<32&&!(happy>0));tkEl.setAttribute('aria-valuenow',Math.ceil(v));const s=Math.floor(t);timeEl.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function step(now){
  if(!running||paused)return;const dt=Math.min(0.05,(now-last)/1000);last=now;t+=dt;
  const drain=(7+t*0.2)*1.28;if(happy>0)happy-=dt;else tokens-=drain*dt;
  const sp=Math.max(0.28,0.95-t*0.012);spawnT-=dt;if(spawnT<=0){spawn();spawnT=sp*(0.6+rnd()*0.8);}
  const dir=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0);if(dir){P.x=Math.min(0.97,Math.max(0.03,P.x+dir*dt*0.9));P.face=dir;}
  if(P.tx!==null){const d=P.tx-P.x;if(Math.abs(d)>0.002)P.face=d>0?1:-1;P.x+=d*Math.min(1,dt*18);}
  const b=eshelBox();const hx=b.x+b.w*0.05,hw=b.w*0.9,hy=b.y+b.h*0.05,hh=b.h*0.55;
  items.forEach(it=>{it.y+=it.vy*dt;it.rot+=it.vr*dt;
    const hr=SNK[it.kind]?it.r*1.5:it.kind==='win'||it.kind==='boss'?it.r*2.2:it.bug?it.r:it.r*1.4;if(!it.dead&&it.x+hr>hx&&it.x-hr<hx+hw&&it.y+hr>hy&&it.y-hr<hy+hh&&!(it.bug&&happy>0)){it.dead=true;
      if(it.kind==='boss'){tokens-=32;shake=18;bubble=null;}
      else if(it.bug){const warn=it.kind==='warn1'||it.kind==='warn2',pen=it.kind==='win'?32:warn?8:16;tokens-=pen;shake=it.kind==='win'?18:warn?5:10;bubble={text:LINES_BUG[Math.floor(rnd()*LINES_BUG.length)],c:C.err,life:1.1};pops.push({text:'-'+pen,x:it.x,y:it.y,c:C.err,life:1});}
      else if(it.kind==='gum'){happy=8;gumNext=Math.max(gumNext,t+8+16);bubble={text:'האפי האוור!',c:'#d6337a',life:1.6};}else if(SNK[it.kind]){tokens=Math.min(MAXT,tokens+32);bubble={text:'work hard snacks harder',c:C.ink,life:1.5};pops.push({text:'+32',x:it.x,y:it.y,c:'#5a8a00',life:1});}else{tokens=Math.min(MAXT,tokens+16);if(rnd()<0.25)bubble={text:LINES_TOK[Math.floor(rnd()*LINES_TOK.length)],c:C.ink,life:0.9};pops.push({text:'+16',x:it.x,y:it.y,c:'#5a8a00',life:1});}}});
  items=items.filter(it=>!it.dead&&it.y-it.r<H);
  pops.forEach(p=>{p.y-=40*dt;p.life-=dt*1.2;});pops=pops.filter(p=>p.life>0);
  if(bubble){if(bubble.delay>0)bubble.delay-=dt;else{bubble.life-=dt;if(bubble.life<=0)bubble=null;}}
  shake=Math.max(0,shake-dt*40);
  render();hud();
  if(tokens<=0)return end();
  requestAnimationFrame(step);
}
function setPause(v){if(!running)return;paused=v;pauseEl.hidden=!v;pz.textContent=v?'▶':'❚❚';pz.setAttribute('aria-label',v?'המשך':'השהיה');if(v){document.getElementById('resume').focus();}else{last=performance.now();requestAnimationFrame(step);}}
pz.onclick=()=>setPause(!paused);document.getElementById('resume').onclick=()=>setPause(false);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running&&!paused)setPause(true);});
function start(){paused=false;happy=0;gumNext=16;pauseEl.hidden=true;pz.hidden=false;pz.textContent='❚❚';items=[];pops=[];tokens=MAXT;t=0;spawnT=0.3;bubble={text:'יאללה, מתחילים',c:C.ink,life:1.2};P.x=0.5;P.tx=null;intro.hidden=true;over.hidden=true;running=true;worldStart();track('game_start');last=performance.now();requestAnimationFrame(step);}
function end(){running=false;pz.hidden=true;tokens=0;happy=0;hud();const s=Math.floor(t);if(s>best){best=s;try{localStorage.setItem('tokens-best',best)}catch(e){}}
  document.getElementById('res').textContent='שרדת '+s+' שניות';
  document.getElementById('best').textContent=s>=best?'שיא אישי חדש. ההנהלה מתרשמת.':'השיא שלך: '+best+' שניות';
  bubble={text:'...',c:C.ink,life:99};render();over.hidden=false;document.getElementById('again').focus();
  worldEnd(s);track('game_over',{score:s});}
function pose(){
  if(!W)return;seed=11;items=[];t=20;
  [[.18,.22,'tok'],[.33,.47,'x1'],[.62,.3,'tok'],[.86,.74,'boss'],[.45,.12,'e404'],[.72,.08,'tok'],[.26,.66,'tok'],[.78,.2,'win'],[.12,.45,'bamba']].forEach(([x,y,k])=>{const r=Math.max(16,Math.min(W,H)*0.035);items.push({bug:k!=='tok',kind:k,x:x*W,y:y*H,r,rot:rnd()*6,w:wob(12,r)});});
  t=0;P.x=0.5;bubble=null;render();}
function toX(e){const r=stage.getBoundingClientRect();return Math.min(0.97,Math.max(0.03,(e.clientX-r.left)/r.width));}
stage.addEventListener('pointerdown',e=>{if(running){P.tx=toX(e);}});
stage.addEventListener('pointermove',e=>{if(running&&!paused&&(e.buttons||e.pointerType!=='mouse'||true))P.tx=toX(e);});
window.addEventListener('keydown',e=>{if(running&&(e.key==='p'||e.key==='P'||e.key==='פ'||e.key===' '||e.key==='Escape')){e.preventDefault();setPause(e.key==='Escape'?true:!paused);return;}keys[e.key]=true;if(e.key.startsWith('Arrow')){P.tx=null;if(running)e.preventDefault();}});
window.addEventListener('keyup',e=>{keys[e.key]=false;});
document.getElementById('go').onclick=start;document.getElementById('again').onclick=start;
img.onload=()=>{buildHalo();if(!running)pose();};
if(img.complete&&img.naturalWidth)buildHalo();
size();

// ---- global record ----
const API=(window.SHOP_CHECKOUT_API||'').replace(/\/$/,'');
let world=null,worldOn=false,startTok=null,lastScore=0;
const recForm=$('recForm'),recName=$('recName'),recSave=$('recSave'),recMsg=$('recMsg'),worldOver=$('worldOver'),worldIntro=$('worldIntro');
function track(name,params){try{if(typeof gtag==='function')gtag('event',name,params||{});}catch(e){}}
function worldText(){return world?'השיא העולמי: '+world.score+' שניות · '+world.name:'עוד אין שיא עולמי. זה הזמן.';}
async function loadWorld(){
  if(!API)return;
  try{const r=await fetch(API+'/game/record',{cache:'no-store'});const j=await r.json();worldOn=!!j.enabled;world=j.record||null;}catch(e){}
  if(worldOn&&!running&&!intro.hidden)worldIntro.textContent=worldText();
}
function worldStart(){
  startTok=null;recForm.hidden=true;worldOver.textContent='';
  if(!worldOn)return;
  fetch(API+'/game/start',{method:'POST'}).then(r=>r.json()).then(j=>{if(j&&j.sig)startTok=j;}).catch(()=>{});
}
async function worldEnd(s){
  lastScore=s;recMsg.textContent='';
  if(!worldOn)return;
  await loadWorld();
  if(running)return;
  if(s>0&&startTok&&s>(world?world.score:0)){
    recForm.hidden=false;recSave.disabled=false;
    try{recName.value=localStorage.getItem('tokens-name')||'';}catch(e){}
    worldOver.textContent=world?'השיא הקודם: '+world.score+' שניות · '+world.name:'';
    recName.focus();
  }else worldOver.textContent=worldText();
}
recForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const name=recName.value.replace(/\s+/g,' ').trim();
  if(!name){recMsg.textContent='צריך לכתוב שם';recName.focus();return;}
  recSave.disabled=true;recMsg.textContent='';
  try{
    const r=await fetch(API+'/game/record',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,score:lastScore,start:startTok})});
    const j=await r.json();
    if(!r.ok){recMsg.textContent=j.error||'לא הצלחנו לשמור. נסו שוב.';recSave.disabled=false;return;}
    try{localStorage.setItem('tokens-name',name);}catch(e){}
    world=j.record;recForm.hidden=true;
    worldOver.textContent=j.ok?'נכנסת לשיא העולמי! '+worldText():'מישהו הקדים אותך. '+worldText();
    if(j.ok)track('game_record',{score:lastScore});
    $('again').focus();
  }catch(err){recMsg.textContent='אין חיבור כרגע. נסו שוב.';recSave.disabled=false;}
});
recName.addEventListener('keydown',e=>e.stopPropagation());

// the game fills the screen under the site header
const siteHeader=document.querySelector('.site-header');
function fitHeader(){if(siteHeader)document.documentElement.style.setProperty('--site-header',siteHeader.offsetHeight+'px');}
fitHeader();window.addEventListener('resize',fitHeader);
loadWorld();
})();
