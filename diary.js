
const diaryPage=()=>pagehead('diary','照片、费用和复诊记录加密保存在当前浏览器。离开日记或 5 分钟无操作后自动锁定，未保存的输入会清除。')+`<div class="narrow block" id="journal"><p>正在打开本地存储…</p></div>`
const diary=(()=>{
 let dbPromise,session,timer
 const encoder=new TextEncoder()
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 function encode(bytes){
  let text=''
  for(let off=0;off<bytes.length;off+=16384)text+=String.fromCharCode(...bytes.subarray(off,off+16384))
  return btoa(text)
 }
 function db(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open('baiyuguang-diary-v1',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('vault')
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>resolve(req.result)
  })
  return dbPromise
 }
 async function record(expected,next){
  const base=await db()
  return new Promise((resolve,reject)=>{
   const tx=base.transaction('vault',next===undefined?'readonly':'readwrite')
   const store=tx.objectStore('vault'),get=store.get('main')
   let conflict=false
   get.onsuccess=()=>{
    if(next===undefined)return
    if(get.result?.iv!==expected?.iv){conflict=true;tx.abort();return}
    if(next===null)store.delete('main');else store.put(next,'main')
   }
   tx.oncomplete=()=>resolve(get.result)
   tx.onabort=()=>reject(new Error(conflict?'另一窗口已修改，请重新打开日记。':'本机空间不足或禁止保存。'))
  })
 }
 async function keyFor(password,salt){
  const raw=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(salt),iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 async function seal(key,salt,entries){
  const iv=random(12),data=encoder.encode(JSON.stringify(entries))
  if(data.length>30000000)throw Error('日记超过 30 MB，请减少照片后重试。')
  const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data)
  return {format:'BYG1',salt,iv:encode(iv),body:encode(new Uint8Array(body))}
 }
 function validate(v){
  if(v?.format!=='BYG1'||typeof v.body!=='string'||v.body.length>41000000||decode(v.salt).length!==16||decode(v.iv).length!==12)throw Error('备份格式不匹配。')
 }
 async function unseal(v,key){
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(v.iv)},key,decode(v.body))
  const entries=JSON.parse(new TextDecoder().decode(bytes))
  if(!Array.isArray(entries)||!entries.every(r=>['date','type','note','cost','next','area','photo'].every(k=>typeof r?.[k]==='string')&&(!r.photo||r.photo.startsWith('data:image/jpeg;base64,'))&&Number.isFinite(+r.cost)))throw Error('无效日记')
  return entries
 }
 async function picture(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12000000)throw Error('请使用 12 MB 以内的 JPEG、PNG 或 WebP。')
  const img=await createImageBitmap(file)
  const ratio=Math.min(1,1400/Math.max(img.width,img.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  img.close()
  return canvas.toDataURL('image/jpeg',.84)
 }
 function stop(){
  clearTimeout(timer)
  for(const id of ['photoLightbox','photoCompare']){const d=$('#'+id);if(d){if(d.open)d.close();d.replaceChildren()}}
  if(session){session.key=null;session.entries=null;session=null}
  $('#journal')?.replaceChildren()
 }
 function active(){
  if(!session)return
  clearTimeout(timer)
  timer=setTimeout(lock,300000)
 }
 function lock(){
  stop()
  if($('#journal'))init()
 }
 for(const event of ['pointerdown','keydown','input','scroll'])document.addEventListener(event,active,{passive:true})
 window.addEventListener('pagehide',stop)
 window.addEventListener('pageshow',e=>{if(e.persisted&&$('#journal'))init()})
 function backup(v){
  download('白与光-加密备份-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(v))
  ui.toast('加密备份已下载',{type:'success',description:'请妥善保存文件与密码'})
 }
 async function init(){
  const el=$('#journal')
  if(!el)return
  const box=document.createElement('div')
  el.replaceChildren(box)
  try{
   if(!crypto.subtle)throw Error()
   const stored=await record()
   if(!box.isConnected)return
   box.innerHTML=`<div class="safe"><div class="privacy-pill">🔒 本地 AES-256 加密 · 数据不上传服务器</div><h2>${stored?'解锁日记':'创建私人日记'}</h2>
   <p>使用独立长密码。忘记密码无法恢复。更换浏览器、移动网页或清理浏览数据可能无法再读取记录，请定期导出加密备份。</p>
   <form id="unlock" autocomplete="off"><label>日记密码（至少 12 个字符）<div class="pw-wrap"><input type="password" id="secret" minlength="12" maxlength="256" required autocomplete="off"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="secret">显示</span></div>${stored?'':'<div class="pw-meter" id="pwMeter">请输入至少 12 个字符（建议混合字母与数字）</div>'}</label>
   ${stored?'':'<label>再次输入密码<div class="pw-wrap"><input id="repeat" type="password" required autocomplete="off"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="repeat">显示</span></div></label>'}
   <button class="btn">${stored?'解锁':'创建并打开'}</button></form>
   <details><summary>备份与恢复</summary><p>导入时需要备份对应的密码。恢复会替换现有日记，请先备份。下载的备份仍需妥善保管。</p>
   ${stored?'<button id="archive" class="more">下载当前加密备份</button>':''}
   <form id="restore" autocomplete="off"><div class="dropzone" id="restoreZone"><label style="margin:0">备份文件（支持拖拽 .json 到此处）<input type="file" accept=".json" required></label><div class="dz-meta">支持点击选择或直接拖拽加密备份文件</div></div><label>备份密码<input type="password" required autocomplete="off"></label><button class="btn outline">验证并恢复</button></form></details>
   <p id="feedback" role="alert"></p></div><p>仅使用自己有权保存的照片，尽量避免人脸、姓名和单据。加密保护保存的数据，解锁时屏幕和内存中的内容仍然可见。</p>`
   ui.bindDropzone($('#restoreZone'),{emptyText:'支持点击选择或直接拖拽加密备份文件'})
   box.querySelectorAll('[data-pw-toggle]').forEach(btn=>{
    const flip=()=>{
     const inp=$('#'+btn.dataset.pwToggle)
     const showPw=inp.type==='password'
     inp.type=showPw?'text':'password'
     btn.textContent=showPw?'隐藏':'显示'
    }
    btn.onclick=flip
    btn.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip()}}
   })
   if($('#pwMeter')){
    $('#secret').addEventListener('input',()=>{
     const v=$('#secret').value.trim(),m=$('#pwMeter')
     if(!v.length){m.textContent='请输入至少 12 个字符（建议混合字母与数字）';m.classList.remove('ok')}
     else if(v.length<12){m.textContent=`已输入 ${v.length} 位，还差 ${12-v.length} 位`;m.classList.remove('ok')}
     else{m.textContent=`✓ 长度已达标（${v.length} 位）`;m.classList.add('ok')}
    })
   }
   if(stored)$('#archive').onclick=()=>backup(stored)
   box.onsubmit=async e=>{
    e.preventDefault()
    const form=e.target,restore=form.id==='restore',button=form.querySelector('button')
    if(box.dataset.busy)return
    box.dataset.busy='yes';button.disabled=true
    const status=$('#feedback')
    status.textContent='正在验证…'
    try{
     let v=stored
     if(restore){
      const file=form.querySelector('input').files[0]
      if(file.size>42000000)throw Error()
      v=JSON.parse(await file.text())
     }
     const pass=form.querySelector('[type=password]').value
     if(!v&&(pass!==$('#repeat').value||pass.trim().length<12)){status.textContent='两次密码必须一致，且至少 12 个非首尾空格字符。';return}
     if(v)validate(v)
     const salt=v?.salt||encode(random(16)),key=await keyFor(pass,salt)
     const entries=v?await unseal(v,key):[]
     if(!box.isConnected)return
     if(restore&&stored&&!confirm('备份验证成功，确认替换当前浏览器内的日记？')){status.textContent='已取消恢复。';return}
     if(!v||restore){
      v=await seal(key,salt,entries)
      if(!box.isConnected)return
      await record(stored,v)
     }
     if(!box.isConnected)return
     session={key,entries,v,box}
     active();show()
    }catch{status.textContent='无法打开，请核对密码和备份，或检查浏览器存储权限及其他窗口。'}
    finally{form.reset();button.disabled=false;delete box.dataset.busy}
   }
  }catch{box.innerHTML='<p>无法使用安全存储。请用新版 Edge 或 Chrome 打开下载的网页，并允许本地存储。不会改用明文保存。</p>'}
 }
 function exportIcs(dateStr,summary){
  const dt=dateStr.replace(/-/g,'')
  const d=new Date(dateStr+'T00:00:00');d.setDate(d.getDate()+1)
  const nextDt=d.toISOString().slice(0,10).replace(/-/g,'')
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BaiYuGuang//Followup//CN','BEGIN:VEVENT',`UID:byg-${dt}-${Math.random().toString(36).slice(2,8)}@local`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${dt}`,`DTEND;VALUE=DATE:${nextDt}`,`SUMMARY:皮肤科复诊提醒（${summary||'白与光'}）`,'DESCRIPTION:记得携带「白与光」就诊清单与既往检查记录。','END:VEVENT','END:VCALENDAR'].join('\r\n')
  const link=document.createElement('a')
  link.download=`复诊提醒-${dateStr}.ics`
  link.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  ui.toast('复诊日历文件已导出',{type:'success',description:'打开 .ics 文件即可添加到手机或电脑日历'})
 }
 function openPhotoLightbox(r){
  let dlg=$('#photoLightbox')
  if(!dlg){dlg=document.createElement('dialog');dlg.id='photoLightbox';dlg.className='photo-modal';document.body.appendChild(dlg)}
  dlg.innerHTML=`<div class="between"><strong>${esc(r.date)} · ${esc(r.area)}</strong><button type="button" class="toggle-all" id="closeLightbox">关闭</button></div><img class="lightbox-img" alt="放大查看本次记录照片" src="${esc(r.photo)}">${r.note?`<p style="margin-top:12px">${esc(r.note)}</p>`:''}`
  dlg.querySelector('#closeLightbox').onclick=()=>dlg.close()
  dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
  dlg.showModal()
 }
 function openPhotoCompare(entries){
  const withPhoto=entries.map((r,i)=>({r,i})).filter(x=>x.r.photo)
  if(withPhoto.length<2)return
  let dlg=$('#photoCompare')
  if(!dlg){dlg=document.createElement('dialog');dlg.id='photoCompare';dlg.className='photo-modal';document.body.appendChild(dlg)}
  let left=withPhoto.length-1,right=0
  const renderPair=()=>{
   const L=withPhoto[left].r,R=withPhoto[right].r
   dlg.innerHTML=`<div class="between"><strong>照片前后对比</strong><button type="button" class="toggle-all" id="closeCompare">关闭</button></div>
   <div class="photo-pair">
    <figure><label><small>较早记录</small><select id="cmpLeft">${withPhoto.map((x,k)=>`<option value="${k}" ${k===left?'selected':''}>${esc(x.r.date)} · ${esc(x.r.area)}</option>`).join('')}</select></label><img alt="对比照片左" src="${esc(L.photo)}"><figcaption>${esc(L.type)}${L.note?' · '+esc(L.note.slice(0,80)):''}</figcaption></figure>
    <figure><label><small>近期记录</small><select id="cmpRight">${withPhoto.map((x,k)=>`<option value="${k}" ${k===right?'selected':''}>${esc(x.r.date)} · ${esc(x.r.area)}</option>`).join('')}</select></label><img alt="对比照片右" src="${esc(R.photo)}"><figcaption>${esc(R.type)}${R.note?' · '+esc(R.note.slice(0,80)):''}</figcaption></figure>
   </div>`
   dlg.querySelector('#closeCompare').onclick=()=>dlg.close()
   dlg.querySelector('#cmpLeft').onchange=e=>{left=+e.target.value;renderPair()}
   dlg.querySelector('#cmpRight').onchange=e=>{right=+e.target.value;renderPair()}
  }
  dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
  renderPair()
  dlg.showModal()
 }
 function show(message=''){
  const s=session,{box,entries}=s
  box.onsubmit=null
  const totalCost=entries.reduce((n,r)=>n+Math.round(Number(r.cost)*100),0)/100
  const todayStr=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
  const upcomingEntry=entries.filter(r=>r.next&&r.next>=todayStr).sort((a,b)=>a.next.localeCompare(b.next))[0]
  const upcoming=upcomingEntry?.next
  const daysLeft=upcoming?Math.round((new Date(upcoming+'T00:00:00')-new Date(todayStr+'T00:00:00'))/86400000):null
  const photoCount=entries.filter(r=>r.photo).length
  box.innerHTML=`<div class="between"><h2>我的时间线</h2><button id="lock" class="btn outline">立即锁定</button></div>
  <div class="kpi-strip" style="grid-template-columns:repeat(2,1fr)">
   <div class="kpi-card accent"><small>已加密记录</small><span class="kpi-val" id="diaryCount">0</span></div>
   <div class="kpi-card"><small>已填写费用合计</small><span class="kpi-val" id="diaryCost">¥0.00</span></div>
  </div>
  ${upcoming?`<div class="followup-banner"><div><strong>📅 下次复诊：${esc(upcoming)}</strong> <span>${daysLeft===0?'就在今天，别忘带就诊清单':'还有 '+daysLeft+' 天'}</span></div><button type="button" class="toggle-all" id="exportNextIcs">加入日历 .ics</button></div>`:''}
  <div class="actions"><button class="btn" id="addEntry">＋ 记一笔</button>${photoCount>=2?'<button type="button" class="btn outline" id="comparePhotos">对比两张照片</button>':''}<button id="archive" class="more">导出加密备份</button></div>
  <p role="status">${message}</p><div id="editor"></div>
  ${entries.length?`<div class="chips" id="diaryChips" style="margin:14px 0 8px">${['全部','日常变化','治疗','复诊','费用'].map((t,i)=>`<button type="button" data-dtype="${t}" aria-pressed="${i===0}">${t}</button>`).join('')}</div>`:''}
  <div id="timeline">${entries.map((r,i)=>`<article class="entry" data-etype="${esc(r.type)}"><div><small>${esc(r.date)}　${esc(r.type)}</small><h3>${esc(r.area)}</h3><p class="personal">${esc(r.note)}</p>
  <p>${r.cost?'¥'+esc(r.cost):''}　${r.next?'复诊日期 '+esc(r.next):''}</p>
  <button data-edit="${i}">编辑</button>　<button data-remove="${i}">删除</button>${r.next?`　<button type="button" data-ics="${i}">日历提醒</button>`:''}</div>
  ${r.photo?`<a href="#" data-zoom="${i}"><img alt="放大查看本次记录照片" src="${esc(r.photo)}"></a>`:''}</article>`).join('')||'<p>尚无记录。可以从第一次发现白斑或最近一次复诊开始。</p>'}</div>
  <button id="erase" class="sub">删除本机日记</button><p id="warning" role="alert"></p>`
  ui.animateNumber($('#diaryCount'),entries.length,{suffix:' 条'})
  ui.animateNumber($('#diaryCost'),totalCost,{prefix:'¥',decimals:2})
  if($('#exportNextIcs'))$('#exportNextIcs').onclick=()=>exportIcs(upcoming,upcomingEntry.area)
  if($('#comparePhotos'))$('#comparePhotos').onclick=()=>openPhotoCompare(entries)
  if($('#diaryChips'))$('#diaryChips').onclick=e=>{
   const b=e.target.closest('[data-dtype]')
   if(!b)return
   $('#diaryChips').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))
   const t=b.dataset.dtype
   $('#timeline').querySelectorAll('.entry').forEach(el=>el.hidden=t!=='全部'&&el.dataset.etype!==t)
  }
  $('#lock').onclick=()=>{lock();ui.toast('日记已锁定',{type:'info',duration:2200})}
  $('#archive').onclick=()=>backup(s.v)
  $('#addEntry').onclick=()=>editor(-1)
  $('#erase').onclick=async()=>{
   if(s.busy||!confirm('永久删除本浏览器内的加密日记？导出的文件需另行处理。'))return
   if(prompt('输入「删除日记」确认清除本机日记')!=='删除日记')return
   try{await record(s.v,null);if(session===s)lock()}catch{if(session===s)$('#warning').textContent='删除失败，请重新打开后确认。'}
  }
  $('#timeline').onclick=e=>{
   const t=e.target.closest('button,a')
   if(!t||s.busy)return
   e.preventDefault()
   if(t.dataset.edit)editor(+t.dataset.edit)
   if(t.dataset.zoom)openPhotoLightbox(entries[+t.dataset.zoom])
   if(t.dataset.ics)exportIcs(entries[+t.dataset.ics].next,entries[+t.dataset.ics].area)
   if(t.dataset.remove&&confirm('删除这条记录及其照片？'))save(s,entries.filter((_,i)=>i!==+t.dataset.remove))
  }
 }
 async function save(s,items){
  if(s!==session||s.busy)return
  s.busy=true
  try{
   items.sort((a,b)=>b.date.localeCompare(a.date))
   const next=await seal(s.key,s.v.salt,items)
   if(s!==session)return
   await record(s.v,next)
   if(s!==session)return
   s.v=next;s.entries=items;show('已加密保存。')
   ui.toast('已加密保存',{type:'success',duration:2400})
  }catch(err){if(s===session){const warn=$('#warning');warn.textContent='未保存。'+err.message;warn.scrollIntoView()}}
  finally{s.busy=false}
 }
 function editor(i){
  const s=session,r=s.entries[i]
  if(s.busy)return
  const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
  $('#editor').innerHTML=`<form class="safe" autocomplete="off" id="entryForm">
  <div class="compare"><label>日期<input type="date" name="date" required max="${today}" value="${today}"></label>
  <label>类型<select name="type">${['日常变化','治疗','复诊','费用'].map(x=>`<option>${x}</option>`).join('')}</select></label>
  <label>支出（元）<input name="cost" min="0" max="9999999" step="0.01" type="number"></label><label>下次复诊<input name="next" type="date"></label></div>
  <label>部位或标题<input name="area" maxlength="60" required></label>
  <label>变化、治疗经过或医生嘱咐<textarea name="note" maxlength="4000"></textarea></label>
  <div class="dropzone" id="photoZone"><label style="margin:0">照片（可选，支持拖拽，最长边压缩到 1400 像素）<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="dz-meta">支持 JPEG、PNG 或 WebP（12 MB 以内），仅本地加密保存</div><div class="dz-preview" hidden></div></div>
  ${r?.photo?'<label><input type="checkbox" name="drop"> 移除原照片</label>':''}
  <div class="actions"><button class="btn">加密保存</button><button type="button" id="dismiss">取消</button></div><p role="alert" id="formError"></p></form>`
  const f=$('#entryForm')
  ui.bindDropzone($('#photoZone'),{emptyText:'支持 JPEG、PNG 或 WebP（12 MB 以内），仅本地加密保存'})
  if(r)for(const k of ['date','type','area','cost','next','note'])f.elements[k].value=r[k]
  $('#dismiss').onclick=()=>f.remove()
  f.scrollIntoView({block:'nearest'})
  f.onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(f)),button=f.querySelector('button')
   button.disabled=true
   try{
    data.photo=data.photo.size?await picture(data.photo):data.drop?'':r?.photo||''
    delete data.drop
    if(!f.isConnected||session!==s)return
    const items=[...s.entries]
    if(i<0)items.unshift(data);else items[i]=data
    await save(s,items)
   }catch{if(f.isConnected)$('#formError').textContent='照片读取失败，请使用 12 MB 以内的 JPEG、PNG 或 WebP。'}
   finally{button.disabled=false}
  }
 }
 return {init,stop}
})()

