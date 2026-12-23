const status_=t=>$('#status').textContent=t;
const fault=t=>{window.authError=t;status_(t);render()};
async function readConfig(){
  if(typeof SUPABASE_URL==='string'&&typeof SUPABASE_KEY==='string'&&SUPABASE_URL&&SUPABASE_KEY) return [SUPABASE_URL,SUPABASE_KEY];
  // config.js illisible pour le navigateur : on y repère directement l'adresse et la clé publique
  const r=await fetch('config.js',{cache:'no-store'});
  if(!r.ok) throw new Error('le fichier config.js est introuvable à côté de index.html.');
  const text=await r.text();
  const url=text.match(/https:\/\/[a-z0-9-]+\.supabase\.co/i)?.[0];
  const key=text.match(/sb_publishable_[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+/)?.[0];
  if(!url) throw new Error('config.js ne contient pas l’adresse https://….supabase.co du projet.');
  if(!key) throw new Error('config.js ne contient pas de clé publishable ou anon.');
  if(key.startsWith('eyJ')&&atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')).includes('service_role')) throw new Error('config.js contient la clé secrète service_role : remplacez-la immédiatement.');
  return [url,key];
}
(async()=>{try{
  const [cfgUrl,cfgKey]=await readConfig();
  const role=cfgKey.startsWith('eyJ')?JSON.parse(atob(cfgKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role:'';
  if(cfgKey.startsWith('sb_secret_')||role==='service_role') throw new Error('config.js contient une clé secrète : remplacez-la immédiatement.');
  if(!window.supabase) throw new Error('le module de connexion n’a pas pu être chargé (réseau ou bloqueur).');
  const sb=supabase.createClient(cfgUrl.trim().replace(/\/(rest\/v1)?\/?$/,''),cfgKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.sb=sb;
  const here=location.origin+location.pathname;
  let user=null, ready=false, loading=false, wait;
  const store=()=>localStorage.setItem(KEY,JSON.stringify(db));
  async function push(){
    if(!ready) return;
    const recent=Object.values(db.films).filter(f=>f.s).sort((a,b)=>b.at-a.at).slice(0,3).map(f=>({t:f.t,p:f.p,my:f.my}));
    sb.from('profiles').upsert({user_id:user.id,name:db.nom||'Cinéphile',recent}).then(()=>{});
    const {uid,dirty,...data}=db, sent=JSON.stringify(data);
    const {error}=await sb.from('library').upsert({user_id:user.id,data,updated_at:new Date().toISOString()});
    if(error) return fault('Synchronisation impossible : '+error.message);
    const {uid:u,dirty:d,...now}=db;
    if(JSON.stringify(now)===sent){db.dirty=false;store();status_('')}
  }
  window.retry=()=>user&&load(user);
  addEventListener('online',()=>window.retry());
  window.onSave=()=>{
    if(loading||!db.uid) return;
    db.dirty=true;store();if(!ready) return;clearTimeout(wait);wait=setTimeout(push,800);
  };
  async function load(u){
    user=u;ready=false;loading=true;window.userMail=u.email;window.authError='';$('#auth').hidden=true;render();
    if(db.uid&&db.uid!==u.id) db={key:'',films:{},people:{}};
    const {data,error}=await sb.from('library').select('data').maybeSingle();
    loading=false;
    if(error) return fault('Connecté, mais lecture des films impossible : '+error.message);
    const r=data?.data;
    if(r&&!db.uid) db={...r,key:r.key||db.key,films:{...db.films,...r.films},people:{...db.people,...r.people}};
    else if(r&&!db.dirty) db=r;
    db.uid=u.id;ready=true;window.uid=u.id;store();go('home');await push();if(!db.tour) story();
  }
  sb.auth.onAuthStateChange((event,session)=>setTimeout(async()=>{
    if(event==='PASSWORD_RECOVERY'){
      const p=prompt('Nouveau mot de passe (8 caractères minimum)');
      if(p){const {error}=await sb.auth.updateUser({password:p});alert(error?error.message:'Mot de passe modifié.')}
    }
    if(session&&user?.id!==session.user.id) load(session.user);
    else if(!session){user=null;ready=false;$('#auth').hidden=false}
  }));
  $('#form').addEventListener('submit',async e=>{
    e.preventDefault();
    const action=e.submitter?.value||'in', email=$('#mail').value, password=$('#pass').value;
    const msg=t=>$('#msg').textContent=t;
    if(action!=='reset'&&password.length<8) return msg('Saisissez un mot de passe d’au moins 8 caractères.');
    msg('Un instant…');
    const {data,error}=action==='up'?await sb.auth.signUp({email,password,options:{emailRedirectTo:here}})
      :action==='reset'?await sb.auth.resetPasswordForEmail(email,{redirectTo:here})
      :await sb.auth.signInWithPassword({email,password});
    const fr={'Invalid login credentials':'E-mail ou mot de passe incorrect.','Email not confirmed':'Confirmez d’abord votre adresse avec le lien reçu par e-mail.','User already registered':'Un compte existe déjà avec cet e-mail.'};
    msg(error?fr[error.message]||error.message:action==='reset'||(action==='up'&&!data.session)?'Consultez votre boîte e-mail.':'');
  });
}catch(e){fault('Connexion indisponible : '+e.message)}})();
