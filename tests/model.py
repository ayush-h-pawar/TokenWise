import json,urllib.request
cases=[('France','paris'),('Germany','berlin'),('Italy','rome'),('Japan','tokyo'),('India','new delhi'),('Spain','madrid')]
for country,answer in cases:
 for prefix in ['Could you please tell me the','']:
  prompt=(prefix+' capital of '+country+'? Reply with the city only.').strip()
  data=dict(model='smol',messages=[dict(role='user',content=prompt)],temperature=0,max_tokens=20)
  r=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:1234/v1/chat/completions',json.dumps(data).encode(),{'Content-Type':'application/json'})))
  output=r['choices'][0]['message']['content'].strip()
  print(country,bool(prefix),r['usage']['total_tokens'],answer==output.lower().rstrip('.'),repr(output),flush=True)
