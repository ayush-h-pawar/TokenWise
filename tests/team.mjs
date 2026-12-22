import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import app from '../cloud/worker.mjs'
import {TokenWise} from '../sdk.mjs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('cloud/drizzle/0000_colorful_chamber.sql','utf8'))
const DB={prepare(sql){return {bind(...args){let s=db.prepare(sql);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}}},batch:a=>a.map(q=>q.run())}
const origin='https://example.org'
async function call(user,op,b={},status=200){
const r=await app.fetch(new Request(origin+'/team/'+op,{method:'POST',headers:{origin,'x-tw':'1',...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.org'}:{})},body:JSON.stringify(b)}),{DB})
assert.equal(r.status,status,op)
return r.json()
}
await call('','state',{},401)
await call('a','create',{name:'A'})
await call('b','create',{name:'B'})
await call('a','invite',{email:'c@example.org'})
const invite=(await call('c','state')).offers[0]
await call('d','join',invite,403)
await call('c','join',invite)
await call('c','invite',{email:'x@example.org'},403)
await call('b','remove',{id:'c'})
const k=(await call('c','key')).key
globalThis.fetch=(url,opt)=>app.fetch(new Request(url,opt),{DB})
const client=new TokenWise(k)
assert.equal((await client.run('/sum 20,30')).output,50)
assert.equal((await call('a','state')).counts[0].n,1)
assert.equal((await call('b','state')).counts.length,0)
await call('a','remove',{id:'c'})
await assert.rejects(client.run('refund'),/403/)
console.log('Team and SDK tests passed')
