// Isolated public demo. No credentials, storage or network calls.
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
export default {async fetch(request){
 const path=new URL(request.url).pathname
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
