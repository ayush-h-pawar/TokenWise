# Run with the Spring gateway on loopback in a disposable TW_HOME.
from gateway import call,sign,chat
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter
import secrets
cookie=sign('load'+secrets.token_hex(5))
key=call('key',cookie=cookie)[0]
def one(i):
 start=perf_counter()
 data,_=chat('refund '+str(i),key,reuse='off')
 assert data['choices'][0]['message']['content']=='billing'
 return (perf_counter()-start)*1000
for n in (1,8,24):
 with ThreadPoolExecutor(n) as pool:
  start=perf_counter()
  times=sorted(pool.map(one,range(240)))
  print(n,round(240/(perf_counter()-start),1),'req/s',round(times[227],1),'ms p95',flush=True)
