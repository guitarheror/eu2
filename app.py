import functools, hmac, json, logging, os, re, threading, time
from flask import Flask, request, jsonify
from filters import mapping, user, post, timeline, story_accounts, assets, strid
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=32*1024
token=os.getenv('APP_TOKEN','')
origin=os.getenv('ALLOWED_ORIGIN','').rstrip('/')
writes=os.getenv('ENABLE_WRITES','false').lower()=='true'
lock=threading.Lock()
client=None
following_cache=None
feed_cache={}
last_request=0
paused_until=0

@app.after_request
def headers(resp):
    resp.headers['Cache-Control']='no-store, private'
    resp.headers['X-Content-Type-Options']='nosniff'
    resp.headers['Referrer-Policy']='no-referrer'
    resp.headers['Vary']='Origin'
    if origin.startswith('https://') or origin.startswith('http://localhost:'):
        if request.headers.get('Origin')==origin:
            resp.headers['Access-Control-Allow-Origin']=origin
            resp.headers['Access-Control-Allow-Headers']='Authorization, Content-Type'
            resp.headers['Access-Control-Allow-Methods']='GET, POST, OPTIONS'
    return resp

def fail(msg,status): return jsonify(error=msg),status
@app.route('/health')
def health(): return jsonify(status='ok',configured=bool(len(token)>=32 and origin and os.getenv('IG_SETTINGS_JSON')))

def protected(fn):
    @functools.wraps(fn)
    def wrap(*a,**kw):
        global last_request,paused_until
        if request.method=='OPTIONS': return ('',204)
        if len(token)<32 or not origin or not os.getenv('IG_SETTINGS_JSON'): return fail('Backend ainda não configurado.',503)
        if request.headers.get('Origin') not in (None,origin): return fail('Origem não autorizada.',403)
        if not hmac.compare_digest(request.headers.get('Authorization','').encode(),('Bearer '+token).encode()): return fail('Chave de acesso incorreta.',401)
        if not lock.acquire(blocking=False): return fail('Há uma solicitação em andamento. Aguarde.',429)
        try:
            now=time.monotonic()
            if now<paused_until: return fail('Integração pausada por restrição da plataforma. Não insista; confira sua conta no Instagram.',429)
            if now-last_request<0.6: return fail('Aguarde um instante.',429)
            last_request=now
            return fn(*a,**kw)
        except ValueError as e:
            if str(e) in ('Formato de feed alterado','Formato dos stories alterado'): return fail(str(e)+'. A integração requer atualização.',502)
            return fail('Parâmetro inválido ou resposta incompatível.',400)
        except Exception as e:
            # Never return/log upstream bodies, headers, tokens or personal content.
            kind=type(e).__name__
            if any(k in kind.lower() for k in ('challenge','loginrequired','feedback','pleasewait','throttl','ratelimit','forbidden','clienterror','unauthorized')):
                paused_until=time.monotonic()+600
                return fail('Instagram solicitou login, limitou ou recusou a sessão. Abra o app oficial e verifique a conta antes de tentar novamente.',503)
            return fail('A integração não respondeu corretamente ('+kind+'). Nenhuma nova tentativa automática foi feita.',502)
        finally: lock.release()
    return wrap

def ig():
    global client
    if client is None:
        from instagrapi import Client
        cfg=json.loads(os.environ['IG_SETTINGS_JSON'])
        if not isinstance(cfg,dict): raise ValueError()
        lg=logging.getLogger('instagrapi.private')
        lg.disabled=True
        c=Client(cfg,logger=lg,request_timeout=15,session_retry_total=0,public_request_retries_count=0)
        client=c
    return client

def own():
    c=ig()
    return strid(c.user_id or mapping(c.account_info()).get('pk'))

def following():
    global following_cache
    now=time.monotonic()
    if following_cache and now-following_cache[0]<900: return following_cache[1]
    rows=ig().user_following(own(),use_cache=False,amount=0)
    data={str(k):user(v) for k,v in rows.items()}
    following_cache=(now,data)
    return data

def body(): return request.get_json(silent=True) or {}
def preferences():
    b=body()
    muted={str(x).lower().strip().lstrip('@') for x in b.get('muted',[])[:1000]} if isinstance(b.get('muted'),list) else set()
    return muted,b.get('hideVerified') is True
def id_arg(x):
    if not re.fullmatch(r'[0-9]{1,40}(?:_[0-9]{1,40})?',x): raise ValueError()
    return x
def text_arg():
    t=body().get('text')
    if not isinstance(t,str) or not 0<len(t.strip())<=1000: raise ValueError()
    return t.strip()
def writable():
    return writes
@app.route('/api/status',methods=['GET','OPTIONS'])
@protected
def status():
    a=user(ig().account_info())
    return jsonify(account=a,writes=writes)
@app.route('/api/feed',methods=['POST','OPTIONS'])
@protected
def feed():
    muted,hide=preferences()
    key=(tuple(sorted(muted)),hide)
    cached=feed_cache.get(key)
    if cached and time.monotonic()-cached[0]<90: return jsonify(cached[1])
    f=following()
    payload=ig().get_timeline_feed('cold_start_fetch')
    rows=timeline(payload,f,muted,hide)
    cursor=payload.get('next_max_id')
    if cursor and payload.get('more_available',True):
        time.sleep(1)
        extra=ig().get_timeline_feed(max_id=str(cursor))
        rows.extend(timeline(extra,f,muted,hide))
    # Deliberately bounded: no endless scroll or background fetching.
    rows=list({p['id']:p for p in rows}.values())
    rows.sort(key=lambda p:float(p['time'] or 0),reverse=True)
    answer={'posts':rows,'followingCount':len(f),'limit':'Até duas páginas de publicações recentes retornadas pelo Instagram; não é o histórico completo.'}
    feed_cache.clear()
    feed_cache[key]=(time.monotonic(),answer)
    return jsonify(answer)
@app.route('/api/stories',methods=['POST','OPTIONS'])
@protected
def stories():
    muted,hide=preferences()
    return jsonify(accounts=story_accounts(ig().get_reels_tray_feed(),following(),muted,hide))
@app.route('/api/story/<uid>',methods=['GET','OPTIONS'])
@protected
def story(uid):
    uid=id_arg(uid)
    if uid not in following(): return fail('Perfil não seguido.',403)
    result=[]
    for st in ig().user_stories(uid):
        d=mapping(st)
        result.extend(assets(d))
    return jsonify(media=result)
@app.route('/api/following',methods=['GET','OPTIONS'])
@protected
def list_following(): return jsonify(accounts=list(following().values()))
@app.route('/api/profile/<name>',methods=['GET','OPTIONS'])
@protected
def profile(name):
    if not re.fullmatch(r'[A-Za-z0-9_.]{1,30}',name): raise ValueError()
    a=ig().user_info_by_username(name)
    d=mapping(a); normalized=user(a)
    medias=ig().user_medias(normalized['id'],amount=18)
    posts=[p for x in medias if (p:=post(x,a))]
    return jsonify(account=normalized,bio=d.get('biography',''),posts=posts)
@app.route('/api/comments/<mid>',methods=['GET','POST','OPTIONS'])
@protected
def comments(mid):
    mid=id_arg(mid)
    if request.method=='POST':
        if not writable(): return fail('Ações de escrita desativadas no servidor.',403)
        ig().media_comment(mid,text_arg())
        return jsonify(ok=True)
    result=[]
    for c in ig().media_comments(mid,amount=30):
        x=mapping(c)
        result.append({'user':user(x.get('user')),'text':x.get('text','')})
    return jsonify(comments=result)
@app.route('/api/like/<mid>',methods=['POST','OPTIONS'])
@protected
def like(mid):
    if not writable(): return fail('Ações de escrita desativadas no servidor.',403)
    mid=id_arg(mid)
    liked=body().get('liked')
    if type(liked) is not bool: raise ValueError()
    ok=ig().media_like(mid) if liked else ig().media_unlike(mid)
    if not ok: return fail('A ação não foi confirmada pelo Instagram.',502)
    feed_cache.clear()
    return jsonify(ok=True)
@app.route('/api/direct',methods=['GET','OPTIONS'])
@protected
def direct():
    result=[]
    for t in ig().direct_threads(amount=20,thread_message_limit=1):
        x=mapping(t); us=[user(a) for a in x.get('users',[])]
        result.append({'id':strid(x.get('id') or x.get('thread_id')),'title':x.get('thread_title') or ', '.join(a['username'] for a in us),'users':us})
    return jsonify(threads=result)
@app.route('/api/direct/<tid>',methods=['GET','POST','OPTIONS'])
@protected
def messages(tid):
    tid=id_arg(tid)
    if request.method=='POST':
        if not writable(): return fail('Ações de escrita desativadas no servidor.',403)
        ig().direct_send(text_arg(),thread_ids=[int(tid)])
        return jsonify(ok=True)
    t=mapping(ig().direct_thread(int(tid),amount=30))
    msgs=[]
    me=own()
    for m in t.get('messages',[]):
        msg=mapping(m); text=msg.get('text')
        msgs.append({'mine':strid(msg.get('user_id'))==me,'text':text or '[Conteúdo não textual: abra no Instagram]','time':msg.get('timestamp','')})
    return jsonify(messages=list(reversed(msgs)))
