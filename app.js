'use strict'
const $=id=>document.getElementById(id)
const paths={
 game:'M8 6h8q4 0 5 8t-6 1H9q-7 7-6-1T8 6ZM7 11h4M9 9v4M15 11h.1M17 9h.1',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0M12 17v5M9 22h6',
 code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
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
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('bd27-'+key))??fallback}catch{return fallback}}
function persist(){try{localStorage.setItem('bd27-plans',JSON.stringify(plans));localStorage.setItem('bd27-busy',JSON.stringify(busy))}catch{toast('浏览器禁用了本地存储，本次更改只在页面打开时有效。')}}
const beijing=()=>new Date(Date.now()+28800000).toISOString().slice(0,16).replace('T',' ')
const stamp=d=>Date.parse(d.replace(' ','T')+(d.length===10?'T23:59':'')+'+08:00')
const nextDate=(d,n)=>new Date(Date.parse(d.slice(0,10)+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
let now=beijing(), today=now.slice(0,10)
let db,feed,all=[],byId={},plans=read('plans',{}),busy=read('busy',[]),page='events',filter={},visible=[],modalId='',timeout
const routes={events:'竞赛日历',news:'校方通知',study:'选课与六级',schedule:'日程冲突',winter:'全年备赛',policy:'推免认定',mine:'我的计划'}
const status=['想参加','已报名','已提交','已完赛','已获奖']
const setDefault=()=>filter={month:'',scope:'',q:'',cat:'',open:false,sort:'due',personal:false,free:false,risk:false,wide:false,focus:''}
setDefault()
const deadlines=e=>(e.deadlines?.length?e.deadlines:e.deadline?[{date:e.deadline,label:e.dueType||'报名截止'}]:[]).map(d=>({...d,e}))
const pending=e=>deadlines(e).filter(d=>stamp(d.date)+(d.date.length===10?60000:0)>Date.now()).sort((a,b)=>stamp(a.date)-stamp(b.date))
const saveBtn=e=>'<button data-save="'+esc(e.id)+'" class="save '+(plans[e.id]?'on':'')+'" title="'+(plans[e.id]?'移出计划':'加入计划')+'" aria-label="'+(plans[e.id]?'移出计划':'加入计划')+' '+esc(e.name)+'">'+icon('bookmark',!!plans[e.id])+'</button>'
const eventLink=e=>'<button class="link" data-id="'+esc(e.id)+'">'+esc(e.name)+'</button>'
function toast(s){$('toast').textContent=s;$('toast').className='show';clearTimeout(timeout);timeout=setTimeout(()=>$('toast').className='',2800)}
function nav(){
 $('links').innerHTML=Object.entries(routes).slice(0,6).map(([k,v])=>'<a href="#'+k+'" '+(page===k?'aria-current="page"':'')+'>'+v+'</a>').join('')
 $('mineBtn').innerHTML=icon('bookmark',page==='mine')+'我的计划 <b>'+all.filter(e=>plans[e.id]).length+'</b>'
 $('dlBtn').innerHTML=icon('download')+'下载表格'
}
function go(k){if(k===page){render();scrollTo(0,0)}else location.hash=k}
function show(title,html){
 $('inside').innerHTML='<div class="dhead"><h2 id="dialogTitle">'+esc(title)+'</h2><button aria-label="关闭" data-act="close">'+icon('close')+'</button></div><div class="dbody">'+html+'</div>'
 if(!$('modal').open)$('modal').showModal()
 $('modal').scrollTop=0
}
function closeModal(){modalId='';$('modal').close()}
function syncLine(){
 const tm=feed.checkedAt,lag=!tm||Date.now()-Date.parse(tm)>24*3600000
 return '<button aria-label="查看最新通知" class="sync '+(lag?'late':'')+'" data-go="news"><i></i>'+(tm?'最近检查 '+esc(tm.slice(5,16).replace('T',' ').replace('-','.')):'自动检查暂不可用')+(lag?' · 请查看原站':feed.unavailable?.length?' · 部分来源未更新':'')+icon('next')+'</button>'
}
const focusLabels=['游戏与AI','英语表达','编程']
const ready=e=>e.stage==='已公布'
const waiting=e=>e.stage==='待通知'
const official=e=>!waiting(e)&&!e.auto
const hasSchool=e=>Boolean(e.schoolUrl)
const schoolName=e=>e.publisher||'教务处'
const external=e=>!waiting(e)&&!hasSchool(e)
const short=e=>({s5:'百度 S5 互动游戏',physics:'大学生物理学术竞赛',biology:'生物学实验设计',pta:'天梯赛 · 普及赛',ptaTeam:'天梯赛 · 独立编程',ptaAI:'天梯赛 · AI辅助编程',three:'电子商务三创赛',mcm:'美国大学生数学建模竞赛',idea:'生物学奇思妙想',neccs:'全国大学生英语竞赛',green:'第九届“绿色+”创意大赛',w846511:'结构设计大赛 B 组',hpc:'大学生超算竞赛',netfest:'校园网络文化节',huacan:'华灿奖 · 定向主题',renew:'中车杯 · 产业赛道',estate:'不动产估价技能大赛'})[e.id]||e.name
const firstDate=e=>e.deadline||e.milestone||e.slots?.[0]?.start||''
const sortStamp=e=>firstDate(e)?stamp(firstDate(e)):e.id==='idea'?Date.parse('2027-05-01T00:00+08:00'):Infinity
const monthOf=e=>waiting(e)?e.month:e.id==='idea'?5:Number((firstDate(e)||e.published||'').slice(5,7))||e.month
function timeLabel(e,date){return date&&date===e.deadline&&e.endOfDay?'24:00':date?.slice(11)||''}
function humanTime(e,d){return d?fmt(d.slice(0,10),true)+' '+timeLabel(e,d):'未公布'}
function nodeTitle(e){
 if(waiting(e))return '建议关注'
 if(e.id==='s5')return '此前投百度'
 if(e.id==='neccs')return '全国初赛'
 if(e.id==='hpc')return '初赛结束'
 if(e.id==='netfest')return '活动截止'
 if(e.id==='idea')return '此前报名'
 if(e.registeredOnly)return '已报名交件'
 if(e.id==='physics'||e.id==='huacan'||e.dueType?.includes('交件'))return '报名并交件'
 if(e.id==='mcm'||e.id==='w846511') return '校内截止'
 return e.deadline?'报名截止':'待核日期'
}
function newsLabel(e){
 if(e.auto)return '校方新通知'
 if(waiting(e))return '待通知'
 if(e.registeredOnly)return '限已报名'
 if(e.scope==='校内')return '校级比赛'
 if(hasSchool(e)) return '学校组织'
 return '主办方已发'
}
const tag=e=>'<span class="badge '+(waiting(e)?'watch':e.registeredOnly?'auto':hasSchool(e)?'campus':'other')+'">'+newsLabel(e)+'</span>'
const activeDates=()=>all.flatMap(e=>[...deadlines(e),...(e.submissions||[]).map(d=>({...d,e}))]).filter(t=>stamp(t.date)+(t.date.length===10?60000:0)>Date.now()).sort((a,b)=>stamp(a.date)-stamp(b.date))
function schoolList(){
 const map=new Map()
 for(const e of all)if(hasSchool(e)){
  const key=e.schoolUrl
  if(!map.has(key))map.set(key,{title:e.schoolTitle,url:key,date:e.schoolDate,publisher:schoolName(e),events:[]})
  map.get(key).events.push(e)
 }
 return [...map.values()].sort((a,b)=>(b.date||'').localeCompare(a.date||''))
}
function viewLink(e){
 if(hasSchool(e))return '<a href="'+esc(e.schoolUrl)+'" class="source direct" target="_blank" rel="noopener noreferrer" title="'+esc(e.schoolTitle)+'"><span>'+esc(schoolName(e))+'原文 '+icon('external')+'</span><small>'+esc(e.schoolDate?.replaceAll('-','.')||'校方已发')+'</small></a>'
 return '<div class="source missing"><span>未见校方通知</span>'+ext(e.url,waiting(e)?'查看发布入口':'主办方原文')+'</div>'
}
function details(id){
 const e=byId[id];if(!e)return
 modalId=id
 const dates=deadlines(e).map(v=>esc(v.label.replace(' 24:00',''))+'　<b>'+esc(humanTime(e,v.date))+'</b>').join('<br>')
 const title=waiting(e)?'关注建议':'关键节点'
 const fallback=e.milestone?fmt(e.milestone,true)+' '+esc(e.milestoneType)+'。报名截止未单列。':e.id==='idea'?'5月初前，精确日期待通知。':waiting(e)?e.month+' 月起查看当届通知。':'校内报名截止未公布。'
 const fields=[[title,dates||fallback],['赛程',esc(e.schedule)],['报名费用',esc(e.fee)],['参赛条件',esc(e.team)],[waiting(e)?'准备方向':'比赛内容',esc(e.content)],['参赛规则',esc(e.rules)],['备赛建议',esc(e.prep)]]
 const refs=(e.more||[]).filter(m=>m.url!==e.schoolUrl).map(m=>ext(m.url,m.title)).join('')
 const orig=hasSchool(e)?ext(e.schoolUrl,e.schoolTitle)+'<small>'+esc(schoolName(e))+' · '+esc(e.schoolDate)+'</small>':'<b>未见地大当届报名通知</b><div>'+ext(e.url,waiting(e)?'查看发布入口':'主办方原文')+'</div>'
 const related=(e.notices||[]).filter(n=>n.url!==e.schoolUrl)
 show(e.name,'<div class="tags">'+tag(e)+'<span>'+esc(e.category)+'</span></div><section class="proof">'+orig+(e.schoolNote?'<p>'+esc(e.schoolNote)+'</p>':'')+(e.auto?'<p>校方已发文，日期和规则来自自动提取，请核对原文。</p>':'')+'</section>'+
 (related.length?'<h3>相关通知与变更</h3>'+related.map(n=>'<p>'+ext(n.url,n.title)+'</p>').join(''):'')+
 '<dl>'+fields.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl>'+
 (refs?'<h3>附件与相关依据</h3><div class="refs">'+refs+'</div>':'')+
 '<div class="dfoot"><button class="primary" data-save="'+id+'">'+icon(plans[id]?'tick':'plus')+(plans[id]?'已加入 · 点击移出':'加入我的计划')+'</button>'+
 (dates||e.slots?.length||e.submissions?.length?'<button class="outline" data-ics="'+id+'">'+icon('calendar')+'导出日历</button>':'')+'</div>')
}
const detail=details
function row(e,plan=false){
 const dt=firstDate(e), t=timeLabel(e,dt)
 const day=dt?fmt(dt.slice(0,10)):e.id==='idea'?'5月初':waiting(e)?e.month+'月':'待定'
 const near=dt&&stamp(dt)>=Date.now()&&stamp(dt)-Date.now()<604800000
 const secondary=waiting(e)?e.prep:e.auto?'自动提取，点开查看校方原文':e.id==='hpc'?'报名截止未写，1月9日决赛':e.id==='netfest'?'先交学院，收件日可能更早':e.id==='mcm'?'校内先报名 · 官网注册另计':e.id==='w846511'?'3人一队，桥梁或房屋二选一':e.id==='green'?'至多5人 · 3月2–9日初评':e.fee
 const message=(e.notices||[]).some(n=>n.kind==='变更')?'有变更，请核对原文':secondary
 return '<article class="event '+(plan?'plan':'')+'"><button class="hit" data-id="'+esc(e.id)+'">'+
 '<span class="date '+(near?'hot':'')+'">'+esc(day)+'<small>'+esc(t||(!waiting(e)&&dt?'未列时刻':''))+'</small></span>'+
 '<span class="ename"><strong>'+esc(e.name)+'</strong><span class="tags">'+tag(e)+'<span>'+esc(nodeTitle(e))+'</span><span class="fee">'+esc(message)+'</span></span></span></button>'+
 (plan?'<select aria-label="更新进度" data-progress="'+e.id+'">'+status.map(s=>'<option '+(s===plans[e.id]?'selected':'')+'>'+s+'</option>').join('')+'</select>':'')+viewLink(e)+saveBtn(e)+'</article>'
}
function nextStudy(){
 const list=db.study.filter(e=>e.start>=beijing())
 const t=list[0]
 return '<section class="panel studyBox"><div class="sectionTitle"><h2>'+icon('calendar')+'教务提醒</h2><button data-go="study" class="link">全部日程</button></div>'+
 (t?'<button class="studyLead" data-go="study"><span>'+esc(t.name)+'</span><b>'+esc(fmt(t.start))+'</b></button><p>'+esc(t.note)+'</p>':'<p>今年已录入的提醒均已结束。</p>')+
 (feed.items.some(i=>i.kind==='六级')?'<button data-go="study" class="link">六级有新通知，查看原文</button>':'<button data-go="study" class="link">六级 · 历年报名窗口 '+icon('next')+'</button>')+'</section>'
}
function upcoming(){
 const ds=activeDates()
 return '<aside>'+nextStudy()+'<section class="panel soon"><div class="sectionTitle"><h2>'+icon('clock')+'近期节点</h2><button class="link" data-go="schedule">查冲突</button></div>'+
 (ds.slice(0,7).map(({e,label,date})=>{
 const n=Math.round((Date.parse(date.slice(0,10))-Date.parse(today))/86400000)
 return '<button class="soonItem" data-id="'+e.id+'"><span class="miniDate '+(n<4?'urgent':'')+'">'+(n===0?'今天':n===1?'明天':fmt(date.slice(0,10)))+'<small>'+esc(timeLabel(e,date)||(e.id==='s5'?'此前':'未列时刻'))+'</small></span><span>'+esc(short(e))+'<small>'+esc(label.replace(' 24:00',''))+'</small></span></button>'}).join('')||'<p>查看新通知和待核日期。</p>')+
 '<button class="outline wide" data-act="calendar">'+icon('calendar')+'导出竞赛日程</button></section>'+
 '<section class="panel extra"><h2>双创实践学时</h2><p>2025、2026 级本科生在规定的四类校内赛事中成功参赛一项可获 4 学时，多次取最高成绩。</p>'+ext('https://bm.cugb.edu.cn/xgb/c/2026-10-23/859739.shtml','学工部实施办法')+'</section></aside>'
}
const opt=(v,k,name)=>'<option value="'+esc(k)+'" '+(v===k?'selected':'')+'>'+esc(name)+'</option>'
const focusList=[['游戏与AI','游戏与 AI','game'],['英语表达','英语演讲','mic'],['编程','编程竞赛','code']]
function timeline(){
 const school=all.filter(hasSchool).length,total=schoolList().length
 const cats=[...new Set(all.map(e=>e.category))].sort()
 const months=Array.from({length:12},(_,i)=>i+1),counts=months.map(m=>all.filter(e=>monthOf(e)===m).length)
 const max=Math.max(...counts,1),recent=feed.items.filter(i=>!knownNotice(i)||i.kind==='变更')
 $('main').innerHTML='<section class="hero"><div><p>中国地质大学（北京）</p><h1>2027 竞赛日历</h1><div class="stats"><button data-go="news"><b>'+total+'</b> 份校方通知</button><button data-scope="school"><b>'+school+'</b> 项有校方通知</button><button data-scope="external"><b>'+all.filter(external).length+'</b> 项仅校外发布</button></div></div></section>'+
 (recent.length?'<button class="banner" data-go="'+(recent[0].kind==='六级'?'study':'news')+'">'+icon('bell')+' 最新 · '+esc(recent[0].title)+icon('next')+'</button>':'')+
 '<div class="strip"><button class="link" data-go="news">'+icon('calendar')+'校方通知目录</button><button data-act="about">收录说明 '+icon('alert')+'</button>'+syncLine()+'</div>'+
 '<div class="board"><div class="left"><section class="panel listing"><div class="toolbar"><div class="search">'+icon('search')+'<input type="search" id="q" aria-label="搜索赛事" placeholder="搜比赛、院系或关键词" value="'+esc(filter.q)+'"></div><select id="cat" aria-label="学科方向">'+opt(filter.cat,'','全部方向')+cats.map(c=>opt(filter.cat,c,c)).join('')+'</select><button data-act="filter" class="outline '+(filter.wide||filter.personal||filter.free||filter.risk?'selected':'')+'">'+icon('filter')+'筛选</button></div>'+
 '<div class="opts '+(filter.wide?'':'hide')+'">'+[['personal','可单人参加'],['free','已确认免费'],['risk','只看校赛'],['open','仅看仍有报名节点']].map(([k,label])=>'<label><input type="checkbox" data-check="'+k+'" '+(filter[k]?'checked':'')+'>'+label+'</label>').join('')+'<button class="link" data-act="reset">重置</button></div>'+
 '<div class="switches">'+['','school','external','wait'].map((k,i)=>'<button data-scope="'+k+'" class="'+(filter.scope===k?'active':'')+'">'+['全部','有校方通知','仅校外发布','待通知'][i]+'</button>').join('')+
 '<select aria-label="排序" id="sort">'+[['due','日期优先'],['fresh','校方最新'],['month','按月份'],['focus','重点优先']].map(([k,t])=>opt(filter.sort,k,t)).join('')+'</select></div>'+
 '<div class="focusline">'+focusList.map(([focus,name,ic])=>'<button data-focus="'+focus+'" aria-pressed="'+(filter.focus===focus)+'">'+icon(ic)+name+'</button>').join('')+'<button data-id="green">'+icon('next')+'绿色+ 规则与附件</button></div>'+
 '<details class="monthmenu" '+(filter.month?'open':'')+'><summary>按月查找'+(filter.month?' · '+filter.month+'月':'')+'</summary><div class="bars">'+months.map((m,i)=>{
 const n=all.filter(e=>monthOf(e)===m&&!waiting(e)).length
 return '<button aria-pressed="'+(filter.month===String(m))+'" data-month="'+m+'" title="'+m+'月 · 有安排 '+n+' 项，建议关注 '+(counts[i]-n)+' 项"><b>'+counts[i]+'</b><i style="height:'+Math.max(2,counts[i]/max*43)+'px;--full:'+Math.round(100*n/(counts[i]||1))+'%"></i>'+m+'月</button>'}).join('')+'</div></details>'+
 '<div id="list"></div></section></div>'+upcoming()+'</div>'
 updateList()
}
function updateList(){
 const f=filter
 visible=all.filter(e=>(!f.q||[e.name,e.schoolTitle,e.publisher,e.rules,e.team,e.category,e.content,e.fee,e.focus,e.schedule,e.prep,e.keywords?.join(' ')].join(' ').toLowerCase().includes(f.q.trim().toLowerCase()))&&(!f.month||monthOf(e)===Number(f.month))&&(!f.focus||e.focus===f.focus)&&(!f.cat||e.category===f.cat)&&(!f.scope||f.scope==='school'&&hasSchool(e)||f.scope==='external'&&external(e)||f.scope==='wait'&&waiting(e)||f.scope==='campus'&&e.scope==='校内'&&ready(e))&&(!f.personal||e.solo)&&(!f.free||/^免费/.test(e.fee))&&(!f.risk||e.scope==='校内'&&ready(e))&&(!f.open||!e.registeredOnly&&pending(e).length))
 const bucket=e=>waiting(e)?3:sortStamp(e)<Date.now()?2:sortStamp(e)===Infinity?1:0
 visible.sort((a,b)=>(f.sort==='month'?monthOf(a)-monthOf(b):f.sort==='focus'?Number(!!b.focus)-Number(!!a.focus):f.sort==='fresh'?(b.schoolDate||'').localeCompare(a.schoolDate||''):0)||bucket(a)-bucket(b)||sortStamp(a)-sortStamp(b)||a.month-b.month)
 const count=visible.filter(hasSchool).length,tbd=visible.filter(waiting).length,extra=visible.length-count-tbd
 const filtered=f.focus||f.q||f.month||f.cat||f.scope||f.personal||f.free||f.risk||f.open
 $('list').innerHTML='<div class="summary"><span>'+(f.month?f.month+' 月 · ':'')+(filtered?'筛选出 '+visible.length+' 项':(count+extra)+' 项有安排　'+tbd+' 项待通知')+'</span>'+(filtered?'<button class="link" data-act="reset">清除筛选 ×</button>':'')+'<button data-act="csv">导出结果 '+icon('download')+'</button></div>'+
 '<div class="colHeads"><span>日期与时间</span><span>比赛与节点</span><span>地大通知</span><span>计划</span></div>'+
 (visible.map(e=>row(e)).join('')||'<div class="blank">没有匹配的安排。<button class="link" data-act="reset">显示全部</button></div>')
}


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
 const entries=all.flatMap(e=>[...deadlines(e),...(e.submissions||[]),...(e.slots||[]).map(s=>({date:s.start,label:s.label+(s.end?' 至 '+(s.end.slice(0,10)===s.start.slice(0,10)?s.end.slice(11):fmt(s.end)):'')}))].map(t=>({...t,e}))).sort((a,b)=>stamp(a.date)-stamp(b.date))
 const tips=[
 ['1 月 4 日至 7 日','4日12:00前交物理学术赛材料，14:00开始选课，24:00前办结构设计B组报名。5日美赛校内报名截止。7日超算初赛结束。'],
 ['3 月 1 日','绿色+报名截止，重修选课10:00开放。绿色+复决赛也在3月，具体日期公布后再与天梯赛比较。'],
 ['1 月 23 日前','互动游戏要先投百度，审核约需 3 个工作日。建议 1 月 15 日送审，1 月 25 日 17:00 前回填好创意。'],
 ['1 月 29 日至 2 月 2 日','美赛连续比赛期间有生物学实验设计材料截止。兼报时提前交材料。'],
 ['3 月 6 日','普及赛和 AI 辅助编程赛同日截止。3 月 13、14 日连续比赛，注意每场中午的登录申请。'],
 ['4 月 17 日至 18 日','天梯独立赛次日上午是全国大学生英语竞赛初赛。分别确认入场时间和考场。'],
 ['4 月 26 日 14:00','蓝桥杯三项作品同一时间截止。多件作品建议错开两到三天上传。']
 ]
 $('main').innerHTML=subhead('2027 日程冲突','输入课程、考试或其他比赛的时间，和已公布场次进行比较。报名及交稿只作提醒。')+
 '<div class="panel padded"><h2>添加个人日程</h2><form id="add"><label>名称<input name="subject" placeholder="例如 高数期末考试" maxlength="55" required></label><label>日期<input name="day" type="date" min="2027-01-01" max="2027-12-31" value="'+(today.startsWith('2027-')?today:'2027-01-01')+'" required></label><label>开始<input name="from" type="time" required></label><label>结束<input name="to" type="time" required></label><button class="primary">添加并检查</button></form>'+
 '<div id="busy">'+busy.map((s,i)=>'<div class="mytime">'+esc(s.name)+'　'+esc(fmt(s.start,true))+'–'+esc(s.end.slice(11))+'<button class="link" data-del="'+i+'">移除</button></div>').join('')+'</div>'+overlaps()+
 '<p class="note">仅保存于本浏览器。按北京时间输入，线下活动请预留交通时间。</p></div>'+
 '<section class="panel padded"><h2>需要错开准备的日期</h2>'+tips.map(([t,h])=>'<div class="pair"><time>'+t+'</time><span>'+h+'</span></div>').join('')+'</section>'+
 '<section class="panel padded"><div class="sectionTitle"><h2>2027 确定日期</h2><button class="outline" data-act="calendar">导出未来日程</button></div>'+entries.map(t=>'<div class="pair"><time>'+esc(humanTime(t.e,t.date))+'</time><div>'+eventLink(t.e)+'　'+esc(t.label)+'</div></div>').join('')+'<p>奇思妙想校选只给出 5 月初前的范围，未放入精确日程。</p></section>'
 $('add').onsubmit=ev=>{ev.preventDefault();const v=Object.fromEntries(new FormData(ev.target));if(!v.subject.trim()||v.to<=v.from)return toast('请填写名称，并让结束时间晚于开始时间。')
 busy.push({name:v.subject.trim(),start:v.day+' '+v.from,end:v.day+' '+v.to,custom:true,id:'p'+Date.now()});persist();schedule()}
}
function winter(){
 $('main').innerHTML=subhead('2027 备赛计划','安排可以提前动手的练习。正式赛程和个人建议分开查看。')+
 '<section class="panel padded steps">'+db.winter.map(w=>'<div class="step"><div><b>'+esc(w.when)+'</b></div><div><h2>'+esc(w.what)+'</h2><p>'+esc(w.how)+'</p><div class="refs">'+w.ids.map(id=>eventLink(byId[id])).join('')+'</div></div></div>').join('')+'</section>'
}
function policy(){
 $('main').innerHTML=subhead('工院推免认定','校级奖项是否计入推免，由学院按申请当年的办法审核。')+
 '<section class="panel padded"><h2>参赛前先确认什么？</h2><p>核对比赛全称、届次、具体赛道、校级奖项设置和专业相关性。全国赛报名通道、校内选拔和校级获奖是三件不同的事。</p><p>重点关注同名比赛、同一作品重复获奖、团队贡献分配和类别上限。校内创新创业实践学分与推免附加绩点分开认定。</p><p>报名后保留官方通知、题目、提交记录、版本历史、获奖证书、签字分工和本人贡献说明。目录对应不明确时，向学院学工组确认。</p><div class="refs">'+ext('https://set.cugb.edu.cn/','工程技术学院')+ext('https://jwc.cugb.edu.cn/xjgl/tmgz/','教务处推免工作')+'</div></section>'+
 '<section class="panel padded"><h2>已经公布的地大校赛</h2>'+all.filter(e=>ready(e)&&e.scope==='校内').map(e=>'<div class="policyrow">'+eventLink(e)+'<span>'+esc(e.schedule)+'</span></div>').join('')+'</section>'
}
function news(){
 const letters=schoolList(),exts=all.filter(external)
 const other=feed.items.filter(i=>i.kind!=='六级'&&i.kind!=='报名')
 const sources=Object.keys(feed.latest||{}),missing=feed.unavailable||[]
 $('main').innerHTML=subhead('校方通知目录',letters.length+' 份校方通知，覆盖 '+all.filter(hasSchool).length+' 个分项。同一份通知中的不同赛道分别保留截止日。')+
 '<div class="panel padded"><div class="sectionTitle"><h2>学校发布的原文</h2><button class="link" data-act="refresh">'+icon('reset')+'重新读取</button></div>'+
 '<p class="note">'+(feed.checkedAt?'最近检查 '+esc(feed.checkedAt.slice(0,16).replace('T',' '))+'（北京时间）':'暂无自动检查记录')+'。'+(missing.length?'部分栏目此次未更新，保留旧记录。'+esc(missing.join('、')):'')+'</p>'+
 letters.map(r=>'<div class="letter"><div><time>'+esc(r.date)+'</time><small>'+esc(r.publisher)+'</small></div><div>'+ext(r.url,r.title)+'<div class="refs">'+r.events.map(e=>'<button data-id="'+e.id+'" class="inlineBtn">'+esc(short(e))+' '+icon('next')+'</button>').join('')+'</div></div></div>').join('')+'</div>'+
 (other.length?'<section class="panel padded"><h2>近期变更与补充</h2>'+other.map(e=>'<div class="pair"><time>'+esc(e.published)+' · '+esc(e.kind)+'</time><div>'+ext(e.url,e.title)+'</div></div>').join('')+'</section>':'')+
 '<section class="panel padded"><h2>主办方已发，未见地大当届报名通知</h2><p class="note">截至最近一次核对，未在已检查的学校公开栏目找到对应报名公告。院系群、校内系统或另发文件可能有更新。</p>'+exts.map(e=>'<div class="policyrow">'+eventLink(e)+ext(e.url,'查看赛事官网')+'</div>').join('')+'</section>'+
 '<section class="panel padded"><h2>自动检查范围</h2><p>'+esc(sources.join('、')||'教务处公开栏目')+'</p><div class="refs">'+ext('https://jwc.cugb.edu.cn/xszq/','教务处学生专区')+ext('https://jwc.cugb.edu.cn/sjcx/xkjs/','学科竞赛')+ext('https://github.com/gaygay-lab/cugb-contests/actions','运行记录')+'</div></section>'
}
function study(){
 const fresh=feed.items.filter(i=>i.kind==='六级')
 $('main').innerHTML=subhead('选课与六级','时间均按北京时间。选课和考试报名单列，不计入竞赛数量。')+
 '<div class="panel padded"><div class="sectionTitle"><h2>2027 春季本科生选课</h2><a class="outline" href="./study.ics" download>'+icon('calendar')+'下载提醒</a></div>'+
 '<p>预选中选机会均等，正选先到先得。进入北地融合门户，依次选择「系统直通车」「教务管理」「学生选课」。</p>'+
 db.study.filter(d=>!d.watch).map(d=>'<div class="studyRow"><b>'+esc(d.name)+'</b><time>'+fmt(d.start)+' – '+fmt(d.end)+'</time><span>'+esc(d.note)+'</span></div>').join('')+
 '<div class="refs">'+ext(db.study[0].url,'教务处选课原文')+ext('https://portal.cugb.edu.cn/','北地融合门户')+ext('https://jwc.cugb.edu.cn/c/2026-12-31/865036.shtml','超星课 · 同期选课，每人限一门')+'</div></div>'+
 '<section class="panel padded"><h2>全国大学英语六级报名</h2>'+
 (fresh.length?fresh.map(n=>'<p>'+ext(n.url,n.title)+(n.schedule&&n.schedule!=='待核'?'<small>'+esc(n.schedule)+'</small>':'')+'</p>').join(''):'<p><b>2027 年地大报名通知尚未查到。</b> 建议 3 月、9 月起留意资格核对和分批报名。日历中的 1、10、14 日是查公告提醒。</p>')+
 '<p>前一轮秋季报名有资格核对和分批开放，考位满即止。请以本届通知核对四级成绩、六级历史成绩、缺考限制、缴费时限。</p>'+
 '<table class="cet"><thead><tr><th>年份</th><th>上半年</th><th>下半年</th></tr></thead><tbody>'+db.cet.map(r=>'<tr><td>'+r.year+'</td>'+r.terms.map(t=>'<td>'+ext(t.url,t.window)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
 '<div class="refs">'+ext('https://jwc.cugb.edu.cn/xszq/','教务处公告')+ext('https://cet-bm.neea.edu.cn/','报名系统')+'</div></section>'
}
function about(){
 show('收录说明','<p>校方通知目录按具体赛事的报名或征集原文计数，一份公告可涉及多个赛道。学校组织报名不一定另设校级奖项。未见校方通知的分项单列。</p><p>报名、交件、考试和初赛结束分别标注。时间按北京时区。24:00 是当天结束，未列时刻的项目建议提前完成。待通知月份只用于提醒查看新公告。</p><p>计划每 6 小时检查学校公开栏目，自动识别的公告可直接打开原文。附件、校内群、正文改动和个别院系通知可能缺失。主办方材料单独核对，变更以最新原文为准。</p><div class="refs"><button class="link" data-go="news">校方通知目录</button><button class="link" data-go="study">查看教务日程</button></div>')
}
function download(){show('表格与日程','<div class="downloads"><a class="primary" href="./calendar.xlsx?v=20270102" download="北地赛历2027-校方通知与参赛排期.xlsx">'+icon('download')+'下载 2027 Excel</a><p>1 月 2 日整理版。含校方原文目录、报名要求和可填写的冲突检查表。</p><a class="outline" href="./study.ics" download>选课与六级提醒</a><p>春季选课阶段已公布。六级为提前查看通知的提醒。</p><button class="outline" data-act="calendar">导出未来竞赛日程</button><p>日期明确的报名、交件和场次。日历文件导入后不会自动同步改期。</p><button class="outline" data-act="allcsv">导出全部分项 CSV</button><p>包含校方公告状态和自动采集的报名记录。</p></div>')}
function knownNotice(i){return db.events.some(e=>e.schoolUrl===i.url)}
function applyUpdates(base,updates){
 const records=base.map(e=>({...e,notices:[]})),fresh=[]
 const seen=new Set()
 for(const i of updates){
  if(i.kind==='六级'||seen.has(i.url))continue
  seen.add(i.url)
  const fixed=records.filter(e=>e.schoolUrl===i.url)
  if(fixed.length){i.target=fixed[0].id;continue}
  const name=i.title.toLowerCase().normalize('NFKC').replace(/\s/g,'')
  const matches=records.filter(e=>e.keywords?.some(s=>new RegExp(s,'i').test(name)))
  for(const e of matches)e.notices.push(i)
  if(i.kind!=='报名'||! /^[a-zA-Z0-9_-]{1,65}$/.test(i.id))continue
  const m=matches.length===1?matches[0]:null
  const deadline=i.endOfDay&&i.deadline?.endsWith(' 00:00')?nextDate(i.deadline,-1):i.deadline||''
  const obj={...i,deadline,id:'n'+i.id,auto:true,name:i.title,scope:'待核',category:m?.category||'新通知',focus:m?.focus||'',slots:[],stage:'校方新通知',schoolUrl:i.url,schoolTitle:i.title,publisher:i.publisher||'教务处',schoolDate:i.published,schoolLevel:'学校已发文',source:'校方',dueType:'报名截止',prep:'请打开校方原文核对报名、缴费与交件要求。',month:Number((deadline||i.published).slice(5,7))}
  if(m&&!m.update&&(waiting(m)||external(m))){
   m.update={...obj,id:m.id,scope:m.scope,schoolNote:'学校已发布相关通知。请对照公告核对具体赛道和报名安排。',notices:m.notices,more:[{title:waiting(m)?'原关注入口':'主办方原文',url:m.url},...(m.more||[])],slots:m.slots,submissions:m.submissions||[],solo:m.solo}
   i.target=m.id
  }else {fresh.push(obj);i.target=obj.id}
 }
 return [...fresh,...records.map(e=>e.update||e)]
}


function csv(items){
 const data=[['年度','校方状态','地大通知标题','学校原文','状态','建议关注月','赛事方向','范围','来源','各项截止','赛程','费用','组队','内容','规则','备赛建议','个人进度','入口','补充来源'],...items.map(e=>[2027,e.schoolLevel,e.schoolTitle,e.schoolUrl,e.stage,e.month,e.name,e.scope,e.source,[...deadlines(e),...(e.submissions||[])].map(d=>d.label.replace(' 24:00','')+' '+humanTime(e,d.date)).join(' / '),e.schedule,e.fee,e.team,e.content,e.rules,e.prep,plans[e.id],e.url,(e.more||[]).map(m=>m.url).join(' ')])]
 const c=v=>'"'+String(v||'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 blobFile('\ufeff'+data.map(row=>row.map(c).join(',')).join('\r\n'),'text/csv;charset=utf-8','北地赛历-2027.csv')
}
function myPlans(){
 const selected=all.filter(e=>plans[e.id])
 visible=selected
 $('main').innerHTML=subhead('我的计划','收藏、进度和个人日程仅保存在当前浏览器。加入计划后仍需按官方通知报名。')+
 '<div class="panel padded"><div class="sectionTitle"><h2>计划参加 '+selected.length+' 项</h2><button class="link" data-go="schedule">检查冲突 '+icon('next')+'</button></div>'+
 (selected.length?selected.map(e=>row(e,true)).join('')+'<div class="dfoot"><button class="outline" data-act="csv">导出计划表</button><button class="primary" data-act="myics">导出计划日历</button></div>':'<div class="blank">在时间线点书签，就能在这里跟踪进度。<br><button class="primary" data-go="events">去选比赛</button></div>')+'</div>'
}
function render(){
 page=routes[location.hash.slice(1)]?location.hash.slice(1):'events'
 nav();({events:timeline,winter,schedule,policy,mine:myPlans,study,news})[page]()
 document.title=routes[page]+' · 北地赛历'
 if(location.hash==='#green')details('green')
}
function blobFile(s,type,name){
 const u=URL.createObjectURL(new Blob([s],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000)
}
function ics(items,future){
 const str=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[;,]/g,m=>'\\'+m)
 const moment=d=>new Date(stamp(d)).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const cal=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Beidi//Calendar//ZH','CALSCALE:GREGORIAN']
 for(const e of items){
  const times=[...deadlines(e),...(e.submissions||[]),...(e.slots||[]).map(s=>({date:s.start,label:s.label,end:s.end}))]
  for(const t of times){
   const d=t.date===e.deadline&&e.endOfDay?nextDate(t.date,1)+' 00:00':t.date;if(!d||(future&&stamp(t.end||d)<Date.now()))continue
   const dateOnly=d.length===10
   cal.push('BEGIN:VEVENT','UID:'+e.id+'-'+times.indexOf(t)+'-'+d.replace(/\D/g,'')+'@beidi-calendar','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
    dateOnly?'DTSTART;VALUE=DATE:'+d.replaceAll('-',''):'DTSTART:'+moment(d),
    dateOnly?'DTEND;VALUE=DATE:'+nextDate(d,1).replaceAll('-',''):'DTEND:'+(t.end?moment(t.end):new Date(stamp(d)+60000).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'),
    'SUMMARY:'+str(short(e)+' · '+t.label),'DESCRIPTION:'+str(e.schedule+'\n'+e.url),'URL:'+e.url,'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',e.id==='s5'&&d==='2027-01-23'?'TRIGGER:-P8D':'TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+str(t.label),'END:VALARM','END:VEVENT')
  }
 }
 if(cal.length===4)return toast('没有可导出的确定日期。')
 cal.push('END:VCALENDAR')
 const enc=new TextEncoder(),fold=s=>{let piece='',out='';for(const c of s){if(enc.encode(piece+c).length>72){out+=piece+'\r\n ';piece=''}piece+=c}return out+piece}
 blobFile(cal.map(fold).join('\r\n')+'\r\n','text/calendar;charset=utf-8','北地赛历2027.ics')
}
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

  if(k.focus){
   const f=filter.focus===k.focus?'':k.focus
   setDefault();filter.focus=f;timeline()
   document.querySelector('.listing').scrollIntoView({block:'start'})
   return
  }
  if(k.scope!==undefined){
   setDefault()
   filter.scope=k.scope;timeline()
   if(el.closest('.hero'))document.querySelector('.listing').scrollIntoView({block:'start'})
   return
  }
  if(k.month!==undefined){filter.month=k.month===filter.month?'':k.month;timeline();return}
  const acts={about,download,close:closeModal,calendar:()=>ics(all,true),myics:()=>ics(visible,false),csv:()=>csv(visible),allcsv:()=>csv(all),reset:()=>{setDefault();timeline()},filter:()=>{filter.wide=!filter.wide;timeline()},future:()=>{setDefault();filter.open=true;filter.sort='due';timeline();$('list').scrollIntoView({block:'start'})},refresh:()=>loadPage(true)}
  if(Object.hasOwn(acts,k.act))acts[k.act]()
 })
 document.addEventListener('input',ev=>{if(ev.target.id==='q'){filter.q=ev.target.value;updateList()}})
 document.addEventListener('change',ev=>{
  const el=ev.target
  if(el.dataset.progress){plans[el.dataset.progress]=el.value;persist();toast('进度已记录')}
  if(el.dataset.check){filter[el.dataset.check]=el.checked;updateList()}
  if(['sort','cat'].includes(el.id)){filter[el.id]=el.value;updateList()}
 })
 $('modal').addEventListener('close',()=>{modalId='';if(location.hash==='#green')history.replaceState(null,'','#events')})
 $('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()})
 window.addEventListener('hashchange',()=>{closeModal();render();scrollTo(0,0)})
}
async function loadPage(refresh=false){
 const get=async p=>{const r=await fetch('./'+p+'.json',{cache:'no-store'});if(!r.ok)throw Error(p);return r.json()}
 try{
  ;[db,feed]=await Promise.all([get('year'),get('feed').catch(()=>feed||{items:[]})])
  now=beijing();today=now.slice(0,10)

  feed.items=feed.items.filter(i=>{
   if(knownNotice(i))return true
   const explicit=/2027年|2027[./-]/.test(i.title)||i.deadline?.startsWith('2027-')||i.schedule?.includes('2027年')
   return explicit||i.published.startsWith('2027-')&&!/202[0568]年/.test(i.title)
  }).map(i=>({...i,deadline:i.deadline?.startsWith('2027-')?i.deadline:''}))
  all=applyUpdates(db.events,feed.items)
  byId=Object.fromEntries(all.map(e=>[e.id,e]))
  for(const [key,id] of Object.entries({'n864824':'mcm','n864443':'w846511','n864837':'green','n864821':'hpc'})){
   if(plans[key]){plans[id]??=plans[key];delete plans[key];persist()}
  }
  render();if(refresh)toast('已读取最近一次检查结果')
 }catch(e){$('main').innerHTML='<div class="blank">未能读取年表，请刷新页面。<br>'+ext('https://jwc.cugb.edu.cn/xszq/','查看教务处')+'</div>';console.error(e)}
}
register()
loadPage()
setInterval(()=>{if(db&&!document.hidden&&page==='events'&&!$('modal').open&&!document.activeElement.closest('input,select,button, a')){today=beijing().slice(0,10);updateList();document.querySelector('aside').outerHTML=upcoming()}},60000)
