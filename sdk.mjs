// Node 20+. Keep this client and its key on the server.
export class TokenWise {
 constructor(key=process.env.TOKENWISE_KEY){
  if(!key)throw Error('Set TOKENWISE_KEY')
  this.key=key
 }
 async run(input){
  const r=await fetch('https://tokenwise-ayush-2791.tidybaton.chatgpt.site/team/execute',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{'Content-Type':'application/json','X-TokenWise-Key':this.key},body:JSON.stringify({input})})
  if(!r.ok)throw Error('TokenWise request failed ('+r.status+')')
  return r.json()
 }
 async gateway(action,body,providerKey){
  const headers={'X-TokenWise-Key':this.key,'Content-Type':'application/json'}
  if(providerKey)headers['X-Provider-Key']=providerKey
  const res=await fetch('https://tokenwise-ayush-2791.tidybaton.chatgpt.site/team/'+action,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers,body:JSON.stringify(body)})
  if(!res.ok)throw Error('TokenWise '+res.status+' • verify usage before retrying')
  return res.json()
 }
 chat(input,{provider,model,providerKey}){
  if(!providerKey||!['groq','gemini'].includes(provider))throw Error('Explicit provider credentials required')
  return this.gateway('chat',{input,provider,model},providerKey)
 }
}

// One instance per end user, knowledge revision and task type.
export class Optimizer {
 #cache=[]
 #scores=new Map()
 constructor({models,embed,authorize,validate}){
  if(!models.length||typeof validate!=='function'||typeof authorize!=='function')throw Error('Models, authorization and validation required')
  this.models=models;this.embed=embed;this.authorize=authorize;this.validate=validate
 }
 clear(){this.#cache=[];this.#scores.clear()}
 async run(input,{reuse=false,threshold=.97}={}){
  await this.authorize()
  if(typeof input!=='string'||!input.trim()||!(threshold>=.9&&threshold<=1))throw Error('Invalid input')
  this.#cache=this.#cache.filter(x=>x.until>Date.now())
  let vector
  const eligible=reuse&&this.embed&&/^[a-zA-Z ?]+$/.test(input)&&!(/\b(no|never|not|except|without|cancel|disable|delete|today|now|my|your)\b/i.test(input))
  if(eligible){
   const v=await this.embed(input),norm=Math.hypot(...v)
   if(!Number.isFinite(norm)||norm===0)throw Error('Bad embedding')
   vector=Array.from(v,x=>x/norm)
   const matches=this.#cache.filter(x=>x.vector.length===vector.length).map(x=>({...x,score:vector.reduce((s,n,i)=>s+n*x.vector[i],0)})).sort((a,b)=>b.score-a.score)
   for(const m of matches)if(m.score>=threshold&&await this.validate(input,m.output))return {output:m.output,route:'semantic',tokens:0,similarity:m.score}
  }
  const ranked=[...this.models].sort((a,b)=>(this.#scores.get(a)??-1)-(this.#scores.get(b)??-1))
  let tokens=0
  for(const model of ranked){
   const start=performance.now(),r=await model(input)
   const ok=await this.validate(input,r.output)
   const score=ok?(r.tokens??256)+(performance.now()-start)/100:100000
   this.#scores.set(model,.7*(this.#scores.get(model)??score)+.3*score)
   tokens=tokens===null||r.tokens==null?null:tokens+r.tokens
   if(!ok)continue
   if(vector){this.#cache.unshift({output:r.output,vector,until:Date.now()+60000});this.#cache.length=Math.min(this.#cache.length,64)}
   return {...r,tokens}
  }
  throw Error('No output passed validation')
 }
}

// Only for JSON data where layout is irrelevant. Preserve numeric literals.
export function compactJson(text){
 JSON.parse(text)
 let quoted=false,escape=false,out=''
 for(const ch of text){
  if(!quoted&&/\s/.test(ch))continue
  out+=ch
  if(escape)escape=false
  else if(ch==='\\')escape=true
  else if(ch==='"')quoted=!quoted
 }
 return out
}
