// Niveau, défi de la semaine
const LEVELS=[[0,'Figurant'],[10,'Second rôle'],[25,'Tête d’affiche'],[50,'Vedette'],[100,'Légende']];
const weekCount=()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return seen().filter(f=>f.at>=d.getTime()).length};
const fxRender=render;
render=()=>{
  fxRender();
  const n=seen().length;
  if(view==='home'){
    const g=db.goal||3,w=weekCount();
    $('#app').insertAdjacentHTML('afterbegin',`<article class="film goal ${w>=g?'done':''}"><div class="poster"><small>Défi de la semaine</small><div class="ring" style="--p:${Math.min(100,w/g*100)}"><b>${w}/${g}</b></div><h3>${w>=g?'Défi réussi !':`Encore ${g-w} film${g-w>1?'s':''}`}</h3><small>Films cochés depuis lundi</small></div><span class="steps"><button data-fx="less" aria-label="Baisser l’objectif">−</button><em>Objectif : ${g}</em><button data-fx="more" aria-label="Monter l’objectif">+</button></span></article>`);
  }
  if(view==='profil'){
    const i=LEVELS.findLastIndex(l=>n>=l[0]),next=LEVELS[i+1];
    $('#app').insertAdjacentHTML('afterbegin',`<div class="level"><h2>${LEVELS[i][1]}</h2><progress max="${next?next[0]-LEVELS[i][0]:1}" value="${next?n-LEVELS[i][0]:1}"></progress><small>${next?`Encore ${next[0]-n} film(s) pour devenir ${next[1]}`:'Niveau maximum'}</small></div>`);
  }
  if(view==='profil') $('#app').insertAdjacentHTML('beforeend','<h2>Nouveautés</h2><p><a href="patch-notes.pdf?v=11" target="_blank" rel="noopener">Lire le patch note (PDF)</a></p>');
  if(view==='salle') $('#app').insertAdjacentHTML('beforeend','<p class="score"><button class="main" data-fx="share">Partager ma salle</button></p>');
};
// entrée des pages (une seule fois, pas à chaque clic)
const fxGo=go;
go=v=>{fxGo(v);document.body.classList.add('enter');setTimeout(()=>document.body.classList.remove('enter'),600);if(v==='stats'||v==='profil') countUp()};
function countUp(){
  if(calm()) return;
  document.querySelectorAll('.tiles strong').forEach(e=>{const to=+e.textContent,t0=performance.now();(function step(t){const k=Math.min(1,(t-t0)/700);e.textContent=Math.round(to*k);if(k<1&&e.isConnected) requestAnimationFrame(step)})(t0)});
}
function celebrate(title,text){
  const e=add('unlock',`<i>🏆</i><b>${title}</b><span>${text}</span>`);
  sparks(innerWidth/2,innerHeight*.3,120,300);setTimeout(()=>e.remove(),3000);
}
// capture : on note l'état avant que l'application ne redessine la page
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');
  if(!b) return;
  const r=b.getBoundingClientRect();
  if(!calm()){const o=add('ripple');o.style.cssText=`left:${ev.clientX||r.left}px;top:${ev.clientY||r.top}px`;setTimeout(()=>o.remove(),600)}
  const {a}=b.dataset;
  if(!['seen','fxseen','ok','follow'].includes(a)) return;
  const badges=()=>[...document.querySelectorAll('#panel .got')].map(e=>e.lastChild.textContent);
  const before=badges(), week=weekCount();
  if(a==='fxseen'||(a==='seen'&&b.getAttribute('aria-pressed')==='false')){
    const s=add('stamp','VU');s.style.cssText=`left:${r.left+r.width/2}px;top:${r.top-70}px`;setTimeout(()=>s.remove(),1000);
    sparks(r.left+r.width/2,r.top,40,120);navigator.vibrate?.(40);
  }
  setTimeout(()=>{
    panel();
    const won=badges().filter(x=>!before.includes(x));
    if(won.length) celebrate('Badge débloqué',won.join(', '));
    else if(week<(db.goal||3)&&weekCount()>=(db.goal||3)) celebrate('Défi réussi','Objectif de la semaine atteint');
  },0);
},true);
document.addEventListener('click',async ev=>{
  const x=ev.target.closest('[data-fx]')?.dataset.fx;
  if(x==='less'||x==='more'){db.goal=Math.min(14,Math.max(1,(db.goal||3)+(x==='more'?1:-1)));save();render()}
  if(x==='share'){
    const text=`Ma salle Aethera : ${$('.score b').textContent} sièges occupés sur 100`;
    try{if(navigator.share) await navigator.share({text,url:location.origin+location.pathname});else{await navigator.clipboard.writeText(text);add('toast','Copié').onanimationend=e=>setTimeout(()=>e.target.remove(),1500)}}catch(e){}
  }
});
// affiches en relief
let tilted;
const flat=()=>{if(tilted){tilted.style.transform='';tilted=null}};
document.addEventListener('pointermove',e=>{
  const c=e.target.closest?.('.film');
  if(c!==tilted) flat();
  if(!c||calm()||e.pointerType!=='mouse') return;
  const r=c.getBoundingClientRect();tilted=c;
  c.style.transform=`perspective(600px) rotateY(${((e.clientX-r.left)/r.width-.5)*14}deg) rotateX(${(.5-(e.clientY-r.top)/r.height)*14}deg) scale(1.04)`;
});
// poussière d'étoiles
if(!calm()){
  const c=document.createElement('canvas'),g=c.getContext('2d');c.id='stars';c.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none';document.body.prepend(c);
  const size=()=>{c.width=innerWidth;c.height=innerHeight};size();addEventListener('resize',size);
  const dots=[...Array(60)].map(()=>[Math.random(),Math.random(),Math.random()*1.8+.4]);
  (function draw(t){
    g.clearRect(0,0,c.width,c.height);
    g.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--acc');
    dots.forEach(([x,y,s],i)=>{g.globalAlpha=.35+.35*Math.sin(t/700+i);g.beginPath();g.arc(x*c.width,((y-t*s/200000)%1+1)%1*c.height,s,0,7);g.fill()});
    requestAnimationFrame(draw);
  })(0);
}
render();
