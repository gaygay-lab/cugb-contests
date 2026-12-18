'use strict'
const $=id=>document.getElementById(id)
const paths={
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
 filter:'M3 6h9m5 0h4M3 18h3m5 0h10M14 4h3v4h-3zM7 16h3v4H7z',
 alert:'M12 16v-5m0-3v-.1M12 3a9 9 0 1 0 .01 0Z',
 clock:'M12 7v5l3 2M12 3a9 9 0 1 0 .01 0Z',next:'m9 5 7 7-7 7',
 search:'M10 3a7 7 0 1 0 .01 0ZM15.5 15.5 21 21',
 close:'M6 6l12 12M6 18 18 6',reset:'M4 11a8.5 8.5 0 1 1 2 7M4 5v6h6',
 bell:'M5 11a7 7 0 0 1 14 0l1 6H4l1-6M10 20q2 2 4 0M12 4V2',
 bookmark:'M6 3h12v18l-6-4-6 4Z',plus:'M5 12h14M12 5v14',tick:'M4 12l5 5L20 6',
 arrow:'M4 12h16m-6-6 6 6-6 6',external:'M14 4h6v6M20 4 10 14M10 5H4v15h15v-6'
}
function icon(n,fill=false){return '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ext=(url,t)=>/^https?:\/\//.test(url)?'<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(t)+icon('external')+'</a>':''
const fmt=(s,full=false)=>s?(full?s:s.slice(5)).replaceAll('-','.'):'待核实'
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('bd2-'+key))??fallback}catch{return fallback}}
function persist(){try{localStorage.setItem('bd2-plans',JSON.stringify(plans));localStorage.setItem('bd2-busy',JSON.stringify(busy))}catch{toast('浏览器禁用了本地存储，本次更改只在页面打开时有效。')}}
const beijing=()=>new Date(Date.now()+28800000).toISOString().slice(0,16).replace('T',' ')
const stamp=d=>Date.parse(d.replace(' ','T')+(d.length===10?'T23:59':'')+'+08:00')
const nextDate=(d,n)=>new Date(Date.parse(d.slice(0,10)+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
let now=beijing(), today=now.slice(0,10)
let db,feed,all=[],byId={},plans=read('plans',{}),busy=read('busy',[]),page='events',filter={},visible=[],modalId='',timeout
const routes={events:'赛事时间线',schedule:'日程冲突',winter:'寒假备赛',policy:'推免加分',mine:'我的计划',news:'最新通知'}
const status=['想参加','已报名','已提交','已完赛','已获奖']
const setDefault=()=>filter={month:'',scope:'',q:'',cat:'',open:false,sort:'new',personal:false,free:false,risk:false,wide:false,period:'year'}
setDefault()
const deadlines=e=>(e.deadlines?.length?e.deadlines:e.deadline?[{date:e.deadline,label:e.dueType||'报名截止'}]:[]).map(d=>({...d,e}))
const pending=e=>deadlines(e).filter(d=>stamp(d.date)+(d.date.length===10?60000:0)>Date.now()).sort((a,b)=>a.date.localeCompare(b.date))
const hasFuture=e=>pending(e).length||e.rough&&today<'2027-05-01'
const short=e=>({'860350':'蓝桥杯','859659':'中译国青杯翻译大赛','863228':'物理学术竞赛','863658':'北京市生物学竞赛','857360':'天空盒游戏设计专项赛','863039':'华灿奖','860935':'中国中车杯','860302':'不动产估价技能大赛'})[e.id]||e.name
const current=()=>filter.period==='base'?db.events:filter.period==='all'?all:all.filter(e=>e.published>=nextDate(today,-364)&&e.published<=today)
const saveBtn=e=>'<button data-save="'+esc(e.id)+'" class="save '+(plans[e.id]?'on':'')+'" title="'+(plans[e.id]?'移出计划':'加入计划')+'" aria-label="'+(plans[e.id]?'移出计划':'加入计划')+' '+esc(e.name)+'">'+icon('bookmark',!!plans[e.id])+'</button>'
const eventLink=e=>'<button class="link" data-id="'+esc(e.id)+'">'+esc(e.name)+'</button>'
function toast(s){$('toast').textContent=s;$('toast').className='show';clearTimeout(timeout);timeout=setTimeout(()=>$('toast').className='',2800)}
function nav(){
 $('links').innerHTML=Object.entries(routes).slice(0,4).map(([k,v])=>'<a href="#'+k+'" '+(page===k?'aria-current="page"':'')+'>'+v+'</a>').join('')
 $('mineBtn').innerHTML=icon('bookmark',page==='mine')+'我的计划 <b>'+Object.keys(plans).length+'</b>'
 $('dlBtn').innerHTML=icon('download')+'下载表格'
}
function go(k){if(k===page){render();scrollTo(0,0)}else location.hash=k}
function show(title,html){
 $('inside').innerHTML='<div class="dhead"><h2 id="dialogTitle">'+esc(title)+'</h2><button aria-label="关闭" data-act="close">'+icon('close')+'</button></div><div class="dbody">'+html+'</div>'
 if(!$('modal').open)$('modal').showModal()
 $('modal').scrollTop=0
}
function closeModal(){modalId='';$('modal').close()}
function detail(id){
 const e=byId[id];if(!e)return
 modalId=id
 const d=deadlines(e).map(v=>esc(v.label)+'　<b>'+fmt(v.date,true)+'</b>').join('<br>')
 const c=db.conflicts.filter(x=>x.a===id||x.b===id)
 show(e.name,'<div class="tags">'+tag(e)+'<span>'+esc(e.category)+'</span><span>'+e.published+' 发布</span></div>'+
 '<dl>'+[['报名与交件',d||'校通知未给出可确认的具体截止日，详见赛程。'],['时间安排',esc(e.schedule)],['费用与报销',esc(e.fee)],['参赛条件',esc(e.team)],['比赛内容',esc(e.content)],['报名与规则',esc(e.rules)],['准备建议',esc(e.prep)],['目录对照',esc(e.catalog)+(e.award?'。校级获奖汇总有对应项目。':'')+'<br>推免需结合专业、获奖等级及学院审核。']].map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl>'+
 (c.length?'<h3>相关日程</h3>'+c.map(x=>'<p>'+fmt(x.date,true)+' '+x.kind+'　'+eventLink(byId[x.a===id?x.b:x.a])+'</p>').join(''):'')+
 '<div class="refs">'+ext(e.url,'教务处原文')+(e.more||[]).map(m=>ext(m.url,m.title)).join('')+'</div>'+
 '<div class="dfoot"><button class="primary" data-save="'+id+'">'+icon(plans[id]?'tick':'plus')+(plans[id]?'已加入 · 点击移出':'加入我的计划')+'</button>'+
 (d||e.slots?.length?'<button class="outline" data-ics="'+id+'">'+icon('calendar')+'导出日历</button>':'')+'</div>')
}
function tag(e){return '<span class="badge '+(e.scope==='校内'?'campus':e.auto?'auto':'other')+'">'+(e.scope==='校内'?'含校赛':e.auto?'自动采集 · 待核':'其他赛事')+'</span>'}
function row(e,plan=false){
 const dd=pending(e)[0],date=dd?.date||e.deadline
 let msg=dd?dd.label:hasFuture(e)?'奇思妙想报名':date?(e.dueType||'主截止日'):'详见原文'
 const label=date?.startsWith('2027')?'2027 · ':''
 return '<article class="event"><button class="hit" data-id="'+e.id+'"><span class="date">'+fmt(e.published)+'<small>'+e.published.slice(0,4)+'</small></span>'+
 '<span class="ename"><strong>'+esc(e.name)+'</strong><span class="tags">'+tag(e)+'<span>'+esc(e.category)+'</span><span class="fee">'+esc(e.fee)+'</span></span></span>'+
 '<span class="due '+(dd?'live':'')+'">'+(dd||!hasFuture(e)?fmt(date):'约5月初')+'<small>'+label+esc(msg)+'</small></span></button>'+
 (plan?'<select aria-label="更新进度" data-progress="'+e.id+'">'+status.map(s=>'<option '+(s===plans[e.id]?'selected':'')+'>'+s+'</option>').join('')+'</select>':'')+saveBtn(e)+'</article>'
}
function syncLine(){
 const tm=feed.checkedAt,lag=!tm||Date.now()-Date.parse(tm)>36*3600000
 return '<button aria-label="查看最新通知" class="sync '+(lag?'late':'')+'" data-go="news"><i></i>'+(tm?'最近检查 '+esc(tm.slice(5,16).replace('T',' ').replace('-','.')):'自动检查暂不可用')+(lag?' · 请查看原站':feed.items.length?' · '+feed.items.length+' 条新增或更新':'')+icon('next')+'</button>'
}
function upcoming(){
 const ds=all.flatMap(pending).sort((a,b)=>a.date.localeCompare(b.date))
 return '<aside><section class="panel soon"><div class="sectionTitle"><h2>'+icon('clock')+'近期截止</h2><button class="link" data-act="future">查看全部</button></div>'+
 (ds.slice(0,7).map(({e,label,date})=>{
 const n=Math.round((Date.parse(date.slice(0,10))-Date.parse(today))/86400000)
 return '<button class="soonItem" data-id="'+e.id+'"><span class="miniDate '+(n<4?'urgent':'')+'">'+(n===0?'今天':n===1?'明天':fmt(date.slice(0,10)))+'<small>'+(date.slice(11)||'当日')+'</small></span><span>'+esc(short(e))+'<small>'+esc(label)+'</small></span></button>'}).join('')||'<p>暂无确定的后续截止日。可查看新通知和待核日期。</p>')+
 '<button class="outline wide" data-act="calendar">'+icon('calendar')+'导出未来日程</button></section>'+
 '<section class="panel extra"><h2>容易漏掉的校赛</h2><p>另有 5 项见于校级获奖公示，未找到这一年学生专区的报名通知。</p><button class="link" data-act="extras">查看补充线索 '+icon('arrow')+'</button></section>'+
 '<section class="panel extra"><h2>通知来源</h2>'+syncLine()+'<p>新通知与变更单独标记，时间有疑问时请核对原文。</p>'+ext('https://jwc.cugb.edu.cn/xszq/','教务处学生专区')+'</section></aside>'
}
const opt=(v,k,name)=>'<option value="'+esc(k)+'" '+(v===k?'selected':'')+'>'+esc(name)+'</option>'
function timeline(){
 const pool=current(),inside=pool.filter(e=>e.scope==='校内').length,out=pool.filter(e=>e.scope==='校外').length
 const first=filter.period==='year'?nextDate(today,-364):db.start,last=filter.period==='base'?db.asOf:today
 const keys=[];let m=first.slice(0,7)
 while(m<=last.slice(0,7)&&keys.length<120){keys.push(m);m=nextDate(m+'-28',5).slice(0,7)}
 const counts=keys.map(k=>pool.filter(e=>e.published.startsWith(k)).length)
 const max=Math.max(...counts,1)
 const cats=[...new Set(pool.map(e=>e.category))].sort()
 $('main').innerHTML='<section class="hero"><div><p>中国地质大学（北京）</p><h1>竞赛时间线</h1><div class="stats"><button data-scope=""><b>'+pool.length+'</b> 项报名机会</button><button data-scope="校内"><b>'+inside+'</b> 项含校赛</button><button data-scope="校外"><b>'+out+'</b> 项其他赛事</button></div></div></section>'+
 (feed.items.length?'<button class="banner" data-go="news">'+icon('bell')+' 教务处更新 · '+esc(feed.items[0].title)+icon('next')+'</button>':'')+
 '<div class="strip"><label>'+icon('calendar')+'<select id="period" aria-label="统计区间">'+opt(filter.period,'year','近一年')+opt(filter.period,'base','首版年表')+opt(filter.period,'all','所有记录')+'</select></label><span>'+fmt(first,true)+' — '+fmt(last,true)+'</span><button data-act="about" aria-label="查看统计口径">'+icon('alert')+'</button>'+syncLine()+'</div>'+
 '<div class="board"><div class="left"><section class="panel months"><div class="sectionTitle"><h2>每月发布量</h2><button data-month="" class="link">'+(filter.month?'清除月份 ×':'按通知发布日期')+'</button></div><div class="bars">'+keys.map((k,i)=>{
 const lab=i===0?k.slice(2,4)+'年'+Number(k.slice(5))+'月':Number(k.slice(5))+'月'
 return '<button aria-pressed="'+(filter.month===k)+'" data-month="'+k+'" title="'+k+' · '+counts[i]+' 项"><b>'+counts[i]+'</b><i style="height:'+Math.max(2,counts[i]/max*41)+'px"></i>'+lab+'</button>'}).join('')+'</div></section>'+
 '<section class="panel listing"><div class="toolbar"><div class="search">'+icon('search')+'<input type="search" id="q" aria-label="搜索赛事" placeholder="搜索比赛、规则或关键词" value="'+esc(filter.q)+'"></div><select id="cat" aria-label="学科方向">'+opt(filter.cat,'','全部方向')+cats.map(c=>opt(filter.cat,c,c)).join('')+'</select><button data-act="filter" class="outline '+(filter.wide||filter.personal||filter.free||filter.risk?'selected':'')+'">'+icon('filter')+'筛选</button></div>'+
 '<div class="opts '+(filter.wide?'':'hide')+'">'+[['personal','可单人参加'],['free','含免费赛道'],['risk','校级目录待核']].map(([k,label])=>'<label><input type="checkbox" data-check="'+k+'" '+(filter[k]?'checked':'')+'>'+label+'</label>').join('')+'<button class="link" data-act="reset">重置筛选</button></div>'+
 '<div class="switches">'+['','校内','校外','open'].map((k,i)=>'<button data-scope="'+k+'" class="'+((filter.open?'open':filter.scope)===k?'active':'')+'">'+['全部','含校赛','其他赛事','截止未到'][i]+'</button>').join('')+
 '<select aria-label="排序" id="sort">'+[['new','最新发布'],['old','最早发布'],['due','截止优先']].map(([k,t])=>opt(filter.sort,k,t)).join('')+'</select></div><div id="list"></div></section></div>'+upcoming()+'</div>'
 updateList()
}
function updateList(){
 const f=filter
 visible=current().filter(e=>(!f.q||[e.name,e.rules,e.team,e.category,e.content,e.fee,e.catalog,e.schedule].join(' ').toLowerCase().includes(f.q.trim().toLowerCase()))&&(!f.month||e.published.startsWith(f.month))&&(!f.cat||e.category===f.cat)&&(!f.scope||e.scope===f.scope)&&(!f.open||hasFuture(e))&&(!f.personal||solo.has(e.id))&&(!f.free||/免费|免报名费|不收取报名费/.test(e.fee))&&(!f.risk||e.scope==='校内'&&!e.catalog.startsWith('校级')))
 const sortkey=e=>pending(e)[0]?.date||'z'+(e.deadline||'z')
 visible.sort((a,b)=>f.sort==='due'?sortkey(a).localeCompare(sortkey(b)):(f.sort==='old'?1:-1)*a.published.localeCompare(b.published))
 $('list').innerHTML='<div class="summary"><span>'+(f.month?f.month.replace('-',' 年 ')+' 月 · ':'')+'共 '+visible.length+' 项</span><button data-act="csv">导出当前结果 '+icon('download')+'</button></div>'+(visible.map(e=>row(e)).join('')||'<div class="blank">没有匹配的赛事。<button class="link" data-act="reset">显示全部</button></div>')
}
const solo=new Set('842275 842985 842988 842991 847881 845660 845660b 846342 847324 847425 847671 847704 848354 849022 851024 851417 856890 857328 857360 857579 858052 858185 859220 859659 860128 860350 861593 861871 863039'.split(' '))

function subhead(t,p){return '<div class="subhead"><h1>'+t+'</h1><p>'+p+'</p></div>'}
function slotMap(){
 let entries=all.flatMap(e=>(e.slots||[]).map(s=>({...s,name:short(e)+' · '+s.label,id:e.id})))
 return [...entries,...busy].sort((a,b)=>a.start.localeCompare(b.start))
}
function overlaps(){
 const entries=slotMap(),result=[]
 for(let i=0;i<entries.length;i++)for(const b of entries.slice(i+1)){
  const a=entries[i]
  if(a.id===b.id||(!a.custom&&!b.custom))continue
  if((a.end||a.start).slice(0,10)<b.start.slice(0,10))continue
  const precise=a.end&&b.end&&a.start.length>10&&b.start.length>10
  const type=!precise?'同日待核':b.start<a.end?'时段重叠':'同日转场'
  result.push('<p class="match"><b>'+fmt(b.start.slice(0,10),true)+' '+type+'</b>　'+esc(a.name)+'（'+esc(fmt(a.start))+'） 与 '+esc(b.name)+'（'+esc(fmt(b.start))+'）</p>')
 }
 return result.join('')||'<p>个人日程与已知场次暂未发现同日安排。没有具体日期的场次无法比对。</p>'
}
function schedule(){
 const fc=all.flatMap(pending).sort((a,b)=>a.date.localeCompare(b.date))
 const pair=x=>'<div class="pair"><time>'+fmt(x.date,true)+'</time><div>'+eventLink(byId[x.a])+'　与　'+eventLink(byId[x.b])+'<p>'+esc(x.note)+'</p></div></div>'
 $('main').innerHTML=subhead('日程冲突','输入考试、课程或新比赛时间，自动与已知场次比较。报名截止只作提醒。')+
 '<div class="panel padded"><h2>添加个人日程</h2><form id="add"><label>名称<input name="subject" placeholder="例如 高数期末考试" maxlength="55" required></label><label>日期<input name="day" type="date" value="'+today+'" required></label><label>开始<input name="from" type="time" required></label><label>结束<input name="to" type="time" required></label><button class="primary">添加并检查</button></form>'+
 '<div id="busy">'+busy.map((s,i)=>'<div class="mytime">'+esc(s.name)+'　'+esc(fmt(s.start,true))+'–'+esc(s.end.slice(11))+'<button class="link" data-del="'+i+'">移除</button></div>').join('')+'</div>'+overlaps()+
 '<p class="note">日程只保存在本浏览器。时间按北京当地时间输入，线下考试请预留往返时间。</p></div>'+
 '<section class="panel padded"><h2>未来报名与交件</h2>'+([...fc,...all.flatMap(e=>(e.submissions||[]).filter(d=>stamp(d.date)>Date.now()).map(d=>({...d,e})))].sort((a,b)=>a.date.localeCompare(b.date)).map(d=>'<div class="pair"><time>'+fmt(d.date,true)+'</time><div>'+eventLink(d.e)+'　'+esc(d.label)+'</div></div>').join('')||'<p>目前没有已知的后续截止日。</p>')+'</section>'+
 '<section class="panel padded"><h2>上届记录 · 3 组同日，时段待核</h2>'+db.conflicts.filter(x=>x.kind!=='同日截止').map(pair).join('')+'<details><summary>另有 11 对报名或提交日期相同</summary>'+db.conflicts.filter(x=>x.kind==='同日截止').map(pair).join('')+'</details></section>'
 $('add').onsubmit=ev=>{ev.preventDefault();const v=Object.fromEntries(new FormData(ev.target));if(!v.subject.trim()||v.to<=v.from)return toast('请填写名称，并让结束时间晚于开始时间。')
 busy.push({name:v.subject.trim(),start:v.day+' '+v.from,end:v.day+' '+v.to,custom:true,id:'p'+Date.now()});persist();schedule()}
}
function winter(){
 $('main').innerHTML=subhead('2027 寒假备赛','先看已经公布的跨年节点，再为春季校赛留出练习时间。标有“参考上届”的日期仅用于安排练习。')+
 '<section class="panel padded steps">'+db.winter.map((w,i)=>'<div class="step"><div><b>'+esc(w.when)+'</b><small>'+(i===5||i===6?'参考上届':'备赛建议')+'</small></div><div><h2>'+esc(w.what)+'</h2><p>'+esc(w.how)+'</p><div class="refs">'+w.ids.map(id=>eventLink(byId[id])).join('')+'</div></div></div>').join('')+'</section>'
}
const policyUrl='https://set.cugb.edu.cn/c/2026-09-02/856227.shtml',catalogUrl='https://jwc.cugb.edu.cn/c/2026-06-08/851432.shtml',awardUrl='https://jwc.cugb.edu.cn/c/2026-12-17/856177.shtml'
function policy(){
 const risk=db.events.filter(e=>e.scope==='校内'&&!e.catalog.startsWith('校级'))
 $('main').innerHTML=subhead('工院推免加分','依据工程技术学院 2026 年方案，适用于当次申请的 2023 级本科生。其他年级以申请当年的办法为准。')+
 '<section class="panel padded"><h2>参加校赛能加多少分？</h2><p>先获奖，再由学院审核专业相关性和学术意义。校级普通参赛、入围和推荐没有对应分值。学校的创新创业实践学分与推免附加绩点分别认定。</p>'+
 '<table><thead><tr><th>校级奖项</th><th>整项附加绩点</th><th>按个人全额折入综合绩点</th></tr></thead><tbody><tr><td>一等奖</td><td>0.20</td><td>+0.04</td></tr><tr><td>二等奖</td><td>0.10</td><td>+0.02</td></tr><tr><td>三等奖</td><td>0.05</td><td>+0.01</td></tr></tbody></table>'+
 '<p>综合绩点中学业占 80%，附加占 20%。科技竞赛累计上限 1.0，最多折入综合绩点 0.20。同题、同内容跨赛或名称基本相同的比赛只取最高奖。</p>'+
 '<p>少于 10 人的团队奖每人分得 10%–50%。10 人及以上仅前 10 人可分，每人 5%–30%，合计不超过 100%。一人队如何认定需另核。保留通知、证书、参赛说明、贡献记录及签字分配材料。</p>'+
 '<div class="refs">'+ext(policyUrl,'工院实施方案及附件 1')+ext(catalogUrl,'教务处通知附件 2')+ext(awardUrl,'2026 校级获奖汇总')+'</div></section>'+
 '<section class="panel padded"><h2>38 项含校赛，12 项校级目录对应关系待核</h2><p>首版对照本科 2026 年 6 月通知附带的《认定目录（2023 版）》，校级为第 134–189 项。统计建模、企业竞争模拟和 21 世纪杯有校级获奖公示，但目录只列出上级赛事。可向学院提交具体通知与获奖材料核实。</p>'+risk.map(e=>'<div class="policyrow">'+eventLink(e)+'<span>'+esc(e.catalog)+'</span></div>').join('')+'</section>'
}
function myPlans(){
 const selected=all.filter(e=>plans[e.id])
 visible=selected
 $('main').innerHTML=subhead('我的计划','收藏、进度和个人日程仅保存在当前浏览器。加入计划后仍需按官方通知报名。')+
 '<div class="panel padded"><div class="sectionTitle"><h2>计划参加 '+selected.length+' 项</h2><button class="link" data-go="schedule">检查冲突 '+icon('next')+'</button></div>'+
 (selected.length?selected.map(e=>row(e,true)).join('')+'<div class="dfoot"><button class="outline" data-act="csv">导出计划表</button><button class="primary" data-act="myics">导出计划日历</button></div>':'<div class="blank">在时间线点书签，就能在这里跟踪进度。<br><button class="primary" data-go="events">去选比赛</button></div>')+'</div>'
}
function news(){
 $('main').innerHTML=subhead('教务处最新通知','自动追踪学生专区与学科竞赛栏目。报名、变更、公示分开记录，待核线索请点原文确认。')+
 '<section class="panel padded"><div class="sectionTitle"><h2>自动检查</h2><button class="link" data-act="refresh">'+icon('reset')+'重新读取</button></div><p>'+(feed.checkedAt?'上次成功检查 '+esc(feed.checkedAt.slice(0,16).replace('T',' '))+'（北京时间）':'尚未读取到检查记录')+'</p><div class="refs">'+ext('https://jwc.cugb.edu.cn/xszq/','学生专区')+ext('https://jwc.cugb.edu.cn/sjcx/xkjs/','学科竞赛')+ext('https://github.com/gaygay-lab/cugb-contests/actions','运行记录')+'</div>'+
 (feed.items.length?feed.items.map(e=>'<div class="pair"><time>'+esc(e.published)+' · '+esc(e.kind)+'</time><div>'+ext(e.url,e.title)+(e.kind==='报名'?'<p>'+eventLink(byId['n'+e.id])+'</p>':'<p>'+esc(e.schedule)+'</p>')+'</div></div>').join(''):'<p>首版之后暂无新增记录。可在赛事时间线查看已整理的比赛。</p>')+'</section>'
}
function render(){
 page=routes[location.hash.slice(1)]?location.hash.slice(1):'events'
 nav();({events:timeline,winter,schedule,policy,mine:myPlans,news})[page]()
 document.title=routes[page]+' · 北地赛历'
}
function about(){
 show('数据说明','<p>首版按北京时间 2025 年 12 月 19 日至 2026 年 12 月 18 日发布的报名、选拔通知整理。59 个主要原文链接对应 60 项报名机会。不同届次分开，分赛道、复赛、改期、考场通知一般合并，另发独立报名的专项单列。</p><p>含校赛指至少有一条赛道有校赛、校选或当届校奖证据。仅设考点、代为报名或视人数再决定是否选拔的列为其他赛事。含校赛标签不代表所有赛道都设校奖。</p><p>近一年滚动显示 365 天。首版后自动检查公开栏目，新报名通知按通知计为待核线索，未手工拆分合并时总数可能变化。改期和公示见最新通知。相同发布日期的正文改动、附件及校内群消息可能缺失。</p><p>费用未写明时不能推定免费。截止未到根据明确日期筛选，日期缺少时刻的请提前办理。参考上届的日期不会自动平移到 2027 年。</p><div class="refs">'+ext('https://jwc.cugb.edu.cn/xszq/','教务处学生专区')+ext(awardUrl,'获奖汇总')+'<button class="link" data-go="news">最新通知</button></div>')
}
function extras(){
 show('补充线索','<p>前五项有校级获奖公示，第六项在统计期内只见第二轮。以下均未计入首版 60 项。</p>'+db.extras.map(e=>'<div class="supp">'+ext(e.url,e.name)+'<p>'+esc(e.remark)+'</p></div>').join('')+ext(awardUrl,'教务处校级获奖汇总'))
}
function blobFile(s,type,name){
 const u=URL.createObjectURL(new Blob([s],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000)
}
function csv(items){
 const data=[['发布日期','赛事','类别','方向','各赛道截止','赛程','费用','组队','内容','规则','准备建议','目录对照','报名进度','原文','补充来源'],...items.map(e=>[e.published,e.name,e.scope,e.category,deadlines(e).map(d=>d.label+' '+d.date).join(' / '),e.schedule,e.fee,e.team,e.content,e.rules,e.prep,e.catalog,plans[e.id],e.url,(e.more||[]).map(m=>m.url).join(' ')])]
 const c=v=>'"'+String(v||'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 blobFile('\ufeff'+data.map(row=>row.map(c).join(',')).join('\r\n'),'text/csv;charset=utf-8','北地赛历-'+today+'.csv')
}
function ics(items,future){
 const str=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[;,]/g,m=>'\\'+m)
 const moment=d=>new Date(stamp(d)).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const cal=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Beidi//Calendar//ZH','CALSCALE:GREGORIAN']
 for(const e of items){
  const times=[...deadlines(e),...(e.submissions||[]),...(e.slots||[]).map(s=>({date:s.start,label:s.label,end:s.end}))]
  for(const t of times){
   const d=t.date;if(!d||(future&&stamp(t.end||d)<Date.now()))continue
   const dateOnly=d.length===10
   cal.push('BEGIN:VEVENT','UID:'+e.id+'-'+times.indexOf(t)+'-'+d.replace(/\D/g,'')+'@beidi-calendar','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
    dateOnly?'DTSTART;VALUE=DATE:'+d.replaceAll('-',''):'DTSTART:'+moment(d),
    dateOnly?'DTEND;VALUE=DATE:'+nextDate(d,1).replaceAll('-',''):'DTEND:'+(t.end?moment(t.end):new Date(stamp(d)+60000).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'),
    'SUMMARY:'+str(short(e)+' · '+t.label),'DESCRIPTION:'+str(e.schedule+'\n'+e.url),'URL:'+e.url,'TRANSP:TRANSPARENT',
    'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+str(t.label),'END:VALARM','END:VEVENT')
  }
 }
 if(cal.length===4)return toast('没有可导出的确定日期。')
 cal.push('END:VCALENDAR')
 const enc=new TextEncoder(),fold=s=>{let piece='',out='';for(const c of s){if(enc.encode(piece+c).length>72){out+=piece+'\r\n ';piece=''}piece+=c}return out+piece}
 blobFile(cal.map(fold).join('\r\n')+'\r\n','text/calendar;charset=utf-8','北地竞赛日程.ics')
}
function download(){show('下载表格与日程','<div class="downloads"><a class="primary" href="./calendar.xlsx" download="地大北京竞赛年表与2027参赛计划.xlsx">'+icon('download')+'下载 Excel 年表</a><p>2026.12.18 整理版，含 60 项赛事、可填写的 2027 排期与推免试算。</p><button class="outline" data-act="allcsv">导出最新全部记录 CSV</button><p>包括自动新增的待核报名通知，可用 Excel 打开。</p><button class="outline" data-act="calendar">导出未来日程 ICS</button><p>含日期明确的报名、交件和已定场次。设置提前一天提醒，导入后不会自动同步改期。</p></div>')}
function register(){
 document.addEventListener('click',ev=>{
  const el=ev.target.closest('button,[data-id]')
  if(!el)return
  const k=el.dataset
  if(k.id)return detail(k.id)
  if(k.go){closeModal();go(k.go);return}
  if(k.ics)return ics([byId[k.ics]],false)
  if(k.save){
   const id=k.save
   if(plans[id]){delete plans[id];toast('已移出计划')}else{plans[id]=status[0];toast('已加入计划，仍需按通知报名')}
   persist();nav()
   if(page==='events')updateList()
   if(page==='mine')myPlans()
   if(modalId)detail(modalId)
   return
  }
  if(k.del!==undefined){busy.splice(+k.del,1);persist();schedule();return}
  if(k.scope!==undefined){
   filter.scope=k.scope==='open'?'':k.scope;filter.open=k.scope==='open'
   if(filter.open)filter.sort='due'
   if(el.closest('.hero')){filter.month='';filter.q='';filter.cat=''}
   timeline()
   if(el.closest('.hero'))$('list').scrollIntoView({block:'start'})
   return
  }
  if(k.month!==undefined){filter.month=k.month===filter.month?'':k.month;timeline();return}
  const acts={about,extras,download,close:closeModal,calendar:()=>ics(all,true),myics:()=>ics(visible,false),csv:()=>csv(visible),allcsv:()=>csv(all),reset:()=>{setDefault();timeline()},filter:()=>{filter.wide=!filter.wide;timeline()},future:()=>{setDefault();filter.open=true;filter.sort='due';timeline();$('list').scrollIntoView({block:'start'})},refresh:()=>loadPage(true)}
  if(Object.hasOwn(acts,k.act))acts[k.act]()
 })
 document.addEventListener('input',ev=>{if(ev.target.id==='q'){filter.q=ev.target.value;updateList()}})
 document.addEventListener('change',ev=>{
  const el=ev.target
  if(el.dataset.progress){plans[el.dataset.progress]=el.value;persist();toast('进度已记录')}
  if(el.dataset.check){filter[el.dataset.check]=el.checked;updateList()}
  if(['period','sort','cat'].includes(el.id)){filter[el.id]=el.value;if(el.id==='period'){filter.month='';filter.cat='';timeline()}else updateList()}
 })
 $('modal').addEventListener('close',()=>modalId='')
 $('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()})
 window.addEventListener('hashchange',()=>{closeModal();render();scrollTo(0,0)})
}
async function loadPage(refresh=false){
 const get=async p=>{const r=await fetch('./'+p+'.json',{cache:'no-store'});if(!r.ok)throw Error(p);return r.json()}
 try{
  ;[db,feed]=window.embedded||await Promise.all([get('data'),get('feed').catch(()=>feed||{items:[]})])
  now=beijing();today=now.slice(0,10)
  const extra=feed.items.filter(i=>i.kind==='报名'&&/^\d+$/.test(i.id)).map(i=>({...i,id:'n'+i.id,auto:true,name:i.title,scope:'待核',category:'新通知',slots:[],prep:'核实原文的校内报名、官网报名、缴费与交件要求。',catalog:'未核对目录'}))
  all=[...extra,...db.events]
  byId=Object.fromEntries(all.map(e=>[e.id,e]))
  render();if(refresh)toast('已读取最近一次检查结果')
 }catch(e){$('main').innerHTML='<div class="blank">未能读取年表，请刷新页面。<br>'+ext('https://jwc.cugb.edu.cn/xszq/','查看教务处')+'</div>';console.error(e)}
}
register()
loadPage()
setInterval(()=>{if(db&&!document.hidden&&page==='events'&&!$('modal').open&&!document.activeElement.closest('input,select')){const d=beijing().slice(0,10);if(d!==today){today=d;timeline()}else{updateList();document.querySelector('aside').outerHTML=upcoming()}}},60000)

