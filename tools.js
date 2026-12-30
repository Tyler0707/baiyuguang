
const toolsNav={trials:'全球新药库',cases:'治疗案例库',diary:'私人日记',map:'就医地图',review:'医学审核'}
const patientTools=['trials','cases','diary','map']
const toolLinks=()=>`<div class="toolLinks wrap">${patientTools.map(id=>`<a href="#${id}" ${location.hash.split('/')[0]==='#'+id?'aria-current="page"':''}>${icon(id)}${toolsNav[id]}</a>`).join('')}</div>`
const esc=x=>String(x).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[s]))
function outside(url,label){return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`}
function download(name,data,type){
 const link=document.createElement('a')
 link.download=name
 link.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:type||(name.endsWith('.txt')?'text/plain;charset=utf-8':name.endsWith('.csv')?'text/csv;charset=utf-8':'application/json')}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const TRIAL_FAV_KEY='baiyuguang-trial-favs-v1'
function trialFavs(){
 const set=new Set()
 try{
  const a=JSON.parse(localStorage.getItem(TRIAL_FAV_KEY)||'[]')
  if(Array.isArray(a))a.forEach(x=>{if(typeof x==='string'&&/^NCT\d{8}$/.test(x)&&set.size<80)set.add(x)})
 }catch{}
 return set
}
function saveTrialFavs(set){try{localStorage.setItem(TRIAL_FAV_KEY,JSON.stringify([...set]))}catch{}}
function selector(id,label,values){
 return `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${values.map(([value,title])=>`<option value="${esc(value)}">${esc(title)}</option>`).join('')}</select>`
}
function keywords(placeholder){
 return `<input type="search" id="keywords" autocomplete="off" aria-label="${placeholder}" placeholder="${placeholder}">`
}
const labels={RECRUITING:'招募中',ACTIVE_NOT_RECRUITING:'进行中，已停止招募',NOT_YET_RECRUITING:'尚未招募',COMPLETED:'已完成',ENROLLING_BY_INVITATION:'仅邀请',SUSPENDED:'暂停',TERMINATED:'提前终止',WITHDRAWN:'撤回',UNKNOWN:'状态未知'}
const approvals=[
 ['芦可替尼乳膏','中国大陆','企业披露，适用于 12 岁及以上、面部受累的非节段型白癜风。请核对当地最新说明书。','z'],
 ['芦可替尼乳膏','美国','12 岁及以上的非节段型白癜风。美国标签含严重感染等黑框警告。','opz'],
 ['芦可替尼乳膏','欧盟','12 岁及以上、面部受累的非节段型白癜风。','ema'],
 ['乌帕替尼片','美国','12 岁及以上的非节段型白癜风。美国黑框警告涉及严重感染、死亡、恶性肿瘤、严重心血管事件和血栓。','us']
]
Object.assign(sources,{
 opz:['美国 FDA · 芦可替尼说明书','https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/215309s009sdn953lbl.pdf'],
 ema:['欧洲药品管理局 · Opzelura','https://www.ema.europa.eu/en/medicines/human/EPAR/opzelura'],
 panel:['临床病例讨论 · 原文','https://pmc.ncbi.nlm.nih.gov/articles/PMC11740887/'],
 rel:['回顾性病例系列 · 原文','https://pmc.ncbi.nlm.nih.gov/articles/PMC6233876/'],
 combo:['病例报告 · 原文','https://pmc.ncbi.nlm.nih.gov/articles/PMC12281511/']
})
let current=snapshot
function statusBadgeClass(st){
 if(st==='RECRUITING')return 'badge-recruiting'
 if(st==='ACTIVE_NOT_RECRUITING'||st==='NOT_YET_RECRUITING'||st==='ENROLLING_BY_INVITATION')return 'badge-active'
 if(st==='COMPLETED')return 'badge-done'
 return 'badge-muted'
}
function trialsPage(){
 return pagehead('trials','按研究地点和试验阶段查登记记录。试验招募、药品批准与医保支付是不同的问题。')+`<div class="wrap block">
 <div class="between"><h2>临床试验追踪</h2><button class="btn outline" id="sync">联网刷新登记</button></div>
 <p id="syncState" role="status">本地快照 ${snapshot.checked} · ${Object.keys(registry).length} 种药物或研究代号。刷新只向 ClinicalTrials.gov 查询固定的登记号，仅本页生效。</p>
 <div class="kpi-strip" aria-label="试验统计概览">
  <div class="kpi-card accent"><small>匹配临床试验</small><span class="kpi-val" id="kpiTotal">0</span></div>
  <div class="kpi-card"><small>药物 / 研究代号</small><span class="kpi-val" id="kpiDrugs">0</span></div>
  <div class="kpi-card"><small>正在招募中</small><span class="kpi-val" id="kpiOpen">0</span></div>
  <div class="kpi-card"><small>含中国大陆中心</small><span class="kpi-val" id="kpiCn">0</span></div>
 </div>
 <div class="pipeline" id="phasePipeline" aria-label="研发阶段快速筛选">
  ${[1,2,3,4].map(n=>`<button type="button" class="pipe-step" data-pipe="${n}" aria-pressed="false"><small>临床 ${n} 期</small><strong id="pipe${n}">0 项</strong></button>`).join('')}
  <button type="button" class="pipe-step approved" data-pipe="approved"><small>各地已获批</small><strong>${approvals.length} 条记录 ↓</strong></button>
 </div>
 <div class="filters">${keywords('药物、NCT 编号或研究城市')}${selector('phase','全部阶段',[1,2,3,4].map(n=>[n,n+' 期']))}${selector('state','全部状态',Object.entries(labels))}${selector('place','全球登记',[['cn','含中国大陆中心'],['results','已登记结果']])}${selector('sortTrials','默认排序',[['date','按更新时间排序'],['phase','按试验阶段排序']])}</div>
 <div class="between"><strong role="status" id="found"></strong><div class="actions" style="margin:0"><button type="button" class="more" id="onlyFav" aria-pressed="false" title="关注的试验只保存在本机浏览器，不上传">★ 只看关注<span id="favCount">（0）</span></button><button type="button" class="more" id="askFavBtn" hidden>把关注的试验带去问医生</button><button type="button" class="more" id="clearFilters" hidden>重置筛选</button><a href="#approval" class="more" id="approvalLink">查看各地审批 ↓</a></div></div>
 <p>状态为整项研究的登记信息，单个中心是否招募请向研究团队确认。展开可查原始标题与登记地区。</p><div id="matches"></div>
 <section id="approval" class="sub"><h2>各地白癜风适应证</h2><p>人工核对至 2026-12-27，不随试验刷新。仅收录下列可追溯条目。其余药物或地区的批准状态尚未核实，不能据此用药。</p>
 <div class="library">${approvals.map(([n,r,d,s])=>`<article><small>${r}</small><h3>${n}</h3><p>${d}</p>${cite(s)}</article>`).join('')}</div>
 <div class="refs">${outside('https://www.nmpa.gov.cn/datasearch/home-index.html','国家药监局数据查询')}${outside('https://www.chictr.org.cn/index.html','中国临床试验注册中心')}${outside('https://clinicaltrials.gov/search?cond=Vitiligo','查找其他试验')}<a href="#research">研究解读 →</a></div></section></div>`
}
function initTrials(id){
 let favs=trialFavs()
 const syncFavUi=()=>{
  for(const b of document.querySelectorAll('#matches [data-fav]')){
   const on=favs.has(b.dataset.fav)
   b.setAttribute('aria-pressed',String(on))
   b.textContent=on?'★ 已关注':'☆ 关注'
  }
  if($('#favCount'))$('#favCount').textContent=`（${favs.size}）`
  if($('#askFavBtn')){$('#askFavBtn').hidden=!favs.size;$('#askFavBtn').textContent=`把关注的试验带去问医生（${favs.size}）`}
 }
 const draw=(openSet)=>{
  const key=$('#keywords').value.trim().toLowerCase(),phase=$('#phase').value,status=$('#state').value,place=$('#place').value,sortBy=$('#sortTrials').value
  const onlyFav=$('#onlyFav')?.getAttribute('aria-pressed')==='true'
  let found=current.trials.filter(t=>(!phase||t.phase.split('/').includes(phase))&&(!status||t.status===status)&&(place==='cn'?t.countries.includes('China'):place==='results'?t.results:true)&&(!onlyFav||favs.has(t.id))&&[t.name,t.title,t.countries.join(' '),t.sites.map(x=>x.city+x.facility).join(" "),t.id].join(' ').toLowerCase().includes(key))
  if(sortBy==='date')found=[...found].sort((a,b)=>b.date.localeCompare(a.date))
  else if(sortBy==='phase')found=[...found].sort((a,b)=>Math.max(...b.phase.split('/').map(Number))-Math.max(...a.phase.split('/').map(Number)))
  const drugCount=new Set(found.map(t=>t.name)).size
  const openCount=found.filter(t=>t.status==='RECRUITING').length
  const cnCount=found.filter(t=>t.countries.includes('China')).length
  $('#found').textContent=`${found.length} 项研究 · ${drugCount} 种药物或研究代号`
  ui.animateNumber($('#kpiTotal'),found.length)
  ui.animateNumber($('#kpiDrugs'),drugCount)
  ui.animateNumber($('#kpiOpen'),openCount)
  ui.animateNumber($('#kpiCn'),cnCount)
  for(const n of [1,2,3,4]){
   const cnt=current.trials.filter(t=>t.phase.split('/').includes(String(n))).length
   if($('#pipe'+n))$('#pipe'+n).textContent=`${cnt} 项`
   const b=$(`[data-pipe="${n}"]`)
   if(b)b.setAttribute('aria-pressed',phase===String(n)?'true':'false')
  }
  $('#clearFilters').hidden=!(key||phase||status||place||sortBy||onlyFav)
  const opened=openSet instanceof Set?openSet:new Set(id&&current.trials.some(t=>t.id===id)?[id]:[])
  $('#matches').innerHTML=found.map(t=>`<details id="item${t.id}" ${opened.has(t.id)?'open':''}><summary><span>${esc(t.name)}<div class="badge-row"><span class="badge badge-phase">${esc(t.phase)} 期</span><span class="badge ${statusBadgeClass(t.status)}">${esc(labels[t.status]||t.status)}</span>${t.countries.includes('China')?'<span class="badge badge-cn">含中国大陆中心</span>':''}${t.results?'<span class="badge badge-done">已有结果</span>':''}${favs.has(t.id)?'<span class="badge badge-fav">★ 已关注</span>':''}</div><small>${t.id}　${t.date} 更新</small></span></summary><p>${esc(t.title)}</p><p>登记地区　${esc(t.countries.join('、')||'未列出')}</p>${t.sites.length?'<div class="refs"><a href="#map/site'+t.id+'">查看这项试验的中国研究中心 →</a></div>':''}<div class="refs">${outside('https://clinicaltrials.gov/study/'+t.id,t.results?'查看登记结果':'核对登记与研究中心')}</div><div class="trial-ask"><button type="button" class="btn outline trial-fav-btn" data-fav="${t.id}" aria-pressed="false" title="关注后可在上方「只看关注」里集中查看（只保存在本机浏览器）">☆ 关注</button><button type="button" class="btn outline trial-ask-btn" data-ask-trial="${t.id}" data-trial-name="${esc(t.name)}">把这项试验带去问医生</button><small>把编号和研究代号整理成提问加入清单，可继续挑选</small></div></details>`).join('')||(onlyFav&&!favs.size?'<p class="notice" id="favEmpty">还没有关注的试验。展开任意试验，点「☆ 关注」即可把常看的试验集中到这里（关注只保存在本机浏览器，不上传）。</p>':'<p class="notice">已收录的项目中没有匹配项。试试放宽筛选条件。</p>')
  syncFavUi()
 }
 $('.filters').oninput=()=>draw()
 $('#onlyFav').onclick=()=>{
  const b=$('#onlyFav')
  b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')==='true'?'false':'true')
  draw()
 }
 $('#askFavBtn').onclick=()=>{
  const list=[...favs].map(fid=>current.trials.find(t=>t.id===fid)).filter(Boolean)
  if(!list.length)return
  const qs=list.map(t=>`我在网站看到一项白癜风临床试验（${t.id}${t.name?`：${String(t.name).replace(/\s+/g,' ').trim().slice(0,40)}`:''}），我的情况适合咨询参加吗？需要满足哪些入组条件？`)
  const res=addCustomQuestionsOnce(qs)
  counter(res.added.length>0)
  if($('#priorityBox'))syncVisitUi()
  const added=res.added.length,dup=res.skippedDup.length,cap=res.skippedCap.length
  ui.toast(added?'已把关注的试验加入就诊清单':(cap?'自定义问题已达 20 条上限':'关注的试验问题已在清单里了'),{type:added?'success':'info',id:'ask-fav-trials',description:`新增 ${added} 条${dup?`，跳过 ${dup} 条重复`:''}${cap?`，${cap} 条因满 20 条上限未加`:''}`,action:{label:'查看清单',onClick:()=>{location.hash='visit'}},duration:4200})
 }
 $('#matches').onclick=e=>{
  const b=e.target.closest('[data-fav]');if(!b)return
  e.preventDefault()
  const fid=b.dataset.fav
  const opened=new Set([...document.querySelectorAll('#matches details[open]')].map(d=>d.id.replace(/^item/,'')))
  if(favs.has(fid)){favs.delete(fid);ui.toast('已取消关注',{type:'info',id:'trial-fav',description:`${fid} 不再出现在「只看关注」里`})}
  else{favs.add(fid);ui.toast('已关注这项试验',{type:'success',id:'trial-fav',description:`${fid} 已保存在本机浏览器，「只看关注」可集中查看`})}
  saveTrialFavs(favs)
  draw(opened)
  const again=document.querySelector(`#matches [data-fav="${fid}"]`)
  ;(again||$('#onlyFav')).focus({preventScroll:true})
 }
 $('#phasePipeline').onclick=e=>{
  const b=e.target.closest('[data-pipe]')
  if(!b)return
  if(b.dataset.pipe==='approved'){$('#approval').scrollIntoView({behavior:'smooth'});return}
  $('#phase').value=$('#phase').value===b.dataset.pipe?'':b.dataset.pipe
  draw()
 }
 $('#clearFilters').onclick=()=>{
  for(const id of ['keywords','phase','state','place','sortTrials'])$('#'+id).value=''
  $('#onlyFav').setAttribute('aria-pressed','false')
  draw()
 }
 $('#approvalLink').onclick=e=>{e.preventDefault();$('#approval').scrollIntoView({behavior:'smooth'})}
 const btn=$('#sync'),msg=$('#syncState')
 btn.onclick=async()=>{
  btn.disabled=true;msg.textContent='正在核对登记号与状态…'
  const loadingToast=ui.toast('正在联网核对临床试验…',{type:'loading',id:'trials-sync',duration:0})
  try{
   const trials=await getTrials()
   if(!btn.isConnected)return
   const changed=trials.filter(t=>current.trials.find(o=>o.id===t.id)?.date!==t.date)
   if(trials.some(t=>current.trials.find(o=>o.id===t.id)?.date>t.date))throw Error('stale')
   current={checked:ui.todayStr(),trials}
   msg.textContent=`${current.checked} 已联网核对，${changed.length} 项登记日期变化。仅本次打开期间有效，审批信息仍需人工复核。`
   ui.toast('临床试验登记已核对',{type:'success',id:'trials-sync',description:`${changed.length} 项登记日期有变化`})
   draw()
  }catch{
   msg.textContent=`无法完成全部核对，保留 ${current.checked} 的数据。请查看单项原始登记。`
   ui.toast('联网核对未完成',{type:'error',id:'trials-sync',description:`已保留 ${current.checked} 的本地快照`})
  }
  finally{btn.disabled=false;if(loadingToast&&loadingToast.classList.contains('toast-loading'))ui.dismissToast(loadingToast)}
 }
 if(current!==snapshot)msg.textContent=`本次联网查询日期 ${current.checked}，关闭或刷新网页后恢复内置快照。`
 draw()
}
const clinicalCases=[
 ['额部白斑的复色','细胞移植','复色明显','稳定期，额部接受自体细胞移植。','3 个月时，作者评为极佳。','原文随访内未报告复发，未提供长期保证。','cas'],
 ['唇部与手背的白斑仍持续','细胞移植','复色有限','稳定期，唇部及右手背接受移植。','3 个月时复色较差，白斑持续。','后来继续光疗。持续存在与复色后再发有别。','cas'],
 ['左腿及双肘的后续情况未知','细胞移植','复色有限','稳定期，左腿及双肘接受移植。','3 个月时作者评价为一般。','后续失访，无法判断是否复发。','cas'],
 ['小腿内侧移植后继续光疗','细胞移植','复色明显','稳定期，在左小腿内侧接受移植。','3 个月时评价为良好。','原文记录未复发，仍在接受光疗。','cas'],
 ['手腕及肘部移植后的变化','细胞移植','复色明显','稳定期，双侧腕部和肘部接受移植。','3 个月时评价为良好。','原文记录未复发，仍在接受光疗。','cas'],
 ['躯干和手足对治疗的反应不同','联合治疗','部位差异','既往多种治疗效果有限。研究者报告了超说明书使用利特昔替尼联合准分子光的经历。','约 2 个月，躯干和大腿明显复色，手掌和足底没有明显改善。','报告中有后续维持治疗，未明确停药后是否复发。不能据此自行用药或照光。','combo'],
 ['停药后又出现白斑','药物治疗','复发记录','回顾性研究中的一名患者曾在使用托法替布后出现复色。','停用后复发，研究团队随后记录再次治疗的过程。','该文仅有 10 人，药物与光照的作用难以分开。此处仅介绍原文观察。','rel'],
 ['多种治疗同时进行，如何看效果？','联合治疗','复色明显','躯干大面积脱色，治疗过程涉及系统及局部治疗和窄谱 UVB。','光疗历时半年。作者报告约九成复色，无法判断哪一种措施单独起效。','所引用资料中未确认长期复发情况。','panel']
]
function caseOutcomeClass(out){
 if(out==='复色明显')return 'badge-recruiting'
 if(out==='复发记录')return 'badge-cn'
 return 'badge-active'
}
function casesPage(){
 return pagehead('cases','收录公开文献中的治疗经过或单独授权的文字摘要，未转载病历或照片。同一研究内的病例不能作为多个独立试验看待。')+`<div class="narrow block">
 <div class="filters">${keywords('搜部位、药物或经历')}${selector('method','所有方式',[...new Set(clinicalCases.map(c=>c[1]))].map(x=>[x,x]))}${selector('outcome','所有观察结果',[...new Set(clinicalCases.map(c=>c[2]))].map(x=>[x,x]))}</div>
 <div class="reading-bar"><p id="caseCount" role="status" style="margin:0"></p><button type="button" class="toggle-all" data-toggle-all="open">展开全部</button></div><p>前五例来自同一组移植研究。效果用语沿用各作者的评价，不能横向排名。费用未核实时不填估值。</p>
 ${clinicalCases.map(([title,kind,out,a,b,c,s],i)=>`<details id="item${i}"><summary><span><div class="badge-row" style="margin:0 0 6px"><span class="badge badge-phase">${kind}</span><span class="badge ${caseOutcomeClass(out)}">${out}</span></div>${title}</span></summary>
 <dl><dt>起点和治疗</dt><dd>${a}</dd><dt>观察结果</dt><dd>${b}</dd><dt>后续与局限</dt><dd>${c}</dd><dt>个人支出</dt><dd>${esc(editorial.cases.find(x=>"authorized-"+x.code===s)?.expense||"未核实")}</dd></dl>${s.startsWith("authorized-")?`<small>${esc(sources[s][0])}</small>`:cite(s)}</details>`).join('')}
 <div class="actions"><a class="btn" href="#diary">私下记录自己的费用与变化</a><a class="more" href="#stories">阅读生活故事 →</a></div><p><a href="#review">查看授权核对单和审核流程</a>。本站不接收未授权病历。新的投稿需另行取得书面授权、去标识并完成医学审核。</p></div>`
}
function initCases(id){
 $('.filters').oninput=()=>{
  let n=0
  clinicalCases.forEach((c,i)=>{
   const ok=c.join(' ').toLowerCase().includes($('#keywords').value.trim().toLowerCase())&&(!$('#method').value||c[1]===$('#method').value)&&(!$('#outcome').value||c[2]===$('#outcome').value)
   $('#item'+i).hidden=!ok
   if(ok)n++
  })
  $('#caseCount').textContent=`找到 ${n} 例${n?'':'，请调整条件'}`
 }
 $('.filters').oninput()
 if($('#item'+id))$('#item'+id).open=true
}
function centerSource(c){return c.url.includes('dayi.org.cn')?'第三方医院资料':c.region==='西藏'?'政府报道':'院方资料'}
const geoZones={
 全部:null,
 华北:['北京','天津','河北','山西','内蒙古'],
 华东:['上海','江苏','浙江','安徽','福建','江西','山东'],
 华南:['广东','广西','海南'],
 华中:['河南','湖北','湖南'],
 西南:['重庆','四川','贵州','云南','西藏'],
 西北:['陕西','甘肃','青海','宁夏','新疆'],
 东北:['辽宁','吉林','黑龙江']
}
function mapPage(){
 return pagehead('map','中国大陆 31 个省级地区各选一家医院，供查找皮肤科线索。城市按大致方位排列，点选后可查院方或第三方资料。')+`<div class="wrap block"><div class="chips" id="geoChips" style="margin-bottom:14px">${Object.keys(geoZones).map((z,i)=>`<button type="button" data-zone="${z}" aria-pressed="${i===0}">${z}</button>`).join('')}</div><div class="filters">${keywords('省份、城市或医院')}${selector('region','全部地区',centers.map(c=>[c.region,c.region]))}</div>
 <div class="atlas"><section class="tileMap"><small>城市示意 · 非等比例，北向上</small>${centers.map((c,i)=>`<button data-city="${i}" style="grid-column:${c.x};grid-row:${c.y}" title="${c.name}">${c.city}</button>`).join('')}</section><aside class="location" aria-live="polite"></aside></div>
 <p>医院名称及资料入口整理于 2026-12-27，不表示具备白癜风专病门诊或正在招募。外部地图按名称搜索，出发前请核对医院全名、院区和当日排班。本站不读取定位。</p>
 <section id="studySites" class="sub"><h2>试验登记中的中国研究中心</h2><p>下表独立于普通门诊目录。按登记原文列出机构名，同一中心可参与多个试验。登记可能过时，请先联系研究团队。</p>
 <div class="filters" id="siteFilters">${selector('siteCity','所有研究城市',[...new Set(current.trials.flatMap(t=>t.sites.map(x=>x.city)))].sort((a,b)=>a.localeCompare(b,'zh')).map(c=>[c,c]))}
 ${selector('siteTrial','所有在华研究',current.trials.filter(t=>t.sites.length).map(t=>[t.id,t.name+' · '+t.id]))}</div><label class="q"><input id="onlyOpen" type="checkbox">仅显示中心登记为招募中的记录</label><small id="siteCount" role="status"></small><div id="siteList"></div></section>
 <h2 class="sub" id="cityCount"></h2><div class="choices" id="cityList"></div></div>`
}
function initMap(id){
 const siteTrial=$('#siteTrial'),siteCity=$('#siteCity')
 const showSites=()=>{
  const rows=current.trials.flatMap(t=>t.sites.filter(s=>(!siteTrial.value||t.id===siteTrial.value)&&(!siteCity.value||s.city===siteCity.value)&&(!$('#onlyOpen').checked||s.state==='RECRUITING')).map(s=>`<div class="line"><small>${esc(s.city)} · ${esc(labels[s.state]||s.state)} · 登记更新 ${t.date}</small><b>${esc(s.facility)}${s.facility==='Novartis Investigative Site'?'（登记未注明具体医院）':''}</b><a class="more" href="#trials/${t.id}">${esc(t.name)} · ${t.id} →</a></div>`))
  $('#siteCount').textContent=rows.length+' 条中心记录 · '+current.checked+' 核对'
  $('#siteList').innerHTML=rows.join('')||'<p>当前筛选下暂无已收录中心。可查看普通门诊目录或更换条件。</p>'
  $('#siteList').scrollTop=0
 }
 $('#studySites').oninput=showSites
 showSites()
 const region=$('#region'),query=$('#keywords')
 let activeZone='全部'
 const draw=sel=>{
  let n=0,html=''
  const zoneSet=geoZones[activeZone]
  centers.forEach((c,i)=>{
   const ok=(!zoneSet||zoneSet.includes(c.region))&&(!region.value||c.region===region.value)&&(c.city+c.region+c.name).includes(query.value.trim())
   const dot=$('[data-city="'+i+'"]')
   dot.disabled=!ok
   if(ok){
    if(sel==null)sel=i
    n++
    html+=`<button data-city="${i}" aria-pressed="${i===sel}"><small>${c.city}</small>${c.name}</button>`
   }
   dot.setAttribute('aria-pressed',i===sel)
  })
  $('#cityCount').textContent=`匹配 ${n} 家医院`
  $('#cityList').innerHTML=html
  const c=centers[sel]
  $('.location').innerHTML=c?`<small>${c.region} · ${c.city}</small><h2>${c.name}</h2><p>查找皮肤科或皮肤性病科，先确认是否接诊白癜风。不同院区可能分别排班。</p>
  <div class="refs">${outside(c.url,centerSource(c))}${outside('https://uri.amap.com/search?view=map&callnative=0&city='+encodeURIComponent(c.city)+'&keyword='+encodeURIComponent(c.name),'高德地图查院区')}</div><div class="actions" style="margin-top:16px"><button type="button" class="btn" data-copy-hospital="${esc(c.name)}">复制医院名</button><a href="#visit" class="btn outline">准备就诊问题</a></div>`:'暂无匹配，请缩短关键词或切换地区。'
 }
 $('.filters').oninput=()=>{if(region.value){activeZone='全部';$('#geoChips').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0?'true':'false'))}draw()}
 $('#geoChips').onclick=e=>{
  const b=e.target.closest('[data-zone]')
  if(!b)return
  activeZone=b.dataset.zone
  region.value=''
  $('#geoChips').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'))
  draw()
 }
 $('#main').onclick=e=>{
  const copyBtn=e.target.closest('[data-copy-hospital]')
  if(copyBtn){copyText(copyBtn.dataset.copyHospital,'已复制医院名称','可直接粘贴到微信挂号小程序搜索');return}
  const btn=e.target.closest('[data-city]')
  if(btn){
   draw(+btn.dataset.city)
   const city=centers[+btn.dataset.city].city
   siteTrial.value=''
   siteCity.value=city
   if(!siteCity.value)siteCity.add(new Option(city,city,false,true))
   showSites();$('.location').scrollIntoView({block:'nearest'})}
 }
 draw(centers[id]?+id:null)
 if(id?.startsWith("site")){siteTrial.value=id.slice(4);showSites()}
}

