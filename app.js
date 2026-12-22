const KEY='filmotheque-v1', ROLES={Acting:'Acteur',Directing:'Réalisateur',Writing:'Scénariste'};
let db={key:'',films:{},people:{}};
try{Object.assign(db,JSON.parse(localStorage.getItem(KEY))||{})}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db));window.onSave?.()}catch(e){alert('Sauvegarde impossible dans ce navigateur.')}};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const img=(p,w=342)=>p?`https://image.tmdb.org/t/p/w${w}${esc(p)}`:'';
let view='home', person=null, sort='date', shown={}, cache={}, results=[], navId=0, all=false, trend=null;

async function api(path,params={}){
  const u=new URL('https://api.themoviedb.org/3'+path);
  u.search=new URLSearchParams({language:'fr-FR',...params});
  const opt={};
  if(db.key.length>40) opt.headers={Authorization:'Bearer '+db.key}; else u.searchParams.set('api_key',db.key);
  const r=await fetch(u,opt);
  if(!r.ok) throw new Error(r.status===401?'Clé TMDB refusée. Vérifiez-la dans Réglages.':'TMDB ne répond pas (erreur '+r.status+').');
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
  const tabs={home:['⌂','Accueil'],want:['★','À voir'],sugg:['✦','Suggestions'],stats:['▥','Stats'],set:['⚙','Réglages']};
  $('#nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<button data-a="go" data-id="${k}" class="${view===k?'on':''}">${v[0]}<span>${v[1]}</span></button>`).join('');
  panel();
  const app=$('#app');
  if(!db.key&&view!=='set') view='set';
  if(view==='home'){
    const open=[...app.querySelectorAll('details[open]')].map(d=>d.dataset.k);
    const ps=Object.entries(db.people);
    loadTrend();
    app.innerHTML=hero()+((db.history||[]).length?`<h2>Recherches récentes</h2><div class="row">${db.history.map(h=>`<button data-a="open" data-id="${h.id}" data-role="${h.role}" data-name="${esc(h.name)}">${esc(h.name)}</button>`).join('')}<button data-a="clear">Effacer l’historique</button></div>`:'')+`<h2>Mes filmographies</h2>`+(ps.length?`<div class="row">${sorter()}</div><br>`+ps.map(([k,p])=>{
      const films=p.films.map(i=>db.films[i]).filter(Boolean), n=films.filter(f=>f.s).length;
      return `<details data-k="${k}" ${open.includes(k)?'open':''}><summary><b>${esc(p.name)}</b> (${ROLES[p.role]}) : ${n} sur ${films.length} vus<progress max="${films.length||1}" value="${n}"></progress></summary>
      <button data-a="open" data-id="${p.id}" data-role="${p.role}" data-name="${esc(p.name)}">Actualiser la fiche</button>${grid(sorted(films))}</details>`}).join(''):'<p>Cherchez une personne ci-dessus, puis suivez-la pour la retrouver ici.</p>');
  } else if(view==='person'){
    const k=person.id+'-'+person.role, n=person.films.filter(f=>db.films[f.id]?.s).length;
    app.innerHTML=`<h2>${esc(person.name)}</h2><p>${n} vus sur ${person.films.length} films</p><div class="row">
    ${Object.entries(ROLES).map(([r,l])=>`<button data-a="open" data-id="${person.id}" data-role="${r}" data-name="${esc(person.name)}" class="${person.role===r?'on':''}">${l}</button>`).join('')}
    <button class="main" data-a="follow">${db.people[k]?'Ne plus suivre':'Suivre'}</button>${sorter()}<label><input type="checkbox" id="all" ${all?'checked':''}> Tout afficher (documentaires, téléfilms, à venir, apparitions)</label></div><br>${person.films.length?grid(sorted(person.films)):'<p>Aucun film pour ce métier.</p>'}`;
  } else if(view==='want'){
    const w=Object.values(db.films).filter(f=>f.w&&!f.s);
    app.innerHTML='<h2>À voir</h2>'+(w.length?'<button class="main" data-a="random">Choisir au hasard</button><p id="pick"></p>'+grid(sorted(w)):'<p>Ajoutez des films avec le bouton « À voir ».</p>');
  } else if(view==='stats'){
    const s=seen(), min=s.reduce((a,f)=>a+(f.r||0),0), dec={};
    s.forEach(f=>{if(f.d){const d=f.d.slice(0,3)+'0';dec[d]=(dec[d]||0)+1}});
    app.innerHTML=`<h2>Statistiques</h2><p><b>${s.length}</b> films vus, environ <b>${Math.round(min/60)}</b> heures</p>`+Object.keys(dec).sort().map(d=>`<p>Années ${d} : ${dec[d]}<progress max="${s.length}" value="${dec[d]}"></progress></p>`).join('');
  } else if(view==='set'){
    app.innerHTML=`<h2>Réglages</h2><p>Collez votre clé API TMDB (gratuite, sur <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">themoviedb.org</a>). Elle reste dans ce navigateur.</p>
    <div class="row"><input id="key" type="password" value="${esc(db.key)}" aria-label="Clé API"><button class="main" data-a="key">Enregistrer la clé</button></div>
    <h2>Mes données</h2><div class="row"><button data-a="export">Exporter</button><label>Importer <input type="file" id="import" accept=".json"></label></div>
    <h2>À propos</h2><p><small>This product uses the TMDB API but is not endorsed or certified by TMDB.<br>Données et affiches : <a href="https://www.themoviedb.org" target="_blank" rel="noopener">The Movie Database (TMDB)</a>.</small></p>`;
  }
}

async function suggestions(){
  const id=navId, app=$('#app'), base=seen().sort((a,b)=>b.at-a.at).slice(0,12);
  if(!base.length){app.innerHTML='<p>Marquez quelques films comme vus pour obtenir des suggestions.</p>';return}
  app.innerHTML='<p>Analyse de vos films…</p>';
  const all=await Promise.all(base.map(f=>cache[f.id]||=api(`/movie/${f.id}`,{append_to_response:'credits,recommendations'})));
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
  app.innerHTML=`<h2>Personnes à découvrir</h2><div class="row">${top.map(p=>`<button data-a="open" data-id="${p.id}" data-role="${p.role}" data-name="${esc(p.name)}">${esc(p.name)} (${ROLES[p.role]}, ${p.n} film${p.n>1?'s':''})</button>`).join('')}</div>
  <h2>Films à découvrir</h2>${grid(Object.values(recs).sort((a,b)=>b.c-a.c||b.n-a.n).slice(0,18))}`;
}

function loadTrend(){
  if(trend||!db.key) return;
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
  const s=seen(), name=(window.userMail||'Invité').split('@')[0];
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
    else if(a==='open') await openPerson(+id,name,role);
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
      const w=Object.values(db.films).filter(f=>f.w&&!f.s);
      $('#pick').textContent='Ce soir : '+w[Math.floor(Math.random()*w.length)].t;
    }
    else if(a==='key'){db.key=$('#key').value.trim();trend=null;save();go('home')}
    else if(a==='export'){
      const l=document.createElement('a');
      l.href=URL.createObjectURL(new Blob([JSON.stringify({films:db.films,people:db.people,history:db.history})],{type:'application/json'}));
      l.download='filmotheque.json';l.click();
    }
  }catch(err){fail(err)}
});

document.addEventListener('change',async e=>{
  if(e.target.id==='all'){all=e.target.checked;openPerson(person.id,person.name,person.role).catch(fail)}
  if(e.target.id==='sort'){sort=e.target.value;render()}
  if(e.target.id==='import'){
    try{
      const d=JSON.parse(await e.target.files[0].text());
      if(!d.films||!d.people) throw 0;
      db.films=d.films;db.people=d.people;db.history=d.history||[];save();go('home');
    }catch(x){alert("Ce fichier n'est pas un export Filmothèque.")}
  }
});

let timer, query=0;
function search(){
  clearTimeout(timer);
  const id=++query;
  $('#sug').innerHTML='';
  timer=setTimeout(async()=>{
    const q=$('#q').value.trim(), role=$('#role').value;
    if(q.length<2){$('#sug').innerHTML='';return}
    if(!db.key){go('set');return}
    try{
      const r=await api('/search/person',{query:q});
      if(id!==query) return;
      results=r.results.sort((a,b)=>(b.known_for_department===role)-(a.known_for_department===role)).slice(0,10);
      $('#sug').innerHTML=results.map(p=>`<button data-a="open" data-id="${p.id}" data-role="${role||esc(p.known_for_department)}" data-name="${esc(p.name)}">${p.profile_path?`<img src="${img(p.profile_path,92)}" alt="">`:''}<span>${esc(p.name)}<br><small>${ROLES[p.known_for_department]||''}</small></span></button>`).join('')||'<button>Aucun résultat</button>';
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
