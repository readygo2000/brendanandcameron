"""Private pilot. Only the configured stops and explicitly configured lighting actions."""
import json, re, threading, time, math
from datetime import datetime,timezone
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit,parse_qs,urlencode
from urllib.request import Request,HTTPRedirectHandler,build_opener
from zoneinfo import ZoneInfo

CONTROL_ORIGIN = 'http://localhost:8787'
LOCAL_ONLY = False

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def read(url,headers=None):
    with build_opener(NoRedirect).open(Request(url,headers=headers or {}),timeout=7) as r:
        if r.status!=200: raise ValueError()
        return r.read(1000000)

def admin(token):
    if not re.fullmatch(r'Bearer [A-Za-z0-9._-]{20,8000}',token):return False
    result=json.loads(read('http://rest:3000/profiles?select=approved',{'Authorization':token,'Accept-Profile':'cottage_review'}))
    # Only the single approved boolean projected by the admin view is valid.
    return (isinstance(result, list) and len(result) == 1
            and isinstance(result[0], dict) and set(result[0]) == {'approved'}
            and result[0]['approved'] is True)

def member_allowed(token, method, path, origin):
    if not re.fullmatch(r'Bearer [A-Za-z0-9._-]{20,8000}', token):
        return False
    headers = {'Authorization':token, 'Accept-Profile':'cottage_review'}
    if method == 'GET' and urlsplit(path).path == '/functions/v1/cta-arrivals':
        rows = json.loads(read('http://rest:3000/app_profiles?select=access_tier', headers))
        return rows in ([{'access_tier':'guest'}], [{'access_tier':'household'}])
    if method != 'POST' or origin != CONTROL_ORIGIN:
        return False
    match = re.fullmatch(r'/pilot/lights/([0-9a-f-]{36})/(on|off|25|50|75|100)', path)
    if not match or match[1] not in ALLOWED_LIGHTS:
        return False
    target = match[1]
    rows = json.loads(read('http://rest:3000/member_switches?select=id&id=eq.' + target, headers))
    return rows == [{'id':target}]


DIRECTIONS={}  # household stops
ALLOWED_LIGHTS=set()  # household lights
STOPS=set(DIRECTIONS)
def stamp(s):
    return datetime.fromisoformat(s).replace(tzinfo=ZoneInfo('America/Chicago')).timestamp()
class FeedError(ValueError):
    """Only fixed diagnostic labels, never provider text or request URLs."""


def predictions(key,creds):
    kind,stop,route=key
    bus=kind=='bus'
    params=dict(key=creds[kind],stpid=stop,rt=route)
    if bus:
        url='https://www.ctabustracker.com/bustime/api/v3/getpredictions?'+urlencode(dict(params,format='json',top=5))
    else:
        url='https://lapi.transitchicago.com/api/1.0/ttarrivals.aspx?'+urlencode(dict(params,outputType='JSON',max=6))
    now=time.time()
    raw=json.loads(read(url))
    data=raw['bustime-response' if bus else 'ctatt']
    if bus:
        for e in data.get('error') or []:
            message = e['msg'].lower().strip().rstrip('.')
            if (message != 'no arrival times' and 'no service scheduled' not in message
                    and 'no predictions' not in message):
                raise FeedError('bus provider error')
    elif str(data['errCd'])!='0':raise FeedError('rail provider error')
    out=[]
    discarded = None
    for r in data.get('prd' if bus else 'eta') or []:
        if bus:
            if r.get('typ','A')!='A' or r['rtdir'].lower()!=DIRECTIONS[key]:continue
            at=r['prdtm']; updated=r['tmstmp']
            dest=r['des']; delayed=str(r.get('dly')).lower()=='true'; due=r.get('prdctdn')=='DUE'
        else:
            if str(r.get('isSch'))!='0' or str(r.get('isFlt'))=='1':continue
            at=r['arrT']; updated=r['prdt']; dest=r['destNm']; delayed=str(r.get('isDly'))=='1'; due=str(r.get('isApp'))=='1'
        try:
            age = now - stamp(updated)
            seconds = stamp(at) - now
        except (ValueError, TypeError, OverflowError):
            discarded = 'invalid prediction timestamp'
            continue
        if not -90 <= age <= 180:
            discarded = 'prediction update outside freshness window'
            continue
        if seconds < -60:continue
        out.append(dict(arrivalTime=at,minutesAway=0 if due else max(0,math.floor(seconds/60+.5)),destination=dest,route=route,
          routeDirection=r.get('rtdir',r.get('stpDe')),isDelayed=delayed,isApproaching=due,vehicleId=r.get('vid',r.get('rn'))))
    if discarded and not out:
        raise FeedError(discarded)
    return dict(arrivals=out[:3],timestamp=datetime.now(timezone.utc).isoformat())

cache={}
locks={k:threading.Lock() for k in STOPS}
lamp=threading.Lock()
last={}
def command(action,creds):
    global last
    url=creds[action]
    if not re.fullmatch(r'https://maker\.ifttt\.com/trigger/[a-zA-Z0-9_%.-]+/with/key/[a-zA-Z0-9_-]+',url):raise ValueError()
    with lamp:
        if time.monotonic()-last.get(url,-100)<2:return 429
        last[url]=time.monotonic()
        read(url)
        return 200

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,status,obj):
        body=json.dumps(obj).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def serve(self):
        if self.path=='/health' and self.command=='GET':return self.send(200,{})
        token = self.headers.get('Authorization','')
        owner = admin(token)
        if not owner and not member_allowed(token, self.command, self.path, self.headers.get('Origin')):
            return self.send(403,{})
        creds=json.loads(Path('/run/pilot.json').read_text())
        url=urlsplit(self.path)
        if self.command=='GET' and url.path=='/functions/v1/cta-arrivals':
            args=parse_qs(url.query)
            key=tuple(args.get(k,[''])[0] for k in ('type','stopId','routeId'))
            if key not in STOPS:return self.send(400,{'error':'Unknown stop'})
            if not creds.get(key[0]):return self.send(503,{'error':'CTA key required'})
            with locks[key]:
                if key not in cache or time.monotonic()-cache[key][0]>=25:
                    cache[key]=(time.monotonic(),predictions(key,creds))
                return self.send(200,cache[key][1])
        if self.command=='POST' and self.headers.get('Origin')==CONTROL_ORIGIN:
            match=re.fullmatch(r'/pilot/lights/([0-9a-f-]{36})/(on|off|25|50|75|100)', self.path)
            if match:
                device,action=match.groups()
                if device not in ALLOWED_LIGHTS:return self.send(403,{})
                if owner and not LOCAL_ONLY and device in creds.get('local_lamps', {}):
                    if action not in ('on', 'off'):return self.send(403,{})
                    from local_lamp import control
                    confirmed=control(creds['local_lamps'][device],action)
                    return self.send(200 if confirmed else 502,{'accepted':confirmed,'confirmed':confirmed})
                config=Path('/run/switches.json')
                if config.is_file():
                    local=json.loads(config.read_text())
                    if device in local['devices']:
                        from local_switch import control
                        confirmed=control(local['devices'][device],local['auth'],action)
                        return self.send(200 if confirmed else 502,{'accepted':confirmed,'confirmed':confirmed})
                if LOCAL_ONLY or not owner:return self.send(403,{})
                group=creds.get('lights',{}).get(device,{})
            elif self.path in ('/pilot/head-lamp/on','/pilot/head-lamp/off'):
                if LOCAL_ONLY or not ALLOWED_LIGHTS:return self.send(403,{})
                group=creds
                action=self.path.split('/')[-1]
            else:return self.send(403,{})
            if action not in group:return self.send(403,{})
            status=command(action,group)
            return self.send(status,{'accepted':status==200})
        return self.send(403,{})
    def do_GET(self):
        try:self.serve()
        except Exception:self.send(502,{'error':'Service unavailable'})
    do_POST=do_GET
if __name__=='__main__':ThreadingHTTPServer(('0.0.0.0',8090),Handler).serve_forever()
