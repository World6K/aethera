const KEY='filmotheque-v1', ROLES={Acting:'Acteur',Directing:'Réalisateur',Writing:'Scénariste'};
let db={key:'',films:{},people:{}};
try{Object.assign(db,JSON.parse(localStorage.getItem(KEY))||{})}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db));window.onSave?.()}catch(e){alert('Sauvegarde impossible dans ce navigateur.')}};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const img=(p,w=342)=>p?`https://image.tmdb.org/t/p/w${w}${esc(p)}`:'';
let view='home', person=null, sort='date', shown={}, cache={}, results=[], navId=0, all=false, trend=null;

const apiKey=()=>(typeof TMDB_KEY!=='undefined'&&TMDB_KEY.trim())||'6b561348a26887e83c947854ea52e2c2';
async function api(path,params={}){
  const u=new URL('https://api.themoviedb.org/3'+path);
  u.search=new URLSearchParams({language:'fr-FR',...params});
  const opt={};
  const key=apiKey();
  if(!key) throw new Error('Le catalogue de films n’est pas encore branché (TMDB_KEY dans config.js).');
  if(key.length>40) opt.headers={Authorization:'Bearer '+key}; else u.searchParams.set('api_key',key);
  const r=await fetch(u,opt);
  if(!r.ok) throw new Error(r.status===401?'Clé TMDB refusée. Vérifiez TMDB_KEY dans config.js.':'Le catalogue ne répond pas (erreur '+r.status+').');
  return r.json();
}

const slim=m=>({id:m.id,t:m.title,d:m.release_date||'',p:m.poster_path,n:m.vote_average||0,pop:m.popularity||0,g:m.genre_ids||(m.genres||[]).map(x=>x.id)});
function remember(m){db.films[m.id]={...db.films[m.id],...m};return db.films[m.id]}

async function filmography(id,role){
  const c=await api(`/person/${id}/movie_credits`);
  const list=role==='Acting'
    ? c.cast.filter(m=>all||!/\b(self|himself|herself|lui-même|elle-même)\b/i.test(m.character||''))
    : c.crew.filter(m=>role==='Directing'?m.job==='Director':m.department==='Writing');
  const today=new Date().toISOString().slice(0,10), out=new Map();
  for(const m of list){
    if(!all&&(!m.release_date||m.release_date>today||m.video||(m.genre_ids||[]).some(g=>g===99||g===10770))) continue;
    out.set(m.id,slim(m));
  }
  return [...out.values()];
}

function card(f){
  const s=db.films[f.id]||{};
  shown[f.id]=f;
  return `<article class="film ${s.s?'seen':''}">${f.p?`<img loading="lazy" src="${img(f.p)}" alt="">`:'<span class="noimg"></span>'}
  <div><b>${esc(f.t)}</b><br><small>${f.d.slice(0,4)||'Date inconnue'}, note ${f.n.toFixed(1)}</small>${f.why?`<br><small>${esc(f.why)}</small>`:''}</div>
  <button class="${s.s?'v':''}" data-a="seen" data-id="${f.id}" aria-pressed="${!!s.s}">${s.s?'✓ Vu':'Marquer vu'}</button>
  <button data-a="want" data-id="${f.id}" aria-pressed="${!!s.w}">${s.w?'★ À voir':'☆ À voir'}</button></article>`;
}
const grid=a=>`<div class="grid">${a.map(card).join('')}</div>`;
const sorted=a=>[...a].sort((x,y)=>sort==='date'?y.d.localeCompare(x.d):sort==='note'?y.n-x.n:y.pop-x.pop);
const seen=()=>Object.values(db.films).filter(f=>f.s);
const sorter=()=>`<label>Trier par <select id="sort">${[['date','date'],['pop','popularité'],['note','note']].map(([v,l])=>`<option value="${v}" ${sort===v?'selected':''}>${l}</option>`).join('')}</select></label>`;

const ICONS={home:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',want:'<path d="M6 3h12v18l-6-4-6 4z"/>',sugg:'<path d="M12 3l2 6 6 2-6 2-2 7-2-7-6-2 6-2z"/>',stats:'<path d="M5 20V11M12 20V4M19 20v-6"/>',profil:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
function render(){
  shown={};
  document.documentElement.classList.toggle('pink',!!db.pink);$('#pink').checked=!!db.pink;
  const tabs={home:'Accueil',search:'Chercher',want:'Ma liste',sugg:'Idées',stats:'Stats',profil:'Profil'};
  document.body.dataset.view=view;
  $('#nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<button data-a="${k==='search'?'search':'go'}" data-id="${k}" class="${view===k?'on':''}">${icon(k)}<span>${v}</span></button>`).join('');
  panel();
  const app=$('#app');
  
  if(view==='home'){
    const open=[...app.querySelectorAll('details[open]')].map(d=>d.dataset.k);
    if(openKey){open.push(openKey);openKey=''}
    const ps=Object.entries(db.people);
    loadTrend();
    const pos=[...app.querySelectorAll('.carousel,.rail')].map(e=>e.scrollLeft);
    app.innerHTML=hero()+((db.history||[]).length?`<h2>Recherches récentes</h2><div class="row">${db.history.map(h=>`<button data-a="open" data-id="${h.id}" data-role="${h.role}" data-name="${esc(h.name)}">${esc(h.name)}</button>`).join('')}<button data-a="clear">Effacer l’historique</button></div>`:'')+`<h2>Mes filmographies</h2>`+(ps.length?`<div class="row">${sorter()}</div><br>`+ps.map(([k,p])=>{
      const films=p.films.map(i=>db.films[i]).filter(Boolean), n=films.filter(f=>f.s).length;
      return `<details data-k="${k}" ${open.includes(k)?'open':''}><summary><b>${esc(p.name)}</b> (${ROLES[p.role]}) : ${n} sur ${films.length} vus<progress max="${films.length||1}" value="${n}"></progress></summary>
      <button data-a="open" data-id="${p.id}" data-role="${p.role}" data-name="${esc(p.name)}">Actualiser la fiche</button> <button class="del" data-a="remove" data-id="${k}">🗑 Supprimer cette liste</button>${grid(sorted(films))}</details>`}).join(''):'<p>Tapez le nom d’un acteur ou d’un réalisateur en haut, puis validez : tous ses films arrivent ici.</p>');
    app.querySelectorAll('.carousel,.rail').forEach((e,i)=>e.scrollLeft=pos[i]||0);
  } else if(view==='person'){
    const k=person.id+'-'+person.role, n=person.films.filter(f=>db.films[f.id]?.s).length;
    app.innerHTML=`<h2>${esc(person.name)}</h2><p>${n} vus sur ${person.films.length} films</p><div class="row">
    ${Object.entries(ROLES).map(([r,l])=>`<button data-a="open" data-id="${person.id}" data-role="${r}" data-name="${esc(person.name)}" class="${person.role===r?'on':''}">${l}</button>`).join('')}
    <button class="main" data-a="follow">${db.people[k]?'Ne plus suivre':'Suivre'}</button>${sorter()}<label><input type="checkbox" id="all" ${all?'checked':''}> Tout afficher (documentaires, téléfilms, à venir, apparitions)</label></div><br>${person.films.length?grid(sorted(person.films)):'<p>Aucun film pour ce métier.</p>'}`;
  } else if(view==='want'){
    const w=toWatch();
    app.innerHTML='<h2>À voir ('+w.length+')</h2>'+(w.length?'<p>Les films non vus de vos filmographies et vos favoris ★.</p><div class="row"><button class="main" data-a="random">Choisir au hasard</button>'+sorter()+'</div><p id="pick"></p>'+grid(sorted(w)):'<p>Ajoutez un acteur ou un réalisateur, ou commencez par ces films du moment.</p>'+grid(trend||[]));
    loadTrend();
  } else if(view==='profil'){
    const m=window.userMail;
    app.innerHTML=`<h2>Profil</h2><div class="tiles"><div><strong>${seen().length}</strong>films vus</div><div><strong>${Object.keys(db.people).length}</strong>filmographies</div></div>
    <p>${m?'Connecté avec <b>'+esc(m)+'</b>':'Vous n’êtes pas connecté.'}</p>${window.authError?`<p role="alert">${esc(window.authError)}</p>`:''}
    <p><label>Nom affiché <input id="nom" maxlength="30" value="${esc(db.nom||'')}"></label></p>
    <div class="row">${m?'<button data-a="retry">Resynchroniser</button>':'<button class="main" data-a="login">Se connecter ou créer un compte</button>'}</div>`;
  } else if(view==='stats'){
    const s=seen(), min=s.reduce((a,f)=>a+(f.r||0),0), dec={}, gen={};
    s.forEach(f=>{if(f.d){const d='Années '+f.d.slice(0,3)+'0';dec[d]=(dec[d]||0)+1}(f.g||[]).forEach(g=>{const n=GENRES[g]||'Autre';gen[n]=(gen[n]||0)+1})});
    const bars=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<p>${k} : ${v}<progress max="${s.length}" value="${v}"></progress></p>`).join('')||'<p>Cochez un film « Vu » pour remplir ce graphique.</p>';
    app.innerHTML=`<h2>Statistiques</h2><div class="tiles">${[[s.length,'films vus'],[Math.round(min/60),'heures environ'],[Object.keys(db.people).length,'filmographies'],[toWatch().length,'films à voir']].map(t=>`<div><strong>${t[0]}</strong>${t[1]}</div>`).join('')}</div><h2>Genres</h2>${bars(gen)}<h2>Décennies</h2>${bars(dec)}`;
  }
}

async function suggestions(){
  const id=navId, app=$('#app'), base=seen().sort((a,b)=>b.at-a.at).slice(0,12);
  if(!base.length){
    app.innerHTML='<p>Recherche d’idées…</p>';
    const [p,m]=await Promise.all([api('/person/popular'),api('/movie/top_rated')]);
    if(id!==navId) return;
    shown={};
    app.innerHTML=`<h2>Pour commencer</h2><p>Cochez des films vus et ces idées s’adapteront à vos goûts.</p><div class="row">${p.results.slice(0,10).map(x=>`<button data-a="pick" data-id="${x.id}" data-role="${esc(x.known_for_department)}" data-name="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div><h2>Les mieux notés</h2>${grid(m.results.slice(0,18).map(slim))}`;
    return;
  }
  app.innerHTML='<p>Analyse de vos films…</p>';
  const all=await Promise.all(base.map(f=>cache[f.id]||=api(`/movie/${f.id}`,{append_to_response:'credits,recommendations'}).catch(e=>{delete cache[f.id];throw e})));
  if(id!==navId) return;
  const ppl={}, recs={};
  const add=(p,role)=>{const k=p.id+'-'+role;if(!db.people[k])(ppl[k]||={id:p.id,name:p.name,role,n:0}).n++};
  all.forEach(m=>{
    m.credits.crew.filter(p=>p.job==='Director').forEach(p=>add(p,'Directing'));
    m.credits.cast.slice(0,5).forEach(p=>add(p,'Acting'));
    m.recommendations.results.forEach(r=>{if(!db.films[r.id]?.s)(recs[r.id]||={...slim(r),why:'Proche de '+m.title,c:0}).c++});
  });
  const top=Object.values(ppl).sort((a,b)=>b.n-a.n).slice(0,10);
  shown={};
  app.innerHTML=`<h2>Personnes à découvrir</h2><div class="row">${top.map(p=>`<button data-a="pick" data-id="${p.id}" data-role="${p.role}" data-name="${esc(p.name)}">${esc(p.name)} (${ROLES[p.role]}, ${p.n} film${p.n>1?'s':''})</button>`).join('')}</div>
  <h2>Films à découvrir</h2>${grid(Object.values(recs).sort((a,b)=>b.c-a.c||b.n-a.n).slice(0,18))}`;
}

function loadTrend(){
  if(trend||!apiKey()) return;
  trend=[];
  api('/trending/movie/week').then(r=>{trend=r.results.map(m=>({...slim(m),b:m.backdrop_path,o:m.overview}));if(view==='home')render()}).catch(()=>{});
}
function hero(){
  if(!trend?.length) return '';
  return `<div class="carousel">${trend.slice(0,6).map(card).join('')}</div><h2>Tendances de la semaine</h2><div class="rail">${trend.slice(6).map(card).join('')}</div>`;
}
function panel(){
  const s=seen(), name=db.nom||(window.userMail||'Invité').split('@')[0];
  const done=Object.values(db.people).some(p=>p.films.length&&p.films.every(i=>db.films[i]?.s));
  const badges=[['🎬','Premier film',s.length>=1],['🍿','10 films',s.length>=10],['🏆','50 films',s.length>=50],['💎','Filmographie complète',done]];
  const days=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-(d.getDay()+6)%7+i);return [['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'][i],s.filter(f=>new Date(f.at).toDateString()===d.toDateString()).reduce((x,f)=>x+(f.r||0),0)]});
  const max=Math.max(1,...days.map(d=>d[1]));
  $('#panel').innerHTML=`<div class="avatar">${esc(name[0].toUpperCase())}</div><h3>${esc(name)}</h3><p>${s.length} film${s.length>1?"s découverts":" découvert"}</p>
  <h3>Badges</h3><div class="badges">${badges.map(b=>`<div class="${b[2]?'got':''}"><i>${b[0]}</i>${b[1]}</div>`).join('')}</div>
  <h3>Films cochés cette semaine</h3><div class="chart">${days.map(d=>`<div title="${d[1]} minutes"><b style="height:${d[1]/max*80}px"></b>${d[0]}</div>`).join('')}</div>`;
}

const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const add=(cls,html='')=>{const e=document.createElement('div');e.className=cls;e.innerHTML=html;document.body.append(e);return e};
function sparks(x,y,n,far){
  if(calm()) return;
  for(let i=0;i<n;i++){
    const s=add('spark'),a=Math.random()*7,d=40+Math.random()*far;
    s.style.cssText=`left:${x}px;top:${y}px;background:${['var(--acc)','#fff','#ffc53d'][i%3]}`;
    s.animate([{transform:'none',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d+60}px) rotate(${d*5}deg)`,opacity:0}],{duration:700+Math.random()*700,easing:'cubic-bezier(.1,.7,.3,1)'}).onfinish=()=>s.remove();
  }
}
function flyToList(from,f){
  const x=from.left+from.width/2, y=from.top;
  sparks(x,y,24,90);
  const t=add('toast','Ajouté à votre liste');setTimeout(()=>t.remove(),1800);
  const to=$('#nav [data-id="want"]');
  if(calm()||!to) return;
  const r=to.getBoundingClientRect(), p=add('fly',f.p?`<img src="${img(f.p,185)}" alt="">`:'★');
  p.style.cssText=`left:${x-35}px;top:${y-100}px`;
  const dx=r.left+r.width/2-x, dy=r.top-y+100;
  p.animate([{transform:'scale(.6)'},{transform:`translate(${dx/2}px,${dy/2-120}px) scale(1.2) rotate(-12deg)`,offset:.45},{transform:`translate(${dx}px,${dy}px) scale(.1) rotate(20deg)`}],{duration:900,easing:'ease-in-out'}).onfinish=()=>{p.remove();$('#nav [data-id="want"]')?.animate([{scale:1},{scale:1.5},{scale:1}],400)};
}
function roulette(){
  const list=toWatch();
  if(!list.length||$('#fx')) return;
  const win=list[Math.floor(Math.random()*list.length)];
  const box=add('roulette','<div class="rays"></div><h2>Le destin choisit…</h2><div class="reel"></div><h3></h3><div class="row"></div><button data-a="fxclose">Fermer</button>');
  box.id='fx';
  const reel=box.querySelector('.reel');
  const show=f=>reel.innerHTML=f.p?`<img src="${img(f.p)}" alt="">`:`<b>${esc(f.t)}</b>`;
  let i=0;const steps=calm()?0:24;
  (function spin(){
    if(!box.isConnected) return;
    if(i<steps){show(list[Math.floor(Math.random()*list.length)]);i++;return setTimeout(spin,50+i*i*.6)}
    show(win);box.classList.add('won');
    box.querySelector('h2').textContent='Ce soir, vous regardez';
    box.querySelector('h3').textContent=win.t;
    box.querySelector('.row').innerHTML=`<button class="main" data-a="fxseen" data-id="${win.id}">Marquer vu</button><button data-a="fxclose">Garder pour ce soir</button>`;
    sparks(innerWidth/2,innerHeight*.4,110,320);
  })();
}
const fail=e=>{$('#app').innerHTML=`<p>${esc(e.message==='Failed to fetch'?'Connexion à TMDB impossible. Vérifiez votre réseau.':e.message)}</p>`};
function go(v){navId++;view=v;render();if(view==='sugg')suggestions().catch(fail)}

const GENRES={28:'Action',12:'Aventure',16:'Animation',35:'Comédie',80:'Crime',99:'Documentaire',18:'Drame',10751:'Familial',14:'Fantastique',36:'Histoire',27:'Horreur',10402:'Musique',9648:'Mystère',10749:'Romance',878:'Science-fiction',53:'Thriller',10752:'Guerre',37:'Western'};
const toWatch=()=>{const ids=new Set(Object.values(db.people).flatMap(p=>p.films));return Object.values(db.films).filter(f=>!f.s&&(f.w||ids.has(f.id)))};
let found=null, openKey='';
const modal=h=>{$('#modal').innerHTML=h?`<div class="box" role="dialog" aria-modal="true">${h}</div>`:'';$('#modal').hidden=!h};
const cancel='<button data-a="close">Annuler</button>';

async function pick(pid,name,role){
  if(!ROLES[role]) role='Acting';
  const id=++navId;
  $('#sug').innerHTML='';found=null;
  modal(`<div class="spin"></div><p>Recherche de ${esc(name)}…</p>${cancel}`);
  try{
    const [p,films]=await Promise.all([api('/person/'+pid),filmography(pid,role)]);
    if(id!==navId||$('#modal').hidden) return;
    found={id:pid,name,role,films};
    modal(`${p.profile_path?`<img class="face" src="${img(p.profile_path,185)}" alt="">`:''}<h2>${esc(name)}</h2><p>✓ Trouvé : ${films.length} films</p>
    <div class="row">${Object.entries(ROLES).map(([r,l])=>`<button data-a="pick" data-id="${pid}" data-role="${r}" data-name="${esc(name)}" class="${r===role?'on':''}">${l}</button>`).join('')}</div>
    <div class="row">${films.length?'<button class="main" data-a="ok">Valider</button>':''}${cancel}</div>`);
  }catch(e){if(id===navId) modal(`<p>${esc(e.message)}</p>${cancel}`)}
}
function confirmAdd(){
  const {id,name,role,films}=found;
  openKey=id+'-'+role;
  db.people[openKey]={id,name,role,films:films.map(f=>remember(f).id)};
  db.history=[{id,name,role},...(db.history||[]).filter(h=>h.id!==id)].slice(0,12);
  save();
  modal(`<div class="check">✓</div><h2>${films.length} films ajoutés</h2><p>${esc(name)} est dans votre accueil.</p>`);
  $('#q').value='';
  setTimeout(()=>{modal('');go('home')},1600);
}

async function openPerson(pid,name,role){
  if(!ROLES[role]) role='Acting';
  const id=++navId;
  $('#sug').innerHTML='';$('#app').innerHTML='<p>Chargement des films…</p>';
  const films=await filmography(pid,role);
  if(id!==navId) return;
  person={id:pid,name,role,films};
  const followed=db.people[pid+'-'+role];
  if(followed&&!all){followed.films=films.map(f=>remember(f).id);save()}
  db.history=[{id:pid,name,role},...(db.history||[]).filter(h=>h.id!==pid)].slice(0,12);save();
  view='person';render();
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');
  if(!e.target.closest('#search')) $('#sug').innerHTML='';
  if(!b) return;
  const {a,id,role,name}=b.dataset;
  try{
    if(a==='go') go(id);
    else if(a==='clear'){db.history=[];save();render()}
    else if(a==='retry') window.retry?.();
    else if(a==='login'){if(window.retry) $('#auth').hidden=false; else alert(window.authError||'Connexion en cours, réessayez.')}
    else if(a==='remove'){
      const p=db.people[id];
      if(p&&confirm('Supprimer la liste de '+p.name+' ? Vos films cochés et vos notes sont conservés.')){delete db.people[id];save();render()}
    }
    else if(a==='open') await openPerson(+id,name,role);
    else if(a==='pick') await pick(+id,name,role);
    else if(a==='ok'){if(found) confirmAdd()}
    else if(a==='close'){navId++;modal('')}
    else if(a==='seen'||a==='want'){
      const from=b.getBoundingClientRect(), f=remember(shown[id]);delete f.why;delete f.c;
      if(a==='want') f.w=!f.w; else {f.s=!f.s;f.at=Date.now()}
      save();
      if(a==='want'&&f.w) flyToList(from,f);
      if(view==='sugg'){const s=a==='seen'?f.s:f.w;b.textContent=a==='seen'?(s?'✓ Vu':'Marquer vu'):(s?'★ À voir':'☆ À voir');if(a==='seen'){b.classList.toggle('v',s);b.parentElement.classList.toggle('seen',s)}}
      else render();
      if(a==='seen'&&f.s&&!f.r){const m=await api('/movie/'+id);f.r=m.runtime;save();panel();if(view==='stats')render()}
    }
    else if(a==='follow'){
      const k=person.id+'-'+person.role;
      if(db.people[k]) delete db.people[k];
      else db.people[k]={id:person.id,name:person.name,role:person.role,films:person.films.map(f=>remember(f).id)};
      save();render();
    }
    else if(a==='random') roulette();
    else if(a==='fxclose') $('#fx')?.remove();
    else if(a==='fxseen'){const f=db.films[id];f.s=true;f.at=Date.now();save();$('#fx')?.remove();render();const m=await api('/movie/'+id);f.r=m.runtime;save()}
    else if(a==='search'){if(['stats','profil','salle'].includes(view)) go('home');scrollTo({top:0,behavior:'smooth'});$('#q').focus()}
    else if(a==='role'){$('#role').value=id;$('#q').focus();search()}

  }catch(err){fail(err)}
});

document.addEventListener('change',async e=>{
  if(e.target.id==='all'){all=e.target.checked;openPerson(person.id,person.name,person.role).catch(fail)}
  if(e.target.id==='pink'){db.pink=e.target.checked;save();document.documentElement.classList.toggle('pink',db.pink)}
  if(e.target.id==='nom'){db.nom=e.target.value.trim();save();render()}
  if(e.target.id==='sort'){sort=e.target.value;render()}

});

let timer, query=0;
function search(){
  clearTimeout(timer);
  const id=++query;
  $('#sug').innerHTML='';
  timer=setTimeout(async()=>{
    const q=$('#q').value.trim(), role=$('#role').value;
    if(q.length<2){$('#sug').innerHTML='';return}
    
    try{
      const r=await api('/search/person',{query:q});
      if(id!==query) return;
      results=r.results.sort((a,b)=>(b.known_for_department===role)-(a.known_for_department===role)).slice(0,10);
      $('#sug').innerHTML=results.map(p=>`<button data-a="pick" data-id="${p.id}" data-role="${role||esc(p.known_for_department)}" data-name="${esc(p.name)}">${p.profile_path?`<img src="${img(p.profile_path,92)}" alt="">`:''}<span>${esc(p.name)}<br><small>${ROLES[p.known_for_department]||''}</small></span></button>`).join('')||'<button>Aucun résultat</button>';
    }catch(err){fail(err)}
  },300);
}
$('#q').addEventListener('input',search);
$('#role').addEventListener('change',search);
$('#q').addEventListener('keydown',e=>{
  if(e.key==='Enter') $('#sug [data-a]')?.click();
  if(e.key==='Escape') $('#sug').innerHTML='';
});
render();
