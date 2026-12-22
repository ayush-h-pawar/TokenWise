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
}
