document.head.insertAdjacentHTML('beforeend','<link rel="manifest" href="manifest.json"><link rel="icon" href="icon-192.png">');
const $=s=>document.querySelector(s),el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const toast=t=>{const e=el('div','toast',esc(t));document.body.append(e);setTimeout(()=>e.remove(),3500)};
const status=t=>$('#sub').textContent=t;
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const cap=s=>s[0].toUpperCase()+s.slice(1);
const fd=t=>new Date(t).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const fmt=s=>{s=Math.round(s||0);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
/* ---------- banco local ---------- */
const db=await new Promise((r,j)=>{const q=indexedDB.open('cg',1);q.onupgradeneeded=()=>{for(const s of['m','t','f','k'])q.result.createObjectStore(s,s=='m'?{keyPath:'id'}:undefined)};q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
const tx=(s,m='readonly')=>db.transaction(s,m).objectStore(s);
const P=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error)});
const get=(s,k)=>P(tx(s).get(k)),put=(s,v,k)=>P(tx(s,'readwrite').put(v,k)),all=s=>P(tx(s).getAll()),clr=s=>P(tx(s,'readwrite').clear()),rm=(s,k)=>P(tx(s,'readwrite').delete(k));
/* sessão criptografada: chave AES não exportável guardada no IndexedDB */
const ckey=async()=>{let k=await get('k','ck');if(!k){k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await put('k',k,'ck')}return k};
const seal=async t=>{const iv=crypto.getRandomValues(new Uint8Array(12));return{iv,d:await crypto.subtle.encrypt({name:'AES-GCM',iv},await ckey(),new TextEncoder().encode(t))}};
const unseal=async o=>new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:o.iv},await ckey(),o.d));
/* ---------- diálogos ---------- */
const modal=b=>new Promise(res=>{const o=el('div','mo'),x=el('div','box');o.append(x);document.body.append(o);const done=v=>{o.remove();res(v)};o.onclick=e=>{if(e.target==o)done(null)};b(x,done)});
const ask=(label,type='text')=>modal((b,done)=>{b.innerHTML=`<p>${esc(label)}</p><input type="${type}" autocomplete="off"><div class="r"><button>Cancelar</button><button class="p">OK</button></div>`;const i=b.querySelector('input'),[c,k]=b.querySelectorAll('button');i.focus();c.onclick=()=>done(null);k.onclick=()=>done(i.value.trim());i.onkeydown=e=>e.key=='Enter'&&k.click()});
const choose=(t,o)=>modal((b,done)=>{b.innerHTML=`<p>${esc(t)}</p>`;o.forEach(([l,v])=>{const x=el('button','row',esc(l));x.onclick=()=>done(v);b.append(x)})});
const need=async p=>{const v=await p;if(!v)throw new Error('Cancelado');return v};
/* ---------- estado ---------- */
let cfg,cl,Api,chats=[],ents=new Map(),items=[],byId=new Map(),byU=new Set(),albums={},tab='lib',album=null,sq='',theme=localStorage.cgt||'',syncing=false,ready;
const rdy=new Promise(r=>ready=r);
const applyTheme=()=>{const t=theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');document.documentElement.dataset.t=t;$('meta[name=theme-color]').content=t=='dark'?'#000000':'#ffffff'};
/* ---------- miniaturas e arquivos (fila, cache em IndexedDB) ---------- */
const q=[];let run=0;
const pump=()=>{while(run<3&&q.length){run++;q.shift()().finally(()=>{run--;pump()})}};
const enqueue=fn=>new Promise((a,b)=>{q.unshift(()=>fn().then(a,b));pump()});
const getMsg=async id=>{await rdy;const r=byId.get(id);return(await cl.getMessages(ents.get(r.c),{ids:[r.mid]}))[0]};
async function thumb(id){let b=await get('t',id);if(!b){b=await enqueue(async()=>{const m=await getMsg(id),md=m.photo||m.video,sz=(md.sizes||md.thumbs||[]).filter(s=>s.w).sort((a,b)=>a.w-b.w),s=sz.find(s=>s.w>=300)||sz.at(-1);return new Blob([await cl.downloadMedia(m,{thumb:s})],{type:'image/jpeg'})});await put('t',b,id)}return URL.createObjectURL(b)}
async function full(id,v){let b=await get('f',id);if(!b){const m=await getMsg(id);b=new Blob([await cl.downloadMedia(m)],{type:v?'video/mp4':'image/jpeg'});await put('f',b,id)}return URL.createObjectURL(b)}
const io=new IntersectionObserver(es=>es.forEach(async e=>{if(!e.isIntersecting)return;io.unobserve(e.target);try{const i=new Image();i.src=await thumb(e.target.dataset.id);i.onload=()=>e.target.prepend(i)}catch(x){}}),{rootMargin:'500px'});
/* ---------- telas ---------- */
function grid(list,box){
 box.innerHTML='';if(!list.length){box.append(el('p','emp','Nada por aqui ainda.'));return}
 let mk='',dk='',g;
 list.forEach((m,i)=>{const d=new Date(m.d),a=d.getFullYear()+'-'+d.getMonth(),b=a+'-'+d.getDate();
  if(a!=mk){mk=a;box.append(el('h2','mh',cap(d.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}))))}
  if(b!=dk){dk=b;box.append(el('h3','dh',cap(fd(m.d))));g=el('div','g');box.append(g)}
  const c=el('div','c');c.dataset.id=m.id;if(m.t=='v')c.append(el('span','dur',fmt(m.dur)));if(m.f)c.append(el('span','hf','♥'));
  c.onclick=()=>openV(list,i);g.append(c);io.observe(c)})}
function albumList(box){
 box.innerHTML='';const g=el('div','ag');
 const tps=chats.map(c=>({name:c.title,cid:c.id,test:m=>m.c==c.id})).map(a=>({a,l:items.filter(a.test)})).sort((x,y)=>(y.l[0]?.d||0)-(x.l[0]?.d||0)).map(x=>x.a);
 const defs=[...tps,{name:'Favoritos',test:m=>m.f},{name:'Vídeos',test:m=>m.t=='v'},{name:'Fotos',test:m=>m.t=='p'},...Object.keys(albums).map(n=>({name:n,user:1,test:m=>albums[n]?.includes(m.id)}))];
 defs.forEach(a=>{const l=items.filter(a.test),c=el('div','al',`<div class="cv"></div><b>${esc(a.name)}</b><small>${l.length}</small>`);
  if(l[0]){c.firstChild.dataset.id=l[0].id;io.observe(c.firstChild)}c.onclick=()=>{album=a;render()};g.append(c)});
 const n=el('div','al','<div class="cv">＋</div><b>Novo álbum</b>');
 n.onclick=async()=>{const v=await ask('Nome do álbum');if(v&&!albums[v]){albums[v]=[];await put('k',albums,'albums');render()}};g.append(n);box.append(g)}
const hc=new Map();
const hay=m=>(hc.get(m.id)||(hc.set(m.id,norm(`${m.cap} ${fd(m.d)} ${new Date(m.d).toISOString().slice(0,10)} ${m.t=='v'?'video':'foto'}`)),hc.get(m.id)))+(m.f?' favorito favoritos':'');
function searchView(box){
 box.innerHTML='';const i=el('input','sin');i.type='search';i.placeholder='Mês, ano, legenda, vídeo, favoritos';i.value=sq;const out=el('div');box.append(i,out);let T;
 const go=()=>{sq=i.value;const t=norm(sq).split(/\s+/).filter(Boolean);if(!t.length){out.innerHTML='<p class="emp">Busque por mês, ano, legenda, “vídeo” ou “favoritos”.</p>';return}grid(items.filter(m=>t.every(w=>hay(m).includes(w))),out)};
 i.oninput=()=>{clearTimeout(T);T=setTimeout(go,250)};go()}
function render(){
 if(tab=='sea'&&document.activeElement?.classList.contains('sin'))return;
 items.sort((a,b)=>b.d-a.d);
 $('#title').textContent={lib:'Biblioteca',alb:album?album.name:'Álbuns',sea:'Pesquisar'}[tab];
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==tab));
 $('#back').hidden=!album;$('#del').hidden=!album?.user;$('#gear').hidden=tab!='lib';$('#add').hidden=tab=='sea';
 const box=$('#main'),s=box.scrollTop;
 if(tab=='lib')grid(items,box);else if(tab=='alb')album?grid(items.filter(album.test),box):albumList(box);else searchView(box);
 box.scrollTop=s}
/* ---------- visualizador ---------- */
let vl=[],vi=0,sc=1,tx0=0,ty0=0,vt=0,lastU;
const stg=$('#st'),pt=new Map();let d0=0,s0=1,x0=0,dx=0;
const apply=()=>{const n=stg.querySelector('.md');if(n)n.style.transform=`translate(${tx0}px,${ty0}px) scale(${sc})`};
function openV(l,i){vl=l;vi=i;$('#v').hidden=false;history.pushState({v:1},'');show()}
function closeV(){$('#v').hidden=true;stg.innerHTML='';pt.clear()}
async function show(){
 const m=vl[vi],k=++vt;sc=1;tx0=ty0=0;stg.innerHTML='';if(lastU){URL.revokeObjectURL(lastU);lastU=null}
 $('#vd').textContent=new Date(m.d).toLocaleString('pt-BR',{dateStyle:'long',timeStyle:'short'});$('#vf').textContent=m.f?'♥':'♡';$('#vp').textContent=`${vi+1}/${vl.length}`;
 try{const t=el('img','md');t.src=await thumb(m.id);if(k==vt)stg.append(t);
  const u=await full(m.id,m.t=='v');if(k!=vt){URL.revokeObjectURL(u);return}lastU=u;let n;
  if(m.t=='v'){n=el('video','md');n.controls=n.autoplay=n.playsInline=true;n.src=u}else{n=new Image();n.className='md';n.src=u;await n.decode().catch(()=>{})}
  if(k!=vt)return;stg.innerHTML='';stg.append(n)}catch(e){toast('Falha ao carregar: '+(e.message||e))}}
const dist=()=>{const[a,b]=[...pt.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
stg.onpointerdown=e=>{if(e.target.tagName=='VIDEO'&&e.offsetY>e.target.clientHeight-80)return;stg.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);if(pt.size==2){d0=dist();s0=sc}else{x0=e.clientX;dx=0}};
stg.onpointermove=e=>{const p=pt.get(e.pointerId);if(!p)return;const mx=e.clientX-p[0],my=e.clientY-p[1];pt.set(e.pointerId,[e.clientX,e.clientY]);
 if(pt.size==2){sc=Math.min(6,Math.max(1,s0*dist()/d0));if(sc==1)tx0=ty0=0}else if(sc>1){tx0+=mx;ty0+=my}else{dx=e.clientX-x0;tx0=dx;ty0=0}apply()};
stg.onpointerup=stg.onpointercancel=e=>{if(!pt.has(e.pointerId))return;const was=pt.size;pt.delete(e.pointerId);
 if(was==2){const r=[...pt.values()][0];if(r)x0=r[0];dx=0;return}
 if(sc==1){if(dx<-70&&vi<vl.length-1){vi++;show()}else if(dx>70&&vi>0){vi--;show()}else{tx0=0;apply()}}};
/* ---------- Telegram ---------- */
async function thumbReset(){await clr('m');await clr('t');await clr('f');items=[];byId=new Map();byU=new Set()}
async function resolveChats(){const ids=new Set(chats.map(c=>c.id));ents=new Map((await cl.getDialogs({limit:500})).filter(d=>ids.has(String(d.id))).map(d=>[String(d.id),d.entity]))}
const pickChats=ds=>modal((b,done)=>{
 const on=new Set(chats.map(c=>c.id));
 b.innerHTML='<p>Escolha os chats da comunidade (cada um vira um álbum)</p><input class="fq" placeholder="Filtrar pelo nome" value="Arquivos"><div class="fl"></div><div class="r"><button class="ta">Marcar filtrados</button><button class="p ok">Salvar</button></div>';
 const q=b.querySelector('.fq'),l=b.querySelector('.fl'),vis=()=>ds.filter(d=>norm(d.title).includes(norm(q.value)));
 const draw=()=>{l.innerHTML='';vis().forEach(d=>{const r=el('label','row',`<input type="checkbox" style="width:20px;height:20px;margin:0 10px 0 0;padding:0"${on.has(d.id)?' checked':''}>${esc(d.title)}`);r.style.cssText='color:var(--fg);display:flex;align-items:center';r.querySelector('input').onchange=e=>{e.target.checked?on.add(d.id):on.delete(d.id)};l.append(r)})};
 q.oninput=draw;draw();
 b.querySelector('.ta').onclick=()=>{vis().forEach(d=>on.add(d.id));draw()};
 b.querySelector('.ok').onclick=()=>done(ds.filter(d=>on.has(d.id)))});
async function pickGroup(){
 if(!cl){toast('O Telegram ainda não conectou. Espere a faixa "Conectando…" sumir ou recarregue a página.');return false}
 const ds=(await cl.getDialogs({limit:500})).filter(d=>d.isGroup||d.isChannel).map(d=>({id:String(d.id),title:d.title})),sel=await pickChats(ds);
 if(!sel||!sel.length)return false;
 chats=sel;await put('k',chats,'chats');const ids=new Set(chats.map(c=>c.id));
 for(const m of items.filter(m=>!ids.has(m.c))){byId.delete(m.id);await rm('m',m.id)}
 items=items.filter(m=>ids.has(m.c));byU=new Set(items.map(m=>m.c+':'+m.u));album=null;await resolveChats();return true}
async function sync(fullSync){
 if(syncing||!ents.size)return;syncing=true;
 try{let n=0;
  for(const[cid,ent]of ents){
   const minId=fullSync?0:items.reduce((a,m)=>m.c==cid?Math.max(a,m.mid):a,0),seen=new Set();
   if(fullSync)for(const m of items)if(m.c==cid)byU.delete(cid+':'+m.u);
   for await(const m of cl.iterMessages(ent,{filter:new Api.InputMessagesFilterPhotoVideo(),minId})){
    const p=m.photo,v=m.video;if(!p&&!v)continue;const u=String((p||v).id),id=cid+':'+m.id,k=cid+':'+u;
    if(byU.has(k)&&!byId.has(id))continue;seen.add(id);if(byId.has(id)){byU.add(k);continue}
    const a=v?.attributes?.find(x=>x.className=='DocumentAttributeVideo'),r={id,c:cid,mid:m.id,u,d:m.date*1000,t:v?'v':'p',dur:a?.duration||0,cap:m.message||'',f:0};
    byId.set(id,r);byU.add(k);items.push(r);await put('m',r);n++;
    if(n==60||n%500==0){status('Sincronizando… '+n);render()}}
   if(fullSync){for(const m of items.filter(m=>m.c==cid&&!seen.has(m.id))){byId.delete(m.id);await rm('m',m.id)}items=items.filter(m=>m.c!=cid||seen.has(m.id))}}
  status('');render();return true}catch(e){status('');toast('Sincronização: '+(e.message||e));return false}finally{syncing=false}}
async function boot(){
 try{status('Conectando…');
  const mod=await import('telegram'),tg=mod.TelegramClient?mod:mod.default;Api=tg.Api;
  const s=new tg.sessions.StringSession(cfg.session||'');cl=new tg.TelegramClient(s,+cfg.id,cfg.hash,{connectionRetries:5,useWSS:true,deviceModel:'Cloud Gallery'});
  if(cfg.session)await cl.connect();else{
   await cl.start({phoneNumber:()=>need(ask('Telefone com DDI (+55…)')),phoneCode:()=>need(ask('Código enviado pelo Telegram')),password:()=>need(ask('Senha da verificação em duas etapas','password')),onError:e=>{toast(String(e.message||e));return e.message=='Cancelado'}});
   cfg.session=s.save();await put('k',await seal(JSON.stringify(cfg)),'cfg')}
  if(chats.length)await resolveChats();
  if(!ents.size&&!await pickGroup()){status('');return}
  ready();status('');render();
  if(!await get('k','ver3')){if(await sync(true))await put('k',3,'ver3')}else await sync(false)
 }catch(e){status('');toast('Erro: '+(e.message||e))}}
function setup(){
 $('#main').innerHTML='<div class="su"><h2>Conectar ao Telegram</h2><p>Informe o api_id e o api_hash de my.telegram.org. Ficam salvos só neste aparelho, criptografados.</p><input id="ai" inputmode="numeric" placeholder="api_id"><input id="ah" placeholder="api_hash" autocapitalize="off" autocomplete="off"><button class="p" id="go">Continuar</button></div>';
 $('#go').onclick=async()=>{const id=$('#ai').value.trim(),h=$('#ah').value.trim();if(!/^\d+$/.test(id)||h.length<20)return toast('Confira o api_id e o api_hash');
  cfg={id,hash:h,session:''};await put('k',await seal(JSON.stringify(cfg)),'cfg');render();boot()}}
async function settings(){
 const v=items.filter(m=>m.t=='v').length,T={'':'automático',light:'claro',dark:'escuro'};
 const o=await choose(`${chats.length?'Comunidade · '+chats.length+' álbuns':'Sem comunidade'} · ${items.length-v} fotos · ${v} vídeos · v5`,[['Atualizar biblioteca','sync'],['Selecionar comunidade','grp'],['Limpar cache','clr'],['Tema: '+T[theme],'th'],['Desconectar Telegram','out']]);
 if(o=='sync')sync(true);
 else if(o=='grp'){if(await pickGroup()){render();sync(false)}}
 else if(o=='clr'){await clr('t');await clr('f');toast('Cache limpo')}
 else if(o=='th'){theme={'':'light',light:'dark',dark:''}[theme];localStorage.cgt=theme;applyTheme()}
 else if(o=='out'&&confirm('Desconectar e apagar os dados locais?')){try{await cl.invoke(new Api.auth.LogOut())}catch(e){}for(const s of['m','t','f','k'])await clr(s);location.reload()}}
/* ---------- enviar fotos/vídeos para o grupo ---------- */
const vmeta=f=>new Promise(r=>{const v=document.createElement('video'),u=URL.createObjectURL(f),z=x=>{URL.revokeObjectURL(u);r(x)};v.preload='metadata';v.onloadedmetadata=()=>z({d:v.duration||0,w:v.videoWidth,h:v.videoHeight});v.onerror=()=>z({d:0,w:0,h:0});v.src=u});
async function upload(files){
 await rdy;if(!ents.size)return toast('Conecte ao Telegram primeiro');
 let cid=album?.cid;
 if(!cid){cid=chats.length==1?chats[0].id:await choose('Enviar para qual álbum?',chats.map(c=>[c.title,c.id]));if(!cid)return}
 const ent=ents.get(cid);
 const{CustomFile}=await import('telegram/client/uploads');let ok=0;
 for(const[i,f]of[...files].entries()){
  try{const n=`Enviando ${i+1}/${files.length}`;status(n+'…');
   const o={file:new CustomFile(f.name,f.size,'',Buffer.from(await f.arrayBuffer())),caption:'',progressCallback:p=>status(n+' · '+Math.round(p*100)+'%')};
   if(f.type.startsWith('video/')){const m=await vmeta(f);o.supportsStreaming=true;o.attributes=[new Api.DocumentAttributeVideo({duration:m.d,w:m.w,h:m.h,supportsStreaming:true})]}
   await cl.sendFile(ent,o);ok++}catch(e){toast('Falha ao enviar '+f.name+': '+(e.message||e))}}
 status('');if(ok){toast(ok+' enviado(s) ao grupo');await sync(false)}}
const addB=el('button','','＋');addB.id='add';$('#gear').before(addB);
const fi=el('input');fi.type='file';fi.multiple=true;fi.accept='image/*,video/*';fi.hidden=true;document.body.append(fi);
addB.onclick=()=>fi.click();fi.onchange=()=>{const l=[...fi.files];fi.value='';if(l.length)upload(l)};
/* ---------- eventos ---------- */
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;album=null;render()});
$('#gear').onclick=settings;$('#back').onclick=()=>{album=null;render()};
$('#del').onclick=async()=>{if(album?.user&&confirm('Excluir o álbum “'+album.name+'”?')){delete albums[album.name];await put('k',albums,'albums');album=null;render()}};
$('#vx').onclick=()=>history.back();onpopstate=()=>{if(!$('#v').hidden)closeV()};
$('#vf').onclick=async()=>{const m=vl[vi];m.f=m.f?0:1;await put('m',m);$('#vf').textContent=m.f?'♥':'♡';render()};
$('#va').onclick=async()=>{const m=vl[vi],v=await choose('Adicionar ao álbum',[...Object.keys(albums).map(n=>[n,n]),['＋ Novo álbum','__new']]);if(!v)return;
 let n=v;if(v=='__new'){n=await ask('Nome do álbum');if(!n)return;albums[n]??=[]}
 if(!albums[n].includes(m.id))albums[n].push(m.id);await put('k',albums,'albums');toast('Adicionado a '+n)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync(false)});
setInterval(()=>{if(!document.hidden)sync(false)},45000);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
/* ---------- início ---------- */
applyTheme();items=await all('m');albums=(await get('k','albums'))||{};if(items.some(m=>typeof m.id!='string')){await thumbReset();albums={};await put('k',albums,'albums')}byId=new Map(items.map(m=>[m.id,m]));byU=new Set(items.map(m=>m.c+':'+m.u));chats=(await get('k','chats'))||[];
const c=await get('k','cfg');
if(!c){render();setup()}else{cfg=JSON.parse(await unseal(c));render();boot()}
