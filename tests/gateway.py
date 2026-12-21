"""Run from the project root with ports 8787, 11434 and 1234 free."""
import http.client as http
import json, os, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

class Fixture(BaseHTTPRequestHandler):
    calls=0
    def do_POST(self):
        assert self.path=='/v1/chat/completions'
        obj=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert 'Authorization' not in self.headers
        Fixture.calls+=1
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(dict(choices=[dict(message=dict(content=obj['messages'][0]['content']))],usage=dict(total_tokens=19))).encode())
    def log_message(self,*args):pass

def start():
    global proc
    spring=os.getenv("TW_TEST_BOOT")
    proc=subprocess.Popen(['java','-jar','target/gateway-3.0.0.jar'] if spring else ['java','TokenWise.java'],env=dict(os.environ,TW_HOME=home),stdout=subprocess.PIPE,text=True)
    for line in proc.stdout:
        if ('Started GatewayApplication' in line if spring else line.strip()=='http://127.0.0.1:8787'): break
    else: raise RuntimeError("Gateway failed to start")
def stop():
    proc.terminate()
    proc.wait(timeout=10)

def call(route,body=None,cookie='',key='',status=200,extra=None):
    c=http.HTTPConnection('127.0.0.1',8787,timeout=10)
    h={'Origin':'http://127.0.0.1:8787','X-TokenWise':'local','Cookie':cookie} if not key else {'Authorization':'Bearer '+key}
    c.request('POST','/'+route,json.dumps(body or {}),h|(extra or {}))
    r=c.getresponse()
    data=json.loads(r.read())
    assert r.status==status,(route,r.status,status)
    return data,r.headers
def sign(user,route='register'):
    return call(route,dict(user=user,password='a test password 123'))[1]['Set-Cookie'].split(';')[0]
def chat(text,key,provider='builtin',status=200,reuse='exact'):
    return call('v1/chat/completions',dict(messages=[dict(role='user',content=text)],model='ticket-v1' if provider=='builtin' else 'fixture'),key=key,status=status,extra={'X-TW-Cache':reuse,'X-TW-Provider':provider})
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as home,HTTPServer(('127.0.0.1',11434),Fixture) as ollama,HTTPServer(('127.0.0.1',1234),Fixture) as studio:
        start()
        try:
            alice=sign('alice')
            call('login',dict(user='alice',password='wrong password'),status=401)
            call('account',status=401)
            key=call('key',cookie=alice)[0]
            cases={'I was charged twice':'billing','My password reset fails':'access','The app freezes':'technical','hello':'unsure'}
            for text,label in cases.items():
                data,h=chat(text,key)
                assert h['X-TW-Cache']=='miss' and data['choices'][0]['message']['content']==label
                again,h=chat(text,key)
                assert data==again and h['X-TW-Cache']=='hit'
            print('Built-in classifier: 8 requests, 4 first runs, 4 exact hits, all four labels as expected')
            for flag,state in zip(['off','off','refresh','exact'],['bypass','bypass','miss','hit']):
                assert chat('hello',key,reuse=flag)[1]['X-TW-Cache']==state
            bob=sign('bob')
            other=call('key',cookie=bob)[0]
            assert chat('hello',other)[1]['X-TW-Cache']=='miss'
            assert len(call('account',cookie=bob)[0]['history'])==1
            call('flush',cookie=alice)
            assert chat('hello',key)[1]['X-TW-Cache']=='miss'
            for srv,name in [(ollama,'ollama'),(studio,'studio')]:
                threading.Thread(target=srv.serve_forever,daemon=True).start()
                for state,tokens in [('miss','19'),('hit','0'),('bypass','19')]:
                    d,h=chat('café "test"\n',key,name,reuse='off' if state=='bypass' else 'exact')
                    assert h['X-TW-Cache']==state and h['X-TW-Tokens']==tokens
                srv.shutdown()
                srv.server_close()
                chat('missing server',key,name,status=502)
            assert Fixture.calls==4
            print('Both fixture endpoints passed. Counts are synthetic.')
            def route(txt,mode='off',agent=None,status=200):
                headers={'X-TW-Provider':'auto','X-TW-Cache':mode,'X-TW-Compress':'on'}
                if agent:headers['X-TW-Agent']=agent
                return call('v1/chat/completions',{'model':'local','messages':[dict(role='user',content=txt)]},key=key,extra=headers,status=status)
            assert route('/sum 10,20')[0]['choices'][0]['message']['content']=='Total INR 30 • 2 items'
            route('/sum 10,invalid',status=400)
            assert route('/ticket refund','intent')[1]['X-TW-Cache']=='miss'
            assert route('/ticket reimbursement','intent')[1]['X-TW-Cache']=='hit'
            assert route('/ticket Please compute')[1]['X-TW-Characters-Removed']=='7'
            for i in range(5):route('/ticket password',agent='a',status=429 if i==4 else 200)
            print('Routing, intent reuse, Java sums, compression and loop protection passed')
            previous=call('account',cookie=alice)[0]['history']
            stop()
            start()
            call('account',cookie=alice,status=401)
            alice=sign('alice','login')
            assert call('account',cookie=alice)[0]['history']==previous
            assert chat('hello',key)[1]['X-TW-Cache']=='miss'
            replacement=call('key',cookie=alice)[0]
            chat('hello',key,status=401)
            chat('hello',replacement)
            call('revoke',cookie=alice)
            chat('hello',replacement,status=401)
            call('logout',cookie=alice)
            call('account',cookie=alice,status=401)
            for path in Path(home).iterdir():
                assert all(s not in path.read_text() for s in [key,replacement,'I was charged twice','a test password 123'])
            print('Login, isolation, restart persistence, revoke, rotation, logout and metadata checks passed')
        finally:stop()
