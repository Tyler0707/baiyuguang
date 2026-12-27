
// Only public, de-identified fields belong here. Keep original authorizations outside the web folder.
const editorial={
 cases:[],
 signoffs:[]
}
function installEditorial(){
 for(const item of editorial.cases){
  if(!item.authorized||!item.withdrawalChecked||!item.doctorChecked||!item.textApproved||!/^C-[A-Za-z0-9-]{3,40}$/.test(item.code))continue
  const data=[item.title,item.method,item.outcome,item.course,item.effect,item.followUp,item.expense]
  if(!data.every(t=>typeof t==='string'&&t.trim()&&!/[<>]/.test(t)))continue
  if(!item.reviewer||!item.date||item.date>new Date().toISOString().slice(0,10))continue
  const key='authorized-'+item.code
  if(Object.hasOwn(sources,key))continue
  sources[key]=['患者授权摘要 · '+item.code+' · 审校 '+item.reviewer+' · '+item.date,'#review']
  clinicalCases.push([item.title,item.method,item.outcome,item.course,item.effect,item.followUp,key])
 }
}
function publicSignoff(m){
 const record=editorial.signoffs.find(r=>r.identityChecked&&r.signed&&r.verdict==='建议通过'&&r.by&&r.date&&r.until&&JSON.stringify(r.manuscript)===JSON.stringify(m))
 if(!record)return ''
 const today=new Date().toISOString().slice(0,10)
 if(record.date>today||record.until<today)return '已到复核期，待复审'
 return '已核验审校 · '+record.by+' · '+record.date+' · 下次复核 '+record.until
}
function ledger(){
 const records=manuscripts.map(m=>[m,publicSignoff(m)]).filter(r=>r[1])
 return `<details><summary>公开核验记录 · ${records.length} 条</summary>${records.map(([m,text])=>`<p>${esc(m.title)}　${esc(text)}</p>`).join('')||'<p>暂无已核验的审稿意见。仅编辑核实执业资质、专业和签署记录后，才会随新版本公布审校信息。</p>'}</details>`
}
function inviteLetter(){
 return `白与光 · 皮肤科医学审校邀请

医生您好！

白与光是面向白癜风患者与亲友的公益科普项目。我们希望邀请您以独立审稿人的身份，校对您专业范围内的条目。您可以选择参与范围，也可以随时退出。

请重点核对疾病分型、治疗适用人群、当地批准状态、不良反应、研究终点、资料时效及可能误导读者的表述。请特别指出需要暂停展示或重新查证的内容。案例只供审阅去标识摘要，无需提供真实病历。

收到网页文件后，请打开「医学审核」，选择稿件，逐条注明修改依据及利益冲突，保存后导出意见，通过双方确认的渠道交还编辑。请勿在文件中写入患者资料。若愿参与，请先与邀请人约定审稿范围、时间、身份核验和署名方式。公开署名与最终稿需另行征得您的确认。

感谢您的时间。
白与光编辑团队`
}
function caseGuide(){
 return `白与光 · 患者经历授权与核对单（离线使用）
请勿在此表填写姓名、证件号、联系方式、具体日期、医院、病历或上传照片。该表不联网提交。请编辑另行安全保管书面授权原件。

匿名编号 C-____
题目与治疗方式：
治疗前情况与经过（按相对时间）：
观察时点、本人感受、实际效果与不良反应：
随访、复发情况或失访：
费用（可选，说明币种、周期、是否报销及自付范围，未知写未核实）：

由本人选择授权范围
□ 仅供指定编辑与医学审稿人阅读，不允许公开
□ 在确认去标识定稿后允许在白与光网页和可下载的离线版展示文字摘要
以上选项均不授权照片、病历或商业使用。可以拒绝或撤回。编辑应在同意前提供撤回方式，说明既有下载副本无法远程收回。

编辑复核
□ 核实本人意愿与授权范围，单独记录授权、撤回渠道及期限
□ 已去除可识别信息并由本人确认定稿
□ 已取得皮肤科专业人员对定稿的审校意见
□ 发布前再次确认授权有效，撤回时从后续版本删除`
}

