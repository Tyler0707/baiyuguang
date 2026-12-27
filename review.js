
installEditorial()
const reviewGroups={
 ...Object.fromEntries(Object.entries(articles).map(([k,items])=>[k,items])),
 treatment:options,research:news,cases:clinicalCases,trials:approvals
}
const manuscripts=Object.entries(reviewGroups).flatMap(([group,items])=>items.map((item,i)=>{
 const refs=item.at(-1).split(' ').map(k=>sources[k])
 const title=group==='research'?item[2]:group==='trials'?item[0]+' · '+item[1]:item[0]
 return {id:group+'-'+i,group,title,lines:item.slice(0,-1),refs}
}))
const opinions=new Map()
function reviewPage(){
 return pagehead('review','尚未完成医生审校。请以逐条核验记录为准。这里供编辑和受邀医生逐条核对公开内容。临床登记原始数据单独更新。')+`<section class="narrow block">
 <h2>审稿工作台</h2>${ledger()}<div class="actions"><button class="btn outline" id="invite">下载医生邀请函</button><button class="more" id="consent">下载病例授权核对单</button></div><p>意见仅保留在本次打开的页面。离开前请导出交给编辑，导入不会改变网站对外显示的审核状态。不要填写个人病历。</p>
 <div class="filters">${selector('group','所有栏目',Object.keys(reviewGroups).map(k=>[k,pages[k]]))}${selector('decision','全部进度',[['待审','待审'],['需修订','需修订'],['建议通过','建议通过']])}</div>
 <p id="progress"></p><select id="draft" aria-label="稿件"></select><article class="news" id="manuscript"></article>
 <form class="safe" id="assessment" autocomplete="off"><h3>登记审稿意见</h3>
 <label>审稿人及机构代号<input name="reviewer" maxlength="80" required></label>
 <label>意见<select name="verdict"><option>需修订</option><option>建议通过</option></select></label>
 <label>依据、风险与修改意见<textarea name="comments" required maxlength="2500"></textarea></label>
 <label>利益冲突声明<input name="disclosure" required maxlength="200"></label>
 <label><input type="checkbox" name="checked"> 已逐项核对原文、适用地区、风险、时效及隐私</label>
 <button class="btn">保存本次意见</button></form>
 <div class="actions"><button id="exportReviews" class="btn outline">导出稿件与意见</button></div>
 <div class="dropzone" id="reviewDropzone"><label style="margin:0">导入意见文件（支持拖拽 .json 到此处）<input type="file" id="importReviews" accept=".json"></label><div class="dz-meta">导入前自动核对稿件版本与格式</div></div>
 <p id="report" role="status"></p>
 <details><summary>编辑复核与撤稿规则</summary><p>编辑通过医院公开渠道独立核验执业身份、专业和签署的审稿记录，检查利益冲突。修订后重新送审。身份、版本或依据不清时，保留待审状态；有风险的内容先下架。</p><p>新病例需单独留存书面授权、允许公开的范围和撤回方式。隐去身份、时间地点等识别信息，单独核实照片许可，患者确认定稿后再进入医学审核。撤回时删除对应条目并重新生成版本。已下载的离线文件无法远程撤回。</p></details>
 </section>`
}
function initReview(){
 $('#invite').onclick=()=>{download('白与光-医生邀请函.txt','\ufeff'+inviteLetter());ui.toast('已下载医生邀请函',{type:'success'})}
 $('#consent').onclick=()=>{download('白与光-病例授权核对单.txt','\ufeff'+caseGuide());ui.toast('已下载病例授权核对单',{type:'success'})}
 ui.bindDropzone($('#reviewDropzone'),{emptyText:'导入前自动核对稿件版本与格式'})
 const list=$('#draft'),form=$('#assessment'),report=$('#report'),grade=$('#decision'),group=$('#group')
 function display(){
  const m=manuscripts.find(x=>x.id===list.value)
  form.reset();form.hidden=!m
  $('#manuscript').innerHTML=m?`<small>${pages[m.group]} · ${m.id} · ${esc(publicSignoff(m)||"待核验")}</small>${m.lines.map(t=>`<p>${esc(t)}</p>`).join('')}<div class="refs">${m.refs.map(([t,u])=>u==="#review"?esc(t):outside(u,t)).join('')}</div>`:'没有符合条件的稿件'
  const prior=opinions.get(list.value)
  if(prior){
   for(const k of ['reviewer','comments','verdict','disclosure'])form.elements[k].value=prior[k]
   form.elements.checked.checked=prior.checked
  }
 }
 function refresh(preferred){
  const filtered=manuscripts.filter(m=>(!group.value||m.group===group.value)&&(!grade.value||(opinions.get(m.id)?.verdict||'待审')===grade.value))
  $('#progress').textContent=`${manuscripts.length} 条稿件 · ${opinions.size} 条已登记意见 · 当前筛选 ${filtered.length} 条`
  list.innerHTML=filtered.map(m=>`<option value="${m.id}">${opinions.get(m.id)?.verdict||'待审'} · ${esc(m.title)}</option>`).join('')
  if(filtered.some(m=>m.id===preferred))list.value=preferred
  display()
 }
 list.onchange=display
 grade.onchange=group.onchange=()=>refresh()
 function valid(o){
  return o&&['需修订','建议通过'].includes(o.verdict)&&['reviewer','comments','disclosure','date'].every(k=>typeof o[k]==='string'&&o[k].trim()&&o[k].length<=2500)&&typeof o.checked==='boolean'&&(o.verdict!=='建议通过'||o.checked)
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const entry=Object.fromEntries(new FormData(form))
  entry.checked=form.elements.checked.checked;entry.date=new Date().toISOString()
  if(!valid(entry)){report.textContent='请填全意见。建议通过前须完成全部核对。';return}
  opinions.set(list.value,entry)
  report.textContent='意见已暂存。刷新前请导出。'
  ui.toast('审稿意见已暂存',{type:'success',description:'离开页面前请导出交由编辑复核'})
  refresh(list.value)
 }
 $('#exportReviews').onclick=()=>{download('白与光-医学审稿.json',JSON.stringify({schema:1,records:manuscripts.map(m=>({manuscript:m,opinion:opinions.get(m.id)}))},null,2));ui.toast('已导出审稿文件',{type:'success'})}
 $('#importReviews').onchange=async e=>{
  try{
   const file=e.target.files[0]
   if(file.size>2000000)throw Error()
   const {schema,records}=JSON.parse(await file.text())
   if(schema!==1||!Array.isArray(records))throw Error()
   const pending=new Map()
   let ignored=0
   for(const {manuscript:m,opinion:o} of records){
    if(!o)continue
    if(!valid(o)||pending.has(m.id)||JSON.stringify(manuscripts.find(x=>x.id===m.id))!==JSON.stringify(m)){ignored++;continue}
    pending.set(m.id,o)
   }
   if([...pending.keys()].some(k=>opinions.has(k))&&!confirm('导入将覆盖同稿件的本次意见，是否继续？'))return
   pending.forEach((v,k)=>opinions.set(k,v))
   refresh()
   report.textContent=`导入 ${pending.size} 条意见，跳过 ${ignored} 条无效、重复或版本不匹配的意见。身份尚未核验。`
   ui.toast(`已导入 ${pending.size} 条审稿意见`,{type:pending.size?'success':'info',description:ignored?`已跳过 ${ignored} 条不匹配或无效记录`:''})
  }catch{report.textContent='无法读取审稿文件，请检查格式。'}
  finally{e.target.value=''}
 }
 refresh()
}

