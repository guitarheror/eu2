import os,sys,time,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
os.environ.update(APP_TOKEN='x'*48,ALLOWED_ORIGIN='https://example.github.io',IG_SETTINGS_JSON='{}')
import app as api
from filters import timeline,story_accounts
CDN='https://scontent.example.cdninstagram.com/p.jpg'
def usr(i,name,verified=False): return {'pk':str(i),'username':name,'is_verified':verified}
def raw(i=1, owner=None,**kwargs):
    return {'pk':str(i),'id':str(i)+'_1','code':'abc','user':owner or usr(1,'ana'),'media_type':1,'product_type':'feed','taken_at':10,'image_versions2':{'candidates':[{'url':CDN}]},**kwargs}
def payload(*media): return {'feed_items':[{'media_or_ad':m} for m in media]}
follow={'1':{'id':'1','username':'ana','verified':False},'2':{'id':'2','username':'bia','verified':True}}
class Sample:
    user_id='99'
    def account_info(self):return usr(99,'me')
    def user_following(self,*a,**k):return {'1':usr(1,'ana'),'2':usr(2,'bia',True)}
    def get_timeline_feed(self,*a,**kw):return payload(raw(),raw(2,usr(2,'bia',True)),raw(3,usr(3,'intruso')),raw(4,is_ad=True),raw(5,is_suggested_post=True))
    def get_reels_tray_feed(self):return {'tray':[{'user':usr(1,'ana')},{'user':usr(2,'bia',True)},{'user':usr(3,'intruso')},{'user':usr(1,'ana'),'is_ad':True}]}
class Filters(unittest.TestCase):
    def test_filter(self):
        p=payload(raw(),raw(2,usr(2,'bia',True)),raw(3,usr(3,'intruso')),raw(4,is_ad=True),raw(5,is_suggested_post=True))
        self.assertEqual([a['pk'] for a in timeline(p,follow,set(),True)],['1'])
        self.assertEqual([a['pk'] for a in timeline(p,follow,{'ana'},False)],['2'])
    def test_story(self):
        self.assertEqual([u['id'] for u in story_accounts(Sample().get_reels_tray_feed(),follow,{'ana'},True)],[])
    def test_video(self):
        v=raw();v.update(media_type=2,product_type='clips',video_versions=[{'url':CDN}])
        self.assertEqual(timeline(payload(v),follow,set(),False),[])
        v['product_type']='feed';self.assertEqual(len(timeline(payload(v),follow,set(),False)),1)
    def test_shape(self):
        with self.assertRaises(ValueError): timeline({},follow,set(),False)
class Routes(unittest.TestCase):
    def setUp(self):
        api.client=Sample();api.following_cache=None;api.feed_cache.clear();api.last_request=0;api.paused_until=0
        self.c=api.app.test_client();self.h={'Authorization':'Bearer '+'x'*48,'Origin':'https://example.github.io'}
    def test_auth(self):
        self.assertEqual(self.c.get('/api/status').status_code,401)
        self.assertEqual(self.c.get('/api/status',headers={**self.h,'Origin':'https://other.example'}).status_code,403)
        r=self.c.get('/api/status',headers=self.h);self.assertEqual(r.status_code,200);self.assertEqual(r.json['account']['username'],'me');self.assertEqual(r.headers['Access-Control-Allow-Origin'],self.h['Origin'])
    def test_feed(self):
        r=self.c.post('/api/feed',headers=self.h,json={'hideVerified':True,'muted':[]})
        self.assertEqual(r.status_code,200);self.assertEqual(len(r.json['posts']),1);self.assertEqual(r.json['posts'][0]['user']['username'],'ana')
    def test_stories(self):
        r=self.c.post('/api/stories',headers=self.h,json={'hideVerified':True})
        self.assertEqual(r.status_code,200);self.assertEqual([a['username'] for a in r.json['accounts']],['ana'])
    def test_write_disabled(self):
        self.assertEqual(self.c.post('/api/like/1_1',headers=self.h,json={'liked':True}).status_code,403)
    def test_preflight(self):
        r=self.c.options('/api/feed',headers={'Origin':self.h['Origin']})
        self.assertEqual(r.status_code,204)
if __name__=='__main__':unittest.main()
