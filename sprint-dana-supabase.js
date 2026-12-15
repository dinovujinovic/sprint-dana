/* Sprint dana – Supabase dodatak (auth, profili, grupe i dnevni rezultati)
   Učitati nakon Supabase JS v2 biblioteke, prije glavnog skripta igre. */
(() => {
  'use strict';
  const SUPABASE_URL = 'https://rhmprpvunhvuyyrjthgo.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_jcOWmopQm181w2_V-8k3lA_Dvk78iYO';
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  let user = null, profile = null, activeTab = 'groups', syncing = false;

  const css = `#sd-auth{position:fixed;inset:0;z-index:99999;background:#071126d9;display:none;align-items:center;justify-content:center;padding:16px;font:15px/1.5 system-ui;color:#17233b}#sd-auth.open{display:flex}#sd-panel{width:min(560px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;padding:22px;box-shadow:0 20px 70px #0008}#sd-panel h2{margin:0 0 12px;font-size:26px}#sd-panel input{width:100%;box-sizing:border-box;font:16px system-ui;padding:11px 12px;border:1px solid #cbd5e1;border-radius:8px;margin:5px 0 10px}#sd-panel button{cursor:pointer;border:0;border-radius:8px;padding:10px 14px;font:600 14px system-ui;background:#102653;color:white;margin:4px 4px 4px 0}#sd-panel button.alt{background:#e8edf5;color:#17233b}#sd-panel button:disabled{opacity:.55;cursor:wait}#sd-panel .sd-muted{color:#64748b;font-size:13px}#sd-panel .sd-row{display:flex;gap:8px;align-items:center}#sd-panel .sd-row>*{flex:1;min-width:0}#sd-panel .sd-tabs{display:flex;gap:6px;border-bottom:1px solid #dbe2ea;margin:14px 0}#sd-panel .sd-tabs button{border-radius:8px 8px 0 0;margin:0}#sd-panel .sd-list{padding:0;list-style:none}#sd-panel .sd-list li{padding:9px 4px;border-bottom:1px solid #e5eaf0;display:flex;justify-content:space-between;gap:8px}#sd-panel .sd-msg{min-height:22px;color:#b42318;font-size:13px;margin:6px 0}#sd-panel .sd-card{background:#f4f7fb;padding:12px;border-radius:10px;margin:9px 0}#sd-panel .sd-close{float:right}#sd-panel .sd-code{font-weight:700;letter-spacing:2px;color:#1746a2}`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
  document.body.insertAdjacentHTML('beforeend', `<div id="sd-auth" role="dialog" aria-modal="true" aria-label="Korisnički račun Sprint dana"><section id="sd-panel"><button class="sd-close alt" id="sd-close">Zatvori ✕</button><h2>Sprint dana – korisnički račun</h2><div id="sd-content"></div><p class="sd-msg" id="sd-msg" aria-live="polite"></p></section></div>`);

  function message(t=''){ $('sd-msg').textContent=t; }
  function open(){ $('sd-auth').classList.add('open'); render(); }
  function close(){ $('sd-auth').classList.remove('open'); }
  $('sd-close').addEventListener('click', close);
  $('sd-auth').addEventListener('click', e => { if(e.target === $('sd-auth')) close(); });
  // Capture handler overrides the old Claude-account panel without changing the game code.
  ['pbtn','ipbtn'].forEach(id => $(id)?.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); open(); }, true));

  function updateAccountButton(){
    const label=user?(profile?.nickname||'Postavi nadimak'):'Prijava';
    ['plabel','iplabel'].forEach(id=>{const el=$(id);if(el)el.textContent=label;});
    if(user&&profile?.avatar_url){['pav','ipav'].forEach(id=>{const el=$(id);if(el)el.src=profile.avatar_url;});}
  }
  async function refreshProfile(){
    if(!user){profile=null;updateAccountButton();return;}
    const {data,error}=await sb.from('profiles').select('user_id,nickname,avatar_url').eq('user_id',user.id).maybeSingle();
    if(error) throw error;
    profile=data;updateAccountButton();
  }
  function authView(){
    $('sd-content').innerHTML = `<p class="sd-muted">Prijavi se ili izradi račun za spremanje rezultata i igranje u grupama.</p><label>E-mail<input id="sd-email" type="email" autocomplete="email" placeholder="ime@primjer.hr"></label><label>Lozinka<input id="sd-password" type="password" autocomplete="current-password" minlength="6" placeholder="Najmanje 6 znakova"></label><div class="sd-row"><button id="sd-login">Prijava</button><button class="alt" id="sd-signup">Izradi račun</button></div>`;
    $('sd-login').onclick=()=>authAction('login'); $('sd-signup').onclick=()=>authAction('signup');
  }
  async function authAction(mode){
    message(''); const email=$('sd-email').value.trim(),password=$('sd-password').value;
    if(!email||!password){message('Upiši e-mail i lozinku.');return;}
    try{
      const r=mode==='login'?await sb.auth.signInWithPassword({email,password}):await sb.auth.signUp({email,password});
      if(r.error) throw r.error;
      if(mode==='signup'&&!r.data.session){message('Račun je izrađen. Provjeri e-mail i potvrdi adresu, zatim se prijavi.');return;}
      user=r.data.user; await refreshProfile(); await render();
    }catch(e){message(e.message||'Prijava nije uspjela.');}
  }
  async function saveNickname(){
    const nickname=$('sd-nick').value.trim(); if(nickname.length<2||nickname.length>20){message('Nadimak mora imati 2–20 znakova.');return;}
    const {error}=await sb.from('profiles').upsert({user_id:user.id,nickname},{onConflict:'user_id'});
    if(error){message(error.message);return;} await refreshProfile(); message('Nadimak je spremljen.'); updateAccountButton(); render();
  }
  async function makeGroup(){
    const name=$('sd-newgroup').value.trim(); if(name.length<2||name.length>40){message('Naziv grupe mora imati 2–40 znakova.');return;}
    try{
      let code=''; for(let i=0;i<8;i++) code+='ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*31)];
      const {data:g,error}=await sb.from('groups').insert({name,code,owner_id:user.id}).select('id,code,name').single();
      if(error) throw error;
      const {error:me}=await sb.from('group_members').insert({group_id:g.id,user_id:user.id}); if(me) throw me;
      message(`Grupa je izrađena. Kod za prijatelje: ${g.code}`); await render();
    }catch(e){message(e.message||'Nije moguće izraditi grupu.');}
  }
  async function joinGroup(){
    const code=$('sd-joingroup').value.trim().toUpperCase(); if(!code){message('Upiši kod grupe.');return;}
    try{
      const {data:g,error}=await sb.from('groups').select('id,code,name').eq('code',code).maybeSingle();
      if(error) throw error; if(!g){message('Grupa s tim kodom ne postoji.');return;}
      const {error:joinError}=await sb.from('group_members').upsert({group_id:g.id,user_id:user.id},{onConflict:'group_id,user_id'});
      if(joinError) throw joinError; message(`Pridružio/la si se grupi ${g.name}.`); await render();
    }catch(e){message(e.message||'Pridruživanje nije uspjelo.');}
  }
  async function leaveGroup(id){
    const {error}=await sb.from('group_members').delete().eq('group_id',id).eq('user_id',user.id);
    if(error) message(error.message); else {message('Napustio/la si grupu.');render();}
  }
  async function groupView(){
    const {data:members,error}=await sb.from('group_members').select('group_id').eq('user_id',user.id);
    if(error) throw error;
    const ids=(members||[]).map(x=>x.group_id); let groups=[];
    if(ids.length){const r=await sb.from('groups').select('id,name,code').in('id',ids).order('name');if(r.error)throw r.error;groups=r.data||[];}
    let html=groups.map(g=>`<div class="sd-card"><b>${esc(g.name)}</b><br><span class="sd-muted">Kod: <span class="sd-code">${esc(g.code)}</span></span><h4 class="sd-muted">Poredak prema prijeđenim metrima</h4><div id="sd-board-${g.id}"><span class="sd-muted">Učitavanje ljestvice…</span></div><button class="alt" data-leave="${g.id}">Napusti grupu</button></div>`).join('');
    $('sd-content').innerHTML=`<div class="sd-tabs"><button id="sd-tab-g">Grupe</button><button class="alt" id="sd-tab-p">Moj profil</button></div>${html||'<p class="sd-muted">Još nisi član nijedne grupe. U utrci ćeš biti sam/a dok se ne pridružiš grupi.</p>'}<h3>Stvori grupu</h3><input id="sd-newgroup" maxlength="40" placeholder="Naziv grupe"><button id="sd-create">Stvori grupu</button><h3>Pridruži se grupi</h3><input id="sd-joingroup" maxlength="8" placeholder="Kod grupe"><button id="sd-join">Pridruži se</button><button class="alt" id="sd-logout">Odjava</button>`;
    $('sd-tab-g').onclick=()=>{activeTab='groups';render();}; $('sd-tab-p').onclick=()=>{activeTab='profile';render();};
    $('sd-create').onclick=makeGroup; $('sd-join').onclick=joinGroup; $('sd-logout').onclick=logout;
    document.querySelectorAll('[data-leave]').forEach(b=>b.onclick=()=>leaveGroup(b.dataset.leave));
    for(const g of groups) await loadBoard(g);
  }
  async function loadBoard(g){
    const target=$(`sd-board-${g.id}`); if(!target)return;
    const {data:members,error:merr}=await sb.from('group_members').select('user_id').eq('group_id',g.id);
    if(merr){target.textContent=merr.message;return;}
    const uids=(members||[]).map(x=>x.user_id); if(!uids.length){target.textContent='Nema članova.';return;}
    const [p,r]=await Promise.all([
      sb.from('profiles').select('user_id,nickname').in('user_id',uids),
      sb.from('daily_results').select('user_id,meters').eq('game_date',dateKey()).in('user_id',uids)
    ]);
    if(p.error||r.error){target.textContent=(p.error||r.error).message;return;}
    const scores=new Map((r.data||[]).map(x=>[x.user_id,x.meters]));
    const rows=(p.data||[]).map(x=>({name:x.nickname,meters:scores.get(x.user_id)??null})).sort((a,b)=>(b.meters??-1)-(a.meters??-1));
    target.innerHTML='<ol class="sd-list">'+rows.map((x,i)=>`<li><b>${i+1}.</b><span>${esc(x.name||'Igrač')}</span><b>${x.meters===null?'—':x.meters+' m'}</b></li>`).join('')+'</ol>';
  }
  async function uploadAvatar(file){
    if(!file||!file.type.startsWith('image/')){message('Odaberi slikovnu datoteku.');return;}
    if(file.size>5*1024*1024){message('Slika mora biti manja od 5 MB.');return;}
    try{
      const img=new Image(),url=URL.createObjectURL(file);
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
      const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;
      const side=Math.min(img.width,img.height),ctx=canvas.getContext('2d');
      ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,320,320);
      URL.revokeObjectURL(url);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82));
      if(!blob)throw new Error('Slika se ne može obraditi.');
      const path=`${user.id}/profile.jpg`;
      const {error:uploadError}=await sb.storage.from('avatars').upload(path,blob,{contentType:'image/jpeg',upsert:true,cacheControl:'3600'});
      if(uploadError)throw uploadError;
      const {data}=sb.storage.from('avatars').getPublicUrl(path);
      const {error:saveError}=await sb.from('profiles').upsert({user_id:user.id,nickname:profile?.nickname||null,avatar_url:data.publicUrl},{onConflict:'user_id'});
      if(saveError)throw saveError;
      await refreshProfile();await render();message('Slika profila je spremljena.');
    }catch(e){message('Slika nije spremljena. Provjeri postoji li javni Storage bucket „avatars” i jesu li postavljena pravila pristupa. '+(e.message||''));}
  }
  function profileView(){
    $('sd-content').innerHTML=`<div class="sd-tabs"><button class="alt" id="sd-tab-g">Grupe</button><button id="sd-tab-p">Moj profil</button></div><p class="sd-muted">Prijavljen/a kao ${esc(user.email||'')}</p><div class="sd-card"><div style="display:flex;align-items:center;gap:12px"><img src="${esc(profile?.avatar_url||'')}" onerror="this.style.display='none'" alt="Slika profila" style="width:64px;height:64px;border-radius:50%;object-fit:cover;background:#e8edf5"><label style="flex:1">Slika profila<input id="sd-avatar" type="file" accept="image/*"></label></div><p class="sd-muted">JPG, PNG ili druga slika do 5 MB.</p></div><label>Nadimak<input id="sd-nick" maxlength="20" value="${esc(profile?.nickname||'')}" placeholder="Tvoj nadimak"></label><button id="sd-save-nick">Spremi nadimak</button><p class="sd-muted">Dnevni rezultat sprema se automatski nakon završetka dnevne utrke.</p><button class="alt" id="sd-logout">Odjava</button>`;
    $('sd-tab-g').onclick=()=>{activeTab='groups';render();};$('sd-tab-p').onclick=()=>{activeTab='profile';render();};$('sd-save-nick').onclick=saveNickname;$('sd-avatar').onchange=e=>{if(e.target.files?.[0])uploadAvatar(e.target.files[0]);};$('sd-logout').onclick=logout;
  }
  async function render(){
    message('');
    if(!user){authView();return;}
    try{await refreshProfile(); if(activeTab==='profile')profileView();else await groupView();}
    catch(e){$('sd-content').innerHTML='<p>Ne mogu učitati podatke računa.</p><button id="sd-retry">Pokušaj ponovno</button>'; $('sd-retry').onclick=render;message(e.message||'Greška baze podataka.');}
  }
  async function logout(){await sb.auth.signOut();user=null;profile=null;updateAccountButton();authView();message('Odjavljen/a si.');}
  async function syncDailyResult(){
    if(!user||syncing)return; const key=dateKey();
    let raw;try{raw=localStorage.getItem('sprint-dana:'+key);}catch(_){return;}
    if(!raw)return;
    try{
      const parsed=JSON.parse(raw),answers=parsed?.res;
      if(!Array.isArray(answers)||answers.length!==8)return;
      const meters=answers.reduce((sum,a)=>sum+(Number(a.m)||0),0);
      syncing=true;
      const {error}=await sb.from('daily_results').upsert({user_id:user.id,game_date:key,meters,answers},{onConflict:'user_id,game_date'});
      if(error)console.warn('[Sprint dana] Rezultat nije spremljen:',error.message);
    }catch(e){console.warn('[Sprint dana] Sinkronizacija nije uspjela:',e.message||e);}
    finally{syncing=false;}
  }
  // Game bridge: returns only real members of the signed-in user's groups and their saved daily progress.
  window.SprintData = {
    syncAccountUI:updateAccountButton,
    async getGroupRivals(){
      if(!user){const {data}=await sb.auth.getSession();user=data.session?.user||null;}
      if(!user)return [];
      const {data:mine,error:mineError}=await sb.from('group_members').select('group_id').eq('user_id',user.id);
      if(mineError)throw mineError;
      const groupIds=(mine||[]).map(x=>x.group_id);if(!groupIds.length)return [];
      const {data:members,error:membersError}=await sb.from('group_members').select('user_id').in('group_id',groupIds);
      if(membersError)throw membersError;
      const ids=[...new Set((members||[]).map(x=>x.user_id).filter(id=>id!==user.id))];if(!ids.length)return [];
      const [profiles,results]=await Promise.all([
        sb.from('profiles').select('user_id,nickname,avatar_url').in('user_id',ids),
        sb.from('daily_results').select('user_id,meters,answers').eq('game_date',dateKey()).in('user_id',ids)
      ]);
      if(profiles.error||results.error)throw (profiles.error||results.error);
      const resultMap=new Map((results.data||[]).map(x=>[x.user_id,x]));
      return (profiles.data||[]).map(p=>{
        const result=resultMap.get(p.user_id);
        const answers=Array.isArray(result?.answers)?result.answers:[];
        return {nickname:p.nickname||'Igrač',meters:Number(result?.meters)||0,answers};
      }).sort((a,b)=>b.meters-a.meters).slice(0,3);
    }
  };

  sb.auth.onAuthStateChange((_event,session)=>{
    user=session?.user||null;
    setTimeout(async()=>{try{await refreshProfile();}catch(e){console.warn(e);updateAccountButton();} if($('sd-auth').classList.contains('open'))render(); syncDailyResult();},0);
  });
  (async()=>{
    const {data}=await sb.auth.getSession();user=data.session?.user||null;
    try{await refreshProfile();}catch(e){console.warn('[Sprint dana] Profil:',e.message);updateAccountButton();}
    syncDailyResult();
    // The game writes its daily score to localStorage; watch for completion and persist it.
    setInterval(syncDailyResult,2000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncDailyResult();});
  })();
})();
