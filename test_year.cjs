// Offline checks for display, year boundaries, plan matching and exports.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const data=JSON.parse(fs.readFileSync('year.json','utf8'))
data.feedSource=fs.readFileSync('feed.json','utf8')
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
}
location.hash='#events';render()
assert.equal(visible.filter(ready).length,23)
assert.equal(visible.filter(waiting).length,39)
filter.scope='campus';updateList();assert.equal(visible.length,7)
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
assert.equal(schoolList().length,12)
assert.equal(all.filter(hasSchool).length,15)
assert.equal(all.filter(external).length,8)
assert.equal(all.filter(e=>e.id==='mcm').length,1)
assert.equal(byId.mcm.deadline,'2027-01-05')
assert.equal(timeLabel(byId.w846511,byId.w846511.deadline),'24:00')
assert.equal(byId.hpc.deadline,'')
assert.equal(firstDate(byId.hpc),'2027-01-07')
assert.equal(byId.green.deadline,'2027-03-01')
const fresh=applyUpdates(db.events,JSON.parse(data.feedSource).items)
assert.equal(fresh.filter(e=>e.schoolUrl?.includes('/864824.shtml')).length,1)
assert.equal(fresh.filter(e=>e.schoolUrl?.includes('/864443.shtml')).length,1)
assert.equal(fresh.filter(e=>e.schoolUrl?.includes('/864837.shtml')).length,1)
assert.equal(fresh.filter(e=>e.schoolUrl?.includes('/864821.shtml')).length,1)
const timed=applyUpdates(db.events,[{id:'456',title:'大学生新赛事报名大赛',kind:'报名',published:'2027-02-01',deadline:'2027-02-08 00:00',endOfDay:true,url:'https://jwc.cugb.edu.cn/c/2027-02-01/456.shtml'}])[0]
assert.equal(timed.deadline,'2027-02-07')
assert.equal(timeLabel(timed,timed.deadline),'24:00')
blobFile=(s,type)=>{if(type.startsWith('text/calendar'))globalThis.ical=s;else globalThis.txt=s}
ics(all,false);csv(all)
`,env)
assert.equal(env.txt.split('\r\n').length,data.events.length+1)
const ical=env.ical.replaceAll('\r\n ','')
const starts=ical.match(/^DTSTART.*/gm)
assert(starts.every(s=>s.includes(':2027')))
assert(ical.includes('DTSTART:20270313T053000Z'))
assert(ical.includes('DTSTART:20270104T160000Z'))
assert(ical.includes('DTSTART:20270125T090000Z'))
assert.equal(new Set(ical.match(/UID:.+/g)).size,starts.length)
assert.equal(ical.match(/BEGIN:VALARM/g).length,starts.length)
assert(env.ical.split('\r\n').every(l=>Buffer.byteLength(l)<=75))
if(process.argv[2])fs.writeFileSync(process.argv[2],env.ical)
console.log('2027 calendar and UI assertions passed.',starts.length,'calendar entries')
