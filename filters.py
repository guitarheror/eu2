"""Conservative feed selection: never trust an unknown author, source or video."""
import re
from urllib.parse import urlparse

def mapping(obj):
    if isinstance(obj, dict): return obj
    if hasattr(obj, 'model_dump'): return obj.model_dump(mode='json')
    return {}

def strid(value):
    return str(value or '')

def secure_url(value):
    value = str(value or '')
    try:
        p = urlparse(value)
        if p.scheme == 'https' and p.hostname and (p.hostname.endswith('.cdninstagram.com') or p.hostname.endswith('.fbcdn.net') or p.hostname in ('cdninstagram.com','fbcdn.net')) and not p.username and not p.password:
            return value
    except ValueError: pass
    return ''

def user(obj):
    x = mapping(obj)
    return {'id': strid(x.get('pk') or x.get('id')), 'username': str(x.get('username') or ''), 'name': str(x.get('full_name') or ''), 'avatar': secure_url(x.get('profile_pic_url')), 'verified': x.get('is_verified') is True}

def flagged(x):
    for k,v in x.items():
        s = k.lower()
        if (s in {'ad_id','ad_action','ad_metadata','ad_tracking_token','sponsor_tags','sponsored','is_paid_partnership','is_sponsored','is_ad','is_recommended','is_suggested','suggested_post','injected','injected_media','recommendation_reason','recommendation_type','suggested_reason','is_from_suggested_post','is_suggested_post','is_recommendation','is_recommended_post','is_commercial','organic_tracking_token_ad'} or s.startswith(('suggested_','recommendation_','sponsored_'))) and v:
            return True
        if s in {'source','feed_type','reason','insertion_type','media_type','product_type','type','feed_item_type','inventory_source'} and isinstance(v,str) and re.search(r'(^|[_ -])(ad|ads|sponsored|suggested|recommendation|recommended|clips|reels)([_ -]|$)',v.lower()):
            return True
    return False

def assets(x):
    x=mapping(x)
    result=[]
    parts=x.get('carousel_media') or x.get('resources') or [x]
    for part in parts:
        p=mapping(part)
        t=p.get('media_type')
        if t == 2:
            variants=p.get('video_versions') or []
            u=secure_url(p.get('video_url') or (mapping(variants[0]).get('url') if variants else ''))
            if u: result.append({'kind':'video','url':u})
        else:
            candidates=mapping(p.get('image_versions2')).get('candidates') or []
            u=secure_url(p.get('thumbnail_url') or (mapping(candidates[0]).get('url') if candidates else ''))
            if u: result.append({'kind':'image','url':u})
    return result

def is_post(x):
    typ=x.get('media_type')
    prod=x.get('product_type')
    return not flagged(x) and (typ in (1,8) and prod in ('','feed',None,'carousel_container') or typ == 2 and prod=='feed')

def post(x, author=None):
    x=mapping(x)
    if not is_post(x): return None
    media=assets(x)
    if not media: return None
    owner=user(x.get('user') or author)
    caption=x.get('caption')
    return {'id':strid(x.get('id') or x.get('pk')), 'pk':strid(x.get('pk')), 'code':str(x.get('code') or ''), 'user':owner, 'caption':str(x.get('caption_text') or mapping(caption).get('text') or ''), 'time':x.get('taken_at') or 0, 'assets':media,'liked':x.get('has_liked') is True,'likes':x.get('like_count') or 0,'comments':x.get('comment_count') or 0}

def timeline(payload, following, muted, hide_verified):
    if not isinstance(payload.get('feed_items'),list):
        raise ValueError('Formato de feed alterado')
    out=[]
    for item in payload['feed_items']:
        if not isinstance(item,dict) or flagged(item): continue
        # A plain organic media row only; no discovery modules.
        raw=item.get('media_or_ad')
        if not isinstance(raw,dict): continue
        p=post(raw)
        if not p or not p['id'] or p['user']['id'] not in following: continue
        a=p['user']; actual=following[a['id']]
        if a['username'].lower() in muted or (hide_verified and (a['verified'] or actual['verified'])): continue
        p['user']['verified']=a['verified'] or actual['verified']
        out.append(p)
    return out

def story_accounts(payload, following, muted, hide_verified):
    if not isinstance(payload.get('tray'),list): raise ValueError('Formato dos stories alterado')
    out=[]
    for row in payload['tray']:
        if not isinstance(row,dict) or flagged(row): continue
        a=user(row.get('user'))
        if a['id'] not in following: continue
        actual=following[a['id']]
        a['verified']=a['verified'] or actual['verified']
        if a['username'].lower() in muted or hide_verified and a['verified']: continue
        out.append(a)
    return out
