const $=id=>document.getElementById(id), canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
document.documentElement.classList.toggle('light',localStorage.theme==='light')
$('theme').onclick=()=>{localStorage.theme=document.documentElement.classList.toggle('light')?'light':'dark';draw(0)}
function draw(t){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
 if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){canvas.width=w*d;canvas.height=h*d}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
 for(let side of [-1,1])for(let k=0;k<46;k++){
 ctx.fillStyle=side===1?'#399fff':'#11dabb'
 for(let n=0;n<112;n++){
 let x=n/112,j=k/46,y=.49+.16*Math.sin(x*6+side*1.5+j*2+t/2200)+.36*x+.27*j*(1-x)+.035*Math.cos(j*5+x*9)
 ctx.globalAlpha=(1-x)**1.7*(.31+.68*Math.pow(Math.cos(8*x-j*2-t/960),6))
 ctx.fillRect((side===1?1-x*.53:x*.53)*w,y*h-100,1.7,1.7)
 }}
}
let last=-100
function frame(t){if(t-last>42&&scrollY<900){draw(t);last=t}if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(frame)}
frame(0);window.onresize=()=>draw(0)
const tabs=['Analytics','Request logs','Optimizer','Cache','Quality checks','Budget','Trace lab'],icons=['▥','☷','✧','◫','◎','◴','⌘']
const steps=[
[0,'Follow a batch','Select a workflow. Blue bars show the baseline for 24 documents. Select any bar to inspect a document.'],
[1,'Find expensive calls','Open a trace to inspect the six operations behind one request. The repeated review uses the same input.'],
[3,'Reuse the review','One document, one review. Reuse the exact output when the same stage repeats.'],
[2,'Move arithmetic into code','Use integer addition for totals and format the result locally. Toggle each rule to measure the difference.'],
[2,'Trim the context','Send only the fields the summary uses. Compare the revised token estimate with the baseline.'],
[4,'Check every output','Compare results with the reference template. Try the failure test to see why an optimization can be rejected.'],
[5,'Project monthly spend','Change volume, price and budget. The estimate updates using the current rules.'],
[0,'Review the result','Download a report or use Trace lab to audit a separate batch of your own.']]
let tab=0,step=-1,ds=0,rules=[true,true,true],fault=false,rate=150,volume=10000,budget=2000,rows=[],history=[],imported='',lab='',filter=''
const num=x=>x.toLocaleString('en-US'),money=x=>'₹'+x.toFixed(2),sum=a=>a.reduce((x,y)=>x+y,0)
const btn=(text,action,cl='')=>'<button class="'+cl+'" onclick="'+action+'">'+text+'</button>'
const cards=a=>'<div class=grid>'+a.map(([l,v])=>'<div class=tile>'+l+'<b>'+v+'</b></div>').join('')+'</div>'
function batch(){
 return Array.from({length:24},(_,i)=>{
 let amounts=Array.from({length:3+(i*7+ds)%11},(_,j)=>100+((j+4)*(i+11)*37+ds*137)%950)
 let n=amounts.length,review=170+n*20,base=[260+n*60,140+n*19,review,review,410+n*34,176],after=base.slice()
 if(rules[0])after[3]=0
 if(rules[1])after[1]=after[5]=0
 if(rules[2])after[4]=126
 let total=sum(amounts),ref='Total INR '+total+' • '+n+' items',out='Total INR '+(amounts.reduceRight((x,y)=>x+y,0)+(fault&&i===0?1:0))+' • '+n+' items'
 return {id:'TW-'+(1001+ds*100+i),amounts,base,after,before:sum(base),tokens:sum(after),ref,out,pass:ref===out}
 })
}
function metrics(){let a=sum(rows.map(r=>r.before)),b=sum(rows.map(r=>r.tokens));return {a,b,s:((1-b/a)*100).toFixed(1),ok:rows.filter(r=>r.pass).length}}
function trace(i){
 let r=rows[i],d=$('drawer')
 d.innerHTML='<div class=row><h2>'+r.id+'</h2>'+btn('Close','document.querySelector("dialog").close()'.replaceAll('"',"'"))+'</div><p>Sample amounts in INR</p><pre>'+r.amounts.join(' + ')+'</pre><table><tr><th>Stage</th><th>Before</th><th>After</th></tr>'+['Extract','Sum','Review','Repeat review','Summarize','Format'].map((v,k)=>'<tr><td>'+v+'</td><td>'+r.base[k]+'</td><td>'+(r.after[k]||(k===3?'Cache':'Code'))+'</td></tr>').join('')+'</table><p>Expected</p><pre>'+r.ref+'</pre><p>Result</p><pre>'+r.out+'</pre><strong>'+(r.pass?'✓ Exact match':'Mismatch • reject change')+'</strong>';d.showModal()
}
function navigate(t){tab=t;render();$('workspace').scrollIntoView({block:'start'})}
function go(i){
 step=i;fault=false;history=[]
 if(i>=0){tab=steps[i][0];rules=[i>=2,i>=3,i>=4];filter=''}
 render();$(i<0?'workspace':'tour').scrollIntoView({block:'start'})
}
function change(k){history.push([...rules]);rules[k]=!rules[k];render()}
function exportData(){
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify({simulation:true,workflow:$('dataset').value,rules:{cache:rules[0],code:rules[1],trim:rules[2]},rate,volume,budget,metrics:metrics(),rows},null,2)],{type:'application/json'}));link.download='TokenWise-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),500)
}
function audit(){
 imported=$('input').value
 try{
 let data=JSON.parse(imported)
 if(!Array.isArray(data)||!data.length||data.length>10000||!data.every(r=>r&&typeof r.key==='string'&&r.key.trim()&&Number.isSafeInteger(r.tokens)&&r.tokens>=0&&r.tokens<1e9))throw Error()
 let seen=new Set(),dup=0,hits=0
 for(let r of data){if(seen.has(r.key)){dup+=r.tokens;hits++}seen.add(r.key)}
 lab=cards([['Tokens',num(sum(data.map(r=>r.tokens)))],['Repeated keys',hits],['Review tokens',num(dup)]])+'Repeated keys are candidates only. Verify permissions, freshness and side effects before reuse.'
 }catch{lab='Invalid trace. Use 1–10,000 objects with a nonempty key and a nonnegative integer token count below one billion.'}
 $('result').innerHTML=lab
}
function render(){
 rows=batch();let {a,b,s,ok}=metrics()
 $('tour').hidden=step<0
 if(step>=0)$('tour').innerHTML='<div class=row><small>GUIDED DEMO &nbsp; 0'+(step+1)+' / 08</small>'+btn('Exit demo',"location.hash='app'")+'</div><h2>'+steps[step][1]+'</h2><p>'+steps[step][2]+'</p><div class=row>'+btn('↺ Restart','go(0)')+'<div>'+(step?btn('Back','go('+(step-1)+')'):'')+' '+(step===7?btn('Finish',"location.hash='app'",'primary'):btn('Next →','go('+(step+1)+')','primary'))+'</div></div>'
 $('menu').innerHTML=tabs.map((t,i)=>btn(icons[i]+' &nbsp; '+t,'navigate('+i+')',tab===i?'active':'')).join('')
 $('title').textContent=tabs[tab]
 let top=cards([['Baseline tokens',num(a)],['After optimization',num(b)],['Token reduction',s+'%']])
 let peak=Math.max(...rows.map(r=>r.before))
 let chart='<div class="grid two"><div class=tile><strong>Token usage</strong> &nbsp; <small>24 requests</small><div class=chart>'+rows.map((r,i)=>'<button aria-label="Inspect '+r.id+'" title="'+r.id+' • '+r.before+' → '+r.tokens+'" onclick="trace('+i+')" style="height:'+100*r.before/peak+'%;animation-delay:'+i*12+'ms"><div style="height:'+100*r.tokens/r.before+'%"></div></button>').join('')+'</div><span style="color:var(--b)">■ Baseline</span><span style="color:var(--a)">■ Optimized</span></div><div class=tile><strong>Output matches</strong><div class=ring style="background:conic-gradient(var(--a) '+ok/24*100+'%,var(--line) 0)"><b>'+ok+' / 24</b></div>Exact template comparison</div></div>'
 let list='<table><thead><tr><th>Trace</th><th>Before</th><th>After</th><th>Output</th><th></th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+r.id+'</td><td>'+r.before+'</td><td>'+r.tokens+'</td><td>'+(r.pass?'✓ Match':'Mismatch')+'</td><td>'+btn('Inspect ↗','trace('+i+')')+'</td></tr>').join('')+'</tbody></table>'
 let v=''
 switch(tab){
 case 0:v=top+chart+'<div class=row><small>Estimated usage • sample data</small>'+btn('Export report ↓','exportData()')+'</div>';break
 case 1:v='<p>Open a request to compare stage costs.</p>'+list;break
 case 2:v=top+'<div class=flow>'+['Extract',rules[1]?'Code sum':'AI sum','Review',rules[0]?'Cache hit':'Review again',rules[2]?'Short prompt':'Full prompt',rules[1]?'Code format':'AI format'].map((name,k)=>'<button onclick="trace(0)" style="animation-delay:'+k*.22+'s">'+name+'<br><small>'+rows[0].after[k]+' tokens</small></button>').join(' → ')+'</div><small>First request above • batch savings below</small>'+['Reuse identical reviews','Calculate and format in code','Trim summary context'].map((l,k)=>'<label class=tile><input type=checkbox '+(rules[k]?'checked':'')+' onchange="change('+k+')"> '+l+' · '+num(sum(rows.map(r=>k===0?r.base[3]:k===1?r.base[1]+r.base[5]:r.base[4]-126)))+' tokens</label>').join('')+btn('Restore baseline','history.push([...rules]);rules=[false,false,false];render()')+' '+(history.length?btn('Undo','rules=history.pop();render()'):'')+' '+btn('Check quality →','navigate(4)','primary');break
 case 3:v=cards([['Review attempts',48],['Exact hits',rules[0]?24:0],['Hit rate',rules[0]?'50%':'0%']])+'<p>Each document requests the same review twice. Reuse is scoped to the current document.</p>'+btn(rules[0]?'Disable cache':'Enable cache','change(0)')+' '+btn('Inspect example','trace(0)')+chart;break
 case 4:v='<p>'+ok+' of 24 outputs match. '+(ok===24?'All sample totals pass.':'Inspect the first trace. Its total differs by ₹1.')+'</p>'+btn(fault?'Clear test error':'Inject ₹1 test error','fault=!fault;render()')+' '+btn('Inspect first result','trace(0)')+list;break
 case 5:let cost=b/24*rate*volume/1e6;v=cards([['Original / month',money(a/24*rate*volume/1e6)],['Projected / month',money(cost)],['Budget status',cost>budget?'Over limit':'Within limit']])+['Monthly documents','₹ per million tokens','Monthly budget (₹)'].map((l,i)=>'<label>'+l+' &nbsp; <input type=number min=0 max=100000000 step=any value="'+[volume,rate,budget][i]+'" onchange="if(this.checkValidity()&&this.value!==\'\'){'+['volume','rate','budget'][i]+'=+this.value;render()}else this.reportValidity()" required></label>').join('')+'<p>Press Enter to recalculate. Blended sample pricing, no billing or enforcement.</p>'+btn('Export projection ↓','exportData()');break
 case 6:v='<p>Paste a JSON array of usage records. Use an opaque key for each distinct input, model, permission scope and settings combination. Data stays in this tab.</p><textarea aria-label="Trace JSON" id=input></textarea>'+btn('Analyze trace','audit()','primary')+' '+btn('Clear',"imported=lab='';render();$('input').value=''")+'<div id=result>'+lab+'</div><p>Local Java edition</p><div id=local>Run the Java server from GitHub for local model requests.</div>';break
 }
 let el=$('view');el.innerHTML=v;el.style.animation='none';void el.offsetWidth;el.style.animation=''
 if(tab===6){$('input').value=imported||'[{"key":"a","tokens":320},{"key":"b","tokens":810},{"key":"a","tokens":320}]';if(location.hostname==='127.0.0.1'&&location.port==='8787')$('local').innerHTML='<input id=amounts aria-label="Integer amounts" value="120,340,500"> <button onclick="runLocal(this,true)">Calculate in Java</button><a class=btn href="/live.html">Open local gateway ↗</a><pre id=response></pre>'}
}
async function runLocal(button){
 button.disabled=true
 try{let res=await fetch('/sum',{method:'POST',headers:{'X-TokenWise':'local'},body:$('amounts').value}),data=await res.json()
 $('response').textContent=data.error||data}
 catch{$('response').textContent='Local server unavailable.'}finally{button.disabled=false}
}
if(location.origin==='http://127.0.0.1:8787'){
 let link=document.querySelector('nav .primary');link.href='/live.html';link.textContent='Live gateway ↗'
}
$('dataset').onchange=e=>{ds=e.target.selectedIndex;render()}
document.addEventListener('click',event=>{
 const link=event.target.closest('a')
 if(link&&link.hash&&link.hash===location.hash&&['#demo','#app','#workspace'].includes(link.hash)){event.preventDefault();route()}
})
function route(){if(location.hash==='#demo')go(0);else if(location.hash==='#app'||location.hash==='#workspace')go(-1);else{step=-1;render()}}
window.onhashchange=route;route()
if(location.protocol==='https:'){
 fetch('/api/health').then(r=>r.json()).then(data=>{
 if(data.service!=='TokenWise')return
 $('online').hidden=false
 let link=document.querySelector('nav .primary');link.href='#online';link.textContent='Try live API ↗'
 $('process').onclick=async()=>{
 $('process').disabled=true
 try{
 const res=await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:$('sample').value})})
 const result=await res.json()
 $('answer').textContent=result.error||result.route+' → '+result.output
 }catch{$('answer').textContent='Could not reach the API.'}finally{$('process').disabled=false}
 }
 }).catch(()=>{})
}
