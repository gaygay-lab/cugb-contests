// Offline checks for display, year boundaries, plan matching and exports.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const data=JSON.parse(fs.readFileSync('year.json','utf8'))
const js=fs.readFileSync('app.js','utf8').split('\nregister()')[0]
const elems={}
const document={getElementById(id){return elems[id]??={innerHTML:'',showModal(){},close(){}}}}
const env={data,console,document,TextEncoder,assert,location:{hash:'#events'}}
vm.runInNewContext(js+`
db=data
feed={checkedAt:'2027-01-01T11:00:00+08:00',items:[]}
all=applyUpdates(db.events,[])
byId=Object.fromEntries(all.map(e=>[e.id,e]))
for(const k of Object.keys(routes)){
 location.hash='#'+k;render()
 assert(!$('main').innerHTML.includes('undefined'),k)
 assert(!$('main').innerHTML.replace(/href="[^"]*"/g,'').includes('2026'),k)
}
location.hash='#events';render()
assert.equal(visible.filter(ready).length,15)
assert.equal(visible.filter(waiting).length,37)
filter.scope='campus';updateList();assert.equal(visible.length,2)
setDefault();filter.focus='英语表达';updateList();assert(visible.some(e=>e.id==='w849022'))
for(const e of all){
 detail(e.id);assert(!$('inside').innerHTML.includes('undefined'),e.id)
 assert(!e.deadline||e.deadline.startsWith('2027-'))
 if(waiting(e))assert(!e.deadline&&!e.slots.length)
}
busy=[{id:'test',custom:true,start:'2027-03-13 13:50',end:'2027-03-13 14:30',name:'占时'}]
assert(overlaps().includes('时段重叠'))
const demo={id:'123',title:'关于举办我校大学生程序设计天梯赛的通知',kind:'报名',deadline:'2027-02-21',url:'https://jwc.cugb.edu.cn/',published:'2027-01-03'}
const next=applyUpdates(all,[demo])
assert.equal(next.length,all.length)
assert(next.find(x=>x.id==='w842985').auto)
assert(next.find(x=>x.id==='pta').deadline==='2027-03-06')
blobFile=(s,type)=>{if(type.startsWith('text/calendar'))globalThis.ical=s;else globalThis.txt=s}
ics(all,false);csv(all)
`,env)
assert.equal(env.txt.split('\r\n').length,data.events.length+1)
const ical=env.ical.replaceAll('\r\n ','')
const starts=ical.match(/^DTSTART.*/gm)
assert(starts.every(s=>s.includes(':2027')))
assert(ical.includes('DTSTART:20270313T053000Z'))
assert(ical.includes('DTSTART:20270125T090000Z'))
assert.equal(new Set(ical.match(/UID:.+/g)).size,starts.length)
assert.equal(ical.match(/BEGIN:VALARM/g).length,starts.length)
assert(env.ical.split('\r\n').every(l=>Buffer.byteLength(l)<=75))
if(process.argv[2])fs.writeFileSync(process.argv[2],env.ical)
console.log('2027 calendar and UI assertions passed.',starts.length,'calendar entries')
