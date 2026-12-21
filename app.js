'use strict';
const $=s=>document.querySelector(s);
const main=$('#main'), modal=$('#modal'), mb=$('#modal-body');
function read(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
let prefs=read('claro.prefs',{muted:[],hideVerified:false});
if(!Array.isArray(prefs.muted))prefs.muted=[];
let endpoint=read('claro.endpoint',''), token='', account=null, writes=false, current='feed', routeId=0, busy=false, posts=[], storyUsers=[], lastApi=0;
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const btn=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const text=(tag,t,cls)=>el(tag,cls,t);
function link(label,url){const a=el('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function urlUser(u){return 'https://www.instagram.com/'+encodeURIComponent(u)+'/';}
function notify(t,bad=false){const n=$('#notice');n.textContent=t;n.classList.toggle('notice-error',bad);clearTimeout(notify.timer);notify.timer=setTimeout(()=>n.textContent='',5500)}
function setConnection(){const n=$('#connection');n.textContent=account?'@'+account.username:'Desconectado';n.classList.toggle('connected',!!account);$('#side-account').replaceChildren(...(account?[person(account)]:[]))}
function allowedEndpoint(value){const u=new URL(value);if(u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Informe somente a URL de origem, sem caminho.');if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='8000'))throw Error('Use HTTPS para o servidor.');return u.origin}
async function api(path,data){
 if(!token||!endpoint)throw Error('Conecte seu servidor primeiro.');
 if(busy)throw Error('Aguarde a solicitação anterior terminar.');
 busy=true;
 try{
  const wait=Math.max(0,750-(Date.now()-lastApi));if(wait)await new Promise(r=>setTimeout(r,wait));
  lastApi=Date.now();
  const options={headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)};
  if(data!==undefined){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(data)}
  const response=await fetch(endpoint+'/api/'+path,options);
  let result;try{result=await response.json()}catch{throw Error('O servidor ainda está iniciando ou retornou uma resposta inesperada. Aguarde e tente novamente.')}
  if(!response.ok)throw Error(result.error||'Falha na integração.');
  return result;
 }catch(e){if(e.name==='TypeError')throw Error('Não foi possível contactar o servidor. Confira HTTPS, endereço e ALLOWED_ORIGIN.');throw e}finally{busy=false}
}
function errorBox(target,e){const b=el('div','error',e.message||String(e));target.append(b)}
function header(title, extra){const h=el('div','heading');const a=el('div');a.append(el('div','eyebrow','CLARO'),el('h1','',title));h.append(a);if(extra)h.append(extra);main.replaceChildren(h)}
function avatar(u){const a=el('span','avatar');a.textContent=(u.username||'?').slice(0,1).toUpperCase();if(u.avatar){const img=el('img');img.src=u.avatar;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();a.replaceChildren(img)}return a}
function person(u){const p=el('div','person'),m=el('div','meta'),strong=el('strong','',u.username||'Conta');if(u.verified)strong.append(el('span','badge','✓'));m.append(strong);if(u.name)m.append(el('small','',u.name));p.append(avatar(u),m);return p}
function matches(u){return !prefs.muted.includes((u.username||'').toLowerCase())&&!(prefs.hideVerified&&u.verified)}
function toggleMute(u){const n=u.toLowerCase().replace(/^@/,'');if(!/^[a-z0-9_.]{1,30}$/.test(n))return false;const set=new Set(prefs.muted);if(set.has(n))set.delete(n);else set.add(n);prefs.muted=[...set];save('claro.prefs',prefs);return true}
function mutedLabel(u){return prefs.muted.includes(u.toLowerCase())?'Mostrar':'Ocultar'}
function openModal(title){$('#modal-title').textContent=title;mb.replaceChildren();if(!modal.open)modal.showModal()}
$('#modal-close').onclick=()=>modal.close();
function mediaBox(list,story=false){
 const box=el('div','media'+(story?' story-media':''));let i=0;
 function render(){box.replaceChildren();const item=list[i];if(!item){box.append(el('div','empty','Mídia indisponível.'));return}
 const m=el(item.kind==='video'?'video':'img');m.src=item.url;m.referrerPolicy='no-referrer';if(item.kind==='video'){m.controls=true;m.playsInline=true;m.preload='metadata'}else{m.alt='Publicação';m.loading='lazy'}m.onerror=()=>{if(m.isConnected)m.replaceWith(el('div','empty','Mídia expirou ou não pôde ser carregada.'))};box.append(m);
 if(list.length>1){const a=btn('‹','arrow prev',()=>{i=(i+list.length-1)%list.length;render()}),b=btn('›','arrow next',()=>{i=(i+1)%list.length;render()});a.setAttribute('aria-label','Anterior');b.setAttribute('aria-label','Próxima');box.append(a,b,el('span','pager',(i+1)+' / '+list.length))}
 }render();return box
}
function timeLabel(t){const d=typeof t==='number'?new Date(t*1000):new Date(t);return Number.isNaN(d.getTime())?'':d.toLocaleString('pt-BR',{dateStyle:'medium',timeStyle:'short'})}
function postCard(p,feedMode=true){
 const card=el('article','card post'), head=el('div','post-header'), per=person(p.user);
 per.tabIndex=0;per.setAttribute('role','button');per.onclick=()=>showProfile(p.user.username);per.onkeydown=e=>{if(e.key==='Enter')per.click()};
 const more=btn('⋯','icon',()=>{openModal('@'+p.user.username);mb.append(btn(mutedLabel(p.user.username)+' perfil','secondary',()=>{toggleMute(p.user.username);modal.close();if(feedMode)renderFeed();notify('Filtro atualizado.')}),el('p','muted','O perfil não será deixado de seguir.'),link('Abrir perfil no Instagram ↗',urlUser(p.user.username)))});
 more.setAttribute('aria-label','Opções da publicação');head.append(per,more);card.append(head,mediaBox(p.assets));
 const body=el('div','post-body'), actions=el('div','post-actions'),like=btn(p.liked?'♥':'♡','icon'+(p.liked?' liked':''),async()=>{if(!writes){notify('Ative ENABLE_WRITES no backend para curtir.',true);return}like.disabled=true;try{await api('like/'+encodeURIComponent(p.id),{liked:!p.liked});p.liked=!p.liked;like.textContent=p.liked?'♥':'♡';like.classList.toggle('liked',p.liked);count.textContent='Curtidas: '+(p.likes=Math.max(0,p.likes+(p.liked?1:-1)))}catch(e){notify(e.message,true)}finally{like.disabled=false}});
 like.setAttribute('aria-label','Curtir ou descurtir');
 const comments=btn('☷ '+p.comments,'simple',()=>showComments(p));comments.setAttribute('aria-label','Comentários');
 actions.append(like,comments);
 if(/^[A-Za-z0-9_-]+$/.test(p.code||''))actions.append(link('Ver no Instagram ↗','https://www.instagram.com/p/'+p.code+'/'));
 const count=el('div','subtle','Curtidas: '+p.likes);
 const caption=el('div','post-caption');caption.append(el('strong','',p.user.username),document.createTextNode(p.caption||''));
 body.append(actions,count,caption,el('div','post-time',timeLabel(p.time)));card.append(body);return card;
}
function endCard(){const d=el('section','panel end');d.append(el('div','complete','✓'),el('h3','','Você chegou ao fim.'),el('p','','Fim da amostra de até duas páginas recentes. Atualize quando quiser, sem rolagem infinita.'));return d}
function renderFeed(){
 header('Seu feed',btn('↻ Atualizar','secondary',loadFeed));
 const st=el('section','panel');st.append(el('h3','','Stories'));
 const strip=el('div','stories');for(const u of storyUsers.filter(matches)){const b=btn('','story',()=>showStory(u));b.append(avatar(u),el('span','',u.username));strip.append(b)}
 if(!strip.children.length)strip.append(el('span','muted','Nenhum story disponível nesta consulta.'));
 st.append(strip);main.append(st);
 const sub=el('p','subtle','Publicações recentes • apenas perfis seguidos');main.append(sub);
 const visible=posts.filter(p=>matches(p.user));for(const p of visible) main.append(postCard(p));
 if(!visible.length)main.append(el('div','panel empty','Nenhuma publicação passou pelos filtros nesta consulta.'));
 main.append(endCard());
}
async function loadFeed(){const rid=++routeId;header('Seu feed');const loading=el('section','panel loading','Buscando publicações recentes…');main.append(loading);
 try{const res=await api('feed',prefs);if(rid!==routeId)return;posts=res.posts||[];storyUsers=[];renderFeed();try{const st=await api('stories',prefs);if(rid!==routeId)return;storyUsers=st.accounts||[];renderFeed()}catch(e){if(rid===routeId)notify('Stories: '+e.message,true)}}catch(e){if(rid===routeId){loading.remove();errorBox(main,e);main.append(btn('Tentar novamente','secondary',loadFeed))}}}
async function showStory(u){if(!matches(u))return;openModal('@'+u.username);mb.append(el('div','loading','Carregando story…'));try{const r=await api('story/'+encodeURIComponent(u.id));if(!modal.open)return;mb.replaceChildren(mediaBox(r.media||[],true),link('Abrir no Instagram ↗',urlUser(u.username)))}catch(e){mb.replaceChildren();errorBox(mb,e)}}
async function showComments(p){openModal('Comentários');mb.append(el('div','loading','Carregando…'));try{const r=await api('comments/'+encodeURIComponent(p.pk||p.id));if(!modal.open)return;mb.replaceChildren();for(const c of r.comments||[]){const row=el('div','row'),v=el('div');v.append(person(c.user),el('p','post-caption',c.text));row.append(v);mb.append(row)}if(!r.comments?.length)mb.append(el('p','muted','Nenhum comentário retornado.'));if(writes){mb.append(compose('Escrever comentário',async t=>{await api('comments/'+encodeURIComponent(p.pk||p.id),{text:t});notify('Comentário enviado.');modal.close()}))}else mb.append(el('p','muted','Escrita desativada no backend.'))}catch(e){mb.replaceChildren();errorBox(mb,e)}}
function compose(placeholder,send){const form=el('form','compose');const inp=el('input');inp.placeholder=placeholder;inp.setAttribute('aria-label',placeholder);inp.maxLength=1000;inp.required=true;const b=el('button','primary','Enviar');form.append(inp,b);form.onsubmit=async e=>{e.preventDefault();if(!inp.value.trim()||!confirm('Enviar este texto pelo Instagram?'))return;b.disabled=true;try{await send(inp.value.trim());inp.value=''}catch(err){notify(err.message,true)}finally{b.disabled=false}};return form}
function settings(){
 header('Conexão');const p=el('section','panel');p.append(el('h2','','Conectar servidor'),el('p','muted','Informe a URL do seu backend e a chave APP_TOKEN configurada no Render. A chave fica apenas na memória desta aba.'));
 const f=el('form'), a=el('input'), k=el('input');a.value=endpoint;a.placeholder='https://seu-backend.onrender.com';a.type='url';a.required=true;a.id='server-url';k.type='password';k.placeholder='Chave privada do servidor';k.required=true;k.autocomplete='off';k.id='api-key';
 for(const [label,input] of [['URL do servidor',a],['Chave de acesso',k]]){const box=el('div','field'),l=el('label','',label);l.htmlFor=input.id;box.append(l,input);f.append(box)}
 const submit=el('button','primary','Conectar');f.append(submit);f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{endpoint=allowedEndpoint(a.value.trim());token=k.value.trim();const r=await api('status');account=r.account;writes=r.writes;save('claro.endpoint',endpoint);k.value='';setConnection();notify('Conectado ao Instagram.');navigate('feed')}catch(err){token='';account=null;setConnection();notify(err.message,true)}finally{submit.disabled=false}};
 p.append(f);if(account)p.append(btn('Desconectar','secondary',()=>{token='';account=null;posts=[];storyUsers=[];setConnection();settings()}));main.append(p);
 const info=el('section','panel');info.append(el('h3','','Privacidade'),el('p','muted','A sessão do Instagram deve ser configurada apenas no servidor. Não cole sua senha nem a sessão neste site. O acesso demora na primeira abertura do Render gratuito.'),link('Abrir Instagram ↗','https://www.instagram.com/'));main.append(info)
}
function showFilters(){
 header('Filtros');const p=el('section','panel');p.append(el('h2','','Contas e conteúdo'));
 const r=el('label','switch row'),check=el('input');check.type='checkbox';check.checked=prefs.hideVerified;check.onchange=()=>{prefs.hideVerified=check.checked;save('claro.prefs',prefs);notify('Filtro salvo.')};r.append(el('span','','Ocultar contas verificadas'),check);p.append(r,el('div','row','Reels e recomendações identificadas: filtrados'),el('p','muted','As contas ficam ocultas apenas no Claro. As preferências são locais, neste navegador.'));
 const field=el('form','compose'),input=el('input');input.placeholder='@nome_do_perfil';input.setAttribute('aria-label','Nome do perfil a ocultar');const add=el('button','primary','Ocultar');field.append(input,add);field.onsubmit=e=>{e.preventDefault();const n=input.value.trim().toLowerCase().replace(/^@/,'');if(prefs.muted.includes(n)){notify('Conta já oculta.');return}if(!toggleMute(n)){notify('Usuário inválido.',true);return}showFilters()};p.append(el('h3','','Perfis ocultos'),field);
 const tags=el('div','tags');for(const n of prefs.muted)tags.append(btn('@'+n+' ×','tag',()=>{toggleMute(n);showFilters()}));p.append(tags);main.append(p);
 const list=el('section','panel');list.append(el('h3','','Pessoas que você segue'),btn('Carregar lista','secondary',async()=>{try{const r=await api('following');list.replaceChildren(el('h3','','Pessoas que você segue'));const search=el('input');search.placeholder='Filtrar perfis';search.setAttribute('aria-label','Filtrar perfis seguidos');const field=el('div','field');field.append(search);list.append(field);const dest=el('div');list.append(dest);const render=()=>{dest.replaceChildren();const filtered=r.accounts.filter(u=>u.username.toLowerCase().includes(search.value.toLowerCase()));for(const u of filtered.slice(0,200)){const row=el('div','row');row.append(person(u),btn(mutedLabel(u.username),'secondary',()=>{toggleMute(u.username);render()}));dest.append(row)}if(filtered.length>200)dest.append(el('p','muted','Refine a pesquisa para ver os demais perfis.'))};search.oninput=render;render()}catch(e){notify(e.message,true)}}));main.append(list)
}
function searchPage(){header('Perfis');const box=el('section','panel');box.append(el('p','muted','Pesquise pelo nome de usuário exato.'));const f=el('form','compose'),inp=el('input');inp.placeholder='@usuario';inp.required=true;inp.setAttribute('aria-label','Usuário');const b=el('button','primary','Pesquisar');f.append(inp,b);f.onsubmit=e=>{e.preventDefault();const n=inp.value.trim().replace(/^@/,'');if(!/^[A-Za-z0-9_.]{1,30}$/.test(n)){notify('Usuário inválido.',true);return}showProfile(n)};box.append(f);main.append(box)}
async function showProfile(username){current='search';activate('search');const rid=++routeId;header('@'+username,btn('← Pesquisar','secondary',()=>navigate('search')));const loading=el('div','panel loading','Carregando perfil…');main.append(loading);try{const r=await api('profile/'+encodeURIComponent(username));if(rid!==routeId)return;loading.remove();const p=el('section','panel profile-top');p.append(person(r.account),el('p','post-caption',r.bio||''));const row=el('div','row');row.append(btn(mutedLabel(username)+' no Claro','secondary',e=>{toggleMute(username);e.currentTarget.textContent=mutedLabel(username)+' no Claro'}),link('Abrir Instagram ↗',urlUser(username)));p.append(row);main.append(p);for(const post of r.posts||[])main.append(postCard(post,false));if(!r.posts?.length)main.append(el('div','panel empty','Nenhuma publicação disponível após remover Reels.'))}catch(e){if(rid===routeId){loading.remove();errorBox(main,e)}}}
async function directPage(){const rid=++routeId;header('Direct',btn('↻','secondary',directPage));const p=el('section','panel');p.append(el('div','loading','Carregando conversas…'));main.append(p);try{const r=await api('direct');if(rid!==routeId)return;p.replaceChildren();for(const t of r.threads||[])p.append(btn(t.title||'Conversa','direct-item',()=>thread(t)));if(!r.threads?.length)p.append(el('p','muted','Nenhuma conversa retornada.'));p.append(link('Direct no Instagram ↗','https://www.instagram.com/direct/inbox/'))}catch(e){if(rid===routeId){p.replaceChildren();errorBox(p,e)}}}
async function thread(t){const rid=++routeId;header(t.title||'Conversa',btn('← Direct','secondary',directPage));const p=el('section','panel');p.append(el('div','loading','Carregando mensagens…'));main.append(p);try{const r=await api('direct/'+encodeURIComponent(t.id));if(rid!==routeId)return;p.replaceChildren();for(const m of r.messages||[])p.append(el('div','message'+(m.mine?' mine':''),m.text));if(writes)p.append(compose('Mensagem de texto',async v=>{await api('direct/'+encodeURIComponent(t.id),{text:v});notify('Mensagem enviada.');thread(t)}));else p.append(el('p','muted','Envio desativado no backend.'));p.append(link('Abrir Direct no Instagram ↗','https://www.instagram.com/direct/inbox/'))}catch(e){if(rid===routeId){p.replaceChildren();errorBox(p,e)}}}
function activate(page){document.querySelectorAll('#nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false')})}
function navigate(page){current=page;routeId++;activate(page);window.scrollTo(0,0);if(!account&&['feed','search','direct'].includes(page)){header(page==='feed'?'Seu feed':page==='search'?'Perfis':'Direct');const p=el('section','panel intro');p.append(el('div','intro-icon','c.'),el('h2','','Um feed mais tranquilo.'),el('p','','Conecte seu servidor privado para acessar dados reais.'),btn('Configurar conexão','primary',()=>navigate('settings')));main.append(p);return}if(page==='feed')loadFeed();if(page==='search')searchPage();if(page==='direct')directPage();if(page==='filters')showFilters();if(page==='settings')settings()}
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
$('#initial-connect').onclick=()=>navigate('settings');
const theme=read('claro.theme','light');document.documentElement.classList.toggle('dark',theme==='dark');$('#theme').onclick=()=>{const d=document.documentElement.classList.toggle('dark');save('claro.theme',d?'dark':'light')};
