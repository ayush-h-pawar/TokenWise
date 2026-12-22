const training={
 billing:"billing refund charge payment charged invoice duplicate subscription card price paid receipt money fee refund charged",
 access:"access password login account locked reset credentials authentication sign verification code forgot unlock email password login",
 technical:"technical error crash bug broken app freezes timeout loading slow server fails connection network crash error"
}
const vocab=new Set(Object.values(training).join(" ").split(" "))
function classify(text){
 const terms=text.toLowerCase().split(/[^a-z]+/).filter(w=>vocab.has(w))
 let best=-Infinity,label="unsure"
 for(const [name,data] of Object.entries(training)){
 const words=data.split(" ")
 const score=terms.reduce((sum,t)=>sum+Math.log((1+words.filter(w=>w===t).length)/(words.length+vocab.size)),0)
 if(score>best){best=score;label=name}else if(score===best)label="unsure"
 }
 return label
}
const router={async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path.startsWith("/team/"))return team(request,env.DB,path.slice(6))
 if(path==='/api/health')return Response.json({service:'TokenWise'})
 if(path==='/api/run'&&request.method==='POST'){
 try{
 if(!request.body)throw Error()
 const reader=request.body.getReader()
 let body='',size=0,decoder=new TextDecoder()
 while(true){
 const {value,done}=await reader.read()
 if(done)break
 if((size+=value.length)>8192){await reader.cancel();throw Error()}
 body+=decoder.decode(value,{stream:true})
 }
 const {input}=JSON.parse(body+decoder.decode())
 if(typeof input!=='string'||input.length>1000||!input.trim())throw Error()
 if(input.startsWith('/sum ')){
 const values=input.slice(5).split(',').map(v=>v.trim())
 if(!values.every(v=>/^[0-9]{1,10}$/.test(v)))throw Error()
 return Response.json({route:'Integer sum',output:values.reduce((a,b)=>a+Number(b),0)})
 }
 return Response.json({route:'Ticket classifier',output:classify(input)})
 }catch{return Response.json({error:'Enter a short ticket or /sum followed by comma-separated nonnegative integers.'},{status:400})}
 }
 const asset=assets[path==='/'?'/index.html':path]
 if(!Array.isArray(asset))return new Response('Not found',{status:404})
 return new Response(asset[1],{headers:{'Content-Type':asset[0]+'; charset=utf-8','X-Content-Type-Options':'nosniff'}})
}}

async function digest(s){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
}
async function team(req,db,action){
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 const deny=()=>json({error:'Access denied'},403)
 const uid=req.headers.get('oai-authenticated-user-id')
 const email=req.headers.get('oai-authenticated-user-email')?.toLowerCase()
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const id=()=>crypto.randomUUID()
 const now=Date.now()
 if(req.method!=='POST')return deny()
 const sdk=['execute','chat','check'].includes(action)
 if(sdk&&!/^tw_[a-f0-9-]{72}$/.test(req.headers.get('x-tokenwise-key')||''))return deny()
 if(Number(req.headers.get('content-length'))>8192)return json({error:'Too large'},413)
 if(!sdk&&(!uid||!email))return json({error:'Sign in required'},401)
 if(!sdk&&(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('x-tw')!=='1'))return deny()
 if(!db)return json({error:'Storage offline'},503)
 let b
 try{const raw=await req.text();if(raw.length>4096)throw Error();b=JSON.parse(raw);if(!b||typeof b!=='object')throw Error()}catch{return json({error:'Invalid input'},400)}
 const me=sdk?await query('SELECT * FROM members WHERE keyhash=?',await digest(req.headers.get('x-tokenwise-key')||'')).first():await query('SELECT * FROM members WHERE uid=?',uid).first()
 if(!me){
  if(sdk)return deny()
  if(action==='state')return json({email,offers:(await query("SELECT i.id,m.name FROM invites i JOIN members m ON i.org=m.org AND m.role='owner' WHERE i.email=? AND i.expires>?",email,now).all()).results})
  if(action==='create'&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=64){
   await query("INSERT INTO members(uid,email,org,name,role) VALUES(?,?,?,?,'owner')",uid,email,id(),b.name.trim()).run()
   return json({ok:true})
  }
  if(action==='join'&&typeof b.id==='string'){
   const [r]=await db.batch([query("INSERT INTO members(uid,email,org,name,role) SELECT ?,?,i.org,m.name,'employee' FROM invites i JOIN members m ON m.org=i.org AND m.role='owner' WHERE i.id=? AND i.email=? AND i.expires>?",uid,email,b.id,email,now),query('DELETE FROM invites WHERE id=? AND email=?',b.id,email)])
   return r.meta.changes?json({ok:true}):deny()
  }
  return deny()
 }
 const owner=me.role==='owner',org=me.org
 const rows=async(sql,...a)=>(await query(sql,org,...a).all()).results
 switch(action){
 case 'check':return json({ok:true})
 case 'chat':{
  const endpoints={groq:'https://api.groq.com/openai/v1/chat/completions',gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'}
  const credential=req.headers.get('x-provider-key')
  if(!credential||credential.length>512||typeof b.provider!=='string'||!Object.hasOwn(endpoints,b.provider)||typeof b.input!=='string'||!b.input.trim()||typeof b.model!=='string'||!/^[a-zA-Z0-9._:/-]{1,120}$/.test(b.model))return json({error:'Invalid provider configuration'},400)
  const usage=await query('SELECT count(*) AS n FROM events WHERE org=? AND at>?',org,now-60000).first()
  if(usage.n>=60)return json({error:'Organization rate limit'},429)
  try{
   const r=await fetch(endpoints[b.provider],{method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},
    body:JSON.stringify({model:b.model,messages:[{role:'user',content:b.input}],max_tokens:256})})
   if(!r.ok)throw Error()
   const data=await r.json(),output=data.choices?.[0]?.message?.content
   if(typeof output!=='string'||data.choices[0].finish_reason!=='stop')throw Error()
   const tokens=Number.isSafeInteger(data.usage?.total_tokens)?data.usage.total_tokens:null
   await query('INSERT INTO events VALUES(?,?,?,?,?)',id(),org,b.provider,now,tokens).run()
   return json({output,tokens,route:b.provider})
  }catch{return json({error:'Provider or recording failure. Check usage before retrying.'},502)}
 }
 
 case 'state':return json({email,name:me.name,role:me.role,key:!!me.keyhash,
  members:owner?await rows('SELECT uid,email,role FROM members WHERE org=?'):[],
  pending:owner?await rows('SELECT id,email FROM invites WHERE org=? AND expires>?',now):[],
  counts:await rows('SELECT route,sum(tokens) AS tokens,count(*) AS n FROM events WHERE org=? GROUP BY route'),
  recent:await rows('SELECT route,at FROM events WHERE org=? ORDER BY at DESC LIMIT 15')})
 case 'invite':
  if(!owner||typeof b.email!=='string'||!/^\S+@\S+\.\S+$/.test(b.email)||b.email.length>254)return deny()
  await query('INSERT INTO invites VALUES(?,?,?,?)',id(),org,b.email.toLowerCase(),now+604800000).run();break
 case 'cancel':case 'remove':
  if(!owner||typeof b.id!=='string')return deny()
  await query(action==='cancel'?'DELETE FROM invites WHERE org=? AND id=?':"DELETE FROM members WHERE org=? AND uid=? AND role='employee'",org,b.id).run();break
 case 'key':case 'revoke':{
  const key=action==='key'?'tw_'+id()+id():null
  await query('UPDATE members SET keyhash=? WHERE uid=? AND org=?',key?await digest(key):null,uid,org).run()
  return json({key})
 }
 case 'execute':case 'run':{
  const result=await (await router.fetch(new Request('https://internal/api/run',{method:'POST',body:JSON.stringify(b)}))).json()
  if(result.error)return json(result,400)
  await query('INSERT INTO events(id,org,route,at) VALUES(?,?,?,?)',id(),org,result.route,now).run()
  return json(result)
 }
 default:return deny()
 }
 return json({ok:true})
}
export default router
