// Niveaux, profil, mise en avant
const LEVELS=[[0,'Figurant'],[10,'Second rôle'],[25,'Tête d’affiche'],[50,'Vedette'],[100,'Légende']];
const TITLES={'Tendances':'🔥','Mes filmographies':'🎬','Recherches':'🕘','À voir':'🔖','Statistiques':'📊','Genres':'🎭','Décennies':'📅','Personnes':'🌟','Films à':'🍿','Pour commencer':'✨','Les mieux':'🏅','Ma salle':'💺'};
function profile(){
  const n=seen().length, m=window.userMail, friendsBox=$('#friends');
  const i=LEVELS.findLastIndex(l=>n>=l[0]), next=LEVELS[i+1], name=db.nom||(m||'Invité').split('@')[0];
  const card_=(icon,title,body)=>`<section class="block"><h3><span class="ico">${icon}</span>${title}</h3>${body}</section>`;
  $('#app').innerHTML=`<section class="block me"><div class="avatar">${esc(name[0].toUpperCase())}</div><h2>${esc(name)}</h2><small>${esc(m||'Non connecté')}</small>
    <p class="rank">${LEVELS[i][1]}</p><progress max="${next?next[0]-LEVELS[i][0]:1}" value="${next?n-LEVELS[i][0]:1}"></progress><small>${next?`Encore ${next[0]-n} avant ${next[1]}`:'Niveau maximum'}</small>
    <div class="tiles"><div><strong>${n}</strong>films vus</div><div><strong>${Object.keys(db.people).length}</strong>filmographies</div></div></section>
    <button class="door" data-x="salle"><span>💺</span><b>Entrer dans ma salle</b><small>Voir mes sièges occupés</small></button>
    ${card_('🏆','Badges',$('#panel .badges').outerHTML)}
    ${card_('📈','Cette semaine',$('#panel .chart').outerHTML)}
    ${card_('👥','Amis','<div id="slot"></div>')}
    ${card_('⚙️','Mon compte',`${window.authError?`<p role="alert">${esc(window.authError)}</p>`:''}<label>Nom affiché <input id="nom" maxlength="30" value="${esc(db.nom||'')}"></label><div class="row">${m?'<button data-a="retry">🔄 Resynchroniser</button>':'<button class="main" data-a="login">Se connecter</button>'}</div>`)}
    ${card_('ℹ️','Aide et nouveautés','<div class="row"><button data-x="about">Mode d’emploi</button><a class="btn" href="patch-notes.pdf?v=13" target="_blank" rel="noopener">Patch note (PDF)</a></div>')}`;
  if(friendsBox) $('#slot').replaceWith(friendsBox);
}
const fxRender=render;
render=()=>{
  fxRender();
  if(view==='profil') profile();
  if(view==='want'){
    const b=$('#app [data-a=random]');
    if(b){b.className='mega';b.innerHTML='<span>🎲</span>Choisir au hasard';$('#app').prepend(b)}
  }
  if(view==='salle') $('#app').insertAdjacentHTML('beforeend','<p class="score"><button class="main" data-fx="share">Partager ma salle</button></p>');
  document.querySelectorAll('#app h2').forEach(h=>{const k=Object.keys(TITLES).find(k=>h.textContent.startsWith(k));if(k) h.insertAdjacentHTML('afterbegin',`<span class="ico">${TITLES[k]}</span>`)});
};
// rideau et projecteur à l'entrée de la salle
function curtains(){
  if(calm()) return;
  document.querySelectorAll('.seats i.full').forEach((s,i)=>s.style.animationDelay=1100+i*22+'ms');
  const e=add('curtains','<i></i><i></i><b>🎬 Votre salle</b>');setTimeout(()=>e.remove(),1900);
  setTimeout(()=>{if(view==='salle') sparks(innerWidth/2,150,60,220)},1100);
}
// entrée des pages (une seule fois, pas à chaque clic)
const fxGo=go;
go=v=>{fxGo(v);document.body.classList.add('enter');setTimeout(()=>document.body.classList.remove('enter'),600);if(v==='stats'||v==='profil') countUp();if(v==='salle') curtains();scrollTo(0,0)};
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
  const before=badges();
  if(a==='fxseen'||(a==='seen'&&b.getAttribute('aria-pressed')==='false')){
    const s=add('stamp','VU');s.style.cssText=`left:${r.left+r.width/2}px;top:${r.top-70}px`;setTimeout(()=>s.remove(),1000);
    sparks(r.left+r.width/2,r.top,40,120);navigator.vibrate?.(40);
  }
  setTimeout(()=>{
    panel();
    const won=badges().filter(x=>!before.includes(x));
    if(won.length) celebrate('Badge débloqué',won.join(', '));
  },0);
},true);
document.addEventListener('click',async ev=>{
  const x=ev.target.closest('[data-fx]')?.dataset.fx;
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
