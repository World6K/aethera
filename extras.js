const baseRender=render, baseCard=card;
card=f=>{const s=db.films[f.id];return s?.s?baseCard(f).replace('</article>',`<button data-x="rate" data-id="${f.id}">${s.my?'Ma note : '+s.my+'/100':'Noter /100'}</button></article>`):baseCard(f)};
render=()=>{
  baseRender();
  if(view==='profil'){
    $('#app').insertAdjacentHTML('beforeend','<h2>Ma salle</h2><button class="main" data-x="salle">Entrer dans ma salle</button><h2>Amis</h2><div id="friends"></div>');
    friends();
  }
  if(view==='salle') salle();
};
const seats=n=>`<div class="screen">ÉCRAN</div><div class="seats">${[...Array(100)].map((_,i)=>`<i class="${i<n?'full':''}" style="animation-delay:${i*25}ms"></i>`).join('')}</div>`;
function salle(){
  const r=seen().filter(f=>f.my), avg=r.length?Math.round(r.reduce((a,f)=>a+f.my,0)/r.length):0;
  $('#app').innerHTML=`<h2>Ma salle</h2>${seats(avg)}<p class="score"><b>${avg}</b> sièges occupés sur 100</p><p>${r.length?'Moyenne de '+r.length+(r.length>1?' films notés.':' film noté.'):'Notez un film vu pour remplir la salle.'}</p>`;
}
function rate(id){
  const f=db.films[id], v=f.my||50;
  modal(`<h2>${esc(f.t)}</h2><div id="room">${seats(v)}</div><p class="score"><b id="val">${v}</b>/100</p><input id="range" type="range" min="1" max="100" value="${v}" aria-label="Note sur 100"><div class="row"><button class="main" data-x="saverate" data-id="${f.id}">Valider</button>${cancel}</div>`);
}
async function friends(){
  const box=$('#friends'), sb=window.sb;
  if(!sb||!window.uid){box.textContent='Connectez-vous pour ajouter des amis.';return}
  const {data,error}=await sb.from('profiles').select('user_id,code,name,recent');
  if(!box.isConnected) return;
  if(error){box.textContent='Amis indisponibles : exécutez amis.sql dans Supabase.';return}
  const me=data.find(p=>p.user_id===window.uid);
  box.innerHTML=`<p>Mon code à partager : <b>${esc(me?.code||'en préparation')}</b></p><div class="row"><input id="code" placeholder="Code d’un ami" maxlength="8"><button data-x="addfriend">Ajouter</button><button data-x="revoke">Retirer mes abonnés</button></div>`+
  data.filter(p=>p!==me).map(p=>`<details open><summary><b>${esc(p.name)}</b></summary><div class="grid three">${(Array.isArray(p.recent)?p.recent:[]).filter(f=>f&&typeof f==='object').slice(0,3).map(f=>`<div>${f.p?`<img src="${img(f.p,185)}" alt="">`:''}<small>${esc(f.t)}${f.my?' · '+Number(f.my)+'/100':''}</small></div>`).join('')||'<p>Aucun film vu.</p>'}</div><button data-x="unfriend" data-id="${esc(p.user_id)}">Retirer</button></details>`).join('');
}
const SLIDES=[['🔎','Cherchez','Tapez un nom, choisissez-le, puis touchez Valider.'],['🎭','Acteur, réalisateur ou scénariste','Sur la confirmation, choisissez le métier : la liste des films change selon votre choix.'],['🔖','Ma liste','Touchez « À voir » sur une affiche. Les films non vus de vos filmographies y sont aussi.'],['🎲','Choisir au hasard','Dans Ma liste, laissez le destin choisir votre film du soir.'],['💺','Notez sur 100','Cochez « Vu », notez, puis visitez Ma salle depuis le Profil.'],['👥','Amis','Partagez votre code depuis le Profil. Vos amis voient vos 3 derniers films vus.']];
let slide=0, auto;
function story(i=0){
  clearTimeout(auto);$('#story')?.remove();
  if(i>=SLIDES.length){if(!db.tour){db.tour=true;save()}return}
  slide=Math.max(0,i);const [e,t,d]=SLIDES[slide];
  add('story',`<div class="bars">${SLIDES.map((_,k)=>`<i class="${k<slide?'done':k===slide?'now':''}"></i>`).join('')}</div><button class="close" data-x="end">Fermer</button><div class="emoji">${e}</div><h2>${t}</h2><p>${d}</p><div class="row"><button data-x="prev">Précédent</button><button class="main" data-x="next">Suivant</button></div>`).id='story';
  auto=setTimeout(()=>story(slide+1),7000);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-x]');
  if(!b){if(e.target.closest('#story')) story(slide+(e.clientX<innerWidth/3?-1:1));return}
  const {x,id}=b.dataset;
  if(x==='rate') rate(id);
  if(x==='saverate'){const f=db.films[id];f.my=+$('#range').value;save();modal('');render();sparks(innerWidth/2,innerHeight/2,f.my,200)}
  if(x==='salle') go('salle');
  if(x==='about') story(0);
  if(x==='next') story(slide+1);
  if(x==='prev') story(slide-1);
  if(x==='end') story(SLIDES.length);
  if(x==='addfriend'){
    const {data,error}=await window.sb.rpc('add_friend',{c:$('#code').value});
    if(error||!data) alert('Code introuvable ou ami déjà ajouté.'); else render();
  }
  if(x==='revoke'&&confirm('Plus personne ne verra vos films vus. Continuer ?')){const {error}=await window.sb.from('follows').delete().eq('friend',window.uid);alert(error?'Impossible pour le moment.':'Abonnés retirés.')}
  if(x==='unfriend'){await window.sb.from('follows').delete().eq('follower',window.uid).eq('friend',id);render()}
});
document.addEventListener('input',e=>{
  if(e.target.id!=='range') return;
  const v=+e.target.value;$('#val').textContent=v;
  document.querySelectorAll('#room i').forEach((s,i)=>{s.style.animationDelay='0ms';s.classList.toggle('full',i<v)});
});
render();
