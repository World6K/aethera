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

function render(){
  shown={};
  document.documentElement.classList.toggle('pink',!!db.pink);$('#pink').checked=!!db.pink;
  const tabs={home:['⌂','Accueil'],want:['★','À voir'],sugg:['✦','Suggestions'],stats:['▥','Stats'],profil:['●','Profil']};
  $('#nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<button data-a="go" data-id="${k}" class="${view===k?'on':''}">${v[0]}<span>${v[1]}</span></button>`).join('');
  panel();
  const app=$('#app');
  
  if(view==='home'){
    const open=[...app.querySelectorAll('details[open]')].map(d=>d.dataset.k);
    if(openKey){open.push(openKey);openKey=''}
    const ps=Object.entries(db.people);
    loadTrend();
    app.innerHTML=hero()+((db.history||[]).length?`<h2>Recherches récentes</h2><div class="row">${db.history.map(h=>`<button data-a="open" data-id="${h.id}" data-role="${h.role}" data-name="${esc(h.name)}">${esc(h.name)}</button>`).join('')}<button data-a="clear">Effacer l’historique</button></div>`:'')+`<h2>Mes filmographies</h2>`+(ps.length?`<div class="row">${sorter()}</div><br>`+ps.map(([k,p])=>{
      const films=p.films.map(i=>db.films[i]).filter(Boolean), n=films.filter(f=>f.s).length;
      return `<details data-k="${k}" ${open.includes(k)?'open':''}><summary><b>${esc(p.name)}</b> (${ROLES[p.role]}) : ${n} sur ${films.length} vus<progress max="${films.length||1}" value="${n}"></progress></summary>
      <button data-a="open" data-id="${p.id}" data-role="${p.role}" data-name="${esc(p.name)}">Actualiser la fiche</button>${grid(sorted(films))}</details>`}).join(''):'<p>Tapez le nom d’un acteur ou d’un réalisateur en haut, puis validez : tous ses films arrivent ici.</p>');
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
    <div class="row">${m?'<button data-a="retry">Resynchroniser</button><button class="main" data-a="logout">Se déconnecter</button>':'<button class="main" data-a="login">Se connecter ou créer un compte</button>'}</div>`;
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
  const h=trend?.[0];
  if(!h) return `<section class="hero"><div><h2>${seen().length} films découverts</h2></div></section>`;
  shown[h.id]=h;const s=db.films[h.id]||{};
  return `<section class="hero" style="background-image:url('${img(h.b,1280)}')"><div><h2>${esc(h.t)}</h2><p>${esc((h.o||'').slice(0,150))}${h.o?.length>150?'…':''}</p>
  <button class="main" data-a="seen" data-id="${h.id}">${s.s?'✓ Vu':'Marquer vu'}</button> <button data-a="want" data-id="${h.id}">${s.w?'★ À voir':'☆ À voir'}</button></div></section>
  <h2>Tendances de la semaine</h2><div class="rail">${trend.slice(1,13).map(card).join('')}</div>`;
}
function panel(){
  const s=seen(), name=db.nom||(window.userMail||'Invité').split('@')[0];
  const done=Object.values(db.people).some(p=>p.films.length&&p.films.every(i=>db.films[i]?.s));
  const badges=[['🎬','Premier film',s.length>=1],['🍿','10 films',s.length>=10],['🏆','50 films',s.length>=50],['💎','Filmographie complète',done]];
  const days=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return [d.toLocaleDateString('fr-FR',{weekday:'narrow'}),s.filter(f=>new Date(f.at).toDateString()===d.toDateString()).reduce((a,f)=>a+(f.r||0),0)]});
  const max=Math.max(1,...days.map(d=>d[1]));
  $('#panel').innerHTML=`<div class="avatar">${esc(name[0].toUpperCase())}</div><h3>${esc(name)}</h3><p>${s.length} films découverts</p>
  <h3>Badges</h3><div class="badges">${badges.map(b=>`<div class="${b[2]?'got':''}"><i>${b[0]}</i>${b[1]}</div>`).join('')}</div>
  <h3>Films cochés, 7 derniers jours</h3><div class="chart">${days.map(d=>`<div title="${d[1]} minutes"><b style="height:${d[1]/max*80}px"></b>${d[0]}</div>`).join('')}</div>`;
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
    else if(a==='logout') $('#logout').click();
    else if(a==='retry') window.retry?.();
    else if(a==='login'){if(window.retry) $('#auth').hidden=false; else alert(window.authError||'Connexion en cours, réessayez.')}
    else if(a==='open') await openPerson(+id,name,role);
    else if(a==='pick') await pick(+id,name,role);
    else if(a==='ok'){if(found) confirmAdd()}
    else if(a==='close'){navId++;modal('')}
    else if(a==='seen'||a==='want'){
      const f=remember(shown[id]);delete f.why;delete f.c;
      if(a==='want') f.w=!f.w; else {f.s=!f.s;f.at=Date.now()}
      save();
      if(view==='sugg'){const s=a==='seen'?f.s:f.w;b.textContent=a==='seen'?(s?'✓ Vu':'Marquer vu'):(s?'★ À voir':'☆ À voir');if(a==='seen'){b.classList.toggle('v',s);b.parentElement.classList.toggle('seen',s)}}
      else render();
      if(a==='seen'&&f.s&&!f.r){const m=await api('/movie/'+id);f.r=m.runtime;save();if(view==='stats')render()}
    }
    else if(a==='follow'){
      const k=person.id+'-'+person.role;
      if(db.people[k]) delete db.people[k];
      else db.people[k]={id:person.id,name:person.name,role:person.role,films:person.films.map(f=>remember(f).id)};
      save();render();
    }
    else if(a==='random'){
      const w=toWatch();
      $('#pick').textContent='Ce soir : '+w[Math.floor(Math.random()*w.length)].t;
    }

  }catch(err){fail(err)}
});

document.addEventListener('change',async e=>{
  if(e.target.id==='all'){all=e.target.checked;openPerson(person.id,person.name,person.role).catch(fail)}
  if(e.target.id==='pink'){db.pink=e.target.checked;save();document.documentElement.classList.toggle('pink',db.pink)}
  if(e.target.id==='nom'){db.nom=e.target.value.trim();save();panel()}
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
