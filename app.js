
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
let note='', pair=[0,3], customQuestions=[]
const VISIT_KEY='baiyuguang-visit-draft-v1'
function loadVisitDraft(){
 try{
  const raw=sessionStorage.getItem(VISIT_KEY)
  if(!raw)return
  const d=JSON.parse(raw)
  if(Array.isArray(d.selected))d.selected.forEach(i=>{if(Number.isInteger(i))selected.add(i)})
  if(typeof d.note==='string')note=d.note
  if(Array.isArray(d.custom))customQuestions=d.custom.filter(x=>typeof x==='string'&&x.trim()).slice(0,20)
 }catch{}
}
function saveVisitDraft(){
 try{sessionStorage.setItem(VISIT_KEY,JSON.stringify({selected:[...selected],note,custom:customQuestions}))}catch{}
}
loadVisitDraft()
const questions=[...prompts,...options.map(o=>o[5])]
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
<div class="wrap quick"><a href="#life">${icon('life')} 日常护理与防晒</a><a href="#life/3">如何辨别治疗广告</a><a href="#resources">中英文资源导航</a></div>`}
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
  return `<details id="item${i}" ${i===idx?'open':''}><summary>${title}</summary><p>${a}</p><p>${b}</p>${m?`<button type="button" class="quote-copy" data-copy-quote="${esc(m[1])}">复制这句表达</button>`:''}${cite(r)}</details>`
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
 <div class="actions"><a href="#visit" class="btn">查看就诊清单 ${icon('arrow')}</a><a class="more" href="#research">查阅研究进展 ${icon('arrow')}</a></div>
 <h2 class="sub">全部治疗与护理选择</h2><div class="choices">${options.map(([title,kind],i)=>`<button data-option="${i}"><small>${kind}</small><b>${title}</b>${icon('arrow')}</button>`).join('')}</div><p>点选条目可将它放在左栏。费用受地区、治疗面积和医保政策影响，可用清单向医院确认。本站仅列部分选择，不提供处方、剂量或自行照光参数。</p></div>`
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
function visit(){
 const total=selected.size+customQuestions.length
 return pagehead('visit','选出或写下你最想问的问题。内容仅在当前标签页会话内暂存，关闭前请复制或导出。')+`<section class="narrow block"><div class="between"><h2>看诊时想问</h2><div class="actions" style="margin:0"><button type="button" class="toggle-all" id="pickStarter">勾选初诊常问</button><strong id="count" aria-live="polite">已选 ${total} 条</strong></div></div>
 ${prompts.map((_,i)=>qbox(i)).join('')}<h3 class="sub">关于具体方案</h3><p>从<a href="#treatment">治疗对比页</a>勾选的问题会出现在这里。</p>
 ${options.map((_,i)=>i+prompts.length).filter(i=>selected.has(i)).map(qbox).join('')}
 <h3 class="sub">自己想额外问医生的问题</h3>
 <div class="custom-q-form"><input type="text" id="customQInput" maxlength="160" autocomplete="off" placeholder="例如：近期备孕/哺乳需要注意什么？"><button type="button" class="btn outline" id="addCustomQ">＋ 添加到清单</button></div>
 ${customQuestions.map((q,i)=>`<div class="q"><span>✓</span><span>${esc(q)}</span><button type="button" class="custom-q-del" data-del-custom="${i}">移除</button></div>`).join('')}
 <h3 class="sub"><label for="note">补充记录</label></h3><textarea id="note" maxlength="2000" autocomplete="off" placeholder="例如首次发现的时间、近期变化、用过的药和自己的顾虑。不必填写姓名和联系方式。"></textarea>
 <p>导出文件为明文，请妥善保管。共用设备上请留意下载记录。</p>
 <div class="actions"><button class="btn" id="copyList">一键复制清单</button><button class="btn outline" id="save">导出清单 .txt</button><button id="print" class="btn outline">打印清单</button><button id="reset">清空</button></div><p id="status" role="status"></p>${cite('mayo')}</section><pre id="paper"></pre>`
}
function output(){
 if(!selected.size&&!customQuestions.length&&!note.trim()){$('#status').textContent="请先勾选问题、添加自定义问题或填写补充记录。";return ''}
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
 const allQ=[...[...selected].map(i=>questions[i]),...customQuestions]
 return [
  `白与光 · 皮肤科就诊清单（${today}）`,
  '========================================',
  '',
  ...allQ.map((q,n)=>`☐ ${n+1}. ${q}`),
  '',
  note.trim()?'【补充记录】\n'+note.trim()+'\n':'',
  '【医生建议与复诊时间】',
  '________________________________________',
  '________________________________________',
  '下次复诊日期：__________________________'
 ].join('\n')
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
 return pagehead('about','为白癜风患者和亲友整理可靠、易读、能带去就诊的资料。')+`<section class="narrow block"><h2>阅读前请了解</h2><p>这是一个独立公益科普网站，免费阅读，不接广告、挂号分成或药品销售。它不代表医院或注册公益机构。插画人物为虚构形象。</p><h3>资料如何整理</h3><p>截至 2026 年 12 月 27 日，根据专业协会资料、研究论文和监管文件等公开资料整理。各页附出处，研究与个人故事分开标识。内容由 AI 辅助整理，审校进度见医学审核页，不提供诊断或个体治疗建议。更新依靠人工核对。</p><h3>隐私与使用</h3><p>搜索和清单在本页处理。日记通过浏览器 Web Crypto 使用 PBKDF2-SHA256（60 万次）及 AES-GCM 加密，密文存入 IndexedDB。请在可信设备上使用，存储可能被浏览器清理。主动刷新试验时仅向 ClinicalTrials.gov 查询公开登记号。导出和打印可能在使用的设备上留下记录。打开外部资料后适用对方的隐私政策。</p><a class="more" href="#resources">浏览资料目录</a></section>`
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
 if(k==='visit')$('#note').value=note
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
 const items=[...$('#results').querySelectorAll('a')]
 if(!items.length){cmdActive=-1;return}
 cmdActive=(idx+items.length)%items.length
 items.forEach((a,i)=>{
  a.classList.toggle('cmd-active',i===cmdActive)
  a.setAttribute('aria-selected',i===cmdActive?'true':'false')
 })
 items[cmdActive]?.scrollIntoView({block:'nearest'})
}
const quickActions=[
 ['visit','','准备皮肤科就诊清单'],
 ['diary','','打开私人加密日记'],
 ['treatment','','并排对比两种治疗方案'],
 ['trials','','追踪全球临床试验与新药'],
 ['map','','查找全国公立医院皮肤科']
]
function results(){
 const s=input.value.trim().toLowerCase().replace('308nm','308').replace('照光','光疗').replace('女朋友','伴侣').replace('男朋友','伴侣').replace('传不传染','传染').replace('白斑病','白癜风')
 const list=index.filter(([k,i,r])=>(pages[k]+(k==='support'?'伴侣 家属 陪伴 爱人 恋爱':'')+r.join(' ')).toLowerCase().includes(s))
 if(!list.length){$('#results').innerHTML='<p style="padding:18px 12px">未找到相关内容，试试「光疗」「JAK」或「防晒」。</p>';cmdActive=-1;return}
 const groups=new Map()
 const groupOf=k=>k==='treatment'?'治疗方案':k==='trials'?'全球新药与临床试验':k==='map'?'全国就医地图':Object.hasOwn(toolsNav,k)||k==='visit'?'实用工具':'科普、进展与故事'
 for(const item of list){
  const g=groupOf(item[0])
  if(!groups.has(g))groups.set(g,[])
  groups.get(g).push(item)
 }
 const quickHtml=!s?`<div class="cmd-group">快捷操作</div>`+quickActions.map(([k,i,label])=>`<a role="option" href="#${k}"><span class="cmd-title">${label}</span><small>${pages[k]}</small></a>`).join(''):''
 $('#results').innerHTML=quickHtml+[...groups.entries()].map(([g,items])=>`<div class="cmd-group">${g}（${items.length}）</div>`+items.map(([k,i,r])=>`<a role="option" href="#${k}${i!==''?'/'+i:''}"><span class="cmd-title">${esc(r[0])}</span><small>${pages[k]}</small></a>`).join('')).join('')
 setCmdActive(0)
}
function openCommand(){input.value='';results();if(!modal.open)modal.showModal();input.focus()}
$('#lookup').onclick=openCommand
input.oninput=results
$('#cancel').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal||e.target.closest('a'))modal.close()}
modal.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();modal.close();return}
 if(e.key==='ArrowDown'){e.preventDefault();setCmdActive(cmdActive+1)}
 else if(e.key==='ArrowUp'){e.preventDefault();setCmdActive(cmdActive-1)}
 else if(e.key==='Enter'){
  const active=$('#results a.cmd-active')
  if(active){e.preventDefault();active.click()}
 }
})
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCommand();return}
 if(e.key==='/'&&!modal.open&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){e.preventDefault();openCommand();return}
 if(e.key==='Escape')toggleMenu(false)
})
document.addEventListener('change',e=>{
 const t=e.target
 if(t.id==="language")filterResources()
 if(t.matches('[data-side]'))pick(+t.value,+t.dataset.side)
 if(t.matches('[data-id]')){
  const n=+t.dataset.id
  if(t.checked)selected.add(n);else selected.delete(n)
  saveVisitDraft()
  counter(true)
  const total=selected.size+customQuestions.length
  if($('#count')){$('#count').textContent=`已选 ${total} 条`;$('#status').textContent=''}
  else ui.toast(t.checked?`已加入就诊清单（共 ${total} 条）`:'已从就诊清单移除',{type:t.checked?'success':'info',duration:2600,id:'visit-toggle',action:t.checked?{label:'查看清单',onClick:()=>{location.hash='visit'}}:null})
 }
})
document.addEventListener('input',e=>{if(e.target.id==='note'){note=e.target.value;saveVisitDraft()}})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.id==='customQInput'){e.preventDefault();$('#addCustomQ')?.click()}
})
document.addEventListener('click',e=>{
 const btn=e.target.closest('button'),a=e.target.closest('a')
 if(a&&a.getAttribute('href')?.startsWith('#')&&a.hash&&a.hash===location.hash&&a.hash!=='#main'){e.preventDefault();render()}
 if(!btn)return
 if(btn.id==='swapCompare'){pair.reverse();fields();ui.toast('已互换方案 A 与方案 B',{type:'info',duration:1800,id:'compare-pick'})}
 if(btn.hasAttribute('data-preset')){
  const [label,a,b]=treatmentPresets[+btn.dataset.preset]
  pair=[a,b];fields()
  ui.toast(`已切换对比：${label}`,{type:'info',duration:2000,id:'compare-pick'})
 }
 if(btn.hasAttribute('data-copy-quote')){copyText(btn.dataset.copyQuote,'已复制表达示例','可以按你们平常说话的语气微调')}
 if(btn.id==='addCustomQ'){
  const val=$('#customQInput')?.value.trim()
  if(!val){ui.toast('请先输入想问医生的问题',{type:'info'});return}
  if(customQuestions.length>=20){ui.toast('最多添加 20 条自定义问题',{type:'info'});return}
  customQuestions.push(val);saveVisitDraft();render()
  ui.toast('已添加到就诊清单',{type:'success',duration:2200})
 }
 if(btn.hasAttribute('data-del-custom')){
  customQuestions.splice(+btn.dataset.delCustom,1);saveVisitDraft();render()
  ui.toast('已移除该条问题',{type:'info',duration:1800})
 }
 if(btn.hasAttribute('data-toggle-all')){
  const open=btn.dataset.toggleAll==='open'
  document.querySelectorAll('#main details:not([hidden])').forEach(d=>d.open=open)
  btn.dataset.toggleAll=open?'close':'open'
  btn.textContent=open?'收起全部':'展开全部'
 }
 if(btn.id==='pickStarter'){
  for(let i=0;i<Math.min(5,prompts.length);i++)selected.add(i)
  saveVisitDraft();render()
  ui.toast('已勾选 5 条初诊常问问题',{type:'success',description:'可继续增删或直接复制带去门诊'})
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
 if(btn.id==='reset'&&confirm('清空本页选项和补充记录？')){selected.clear();note='';customQuestions=[];try{sessionStorage.removeItem(VISIT_KEY)}catch{};render();ui.toast('已清空就诊清单',{type:'info',duration:2200})}
 if(btn.id==='print'&&output()){$('#paper').textContent=output();window.print()}
 if(btn.id==='save'&&output()){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff',output()],{type:'text/plain;charset=utf-8'}))
  link.download='就诊清单.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  ui.toast('就诊清单已导出',{type:'success',description:'已下载为 就诊清单.txt'})
 }
})
window.onbeforeprint=()=>{if($('#paper'))$('#paper').textContent=output()||'白与光 · 就诊清单（未填写）'}
window.onhashchange=()=>{if(location.hash!=='#main')render()}
render()

