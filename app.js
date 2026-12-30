
const $=s=>document.querySelector(s)
const pages={...toolsNav,home:"首页",basics:"认识白癜风",treatment:"治疗方案",research:"研究进展",stories:"真实故事",support:"陪伴指南",life:"日常生活",visit:"就诊清单",about:"关于本站",resources:"资源导航"}
const shapes={
 trials:'<path d="M4 20 20 4M7 8l9 9M4 11l8-8a6 6 0 0 1 9 9l-9 9a6 6 0 1 1-8-10Z"/>',
 cases:'<path d="M2 5h7l2 3h11v12H2zM8 14h8m-4-4v8"/>',
 diary:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
 map:'<path d="M20 10Q20 15 12 22 4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
 review:'<path d="M12 2 3 6v6q1 6 9 10 8-4 9-10V6zM8 12l3 3 5-6"/>',
 search:'<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>',
 list:'<rect width="15" height="18" x="4" y="4" rx="2"/><rect x="8" y="2" width="7" height="4" rx="1" fill="white"/><path d="M8 11h7m-7 5h5"/>',
 arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
 basics:'<path d="M12 6Q6 2 2 4v15q5-2 10 1 5-3 10-1V4q-4-2-10 2v14"/>',
 treatment:'<rect x="2" y="6" width="20" height="15" rx="3"/><path d="M8 6V3h8v3m-7 7h6m-3-3v6"/>',
 research:'<path d="M7 3h10m-8 0v7L3 20q0 1 2 1h14q2 0 2-1l-6-10V3M7 14q2-1 5 0t5 0"/>',
 support:'<path d="M12 21 3 12C-3 4 7-1 12 6c5-7 15-2 9 6Z"/>',
 life:'<path d="M3 21 15 9M6 18Q0 6 21 3q-1 19-15 15"/>',
 stories:'<path d="M4 17a10 9 0 1 1 6 3L3 22zM8 10h9M8 14h6"/>'
}
function icon(k){return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[k]}</svg>`}
const nav=['home','basics','treatment','research','stories','support','life']
$('#nav').innerHTML=nav.map(k=>`<a href="#${k}">${pages[k]}</a>`).join('')
const isMac=/Mac|iPhone|iPad/i.test(navigator.platform||navigator.userAgent||'')
$('#lookup').innerHTML=icon("search")+`<span class="kbd-hint">${isMac?'⌘K':'Ctrl K'}</span>`
if($('#cmdIcon'))$('#cmdIcon').innerHTML=icon("search")
ui.initChrome()
function toggleMenu(open){$('#nav').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',open)}
$('#menu').onclick=()=>toggleMenu(!$('#nav').classList.contains('open'))
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))toggleMenu(false)})
const selected=new Set()
let note='', pair=[0,3], customQuestions=[], qOrder=[]
const emptyBrief=()=>({since:'',area:'',trend:'',treat:''})
let brief=emptyBrief()
let visitNext={date:'',label:''}
let advice=''
let consultMode=false
const answers={}
const briefTrends=['稳定，没明显变化','缓慢变大或变白','明显扩散','说不清楚']
const briefLimits={since:40,area:60,trend:20,treat:100}
const VISIT_KEY='baiyuguang-visit-draft-v1'
const ARCHIVE_KEY='baiyuguang-pending-archive-v1'
const questions=[...prompts,...options.map(o=>o[5])]
const AD_VERIFY_QUESTION='有人向我推荐一种宣称能治白癜风的方法或产品（我可以把资料或照片给医生看），请问它的成分、证据和风险靠谱吗？我适合接触吗？'
const SCENE_PACKS=[
 {key:'first',title:'第一次确诊',desc:'确诊依据 · 分型分期 · 第一步',ids:[0,1,2,3,4],custom:['白癜风会遗传给家人或下一代吗？家人需要做什么检查吗？']},
 {key:'adjust',title:'复诊看效果、调方案',desc:'效果评估 · 维持还是调整',ids:[2,3,4,5,7],custom:['现在用的药和光疗哪些继续、哪些调整或暂停？按什么标准判断有没有效果？']},
 {key:'light',title:'照光（光疗）怎么安排',desc:'UVB / 308 · 红痒漏照 · 家用设备',ids:[],custom:['我的部位和面积更适合医院窄谱 UVB 还是 308 准分子激光？一般按什么节奏评估效果？','照光后发红、发痒或不小心漏照一次，下次该怎么处理？','家用光疗设备适合我的病情吗？如果要在家照，由谁指导参数和记录？']},
 {key:'meds',title:'用药与副作用顾虑',desc:'涂哪里 · 刺激反应 · 联合用药',ids:[5],custom:['这些外用药分别涂哪些部位？眼周、嘴唇和皮薄的地方能不能用？','出现灼热、刺痛、起痘或皮肤变薄等情况时，是继续观察还是尽快复诊？','几种药或药膏能不能同一天用？先后顺序和间隔要注意什么？']},
 {key:'life',title:'备孕哺乳与日常生活',desc:'备孕哺乳 · 饮食运动防晒',ids:[8],custom:['近期有备孕、怀孕或哺乳计划，目前的检查和治疗需要怎么调整？','饮食忌口、运动出汗、游泳和日常防晒，哪些真正有影响、哪些不用过度紧张？']},
 {key:'cost',title:'费用、医保与少跑腿',desc:'费用报销 · 复诊间隔',ids:[4,6],custom:['常用药、外用药和光疗大概怎么收费？哪些能走医保或门诊统筹？']}
]
function scenePackCardHtml(){
 return `<div class="scene-card visit-hide-consult" id="scenePackCard"><div class="between"><h2>按就诊场景一键备题</h2><small class="badge badge-recruiting">保留已选 · 自动去重</small></div><p class="picker-note">不知道从何问起？选一个最接近这次看诊目的的场景，把相关问题先装进清单，再按自己的情况增删或调整顺序。</p><div class="scene-grid">${SCENE_PACKS.map(p=>`<button type="button" class="scene-btn" data-scene="${p.key}"><strong>${esc(p.title)}</strong><small>${p.ids.length+p.custom.length} 题 · ${esc(p.desc)}</small></button>`).join('')}</div></div>`
}
function loadVisitDraft(){
 try{
  const raw=sessionStorage.getItem(VISIT_KEY)
  if(!raw)return
  const d=JSON.parse(raw)
  if(Array.isArray(d.selected))d.selected.forEach(i=>{if(Number.isInteger(i)&&i>=0&&i<questions.length)selected.add(i)})
  if(typeof d.note==='string')note=d.note.slice(0,2000)
  if(typeof d.advice==='string')advice=d.advice.slice(0,1000)
  if(Array.isArray(d.custom))customQuestions=d.custom.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,160)).slice(0,20)
  if(Array.isArray(d.order))qOrder=[...new Set(d.order.filter(i=>Number.isInteger(i)&&selected.has(i)))]
  if(d.brief&&typeof d.brief==='object')for(const k of Object.keys(briefLimits))if(typeof d.brief[k]==='string')brief[k]=d.brief[k].slice(0,briefLimits[k])
  if(d.vnext&&typeof d.vnext==='object'){if(ui.isValidYmd(d.vnext.date))visitNext.date=d.vnext.date;if(typeof d.vnext.label==='string')visitNext.label=d.vnext.label.slice(0,40)}
  if(d.answers&&typeof d.answers==='object'&&!Array.isArray(d.answers)){
   for(const [k,v] of Object.entries(d.answers)){
    if(Object.keys(answers).length>=60)break
    if(typeof v!=='string'||!v.trim())continue
    if(/^\d{1,2}$/.test(k)){if(selected.has(+k))answers[k]=v.slice(0,200)}
    else if(/^c\d{1,2}$/.test(k)){if(+k.slice(1)<customQuestions.length)answers[k]=v.slice(0,200)}
   }
  }
 }catch{}
}
function saveVisitDraft(){
 try{sessionStorage.setItem(VISIT_KEY,JSON.stringify({selected:[...selected],note,advice,custom:customQuestions,order:qOrder,brief,answers,vnext:visitNext}))}catch{}
}
loadVisitDraft()
function orderedIds(){
 return [...qOrder.filter(n=>selected.has(n)),...[...selected].filter(n=>!qOrder.includes(n)).sort((a,b)=>a-b)]
}
function counter(bump){
 const total=selected.size+customQuestions.length
 $('.listLink').innerHTML=icon('list')+'就诊清单'+(total?` <b${bump?' class="bump"':''}>${total}</b>`:'')
 if(bump)setTimeout(()=>$('.listLink b')?.classList.remove('bump'),220)
}
function cite(ids){return `<div class="refs">${ids.split(' ').map(k=>`<a target="_blank" rel="noopener noreferrer" href="${sources[k][1]}">${sources[k][0]} ↗</a>`).join('')}</div>`}
function pagehead(k,desc){return `<section class="pagehead"><div class="narrow"><a href="#home">首页</a>　/　${pages[k]}<h1>${pages[k]}</h1><p>${desc}</p></div></section>`}
function row(k,title,desc){return `<a class="card ${k}" href="#${k}"><div>${icon(k)}</div><h3>${title}</h3><p>${desc}</p><span>${icon('arrow')}</span></a>`}
function home(){return `<section class="hero"><div class="scene">${landscape()}</div><div class="wrap"><div class="intro"><div class="eyebrow">白癜风公益指南</div>
<h1>了解白癜风，<br>我们一起慢慢来<span>。</span></h1>
<p>为患者和亲友整理治疗选择、研究进展与真实经历。<br>从今天最想弄明白的问题开始。</p>
<div class="actions"><a class="btn" href="#basics">从初诊开始 ${icon('arrow')}</a><a class="btn outline" href="#support">${icon('support')} 我想陪伴 TA</a></div></div></div></section>
<section class="launch">${toolLinks()}</section><section class="wrap block"><div class="between"><h2>你想先了解什么？</h2><a class="more" href="#visit">准备就诊清单 ${icon('arrow')}</a></div>
<div class="grid">${row('basics','认识白癜风','症状、分型与常见疑问')}${row('treatment','比较治疗方案','了解适用情况与风险')}${row('research','追踪研究进展','读懂新药与临床试验')}${row('stories','听听他们的故事','患者经历与临床病例')}</div></section>
<section class="band"><div class="wrap duo"><div><div class="between"><h2>近期进展</h2><a class="more" href="#research">全部 ${icon('arrow')}</a></div>${news.slice(0,3).map(([date,tag,title],i)=>`<a class="line" href="#research/${i}"><small>${date}　${tag}</small><b>${title}</b></a>`).join('')}</div><div class="aside"><div class="eyebrow">写给身边的人</div><h2>有时候，先听听就好。</h2><div class="carousel" aria-label="陪伴对话卡片"><div class="carousel-track"><div class="carousel-slide"><blockquote>“今天想让我听你说说，还是一起想想下次见医生要问什么？”</blockquote><small>把节奏交回给对方，而不是急着替她拿主意</small></div><div class="carousel-slide"><blockquote>“不管你决定继续治疗，还是想先休息一阵，我都站在你这边。”</blockquote><small>尊重选择本身，就是很踏实的安全感</small></div><div class="carousel-slide"><blockquote>“我查了一些正规医院和研究资料，你想看的时候我们再一起翻。”</blockquote><small>准备好了再递过去，比不停转发链接更体贴</small></div><div class="carousel-slide"><blockquote>“不用强撑着乐观，觉得累或者委屈的时候，可以直接告诉我。”</blockquote><small>少说“至少不是重病”，多接住此刻的情绪</small></div></div><div class="carousel-controls"><div class="carousel-dots"></div><div class="carousel-arrows"><button type="button" data-dir="prev" aria-label="上一张卡片">‹</button><button type="button" data-dir="next" aria-label="下一张卡片">›</button></div></div></div><a href="#support" class="more" style="margin-top:14px">聊聊陪伴的方式 ${icon('arrow')}</a></div></div></section>
<div class="wrap quick"><a href="#life">${icon('life')} 日常护理与防晒</a><a href="#life/3">如何辨别治疗广告</a><a href="#resources">中英文资源导航</a><a href="白与光.html" download="白与光.html" title="下载后无需联网即可打开">下载离线单文件版</a></div>`}
const intros={basics:"刚发现白斑或刚刚确诊，都可以从这几个问题读起。",life:"关于饮食、防晒、情绪和治疗广告，给日常生活多一点确定感。",support:"给伴侣、家人和朋友的对话示例。可以换成你们平常说话的方式，先听听对方想要什么。",stories:"根据已发表的病例和公开访谈编写的中文导读，均链接至原文。标题为编辑概括，个人经历不能预测疗效。"}
async function copyText(text,title,desc=''){
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text)
  else{
   const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0'
   document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove()
  }
  ui.toast(title,{type:'success',description:desc})
 }catch{ui.toast('复制失败，请手动选择复制',{type:'error'})}
}
function read(k,idx){
 const chars=articles[k].reduce((n,[t,a,b])=>n+t.length+a.length+b.length,0)
 const mins=Math.max(1,Math.round(chars/380))
 return pagehead(k,intros[k])+`<div class="narrow block"><div class="reading-bar">${k==='stories'?'<a href="#cases" class="btn outline">查阅治疗案例库 →</a>':`<small>共 ${articles[k].length} 篇导读 · 预计阅读约 ${mins} 分钟</small>`}<button type="button" class="toggle-all" data-toggle-all="open">展开全部</button></div>${articles[k].map(([title,a,b,r],i)=>{
  const m=k==='support'?(a+b).match(/「([^」]{6,})」/):null
  return `<details id="item${i}" ${i===idx?'open':''}><summary>${title}</summary><p>${a}</p><p>${b}</p>${m?`<button type="button" class="quote-copy" data-copy-quote="${esc(m[1])}">复制这句表达</button>`:''}${k==='life'&&i===3?`<div class="article-ask"><button type="button" class="btn outline" data-ask-q="${esc(AD_VERIFY_QUESTION)}">把「请医生核实疗法/偏方」加入就诊清单</button></div>`:''}${cite(r)}</details>`
 }).join('')}<div class="actions"><a href="#${k==='support'?'life':'treatment'}" class="btn">${k==='support'?'日常生活':'比较治疗方案'} ${icon('arrow')}</a><a class="btn outline" href="#visit">准备就诊清单</a></div></div>`
}
function newsPage(){
 return pagehead('research','选编更新至 2026 年 12 月 27 日。先看资料类型和适用地区，再看结论。')+`<div class="narrow block"><a class="more" href="#trials">筛选全球临床试验与各地获批信息 →</a><br><div class="chips">${['全部','中国大陆','美国','临床试验'].map((t,i)=>`<button data-filter="${i}" aria-pressed="${!i}">${t}</button>`).join('')}</div>${news.map(([d,t,h,a,b,r],i)=>`<article class="news" id="item${i}"><small>${d}　 ·　${t}</small><h2>${h}</h2><p>${a}</p><p class="limit">${b}</p>${cite(r)}</article>`).join('')}<div class="aside"><h3>想查询一项正在进行的试验？</h3><p>在注册库检索「白癜风」或 vitiligo，查看研究阶段、机构、入组条件和更新时间。登记不代表已证实有效，招募状态请联系研究团队确认。</p><div class="refs"><a href="https://www.chictr.org.cn/index.html" target="_blank" rel="noopener">中国临床试验注册中心 ↗</a><a href="https://clinicaltrials.gov/search?cond=Vitiligo" target="_blank" rel="noopener">ClinicalTrials.gov ↗</a></div></div></div>`
}
function qbox(i){return `<label class="q"><input type="checkbox" data-id="${i}" ${selected.has(i)?'checked':''}>${questions[i]}</label>`}
const treatmentPresets=[
 ['外用激素 vs NB-UVB 光疗',0,3],
 ['他克莫司 vs 芦可替尼乳膏',1,2],
 ['NB-UVB vs 308 准分子激光',3,4],
 ['局部用药 vs 观察护理遮盖',0,8]
]
function treatment(){
 return pagehead('treatment','任选两项并排阅读。各方案的目标和证据不同，排列顺序不代表优先级。请和皮肤科医生确认适用性。')+
 `<div class="wrap block"><div class="presets" aria-label="常见对比组合"><small>常见对比：</small>${treatmentPresets.map(([label,a,b],i)=>`<button type="button" data-preset="${i}" aria-pressed="${pair[0]===a&&pair[1]===b}">${label}</button>`).join('')}</div><div class="compare-bar"><div class="compare"><label><div class="compare-label"><small>方案 A</small><span class="badge badge-recruiting" id="kindA"></span></div><select aria-label="方案A" data-side="0">${options.map(([t],i)=>`<option value="${i}" ${i===pair[0]?'selected':''}>${t}</option>`).join('')}</select></label><button type="button" class="swap-btn" id="swapCompare" title="互换方案 A 与 B" aria-label="互换方案 A 与 B">⇄</button><label><div class="compare-label side-b"><small>方案 B</small><span class="badge badge-active" id="kindB"></span></div><select aria-label="方案B" data-side="1">${options.map(([t],i)=>`<option value="${i}" ${i===pair[1]?'selected':''}>${t}</option>`).join('')}</select></label></div></div><div id="fields"></div>
 <div class="actions"><a href="#visit" class="btn">查看就诊清单 ${icon('arrow')}</a><button type="button" class="btn outline" id="bringCompareToVisit">把这两个方案的问题带去问医生</button><a class="more" href="#research">查阅研究进展 ${icon('arrow')}</a></div>
 <h2 class="sub">全部治疗与护理选择</h2><div class="choices">${options.map(([title,kind],i)=>`<button data-option="${i}"><small>${kind}</small><b>${title}</b>${icon('arrow')}</button>`).join('')}</div><p>点选条目可将它放在左栏。费用受地区、治疗面积和医保政策影响，可用清单向医院确认。本站仅列部分选择，不提供处方、剂量或自行照光参数。</p><p class="ask-ad-line">看到宣传里的「包治」「偏方」或别人推荐的疗法拿不准？<button type="button" class="more" id="askVerifyTherapy">把「请医生核实疗法是否靠谱」加入就诊清单</button></p></div>`
}
function fields(){
 if($('#kindA'))$('#kindA').textContent=options[pair[0]][1]
 if($('#kindB'))$('#kindB').textContent=options[pair[1]][1]
 document.querySelectorAll('[data-preset]').forEach((b,i)=>{
  const [,a,bIdx]=treatmentPresets[i]
  b.setAttribute('aria-pressed',pair[0]===a&&pair[1]===bIdx?'true':'false')
 })
 $('#fields').innerHTML=['目标与适用情境','时间与就诊安排','风险与局限','勾选以加入就诊清单','资料来源'].map((label,i)=>`<h3>${label}</h3><div class="compare">${pair.map(n=>`<div>${i===3?qbox(n+prompts.length):i===4?cite(options[n][6]):(i===0?`<strong class="fullName">${options[n][0]}</strong>`:"")+options[n][i+2]}</div>`).join('')}</div>`).join('')
 document.querySelectorAll('select').forEach((s,i)=>s.value=pair[i])
}
function pick(n,side){
 if(pair[1-side]===n)pair.reverse()
 else pair[side]=n
 fields()
}
function priorityHtml(){
 const ids=orderedIds()
 if(!ids.length&&!customQuestions.length)return `<div class="pq-empty">这里会按顺序列出你勾选的问题。点「勾选初诊常问」一键开始，或在下方勾选、添加自己的问题。</div>`
 const ops=(kind,key,idx,len)=>`<div class="pq-ops"><button type="button" data-${kind}="${key}" data-step="-1" aria-label="上移该问题" title="上移" ${idx===0?'disabled':''}>↑</button><button type="button" data-${kind}="${key}" data-step="1" aria-label="下移该问题" title="下移" ${idx===len-1?'disabled':''}>↓</button></div>`
 const ansLine=key=>{const val=answers[key]||'';return `<div class="pq-ans-line"><span class="pq-ans-tag${val.trim()?' has-val':''}">医生答复</span><input type="text" class="pq-ans-input" data-answer-for="${key}" maxlength="200" autocomplete="off" placeholder="诊中速记医生的回答（选填，导出时附在此题下方）" aria-label="该问题的医生答复" value="${esc(val)}"></div>`}
 const rows=ids.map((id,k)=>{const key=String(id);return `<li class="pq-entry"><div class="pq-item"><span class="pq-num">${k+1}</span><div class="pq-text">${esc(questions[id])}${id>=prompts.length?'<small class="pq-tag">方案相关</small>':''}</div>${ops('pmove',id,k,ids.length)}<button type="button" class="pq-del" data-unsel="${id}">移除</button></div>${ansLine(key)}</li>`}).join('')
 const crows=customQuestions.map((q,k)=>{const key='c'+k;return `<li class="pq-entry pq-custom"><div class="pq-item"><span class="pq-num">${ids.length+k+1}</span><div class="pq-text">${esc(q)}<small class="pq-tag">自定义</small></div>${ops('cmove',k,k,customQuestions.length)}<button type="button" class="pq-del" data-del-custom="${k}">移除</button></div>${ansLine(key)}</li>`}).join('')
 return `<ol class="pq-list">${rows}${crows}</ol><p class="pq-hint">这就是导出、打印和给医生看的顺序：用 ↑ ↓ 把最关心的问题排到最前面。看诊时可边听边在「医生答复」栏速记关键词。</p>`
}
function syncVisitUi(){
 const total=selected.size+customQuestions.length
 counter()
 if($('#count'))$('#count').textContent=`已选 ${total} 条`
 if($('#priorityBox'))$('#priorityBox').innerHTML=priorityHtml()
 if($('#treatQSummary'))$('#treatQSummary').textContent=`具体治疗方案问题（已选 ${[...selected].filter(n=>n>=prompts.length).length} / ${options.length}）`
 document.querySelectorAll('input[data-id]').forEach(el=>{el.checked=selected.has(+el.dataset.id)})
 syncConsultMeter()
}
function consultStats(){
 const keys=[...orderedIds().map(String),...customQuestions.map((_,k)=>'c'+k)]
 return {done:keys.filter(k=>(answers[k]||'').trim()).length,total:keys.length}
}
function syncConsultMeter(){
 const card=$('#briefCard');if(card)card.classList.toggle('brief-empty',!briefHasContent())
 if(!consultMode)return
 const {done,total}=consultStats()
 if($('#consultDone'))$('#consultDone').textContent=done
 if($('#consultTotal'))$('#consultTotal').textContent=total
 if($('#consultMeterFill'))$('#consultMeterFill').style.width=(total?Math.round(done*100/total):0)+'%'
}
function consultBarHtml(){
 const {done,total}=consultStats()
 const pct=total?Math.round(done*100/total):0
 return `<div class="consult-bar" id="consultBar" role="region" aria-label="诊中速记工具栏"><div class="consult-bar-top"><div><strong>诊中速记模式</strong><span class="consult-count">已记答复 <b id="consultDone">${done}</b> / <b id="consultTotal">${total}</b> 题</span></div><button type="button" class="btn outline" id="consultExit">退出速记</button></div><div class="consult-meter" aria-hidden="true"><i id="consultMeterFill" style="width:${pct}%"></i></div><div class="consult-bar-actions"><button type="button" class="btn outline" id="consultNextBlank">跳到下一题未答</button><span class="consult-tip">已隐藏勾选框和排序按钮；在答复框按 Enter 跳到下一题，全部答完会跳到「医嘱速记」。</span></div></div>`
}
function focusBlankAnswer(){
 const inputs=[...document.querySelectorAll('#priorityBox [data-answer-for]')]
 const target=inputs.find(el=>!(el.value||'').trim())
 if(target){target.scrollIntoView({block:'center',behavior:'instant'});target.focus({preventScroll:true});return true}
 const adv=$('#visitAdvice')
 if(adv){adv.scrollIntoView({block:'center',behavior:'instant'});adv.focus({preventScroll:true})}
 ui.toast('所有问题都已记下答复，可补充下方医嘱速记',{type:'success',id:'consult-all-done',duration:2400})
 return false
}
function briefHasContent(){return !!(brief.since.trim()||brief.area.trim()||brief.trend.trim()||brief.treat.trim())}
function briefSentence(){
 const s=brief.since.trim()||'（时间待补充）'
 const a=brief.area.trim()||'（部位待补充）'
 const t=brief.trend.trim()||'近期变化情况待补充'
 const m=brief.treat.trim()||'未填写（如无治疗可写「暂未治疗」）'
 return `${s}发现${a}出现白斑，${t}；正在或曾经用过的治疗：${m}。`
}
function syncBriefUi(){
 if($('#briefPreview'))$('#briefPreview').textContent=briefHasContent()?briefSentence():'填上面任意几项后，这里会实时拼成一句给医生看的病情概述，放在清单最开头。'
 const bc=$('#briefCard');if(bc)bc.classList.toggle('brief-empty',!briefHasContent())
 document.querySelectorAll('#briefTrend [data-trend]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.trend===brief.trend&&brief.trend!=='')))
}
function visit(){
 const total=selected.size+customQuestions.length
 const optSel=[...selected].filter(n=>n>=prompts.length).length
 return pagehead('visit','先花 30 秒写一句病情速览，再把最想问的问题按重要程度排好。内容仅在当前标签页会话内暂存，关闭前请复制或导出。')+`<section class="narrow block visit-root${consultMode?' consult-mode':''}" id="visitRoot">
 <div class="brief-card${briefHasContent()?'':' brief-empty'}" id="briefCard"><div class="between"><h2>30 秒病情速览</h2><small class="badge badge-recruiting">选填 · 给医生看的开场白</small></div>
 <p class="picker-note">门诊时间通常只有几分钟。医生最先想知道「多久了、在哪、最近长得快不快、用过什么」，填下面几空会自动生成一句话放在清单最前面。</p>
 <div class="brief-grid">
  <label>大概什么时候发现的<input type="text" id="briefSince" maxlength="40" autocomplete="off" placeholder="例如：2025 年春天 / 3 个月前" value="${esc(brief.since)}"></label>
  <label>主要在哪个部位<input type="text" id="briefArea" maxlength="60" autocomplete="off" placeholder="例如：左手手背、右侧眉毛" value="${esc(brief.area)}"></label>
 </div>
 <div class="brief-trend-row"><span class="brief-label">最近 3 个月的变化</span><div class="chips" id="briefTrend">${briefTrends.map(t=>`<button type="button" data-trend="${t}" aria-pressed="${brief.trend===t}">${t}</button>`).join('')}</div></div>
 <label class="brief-treat-label">正在用或以前用过的治疗 / 药物<input type="text" id="briefTreat" maxlength="100" autocomplete="off" placeholder="例如：正在照 308，外涂他克莫司；去年口服过激素（没用过就写暂未治疗）" value="${esc(brief.treat)}"></label>
 <p class="brief-preview" id="briefPreview">${briefHasContent()?esc(briefSentence()):'填上面任意几项后，这里会实时拼成一句给医生看的病情概述，放在清单最开头。'}</p>
 </div>
 ${scenePackCardHtml()}
 ${consultMode?consultBarHtml():''}
 <div class="between visit-q-head"><h2>${consultMode?'按顺序逐题速记':'我的提问顺序'}</h2><div class="actions" style="margin:0;gap:8px"><button type="button" class="toggle-all" id="consultToggle" aria-pressed="${consultMode}">${consultMode?'返回编辑':'进入诊中速记'}</button><button type="button" class="toggle-all" id="pickStarter">勾选初诊常问</button><strong id="count" aria-live="polite">已选 ${total} 条</strong></div></div>
 <div class="pq-box" id="priorityBox">${priorityHtml()}</div>
 <h3 class="sub visit-hide-consult">常见就诊问题（勾选加入）</h3>
 ${prompts.map((_,i)=>qbox(i).replace('class="q"','class="q visit-hide-consult"')).join('')}
 <div class="visit-hide-consult"><details class="treat-q-picker" id="treatQPicker" ${optSel?'open':''}><summary id="treatQSummary">具体治疗方案问题（已选 ${optSel} / ${options.length}）</summary><p class="picker-note">也可以去<a href="#treatment">治疗对比页</a>边比较边勾选。取消勾选后问题会从这里移除。</p>${options.map((_,i)=>qbox(i+prompts.length)).join('')}</details></div>
 <h3 class="sub visit-hide-consult">自己想额外问医生的问题</h3>
 <div class="custom-q-form visit-hide-consult"><input type="text" id="customQInput" maxlength="160" autocomplete="off" placeholder="例如：近期备孕/哺乳需要注意什么？"><button type="button" class="btn outline" id="addCustomQ">＋ 添加到清单</button></div>
 <h3 class="sub visit-hide-consult"><label for="note">补充记录</label></h3><p class="picker-note visit-hide-consult">已解锁日记？可以在<a href="#diary">私人日记</a>里把近期记录整理成摘要带入这里。</p><textarea id="note" class="visit-hide-consult" maxlength="2000" autocomplete="off" placeholder="例如首次发现的时间、近期变化、用过的药和自己的顾虑。不必填写姓名和联系方式。"></textarea>
 <div class="advice-block" id="adviceBlock"><h3 class="sub"><label for="visitAdvice">医嘱速记（按医生说的原话记）</label></h3><p class="picker-note">把医生交代的用药安排、复查项目和注意事项记在这里，导出、打印和归档时会写进「医生建议」栏。只作记录，具体用法以处方和医生交代为准。</p><textarea id="visitAdvice" maxlength="1000" autocomplete="off" placeholder="例如：医生交代……（记关键词即可，不必逐字）"></textarea></div>
 <p>导出文件为明文，请妥善保管。共用设备上请留意下载记录。</p>
 <div class="actions"><button class="btn" id="copyList">一键复制清单</button><button class="btn outline" id="save">导出清单 .txt</button><button id="print" class="btn outline">打印清单</button><button id="reset">清空</button></div><p id="status" role="status"></p>
 <div class="next-card" id="visitNextCard"><div class="between"><h3>复诊日历提醒与小结归档</h3><small class="badge badge-recruiting">本地运行</small></div>
 <p class="picker-note">医生约了复诊日期？下载 .ics 日历文件用手机或电脑自带日历打开，含提前一天提醒（无需解锁日记）。想把本次速览和医生答复留到下次复诊对照？可归档到本机加密日记。</p>
 <div class="next-grid"><label>复诊日期<input type="date" id="visitNextDate" value="${esc(visitNext.date)}"></label><label>备注（选填）<input type="text" id="visitNextLabel" maxlength="40" autocomplete="off" placeholder="例如：左手照光复诊" value="${esc(visitNext.label)}"></label></div>
 <div class="actions" style="margin-top:10px"><button type="button" class="btn outline" id="visitNextIcs">下载复诊日历 .ics</button><button type="button" class="btn" id="archiveVisitBtn">存入加密日记</button></div>
 <p class="archive-hint-note">归档需跳转到私人日记解锁并二次确认后才会写入，保存为「复诊」类型文字记录，不含照片。</p></div>
 ${cite('mayo')}</section><pre id="paper"></pre>`
}
function output(){
 if(!selected.size&&!customQuestions.length&&!note.trim()&&!advice.trim()&&!briefHasContent()){$('#status').textContent="请先勾选问题、添加自定义问题、填写病情速览或补充记录。";return ''}
 const today=ui.todayStr()
 const allQ=[...orderedIds().map(i=>questions[i]),...customQuestions]
 const lines=[
  `白与光 · 皮肤科就诊清单（${today}）`,
  '========================================',
  ''
 ]
 if(briefHasContent())lines.push('【病情速览】',briefSentence(),'')
 if(allQ.length){
  const qa=[...orderedIds().map(id=>({q:questions[id],a:(answers[String(id)]||'').replace(/\s+/g,' ').trim()})),...customQuestions.map((q,k)=>({q,a:(answers['c'+k]||'').replace(/\s+/g,' ').trim()}))]
  lines.push(...qa.flatMap((it,n)=>it.a?[`☐ ${n+1}. ${it.q}`,`   医生答复：${it.a}`]:[`☐ ${n+1}. ${it.q}`]),'')
 }
 else lines.push('（本次未勾选具体问题）','')
 lines.push(
  note.trim()?'【补充记录】\n'+note.trim()+'\n':'',
  '【医生建议与复诊时间】',
  ...(advice.trim()?advice.trim().split(/\r?\n/).map(l=>l.trim()).filter(Boolean):['________________________________________','________________________________________']),
  '下次复诊日期：'+(visitNext.date||'__________________________')
 )
 return lines.join('\n')
}
function addCustomQuestionsOnce(list){
 const added=[],skippedDup=[],skippedCap=[]
 for(const raw of list){
  const q=String(raw||'').replace(/\s+/g,' ').trim().slice(0,160)
  if(!q)continue
  if(customQuestions.some(x=>x.trim()===q)||added.includes(q)){skippedDup.push(q);continue}
  if(customQuestions.length+added.length>=20){skippedCap.push(q);continue}
  added.push(q)
 }
 if(added.length){customQuestions.push(...added);saveVisitDraft()}
 return {added,skippedDup,skippedCap,skipped:[...skippedDup,...skippedCap]}
}
function applyScenePack(key){
 const pack=SCENE_PACKS.find(p=>p.key===key)
 if(!pack)return
 const had=new Set(selected)
 const validIds=pack.ids.filter(i=>Number.isInteger(i)&&i>=0&&i<questions.length)
 const newIds=validIds.filter(i=>!had.has(i))
 pack.ids.forEach(i=>{if(Number.isInteger(i)&&i>=0&&i<questions.length)selected.add(i)})
 const res=addCustomQuestionsOnce(pack.custom)
 saveVisitDraft()
 if($('#priorityBox'))syncVisitUi()
 counter(true)
 const addedCount=newIds.length+res.added.length
 const skippedCount=validIds.length-newIds.length+res.skippedDup.length
 const capNote=res.skippedCap.length?`（另有 ${res.skippedCap.length} 条场景补充题因自定义已达 20 条上限未加入）`:''
 if($('#status')){
  $('#status').textContent=addedCount
   ?`已按「${pack.title}」场景加入 ${addedCount} 条问题${res.added.length?`（含 ${res.added.length} 条场景补充题）`:''}${skippedCount?`，自动跳过 ${skippedCount} 条已在清单中的重复项`:''}。${capNote}可在上方调整顺序。`
   :res.skippedCap.length
    ?`已按「${pack.title}」勾选场景常见题。${capNote}`
    :`「${pack.title}」场景的问题已经全部在清单里了，可直接调整顺序或进入诊中速记。`
 }
 ui.toast(addedCount?`已加入「${pack.title}」场景问题`:(res.skippedCap.length?'自定义问题已达 20 条上限':'该场景问题已在清单中'),{type:addedCount?'success':'info',id:'scene-pack',description:addedCount?`新增 ${addedCount} 条${skippedCount?`，跳过 ${skippedCount} 条重复`:''}${res.skippedCap.length?`，${res.skippedCap.length} 条补充题因满 20 条未加`:''}`:(res.skippedCap.length?'可先在清单里移除一些自定义问题再试':'无需重复添加')})
}
function offerCustomQuestion(q){
 const clean=String(q||'').replace(/\s+/g,' ').trim().slice(0,160)
 if(!clean)return
 const res=addCustomQuestionsOnce([clean])
 counter(res.added.length>0)
 if($('#priorityBox'))syncVisitUi()
 if(res.added.length){
  if($('#status'))$('#status').textContent=`已加入 1 条问题（当前清单共 ${selected.size+customQuestions.length} 条）。`
  ui.toast('已加入就诊清单',{type:'success',description:clean.slice(0,36)+(clean.length>36?'…':''),id:'ask-q',action:{label:'查看清单',onClick:()=>{location.hash='visit'}},duration:4200})
 }else{
  const isCap=res.skippedCap.length>0
  ui.toast(isCap?'自定义问题已达 20 条上限':'这个问题已在清单里了',{type:'info',id:'ask-q-dup',description:isCap?'可先移除一些自定义问题，再回来添加':clean.slice(0,36)+(clean.length>36?'…':''),action:{label:'查看清单',onClick:()=>{location.hash='visit'}},duration:3600})
 }
}
function bringDiaryToVisit(text,nextDate){
 const base=note.split(/(?:^|\n\n)【(?:日记复诊摘要|复诊备战摘要)/)[0].trim()
 note=((base?base+'\n\n':'')+text).slice(0,2000)
 if(ui.isValidYmd(nextDate))visitNext.date=nextDate
 saveVisitDraft()
 if(location.hash==='#visit')render()
 else location.hash='visit'
 setTimeout(()=>ui.toast('日记复诊摘要已带入',{type:'success',description:'已放入就诊清单的补充记录，日记已自动锁定'}),120)
}
function buildVisitArchive(){
 const parts=[]
 if(briefHasContent())parts.push('病情速览：'+briefSentence())
 if(advice.trim())parts.push('医嘱速记：'+advice.trim().replace(/\s+/g,' '))
 const qa=[...orderedIds().map(id=>({q:questions[id],a:(answers[String(id)]||'').replace(/\s+/g,' ').trim()})),...customQuestions.map((q,k)=>({q,a:(answers['c'+k]||'').replace(/\s+/g,' ').trim()}))]
 if(qa.length)parts.push('就诊问答：\n'+qa.map((it,n)=>`${n+1}. ${it.q}\n   医生答复：${it.a||'（未记录）'}`).join('\n'))
 if(note.trim())parts.push('补充记录：'+note.trim())
 if(visitNext.date&&ui.isValidYmd(visitNext.date))parts.push('下次复诊日期：'+visitNext.date)
 if(!parts.length)return null
 return {
  area:(brief.area.trim()||'门诊复诊').slice(0,60),
  note:('【就诊小结归档】\n'+parts.join('\n\n')).replace(/\u0000/g,'').slice(0,4000),
  next:ui.isValidYmd(visitNext.date)?visitNext.date:'',
  savedAt:ui.todayStr()
 }
}
function resourcePage(){
 return pagehead('resources','筛选感兴趣的内容，点标题在新窗口打开原始资料。各机构的服务地区和资格以其公告为准。')+
 '<div class="narrow block"><div class="chips">'+['全部',...new Set(resources.map(r=>r.topic))].map((t,i)=>`<button data-topic="${t}" aria-pressed="${i===0}">${t}</button>`).join('')+'</div><label class="q"><input type="checkbox" id="language">只看中文资料</label><p id="total" role="status">共 '+resources.length+' 条</p>'+
 resources.map((r,i)=>`<article class="news" id="item${i}"><small>${r.detail}</small><h3><a target="_blank" rel="noopener noreferrer" href="${r.url}">${r.title} ↗</a></h3><p>${r.desc}</p></article>`).join('')+'</div>'
}
function filterResources(){
 const topic=$('[data-topic][aria-pressed=true]').dataset.topic
 let count=0
 document.querySelectorAll('.news').forEach((el,i)=>{
  const r=resources[i]
  el.hidden=(topic!=='全部'&&r.topic!==topic)||($('#language').checked&&r.lang==='en')
  if(!el.hidden)count++
 })
 $('#total').textContent='共 '+count+' 条'
}
function about(){
 return pagehead('about','为白癜风患者和亲友整理可靠、易读、能带去就诊的资料。')+`<section class="narrow block"><h2>阅读前请了解</h2><p>这是一个独立公益科普网站，免费阅读，不接广告、挂号分成或药品销售。它不代表医院或注册公益机构。插画人物为虚构形象。</p><h3>资料如何整理</h3><p>截至 2026 年 12 月 27 日，根据专业协会资料、研究论文和监管文件等公开资料整理。各页附出处，研究与个人故事分开标识。内容由 AI 辅助整理，审校进度见医学审核页，不提供诊断或个体治疗建议。更新依靠人工核对。</p><h3>隐私与使用</h3><p>搜索和清单在本页处理。关注试验的编号只保存在本机浏览器，不上传，可随时取消关注或清除浏览器数据。日记通过浏览器 Web Crypto 使用 PBKDF2-SHA256（60 万次）及 AES-GCM 加密，密文存入 IndexedDB。请在可信设备上使用，存储可能被浏览器清理。主动刷新试验时仅向 ClinicalTrials.gov 查询公开登记号。导出和打印可能在使用的设备上留下记录。打开外部资料后适用对方的隐私政策。</p><a class="more" href="#resources">浏览资料目录</a><h3>没网或网页打不开时</h3><p>如果当前网络访问 GitHub Pages 不稳定，可以把完整的单文件离线版下载到手机文件、电脑桌面或微信文件助手里。下载后用浏览器打开，科普、方案对比、地图与清单全部离线可用；单文件版里记日记同样只存在那台设备本机。</p><p><a class="btn outline" href="白与光.html" download="白与光.html">下载单文件离线版（白与光.html）</a></p></section>`
}
function render(){
 diary.stop()
 $('#main').onclick=null
 const [raw,id]=location.hash.slice(1).split('/')
 const k=Object.hasOwn(pages,raw)?raw:'home'
 const idx=/^\d+$/.test(id)?+id:0
 if(k==='treatment'&&id&&options[idx]){pair[0]=idx;if(pair[1]===idx)pair[1]=idx?0:3}
 const views={trials:trialsPage,cases:casesPage,map:mapPage,diary:diaryPage,review:reviewPage,home,treatment,research:newsPage,visit,about,resources:resourcePage}
 $('#main').innerHTML=Object.hasOwn(views,k)?views[k]():read(k,idx)
 if(k!=='home')$('#main').insertAdjacentHTML('afterbegin',`<div class="launch">${toolLinks()}</div>`)
 const init={trials:initTrials,map:initMap,diary:diary.init,review:initReview,cases:initCases}
 if(Object.hasOwn(init,k))init[k](/^(?:(?:site)?NCT\d{8}|\d+)$/.test(id)?id:undefined)
 if(k==='home')ui.bindCarousel($('.carousel'))
 if(k==='treatment')fields()
 if(k==='visit'){$('#note').value=note;$('#visitAdvice').value=advice}
 else consultMode=false
 document.body.classList.toggle('consult-mode-active',k==='visit'&&consultMode)
 for(const a of document.querySelectorAll('nav a'))a.setAttribute('aria-current',a.hash==='#'+k?'page':'false')
 document.title=pages[k]+' · 白与光｜白癜风公益指南'
 counter()
 $('#main').focus({preventScroll:true})
 window.scrollTo({top:0,behavior:'instant'})
 const anchor=document.getElementById('item'+(k==='trials'?id:idx))
 if(id&&anchor)anchor.scrollIntoView()
 if(k==='map'&&id?.startsWith('site'))$('#studySites').scrollIntoView()
}
const index=Object.entries(articles).flatMap(([k,a])=>a.map((r,i)=>[k,i,r]))
index.push(...options.map((r,i)=>['treatment',i,r]),...news.map((r,i)=>['research',i,[r[2],r[0],r[1],r[3],r[4]]]),['visit','',['就诊清单',...prompts]])
index.push(...resources.map((r,i)=>["resources",i,[r.title,r.desc]]))
index.push(...Object.keys(toolsNav).map(k=>[k,'',[toolsNav[k]]]),...clinicalCases.map((r,i)=>['cases',i,r]),...snapshot.trials.map(t=>['trials',t.id,[t.name+' · '+t.id,t.title]]),...centers.map((c,i)=>['map',i,[c.name,c.region,c.city]]))
const modal=$('#search'),input=$('#search input')
let cmdActive=0
function setCmdActive(idx){
 const items=[...$('#results').querySelectorAll('a[role="option"]')]
 if(!items.length){cmdActive=-1;input.removeAttribute('aria-activedescendant');return}
 cmdActive=(idx+items.length)%items.length
 items.forEach((a,i)=>{
  a.classList.toggle('cmd-active',i===cmdActive)
  a.setAttribute('aria-selected',i===cmdActive?'true':'false')
 })
 const cur=items[cmdActive]
 input.setAttribute('aria-activedescendant',cur.id)
 cur.scrollIntoView({block:'nearest'})
}
const quickActions=[
 ['visit','','准备皮肤科就诊清单'],
 ['diary','','打开私人加密日记'],
 ['treatment','','并排对比两种治疗方案'],
 ['trials','','追踪全球临床试验与新药'],
 ['map','','查找全国公立医院皮肤科']
]
const commonLinks=[
 ['treatment','','治疗对比与方案选择'],
 ['research','','近期科研与获批进展'],
 ['stories','','患者真实故事与病例'],
 ['support','','写给伴侣与家人的陪伴指南'],
 ['cases','','文献治疗案例库'],
 ['about','','关于本站与离线下载']
]
const cmdLink=(k,i,title,cat,markTerms=[],snippet='',optId='cmd-opt')=>{
 const href='#'+k+(i!==''&&i!==undefined?'/'+i:'')
 return `<a role="option" id="${optId}" tabindex="-1" aria-selected="false" href="${href}"><span class="cmd-text"><span class="cmd-title">${markTerms.length?highlightText(title,markTerms):esc(title)}</span>${snippet?`<span class="cmd-snippet">${snippet}</span>`:''}</span><small>${esc(cat||pages[k])}</small></a>`
}
const synonymGroups=[['照光','光疗','紫外线'],['308nm','308','准分子'],['白斑病','白癜疯','白癜风'],['女朋友','男朋友','爱人','老婆','老公','伴侣','家属'],['他克莫司','吡美莫司'],['芦可替尼','鲁可替尼','ruxolitinib'],['jak','jak抑制剂','乌帕替尼','芦可替尼'],['传染','遗传'],['报销','医保','费用','价格'],['挂号','医院','就医','门诊'],['乳膏','药膏','软膏','外用药']]
function normQuery(s){return String(s||'').toLowerCase().replace(/308\s*nm/g,'308').replace(/[，、,]+/g,' ').replace(/\s+/g,' ').trim()}
function expandToken(tok){
 const set=new Set([tok])
 for(const g of synonymGroups)if(g.some(w=>tok===w||(w.length>=2&&tok.includes(w))||tok.length>=2&&w.includes(tok)&&tok.length>=3)){g.forEach(w=>set.add(w))}
 return [...set]
}
function highlightText(text,terms){
 const s=String(text),low=s.toLowerCase(),ranges=[]
 for(const raw of terms){const t=String(raw||'').toLowerCase();if(!t)continue;let from=0;while(from<low.length){const at=low.indexOf(t,from);if(at<0)break;ranges.push([at,at+t.length]);from=at+t.length}}
 if(!ranges.length)return esc(s)
 ranges.sort((a,b)=>a[0]-b[0])
 const merged=[]
 for(const r of ranges){if(merged.length&&r[0]<=merged[merged.length-1][1])merged[merged.length-1][1]=Math.max(merged[merged.length-1][1],r[1]);else merged.push(r)}
 let out='',pos=0
 for(const [a,b] of merged){out+=esc(s.slice(pos,a))+'<mark>'+esc(s.slice(a,b))+'</mark>';pos=b}
 return out+esc(s.slice(pos))
}
function bodyFields(k,r){
 if(k==='treatment')return r.slice(1,6).map(String)
 if(Object.hasOwn(articles,k))return r.slice(1,3).map(String)
 return r.slice(1).filter(s=>typeof s==='string'&&s.trim()&&!s.split(/\s+/).every(w=>Object.hasOwn(sources,w)))
}
function snippetFor(body,terms){
 body=String(body||'')
 if(!body)return ''
 const low=body.toLowerCase()
 let hit=-1,hitLen=0
 for(const t of terms){if(!t)continue;const at=low.indexOf(t.toLowerCase());if(at>=0&&(hit<0||at<hit)){hit=at;hitLen=t.length}}
 if(hit<0)return body.slice(0,68)+(body.length>68?'…':'')
 const start=Math.max(0,hit-20),end=Math.min(body.length,Math.max(hit+hitLen+44,start+60))
 return (start>0?'…':'')+highlightText(body.slice(start,end),terms)+(end<body.length?'…':'')
}
const searchIndex=index.map((entry,order)=>{
 const [k,i,r]=entry
 const alias=(k==='support'?'伴侣 家属 陪伴 爱人 恋爱 ':k==='treatment'&&i===4?'308 308nm 准分子 ':k==='treatment'&&i===3?'nb-uvb uvb 光疗 照光 ':'')
 const body=bodyFields(k,r).join(' ')
 return {k,i,r,body,order,title:String(r[0]||''),titleLow:String(r[0]||'').toLowerCase(),hay:(pages[k]+' '+alias+r[0]+' '+body).toLowerCase()}
})
function results(){
 const raw=normQuery(input.value),terms=raw?raw.split(' ').filter(Boolean).slice(0,6):[],markTerms=[...new Set(terms.flatMap(t=>[t]))]
 let html=''
 if(!terms.length){
  html=`<div class="cmd-group" id="cmd-g0" role="presentation">快捷操作</div><div role="group" aria-labelledby="cmd-g0">`+quickActions.map(([k,i,label],n)=>cmdLink(k,i,label,pages[k],[],'',`cmd-opt-${n}`)).join('')+`</div>`
  html+=`<div class="cmd-group" id="cmd-g1" role="presentation">常用入口</div><div role="group" aria-labelledby="cmd-g1">`+commonLinks.map(([k,i,label],n)=>cmdLink(k,i,label,pages[k],[],'',`cmd-opt-${n+quickActions.length}`)).join('')+`</div>`
  $('#results').innerHTML=html
  setCmdActive(0)
  return
 }
 const groupOrder=['治疗方案','科普、进展与故事','全球新药与临床试验','全国就医地图','实用工具']
 const groupOf=k=>k==='treatment'?'治疗方案':k==='trials'?'全球新药与临床试验':k==='map'?'全国就医地图':Object.hasOwn(toolsNav,k)||k==='visit'?'实用工具':'科普、进展与故事'
 const matched=[]
 for(const it of searchIndex){
  let ok=true,score=0
  for(const t of terms){
   const alts=expandToken(t),bestAlt=alts.find(a=>it.titleLow===a)
   if(!it.hay.includes(t)&&!alts.some(a=>it.hay.includes(a))){ok=false;break}
   if(bestAlt)score+=120
   else if(it.titleLow===t)score+=100
   else if(it.titleLow.startsWith(t))score+=70
   else if(it.titleLow.includes(t))score+=45
   else if(String(it.r[1]||'').toLowerCase().includes(t))score+=24
   else if(it.hay.includes(t))score+=14
   else score+=8
  }
  if(ok){
   if(raw.length>1&&it.titleLow.includes(raw))score+=30
   matched.push({it,score,g:groupOf(it.k)})
  }
 }
 if(!matched.length){
  $('#results').innerHTML=`<p class="cmd-empty">没有找到「${esc(input.value.trim())}」相关的内容。可以少输几个字，或试试「光疗」「JAK」「防晒」「费用」「伴侣」。</p>`
  cmdActive=-1;input.removeAttribute('aria-activedescendant')
  return
 }
 let shown=0;const totalMatched=matched.length,maxShow=40
 for(const g of groupOrder){
  const items=matched.filter(m=>m.g===g).sort((a,b)=>b.score-a.score||a.it.order-b.it.order)
  if(!items.length)continue
  html+=`<div class="cmd-group" role="presentation">${g}（${items.length}）</div>`
  for(const {it} of items){
   if(shown>=maxShow)break
   const snippet=snippetFor(it.body,markTerms)
   html+=cmdLink(it.k,it.i,it.title,pages[it.k],markTerms.filter(t=>it.titleLow.includes(t.toLowerCase())),snippet,`cmd-opt-${shown}`)
   shown++
  }
 }
 if(matched.length>shown)html+=`<p class="cmd-more-hint">还有 ${matched.length-shown} 条相关结果未显示，多输入一个词（如部位、药名或「费用」）可以更准。</p>`
 $('#results').innerHTML=html
 setCmdActive(0)
}
function openCommand(){input.value='';results();if(!modal.open)modal.showModal();input.setAttribute('aria-expanded','true');input.focus()}
function closeCommand(){
 input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')
 if(modal.open)modal.close()
}
$('#lookup').onclick=openCommand
input.oninput=results
$('#cancel').onclick=()=>closeCommand()
modal.onclick=e=>{if(e.target===modal||e.target.closest('a'))closeCommand()}
modal.addEventListener('cancel',e=>{e.preventDefault();closeCommand()})
modal.addEventListener('close',()=>{input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')})
modal.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();closeCommand();return}
 if(e.key==='ArrowDown'){e.preventDefault();setCmdActive(cmdActive+1)}
 else if(e.key==='ArrowUp'){e.preventDefault();setCmdActive(cmdActive-1)}
 else if(e.key==='Home'){e.preventDefault();setCmdActive(0)}
 else if(e.key==='End'){e.preventDefault();setCmdActive(9999)}
 else if(e.key==='Enter'){
  const active=$('#results a.cmd-active')||$('#results a')
  if(active){e.preventDefault();active.click()}
 }
})
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCommand();return}
 if(e.key==='/'&&!modal.open&&!document.activeElement?.isContentEditable&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){e.preventDefault();openCommand();return}
 if(e.key==='Escape')toggleMenu(false)
})
document.addEventListener('change',e=>{
 const t=e.target
 if(t.id==="language")filterResources()
 if(t.id==='visitNextDate'){visitNext.date=ui.isValidYmd(t.value)?t.value:'';saveVisitDraft()}
 if(t.matches('[data-side]'))pick(+t.value,+t.dataset.side)
 if(t.matches('[data-id]')){
  const n=+t.dataset.id
  if(t.checked)selected.add(n);else selected.delete(n)
  saveVisitDraft()
  if($('#count')){
   syncVisitUi()
   $('#status').textContent=t.checked?`已加入清单（排在第 ${orderedIds().indexOf(n)+1} 位），可在上方调整顺序。`:'已从清单移除。'
  }else{
   counter(true)
   const total=selected.size+customQuestions.length
   ui.toast(t.checked?`已加入就诊清单（共 ${total} 条）`:'已从就诊清单移除',{type:t.checked?'success':'info',duration:2600,id:'visit-toggle',action:t.checked?{label:'查看清单',onClick:()=>{location.hash='visit'}}:null})
  }
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='note'){note=e.target.value;saveVisitDraft()}
 if(e.target.id==='visitAdvice'){advice=e.target.value.slice(0,1000);saveVisitDraft()}
 if(e.target.matches('[data-answer-for]')){const k=e.target.dataset.answerFor;answers[k]=e.target.value.slice(0,200);saveVisitDraft();const tag=e.target.parentElement?.querySelector('.pq-ans-tag');if(tag)tag.classList.toggle('has-val',!!answers[k].trim());syncConsultMeter()}
 if(e.target.id==='visitNextLabel'){visitNext.label=e.target.value.slice(0,40);saveVisitDraft()}
 const map={briefSince:'since',briefArea:'area',briefTreat:'treat'}
 if(map[e.target.id]){brief[map[e.target.id]]=e.target.value.slice(0,briefLimits[map[e.target.id]]);saveVisitDraft();syncBriefUi()}
})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.id==='customQInput'){e.preventDefault();$('#addCustomQ')?.click()}
 if(e.key==='Enter'&&!e.shiftKey&&e.target.matches&&e.target.matches('[data-answer-for]')){
  e.preventDefault()
  const inputs=[...document.querySelectorAll('#priorityBox [data-answer-for]')]
  const idx=inputs.indexOf(e.target)
  const next=inputs[idx+1]
  if(next){next.focus({preventScroll:false})}
  else{$('#visitAdvice')?.focus({preventScroll:false})}
 }
})
document.addEventListener('click',e=>{
 const btn=e.target.closest('button'),a=e.target.closest('a')
 if(a&&a.getAttribute('href')?.startsWith('#')&&a.hash){
  if(a.hash===location.hash&&a.hash!=='#main'){
   e.preventDefault()
   const [,idPart]=a.hash.slice(1).split('/')
   const target=idPart!==undefined?document.getElementById('item'+idPart):null
   if(target){target.open=true;target.scrollIntoView({behavior:'smooth'})}
   else window.scrollTo({top:0,behavior:'smooth'})
   return
  }
  const destRoute=a.hash.slice(1).split('/')[0],curRoute=location.hash.slice(1).split('/')[0]
  if(curRoute==='diary'&&destRoute!=='diary'&&a.hash!=='#main'&&diary.hasUnsaved()){
   if(!confirm('日记里有尚未保存的内容，离开后未保存的输入会丢失。确定离开吗？')){e.preventDefault();return}
  }
 }
 if(!btn)return
 if(btn.hasAttribute('data-scene')){applyScenePack(btn.dataset.scene);return}
 if(btn.hasAttribute('data-ask-trial')){
  const id=String(btn.dataset.askTrial||'').trim()
  if(!/^NCT\d{8}$/.test(id))return
  const name=String(btn.dataset.trialName||'').replace(/\s+/g,' ').trim().slice(0,40)
  offerCustomQuestion(`我在网站看到一项白癜风临床试验（${id}${name?`：${name}`:''}），我的情况适合咨询参加吗？需要满足哪些入组条件？`)
  return
 }
 if(btn.hasAttribute('data-ask-q')){offerCustomQuestion(btn.dataset.askQ);return}
 if(btn.id==='askVerifyTherapy'){offerCustomQuestion(AD_VERIFY_QUESTION);return}
 if(btn.id==='bringCompareToVisit'){
  const [a,b]=pair
  selected.add(prompts.length+a);selected.add(prompts.length+b)
  saveVisitDraft();counter(true)
  const msg=`已把「${options[a][0]}」与「${options[b][0]}」的对比问题加入就诊清单`
  if(location.hash==='#visit'){render();setTimeout(()=>ui.toast(msg,{type:'success'}),80)}
  else{location.hash='visit';setTimeout(()=>ui.toast(msg,{type:'success'}),150)}
  return
 }
 if(btn.id==='swapCompare'){pair.reverse();fields();ui.toast('已互换方案 A 与方案 B',{type:'info',duration:1800,id:'compare-pick'})}
 if(btn.hasAttribute('data-preset')){
  const [label,a,b]=treatmentPresets[+btn.dataset.preset]
  pair=[a,b];fields()
  ui.toast(`已切换对比：${label}`,{type:'info',duration:2000,id:'compare-pick'})
 }
 if(btn.hasAttribute('data-copy-quote')){copyText(btn.dataset.copyQuote,'已复制表达示例','可以按你们平常说话的语气微调')}
 if(btn.id==='addCustomQ'){
  const inputEl=$('#customQInput'),val=inputEl?.value.trim()
  if(!val){ui.toast('请先输入想问医生的问题',{type:'info'});$('#status').textContent='请先输入想问医生的问题。';inputEl?.focus();return}
  if(customQuestions.length>=20){ui.toast('最多添加 20 条自定义问题',{type:'info'});return}
  customQuestions.push(val.slice(0,160));saveVisitDraft();syncVisitUi()
  if(inputEl){inputEl.value='';inputEl.focus({preventScroll:true})}
  if($('#status'))$('#status').textContent='已添加自定义问题，可在上方调整顺序。'
 }
 if(btn.hasAttribute('data-del-custom')){
  const di=+btn.dataset.delCustom,vals=customQuestions.map((_,i)=>answers['c'+i]||'')
  for(const k of Object.keys(answers))if(/^c\d+$/.test(k))delete answers[k]
  vals.splice(di,1);customQuestions.splice(di,1)
  vals.forEach((v,idx)=>{if(v)answers['c'+idx]=v})
  saveVisitDraft();syncVisitUi()
  if($('#status'))$('#status').textContent='已移除该条自定义问题。'
 }
 if(btn.hasAttribute('data-unsel')){
  const id=+btn.dataset.unsel
  selected.delete(id);qOrder=qOrder.filter(n=>n!==id);delete answers[String(id)];saveVisitDraft();syncVisitUi()
  if($('#status'))$('#status').textContent='已从清单移除。'
 }
 if(btn.hasAttribute('data-pmove')){
  const id=+btn.dataset.pmove,step=+btn.dataset.step,ids=orderedIds(),pos=ids.indexOf(id),to=pos+step
  if(pos<0||to<0||to>=ids.length)return
  const next=[...ids];[next[pos],next[to]]=[next[to],next[pos]];qOrder=next
  saveVisitDraft();syncVisitUi()
  $(`[data-pmove="${id}"][data-step="${step}"]`)?.focus({preventScroll:true})
 }
 if(btn.hasAttribute('data-cmove')){
  const i=+btn.dataset.cmove,step=+btn.dataset.step,to=i+step
  if(to<0||to>=customQuestions.length)return
  ;[customQuestions[i],customQuestions[to]]=[customQuestions[to],customQuestions[i]]
  const vals=customQuestions.map((_,k)=>answers['c'+k]||'')
  ;[vals[i],vals[to]]=[vals[to],vals[i]]
  for(const k of Object.keys(answers))if(/^c\d+$/.test(k))delete answers[k]
  vals.forEach((v,idx)=>{if(v)answers['c'+idx]=v})
  saveVisitDraft();syncVisitUi()
  $(`[data-cmove="${to}"][data-step="${step}"]`)?.focus({preventScroll:true})
 }
 if(btn.id==='consultToggle'||btn.id==='consultExit'){
  consultMode=btn.id==='consultExit'?false:!consultMode
  render()
  if(consultMode)setTimeout(()=>{const inp=[...document.querySelectorAll('#priorityBox [data-answer-for]')].find(el=>!(el.value||'').trim())||document.querySelector('#priorityBox [data-answer-for]');if(inp)inp.focus({preventScroll:true})},50)
 }
 if(btn.id==='consultNextBlank'){focusBlankAnswer()}
 if(btn.id==='visitNextIcs'){
  const d=($('#visitNextDate')?.value||visitNext.date).trim()
  if(!ui.isValidYmd(d)){if($('#status'))$('#status').textContent='请先选择有效的下次复诊日期，再下载日历提醒。';ui.toast('请先选择复诊日期',{type:'info'});$('#visitNextDate')?.focus();return}
  visitNext.date=d;saveVisitDraft()
  const lbl=(visitNext.label||'').trim()
  const ok=ui.downloadIcs({date:d,title:'皮肤科复诊提醒'+(lbl?`（${lbl}）`:''),filename:`复诊提醒-${d}.ics`})
  if(ok){if($('#status'))$('#status').textContent=`已下载 ${d} 的复诊日历提醒（含提前一天提醒），用系统日历打开即可。`;ui.toast('复诊日历已下载',{type:'success',description:'打开 .ics 文件即可加入手机或电脑日历',id:'visit-ics'})}
 }
 if(btn.hasAttribute('data-toggle-all')){
  const open=btn.dataset.toggleAll==='open'
  document.querySelectorAll('#main details:not([hidden])').forEach(d=>d.open=open)
  btn.dataset.toggleAll=open?'close':'open'
  btn.textContent=open?'收起全部':'展开全部'
 }
 if(btn.id==='pickStarter'){
  for(let i=0;i<Math.min(5,prompts.length);i++)selected.add(i)
  saveVisitDraft();syncVisitUi()
  if($('#status'))$('#status').textContent='已勾选初诊常问的 5 条问题，可继续增删或调整顺序。'
 }
 if(btn.hasAttribute('data-trend')){
  const val=btn.dataset.trend
  brief.trend=brief.trend===val?'':val
  saveVisitDraft();syncBriefUi()
 }
 if(btn.id==='copyList'){const text=output();if(text)copyText(text,'就诊清单已复制','可直接粘贴到微信或手机备忘录')}
 if(btn.hasAttribute('data-option')){const idx=+btn.dataset.option;pick(idx,0);$('.compare').scrollIntoView({behavior:'smooth'});$('select').focus({preventScroll:true});ui.toast(`已放入方案 A：${options[idx][0]}`,{type:'info',duration:2200,id:'compare-pick'})}
 if(btn.hasAttribute('data-topic')){
  document.querySelectorAll('[data-topic]').forEach(b=>b.setAttribute('aria-pressed',b===btn))
  filterResources()
 }
 if(btn.hasAttribute('data-filter')){
  document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b===btn))
  document.querySelectorAll('.news').forEach((el,i)=>el.hidden=![true,i===0||i===2,i===1,i>2][+btn.dataset.filter])
 }
 if(btn.id==='archiveVisitBtn'){
  const arch=buildVisitArchive()
  if(!arch){if($('#status'))$('#status').textContent='请先填写病情速览、勾选问题或补充记录后再归档。';ui.toast('还没有可归档的内容',{type:'info',id:'visit-archive'});return}
  if(!confirm('将把本次病情速览、医嘱与问答记录、补充记录'+(arch.next?`和复诊日期 ${arch.next}`:'')+'整理为一条「复诊」文字记录。\n\n接下来跳转到私人日记，需你解锁并再次确认后才会加密写入本机（不含照片）。现在继续吗？'))return
  try{sessionStorage.setItem(ARCHIVE_KEY,JSON.stringify(arch))}catch{}
  if(location.hash==='#diary')diary.init()
  else location.hash='diary'
 }
 if(btn.id==='reset'&&confirm('清空病情速览、已选问题、自定义问题、医嘱和补充记录？')){selected.clear();note='';advice='';consultMode=false;customQuestions=[];qOrder=[];brief=emptyBrief();for(const k of Object.keys(answers))delete answers[k];visitNext={date:'',label:''};try{sessionStorage.removeItem(VISIT_KEY);sessionStorage.removeItem(ARCHIVE_KEY)}catch{};render();ui.toast('已清空就诊清单',{type:'info',duration:2200})}
 if(btn.id==='print'&&output()){$('#paper').textContent=output();window.print()}
 if(btn.id==='save'&&output()){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff',output()],{type:'text/plain;charset=utf-8'}))
  link.download='就诊清单.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  ui.toast('就诊清单已导出',{type:'success',description:'已下载为 就诊清单.txt'})
 }
})
window.onbeforeprint=()=>{
 const paper=document.querySelector('pre#paper');if(!paper)return
 if(typeof window.__diaryPaperText==='function'){paper.textContent=window.__diaryPaperText();return}
 paper.textContent=output()||'白与光 · 就诊清单（未填写）'
}
window.onhashchange=()=>{if(location.hash!=='#main')render()}
render()

