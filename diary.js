
const diaryPage=()=>pagehead('diary','照片、费用和复诊记录加密保存在当前浏览器。离开日记或 5 分钟无操作后自动锁定，未保存的输入会清除。')+`<div class="narrow block" id="journal"><p>正在打开本地存储…</p></div>`
const diary=(()=>{
 let dbPromise,session,timer
 const encoder=new TextEncoder()
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 const nowIso=()=>new Date().toISOString()
 const ymdOfIso=iso=>{const d=new Date(iso);return isNaN(d.getTime())?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
 const unbacked=v=>!v||!v.lastBackupAt||(!!v.modifiedAt&&v.modifiedAt>v.lastBackupAt)
 const backupHintText=v=>v.lastBackupAt?`💾 自上次导出备份（${ymdOfIso(v.lastBackupAt)}）后又有新改动尚未备份；换手机、换浏览器或清理数据前请先导出加密备份。`:'💾 还没有导出过加密备份；换手机、换浏览器或清理数据前请先导出加密备份。'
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
  window.__diaryPaperText=null
  for(const id of ['photoLightbox','photoCompare']){const d=$('#'+id);if(d){if(d.open)d.close();d.replaceChildren()}}
  if(session){session.key=null;session.entries=null;session=null}
  $('#journal')?.replaceChildren()
  const paper=document.querySelector('pre#paper');if(paper&&paper.dataset.diaryPaper)paper.remove()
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
  download('白与光-加密备份-'+ui.todayStr()+'.json',JSON.stringify(v))
  ui.toast('加密备份已下载',{type:'success',description:'请妥善保存文件与密码'})
 }
 async function init(){
  const el=$('#journal')
  if(!el)return
  const box=document.createElement('div')
  el.replaceChildren(box)
  try{
   if(!crypto.subtle)throw Error()
   let stored=await record()
   if(!box.isConnected)return
   box.innerHTML=`<div class="safe"><div class="privacy-pill">🔒 本地 AES-256 加密 · 数据不上传服务器</div><h2>${stored?'解锁日记':'创建私人日记'}</h2>
   <p>使用独立长密码。忘记密码无法恢复。更换浏览器、移动网页或清理浏览数据可能无法再读取记录，请定期导出加密备份。</p>
   <form id="unlock" autocomplete="off"><label>日记密码（至少 12 个字符）<div class="pw-wrap"><input type="password" id="secret" minlength="12" maxlength="256" required autocomplete="${stored?'current-password':'new-password'}"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="secret">显示</span></div>${stored?'':'<div class="pw-meter" id="pwMeter">请输入至少 12 个字符（中文长句或混合字母数字均可）</div>'}</label>
   ${stored?'':'<label>再次输入密码<div class="pw-wrap"><input id="repeat" type="password" minlength="12" maxlength="256" required autocomplete="new-password"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="repeat">显示</span></div></label>'}
   <button class="btn">${stored?'解锁':'创建并打开'}</button></form>
   <details><summary>备份与恢复</summary><p>导入时需要备份对应的密码。恢复会替换现有日记，请先备份。下载的备份仍需妥善保管。</p>
   ${stored?'<button id="archive" class="more">下载当前加密备份</button>':''}
   <form id="restore" autocomplete="off"><div class="dropzone" id="restoreZone"><label style="margin:0">备份文件（支持拖拽 .json 到此处）<input type="file" accept=".json" required></label><div class="dz-meta">支持点击选择或直接拖拽加密备份文件</div></div><label>备份密码<input type="password" required autocomplete="off"></label><button class="btn outline">验证并恢复</button></form>
   ${stored?'<button type="button" class="forgot-erase" id="forgotErase">忘记密码且无法恢复备份？清除本机加密数据后重新创建</button>':''}</details>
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
    const updateMeter=()=>{
     const v=$('#secret').value.trim(),m=$('#pwMeter')
     if(!m)return
     if(!v.length){m.textContent='请输入至少 12 个字符（中文长句或混合字母数字均可）';m.classList.remove('ok');return}
     if(v.length<12){m.textContent=`已输入 ${v.length} 位，还差 ${12-v.length} 位`;m.classList.remove('ok');return}
     m.classList.add('ok')
     const weak=/^(.)\1+$/.test(v)||/^(0123456789|1234567890|abcdefghijklmnopqrstuvwxyz)/i.test(v)
     m.textContent=`✓ 长度已达标（${v.length} 位）`+(weak||new Set(v).size<4?' · 字符太重复，建议换成一句你记得住的话':'')
    }
    $('#secret').addEventListener('input',updateMeter)
   }
   if(stored)$('#archive').onclick=async()=>{
    const stamped={...stored,lastBackupAt:nowIso()}
    backup(stamped)
    try{await record(stored,stamped);stored=stamped}catch{}
   }
   if(stored)$('#forgotErase')?.addEventListener('click',async()=>{
    if(!confirm('忘记密码后原数据无法找回。确定永久清除本浏览器内已加密的日记吗？（已导出的备份文件不受影响）'))return
    if(prompt('请输入「清除」确认删除本机加密日记')!=='清除')return
    try{await record(stored,null);if(box.isConnected){ui.toast('本机加密日记已清除',{type:'info'});init()}}
    catch{const fb=$('#feedback');if(fb)fb.textContent='清除未完成，可能在其他窗口被修改，请刷新后重试。'}
   })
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
      const fi=form.querySelector('input'),file=fi.files[0]||fi._droppedFile
      if(!file||file.size>42000000)throw Error()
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
      v={...await seal(key,salt,entries),modifiedAt:nowIso(),...(restore?{lastBackupAt:nowIso()}:{})}
      if(!box.isConnected)return
      await record(stored,v)
     }
     if(!box.isConnected)return
     session={key,entries,v,box,dirty:!restore&&entries.length>0&&unbacked(v)}
     active();show()
    }catch{status.textContent='无法打开，请核对密码和备份，或检查浏览器存储权限及其他窗口。'}
    finally{form.reset();const fi=form.querySelector('input[type=file]');if(fi)fi._droppedFile=null;button.disabled=false;delete box.dataset.busy;if(box.isConnected&&form.id==='unlock')$('#secret')?.dispatchEvent(new Event('input'))}
   }
  }catch{box.innerHTML='<p>无法使用安全存储。请用新版 Edge 或 Chrome 打开下载的网页，并允许本地存储。不会改用明文保存。</p>'}
 }
 function exportIcs(dateStr,summary){
  if(!ui.downloadIcs({date:dateStr,title:'皮肤科复诊提醒'+(summary?`（${summary}）`:''),filename:`复诊提醒-${dateStr}.ics`}))return
  ui.toast('复诊日历文件已导出',{type:'success',description:'打开 .ics 文件即可添加到手机或电脑日历，含提前一天提醒'})
 }
 function openPhotoLightbox(r){
  let dlg=$('#photoLightbox')
  if(!dlg){dlg=document.createElement('dialog');dlg.id='photoLightbox';dlg.className='photo-modal';document.body.appendChild(dlg)}
  dlg.innerHTML=`<div class="between"><strong>${esc(r.date)} · ${esc(r.area)}</strong><button type="button" class="toggle-all" id="closeLightbox">关闭</button></div><img class="lightbox-img" alt="放大查看本次记录照片" src="${esc(r.photo)}">${r.note?`<p style="margin-top:12px">${esc(r.note)}</p>`:''}`
  dlg.querySelector('#closeLightbox').onclick=()=>dlg.close()
  dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
  dlg.showModal()
 }
 function drawCompareImage(o){
  return new Promise((resolve,reject)=>{
   try{
    const sw=Math.max(1,o.width),sh=Math.max(1,o.height)
    const W=Math.round(Math.min(1600,Math.max(960,sw*2))/2)*2
    const S=W/sw
    const imgH=Math.max(1,Math.round(sh*S))
    const footH=Math.round(W*0.105)
    const cv=document.createElement('canvas');cv.width=W;cv.height=imgH+footH
    const ctx=cv.getContext('2d')
    const fill=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
    const drawImg=(img,rect,opt={})=>{
     const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height
     if(!iw||!ih)return
     const k=Math.min(rect.w/iw,rect.h/ih)*o.zoom
     const dw=iw*k,dh=ih*k
     const cx=rect.x+rect.w/2+(opt.tx||0),cy=rect.y+rect.h/2+(opt.ty||0)
     ctx.save()
     if(opt.clip){ctx.beginPath();ctx.rect(opt.clip.x,opt.clip.y,opt.clip.w,opt.clip.h);ctx.clip()}
     ctx.globalAlpha=opt.alpha==null?1:opt.alpha
     ctx.drawImage(img,cx-dw/2,cy-dh/2,dw,dh)
     ctx.restore()
    }
    const zoom=Math.max(1,+o.zoom||1),tx=(+o.bx||0)*S,ty=(+o.by||0)*S
    if(o.mode==='side'){
     fill(0,0,W,imgH,'#cfdad3')
     const gap=Math.max(2,Math.round(4*S)),cw=(W-gap)/2
     fill(0,0,cw,imgH,'#e9eeea');drawImg(o.imgA,{x:0,y:0,w:cw,h:imgH})
     fill(cw+gap,0,cw,imgH,'#e9eeea');drawImg(o.imgB,{x:cw+gap,y:0,w:cw,h:imgH})
    }else if(o.mode==='fade'){
     fill(0,0,W,imgH,'#eef2ee')
     drawImg(o.imgA,{x:0,y:0,w:W,h:imgH})
     const alpha=Math.max(0,Math.min(1,(+o.fade||0)/100))
     ctx.save();ctx.globalAlpha=alpha;fill(0,0,W,imgH,'#eef2ee');ctx.restore()
     drawImg(o.imgB,{x:0,y:0,w:W,h:imgH},{tx,ty,alpha})
    }else{
     fill(0,0,W,imgH,'#eef2ee')
     drawImg(o.imgA,{x:0,y:0,w:W,h:imgH})
     const split=Math.round(W*Math.max(0,Math.min(100,+o.pos||0))/100)
     fill(split,0,W-split,imgH,'#eef2ee')
     drawImg(o.imgB,{x:0,y:0,w:W,h:imgH},{tx,ty,clip:{x:split,y:0,w:W-split,h:imgH}})
     const lw=Math.max(2,Math.round(2*S))
     ctx.save();ctx.fillStyle='rgba(20,60,48,.45)';ctx.fillRect(split-lw/2-Math.max(1,Math.round(S/2)),0,lw+2*Math.max(1,Math.round(S/2)),imgH);ctx.fillStyle='#fff';ctx.fillRect(split-lw/2,0,lw,imgH);ctx.restore()
    }
    const fy=imgH
    fill(0,fy,W,footH,'#fffefa')
    ctx.fillStyle='#e3ece6';ctx.fillRect(0,fy,W,Math.max(1,Math.round(S)))
    const pad=Math.round(W*0.025)
    const fs=Math.max(16,Math.round(W*0.019))
    const fitText=(t,maxW)=>{ctx.font=`600 ${fs}px "Microsoft YaHei","PingFang SC",sans-serif`;if(ctx.measureText(t).width<=maxW)return t;let lo=0,hi=t.length;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(ctx.measureText(t.slice(0,mid)+'…').width<=maxW)lo=mid;else hi=mid-1}return lo?t.slice(0,lo)+'…':''}
    const half=(W-pad*3)/2
    ctx.textBaseline='top'
    ctx.fillStyle='#163b32';ctx.font=`600 ${fs}px "Microsoft YaHei","PingFang SC",sans-serif`
    ctx.textAlign='left';ctx.fillText(fitText(o.capA||'',half),pad,fy+Math.round(footH*0.16))
    ctx.textAlign='right';ctx.fillText(fitText(o.capB||'',half),W-pad,fy+Math.round(footH*0.16))
    ctx.textAlign='left'
    ctx.font=`${Math.max(12,Math.round(fs*0.78))}px "Microsoft YaHei","PingFang SC",sans-serif`
    ctx.fillStyle='#516a62'
    const footMax=W-pad*2
    const foot=o.foot||''
    let ft=foot
    if(ctx.measureText(ft).width>footMax){let lo=0,hi=ft.length;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(ctx.measureText(ft.slice(0,mid)+'…').width<=footMax)lo=mid;else hi=mid-1}ft=lo?ft.slice(0,lo)+'…':''}
    ctx.fillText(ft,pad,fy+Math.round(footH*0.58))
    cv.toBlob(b=>b?resolve(b):reject(new Error('toBlob failed')),'image/jpeg',0.9)
   }catch(e){reject(e)}
  })
 }
 function openPhotoCompare(entries,initialArea=''){
  const withPhoto=entries.map((r,i)=>({r,i})).filter(x=>x.r.photo).sort((a,b)=>a.r.date.localeCompare(b.r.date)||b.i-a.i).map(x=>x.r)
  if(withPhoto.length<2)return
  const areaCounts=new Map()
  withPhoto.forEach(r=>areaCounts.set(r.area,(areaCounts.get(r.area)||0)+1))
  const pairableAreas=[...areaCounts.entries()].filter(([,n])=>n>=2).map(([a,n])=>({area:a,n}))
  let dlg=$('#photoCompare')
  if(!dlg){dlg=document.createElement('dialog');dlg.id='photoCompare';dlg.className='photo-modal cmp-modal';document.body.appendChild(dlg)}
  const initFilter=(typeof initialArea==='string'&&(areaCounts.get(initialArea)||0)>=2)?initialArea:''
  let left=0,right=0,zoom=1,pos=50,fade=50,mode='overlay',areaFilter=initFilter,bx=0,by=0
  const pool=()=>withPhoto.filter(r=>!areaFilter||r.area===areaFilter)
  right=pool().length-1
  const optionsHtml=sel=>pool().map((r,k)=>`<option value="${k}" ${k===sel?'selected':''}>${esc(r.date)} · ${esc(r.area)}</option>`).join('')
  dlg.innerHTML=`<div class="between"><strong>照片前后对比</strong><button type="button" class="toggle-all" id="closeCompare">关闭</button></div>
  ${pairableAreas.length?`<label class="cmp-area-label"><small>只对比同一部位（避免拿手背和脸比）</small><select id="cmpAreaFilter"><option value="" ${areaFilter===''?'selected':''}>全部有照片的部位</option>${pairableAreas.map(a=>`<option value="${esc(a.area)}" ${areaFilter===a.area?'selected':''}>${esc(a.area)}（${a.n} 张）</option>`).join('')}</select></label>`:''}
  <div class="photo-pair-selects">
   <label><small id="cmpLabelA">照片 A（左 / 底层）</small><select id="cmpLeft">${optionsHtml(left)}</select></label>
   <button type="button" class="swap-btn" id="cmpSwap" title="交换 A 与 B" aria-label="交换照片 A 与 B">⇄</button>
   <label><small id="cmpLabelB">照片 B（右 / 上层）</small><select id="cmpRight">${optionsHtml(right)}</select></label>
  </div>
  <p class="cmp-mismatch" id="cmpMismatch" hidden>提示：当前 A 和 B 不是同一部位，位置对齐可能不准，建议在上面对应选择同一部位。</p>
  <div class="cmp-toolbar">
   <div class="chips" style="margin:0"><button type="button" id="cmpModeOverlay" aria-pressed="true">滑动分界</button><button type="button" id="cmpModeFade" aria-pressed="false">渐变融合</button><button type="button" id="cmpModeSide" aria-pressed="false">并排查看</button></div>
   <div class="cmp-zoom"><button type="button" class="cmp-grid-btn" id="cmpGridToggle" aria-pressed="false" title="叠加九宫格参照线，便于对齐关节纹或五官轮廓">网格线</button><small>缩放</small><button type="button" data-cmp-zoom="-1" aria-label="缩小">－</button><output id="cmpZoomLabel">100%</output><button type="button" data-cmp-zoom="1" aria-label="放大">＋</button></div>
  </div>
  <div class="cmp-stage overlay" id="cmpStage" style="--pos:50%;--zoom:1;--fade:0.5;--bx:0px;--by:0px">
   <div class="cmp-cell cmp-cell-a"><img class="cmp-base" alt="照片 A"></div>
   <div class="cmp-cell cmp-cell-b"><img class="cmp-top" alt="照片 B"></div>
   <div class="cmp-divider" aria-hidden="true"></div>
   <div class="cmp-grid-lines" id="cmpGridLines" aria-hidden="true" hidden></div>
  </div>
  <label class="cmp-slider-label"><span id="cmpSliderText">分界线位置</span><input type="range" id="cmpSlider" min="0" max="100" value="50" aria-label="分界线位置或照片 B 不透明度"></label>
  <div class="cmp-nudge" id="cmpNudgeBar"><span class="cmp-nudge-label">B 图对齐微调</span><button type="button" data-nudge="-4,0" aria-label="照片 B 向左微调">←</button><button type="button" data-nudge="0,-4" aria-label="照片 B 向上微调">↑</button><button type="button" data-nudge="0,4" aria-label="照片 B 向下微调">↓</button><button type="button" data-nudge="4,0" aria-label="照片 B 向右微调">→</button><button type="button" class="cmp-nudge-reset" id="cmpNudgeReset">复位</button><output id="cmpOffsetLabel" aria-live="off">0, 0</output></div>
  <div class="cmp-captions"><span id="cmpCapL"></span><span id="cmpCapR"></span></div>
  <div class="cmp-export-row"><button type="button" class="btn outline" id="cmpSaveImgBtn">保存对比图 .jpg</button><small>按当前模式与缩放/微调导出为未加密图片（不含网格参照线），可留存或给医生看。</small></div>
  <p class="cmp-tip">观察复色建议在相近光线、距离和角度下拍摄。叠图/融合模式下可直接左右拖动画面。</p>`
  const stage=dlg.querySelector('#cmpStage'),slider=dlg.querySelector('#cmpSlider'),baseImg=dlg.querySelector('.cmp-base'),topImg=dlg.querySelector('.cmp-top')
  const syncImgs=()=>{
   const list=pool(),A=list[left],B=list[right]
   if(!A||!B)return
   baseImg.src=A.photo;topImg.src=B.photo
   dlg.querySelector('#cmpCapL').textContent=`A：${A.date} · ${A.area}（${A.type}）`
   dlg.querySelector('#cmpCapR').textContent=`B：${B.date} · ${B.area}（${B.type}）`
   dlg.querySelector('#cmpMismatch').hidden=A.area===B.area
  }
  const syncPos=v=>{pos=Math.max(0,Math.min(100,Math.round(+v||0)));stage.style.setProperty('--pos',pos+'%');if(mode==='overlay')slider.value=pos}
  const syncFade=v=>{fade=Math.max(0,Math.min(100,Math.round(+v||0)));stage.style.setProperty('--fade',(fade/100).toFixed(2));if(mode==='fade')slider.value=fade}
  const syncView=()=>{
   stage.classList.toggle('overlay',mode==='overlay');stage.classList.toggle('fade',mode==='fade');stage.classList.toggle('side',mode==='side')
   dlg.querySelector('#cmpModeOverlay').setAttribute('aria-pressed',String(mode==='overlay'))
   dlg.querySelector('#cmpModeFade').setAttribute('aria-pressed',String(mode==='fade'))
   dlg.querySelector('#cmpModeSide').setAttribute('aria-pressed',String(mode==='side'))
   dlg.querySelector('.cmp-slider-label').hidden=mode==='side'
   dlg.querySelector('#cmpSliderText').textContent=mode==='fade'?'照片 B 不透明度':'分界线位置'
   dlg.querySelector('#cmpLabelA').textContent=mode==='side'?'照片 A（左）':mode==='fade'?'照片 A（底层）':'照片 A（左 / 底层）'
   dlg.querySelector('#cmpLabelB').textContent=mode==='side'?'照片 B（右）':mode==='fade'?'照片 B（上层 · 叠合）':'照片 B（右 / 上层）'
   slider.value=mode==='fade'?fade:pos
   stage.style.setProperty('--pos',pos+'%');stage.style.setProperty('--fade',(fade/100).toFixed(2))
   stage.style.setProperty('--zoom',zoom)
   stage.style.setProperty('--bx',bx+'px');stage.style.setProperty('--by',by+'px')
   dlg.querySelector('#cmpOffsetLabel').textContent=`${bx}, ${by}`
   dlg.querySelector('#cmpNudgeBar').hidden=mode==='side'
   dlg.querySelector('#cmpZoomLabel').textContent=Math.round(zoom*100)+'%'
  }
  const renderSelects=()=>{
   dlg.querySelector('#cmpLeft').innerHTML=optionsHtml(left)
   dlg.querySelector('#cmpRight').innerHTML=optionsHtml(right)
   dlg.querySelector('#cmpLeft').value=left;dlg.querySelector('#cmpRight').value=right
  }
  dlg.querySelector('#closeCompare').onclick=()=>dlg.close()
  dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
  const areaSel=dlg.querySelector('#cmpAreaFilter')
  if(areaSel)areaSel.onchange=e=>{areaFilter=e.target.value;left=0;right=pool().length-1;renderSelects();syncImgs();syncView()}
  dlg.querySelector('#cmpLeft').onchange=e=>{left=+e.target.value;syncImgs()}
  dlg.querySelector('#cmpRight').onchange=e=>{right=+e.target.value;syncImgs()}
  dlg.querySelector('#cmpSwap').onclick=()=>{[left,right]=[right,left];dlg.querySelector('#cmpLeft').value=left;dlg.querySelector('#cmpRight').value=right;syncImgs()}
  dlg.querySelector('#cmpModeOverlay').onclick=()=>{mode='overlay';syncView()}
  dlg.querySelector('#cmpModeFade').onclick=()=>{mode='fade';syncView()}
  dlg.querySelector('#cmpModeSide').onclick=()=>{mode='side';syncView()}
  dlg.querySelector('.cmp-zoom').onclick=e=>{
   const b=e.target.closest('[data-cmp-zoom]');if(!b)return
   zoom=Math.max(1,Math.min(3,Math.round((zoom+(+b.dataset.cmpZoom>0?.25:-.25))*100)/100));syncView()
  }
  dlg.querySelector('#cmpGridToggle').onclick=e=>{
   const g=dlg.querySelector('#cmpGridLines'),next=g.hidden
   g.hidden=!next;e.currentTarget.setAttribute('aria-pressed',String(next))
  }
  dlg.querySelector('#cmpNudgeBar').onclick=e=>{
   const reset=e.target.closest('#cmpNudgeReset'),b=e.target.closest('[data-nudge]')
   if(!reset&&!b)return
   if(reset){bx=0;by=0}else{const [dx,dy]=b.dataset.nudge.split(',').map(Number);bx=Math.max(-80,Math.min(80,bx+dx));by=Math.max(-80,Math.min(80,by+dy))}
   syncView()
  }
  slider.oninput=e=>{if(mode==='fade')syncFade(e.target.value);else syncPos(e.target.value)}
  let dragging=false
  const posFromEvent=e=>{const r=stage.getBoundingClientRect();if(!r.width)return;const v=(e.clientX-r.left)/r.width*100;if(mode==='fade')syncFade(v);else syncPos(v)}
  stage.onpointerdown=e=>{if(mode==='side')return;dragging=true;posFromEvent(e);try{stage.setPointerCapture(e.pointerId)}catch{}}
  stage.onpointermove=e=>{if(dragging&&mode!=='side')posFromEvent(e)}
  stage.onpointerup=stage.onpointercancel=()=>{dragging=false}
  dlg.querySelector('#cmpSaveImgBtn').onclick=async()=>{
   const list=pool(),A=list[left],B=list[right]
   if(!A||!B||!baseImg.naturalWidth||!topImg.naturalWidth)return
   if(!confirm('即将把当前对比效果保存为「未加密」的 .jpg 图片（不含网格参照线）。\n\n图片可能保存在共享下载目录、相册或云同步中，请确认只用于自己留存或给医生看。确定保存吗？')){
    ui.toast('已取消保存，未生成图片',{type:'info',id:'cmp-img-cancel'})
    return
   }
   const btn=dlg.querySelector('#cmpSaveImgBtn'),r=stage.getBoundingClientRect()
   btn.disabled=true
   try{
    const blob=await drawCompareImage({width:r.width,height:r.height,mode,pos,fade,zoom,bx,by,imgA:baseImg,imgB:topImg,capA:`A：${A.date} · ${A.area}（${A.type}）`,capB:`B：${B.date} · ${B.area}（${B.type}）`,foot:`白与光 · 照片对比（仅供个人留存与就诊沟通参考，非诊断结论） · 导出于 ${ui.todayStr()}`})
    const areaKey=(A.area===B.area?A.area:'两组照片').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,20)||'对比照片'
    download(`白与光-照片对比-${areaKey}-${ui.todayStr()}.jpg`,blob)
    ui.toast('对比图已保存为 .jpg',{type:'success',description:'明文图片请妥善保管，勿发进群聊或共享相册',id:'cmp-img-export'})
   }catch{ui.toast('保存对比图失败，请重试或直接截图',{type:'error',id:'cmp-img-error'})}
   finally{btn.disabled=false}
  }
  syncImgs();syncView()
  dlg.showModal()
 }
 function summaryText(){
  if(!session)return ''
  const items=session.entries.slice(0,8)
  const lines=items.map(r=>{
   const head=`${r.date}｜${r.type}｜${r.area}`+(+r.cost>0?`｜支出 ¥${r.cost}`:'')+(r.next?`｜下次复诊 ${r.next}`:'')
   const body=r.note.trim()?`\n  记录：${r.note.trim().replace(/\s+/g,' ').slice(0,160)}`:''
   return head+body
  })
  return `【日记复诊摘要（最近 ${items.length} 条）】\n`+lines.join('\n')+'\n（照片保留在本机，复诊时可现场出示）'
 }
 function hasUnsaved(){
  if(!session)return false
  const f=$('#entryForm')
  if(!f||!f._initial)return false
  for(const k of ['date','type','cost','next','area','note'])if(String(f.elements[k].value)!==String(f._initial[k]))return true
  return !!(f.elements.photo?.files?.length||f.elements.photo?._droppedFile)
 }
 const ARCHIVE_KEY='baiyuguang-pending-archive-v1'
 function pendingArchive(){
  try{
   const raw=sessionStorage.getItem(ARCHIVE_KEY)
   if(!raw)return null
   const d=JSON.parse(raw)
   if(!d||typeof d.note!=='string'||!d.note.trim())return null
   return {
    area:(typeof d.area==='string'&&d.area.trim()?d.area.trim():'门诊复诊').slice(0,60),
    note:d.note.replace(/\u0000/g,'').slice(0,4000),
    next:ui.isValidYmd(d.next)?d.next:'',
    savedAt:ui.isValidYmd(d.savedAt)?d.savedAt:''
   }
  }catch{return null}
 }
 function reviewAdviceDigest(note){
  const raw=String(note||'').replace(/\u0000/g,'').trim()
  if(!raw)return '（上次未写医嘱文字）'
  const flat=s=>String(s||'').replace(/\s+/g,' ').trim()
  const clip=(s,n)=>{const t=flat(s);return t.length>n?t.slice(0,n)+'…':t}
  const m=raw.match(/(?:^|\n)医嘱速记：([\s\S]*?)(?=\n\n(?:病情速览|就诊问答|补充记录|下次复诊日期)：|$)/)
  if(m&&flat(m[1]))return clip(m[1],220)
  if(raw.includes('【就诊小结归档】')||raw.includes('就诊问答：')){
   const answersFound=[...raw.matchAll(/医生答复：([^\n]+)/g)].map(x=>flat(x[1])).filter(a=>a&&a!=='（未记录）')
   if(answersFound.length){
    const picked=answersFound.slice(0,3).map(a=>clip(a,32)).join('；')
    return `摘自上次就诊问答（${answersFound.length} 题有答复）：${picked}`+(answersFound.length>3?'；…':'' )+(answersFound.length>3||answersFound.some(a=>a.length>32)?'（完整见该条日记）':'')
   }
   return '上次为就诊小结归档，未填写医生答复（完整速览与记录见该条日记）'
  }
  const f=flat(raw)
  return f.length>180?f.slice(0,180)+'…（完整见该条日记）':f
 }
 function unansweredVisitQuestions(note){
  const raw=String(note||'').replace(/\u0000/g,'')
  const at=raw.indexOf('就诊问答：')
  if(at<0)return {items:[],total:0}
  const all=[];let cur=''
  for(const rawLine of raw.slice(at+'就诊问答：'.length).split(/\r?\n/)){
   const line=rawLine.trim()
   if(cur&&/^医生答复：/.test(line)){
    const ans=line.replace(/^医生答复：/,'').trim()
    if(!ans||ans==='（未记录）')all.push(cur)
    cur=''
    continue
   }
   const m=line.match(/^\d+\.\s*(.+)$/)
   if(m){cur=m[1].replace(/\s+/g,' ').trim();continue}
   if(/^(?:【|补充记录：|下次复诊日期：)/.test(line))break
  }
  return {items:all.slice(0,5).map(q=>q.length>50?q.slice(0,50)+'…':q),total:all.length}
 }
 function shiftYmdLocal(ymd,days){
  const [y,m,d]=ymd.split('-').map(Number)
  const dt=new Date(y,m-1,d+days)
  const p=n=>String(n).padStart(2,'0')
  return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`
 }
 function buildTimelineText(list,purpose,summary){
  const when=ui.todayStr(),isPrint=purpose==='print'
  const costSum=list.reduce((n,{r})=>n+(Number(r.cost)>0?Number(r.cost):0),0)
  const lines=[
   `白与光 · 私人治疗时间线（${isPrint?'打印日期':'导出日期'}：${when}）`,
   isPrint?'说明：本页为本人主动整理打印的未加密明文记录，不含照片；带图记录已标注「（附照片，存在本机日记内）」。':'说明：本文件为本人主动导出的未加密明文记录，不含照片；带图记录已标注「（附照片）」。',
   `范围：${summary}`,
   `共 ${list.length} 条记录`+(costSum>0?`，本页费用合计 ¥${(Math.round(costSum*100)/100)}`:''),
   '========================================'
  ]
  list.forEach(({r},i)=>{
   lines.push(`${i+1}. ${r.date}｜${r.type}｜${r.area||'未填部位'}`)
   if((r.note||'').trim())lines.push('   '+r.note.trim().split(/\r?\n/).map(l=>l.trim()).filter(Boolean).join('\n   '))
   const meta=[]
   if(r.cost!==''&&r.cost!==undefined&&r.cost!==null&&!(isNaN(Number(r.cost)))&&Number(r.cost)!==0)meta.push(`费用 ¥${r.cost}`)
   if(r.next)meta.push(`下次复诊 ${r.next}`)
   if(r.photo)meta.push('（附照片，存在本机日记内）')
   if(meta.length)lines.push('   '+meta.join('　'))
   lines.push('')
  })
  lines.push('----------------------------------------','本记录仅供个人就诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。')
  return lines.join('\n')
 }
 function buildCostText(rs,purpose,totalCount){
  const when=ui.todayStr(),isPrint=purpose==='print'
  const round=n=>Math.round(n*100)/100
  const sorted=rs.filter(r=>Number(r.cost)>0&&Number.isFinite(Number(r.cost))).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))
  const total=round(sorted.reduce((n,r)=>n+Number(r.cost),0))
  const group=keyFn=>{
   const map=new Map()
   sorted.forEach(r=>{
    const k=keyFn(r),g=map.get(k)||{key:k,sum:0,n:0}
    g.sum+=Number(r.cost);g.n++;map.set(k,g)
   })
   return [...map.values()].map(g=>({...g,sum:round(g.sum)})).sort((a,b)=>b.sum-a.sum||b.n-a.n||a.key.localeCompare(b.key))
  }
  const months=group(r=>String(r.date||'').slice(0,7)||'未知月份').sort((a,b)=>b.key.localeCompare(a.key))
  const types=group(r=>r.type||'未填类型')
  const areas=group(r=>String(r.area||'').trim()||'未填部位')
  const lines=[
   `白与光 · 私人治疗费用明细（${isPrint?'打印日期':'导出日期'}：${when}）`,
   isPrint?'说明：本页为本人主动整理打印的未加密明文记录，不含照片。':'说明：本文件为本人主动导出的未加密明文记录，不含照片。',
   `共 ${sorted.length} 条含费用记录，费用合计 ¥${total}`+(totalCount>sorted.length?`（另有 ${totalCount-sorted.length} 条记录未填写费用，不计入统计）`:''),
   '========================================',
   '【按月汇总】'
  ]
  months.forEach(g=>lines.push(`${g.key}　¥${g.sum}（${g.n} 条）`))
  lines.push('【按类型汇总】')
  types.forEach(g=>lines.push(`${g.key}　¥${g.sum}（${g.n} 条）`))
  lines.push('【按部位汇总】')
  areas.forEach(g=>lines.push(`${g.key}　¥${g.sum}（${g.n} 条）`))
  lines.push('----------------------------------------','【费用明细】（按日期升序）')
  sorted.forEach((r,i)=>{
   lines.push(`${i+1}. ${r.date}｜${r.type}｜${r.area||'未填部位'}｜¥${round(Number(r.cost))}`)
   if((r.note||'').trim())lines.push('   '+r.note.trim().split(/\r?\n/).map(l=>l.trim()).filter(Boolean).join('\n   '))
  })
  lines.push('----------------------------------------','本记录仅供个人费用整理参考，具体收费与报销以医院收费票据和当地医保政策为准。')
  return lines.join('\n')
 }
 function buildCostCsv(rs){
  const cell=v=>{const s=String(v==null?'':v).replace(/\s*\r?\n\s*/g,' ');return /[",]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
  const rows=rs.filter(r=>Number(r.cost)>0&&Number.isFinite(Number(r.cost))).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(r=>[r.date,r.type,r.area||'',Math.round(Number(r.cost)*100)/100,(r.note||'').trim()].map(cell).join(','))
  return ['日期,类型,部位,费用,备注',...rows].join('\n')
 }
 function buildPrepText(prep,purpose){
  const when=ui.todayStr(),isPrint=purpose==='print'
  return [
   `白与光 · 复诊备战摘要（${isPrint?'打印日期':'导出日期'}：${when}）`,
   isPrint?'说明：本页为本人主动整理打印的未加密明文记录，不含照片。':'说明：本文件为本人主动导出的未加密明文记录，不含照片。',
   '========================================',
   prep,
   '----------------------------------------',
   '本摘要仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。'
  ].join('\n')
 }
 function buildAreaText(groups,purpose){
  const when=ui.todayStr(),isPrint=purpose==='print'
  const totalItems=groups.reduce((n,g)=>n+g.items.length,0)
  const totalCost=Math.round(groups.reduce((n,g)=>n+(Number(g.cost)>0?Number(g.cost):0),0)*100)/100
  const totalPhotos=groups.reduce((n,g)=>n+(g.photoN||0),0)
  const lines=[
   `白与光 · 私人部位随访小结（${isPrint?'打印日期':'导出日期'}：${when}）`,
   isPrint?'说明：本页为本人主动整理打印的未加密明文记录，不含照片原图（带图记录仅标注「（附照片）」，原图仍在加密日记内）。':'说明：本文件为本人主动导出的未加密明文记录，不含照片原图（带图记录仅标注「（附照片）」）。',
   `共 ${groups.length} 个部位、${totalItems} 条记录`+(totalCost>0?`，累计支出 ¥${totalCost}`:'')+(totalPhotos>0?`，照片 ${totalPhotos} 张（仅存于本机日记内）`:''),
   '========================================'
  ]
  groups.forEach(g=>{
   lines.push(`【${g.area}】`)
   lines.push(`共 ${g.items.length} 次记录（${g.first} 至 ${g.last}）`+(g.cost>0?`，累计支出 ¥${g.cost}`:'')+(g.next?(g.nextPast?`，复诊日期 ${g.next}（已过）`:`，下次复诊 ${g.next}`):'')+(g.photoN?`，照片 ${g.photoN} 张`:'，暂无照片'))
   g.items.slice(0,8).forEach(r=>{
    const nt=(r.note||'').trim().replace(/\s+/g,' ')
    lines.push(`- ${r.date}｜${r.type}`+(nt?`：${nt.length>120?nt.slice(0,120)+'…':nt}`:'')+(+r.cost>0?`（¥${r.cost}）`:'')+(r.photo?'（附照片）':''))
   })
   if(g.items.length>8)lines.push(`（其余 ${g.items.length-8} 条见日记原文）`)
   lines.push('')
  })
  lines.push('----------------------------------------','本记录仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。')
  return lines.join('\n')
 }
 function show(message=''){
  const s=session,{box,entries}=s
  box.onsubmit=null
  const totalCost=entries.reduce((n,r)=>n+Math.round(Number(r.cost)*100),0)/100
  const todayStr=ui.todayStr()
  const upcomingEntry=entries.filter(r=>r.next&&r.next>=todayStr).sort((a,b)=>a.next.localeCompare(b.next))[0]
  const upcoming=upcomingEntry?.next
  const daysLeft=upcoming?Math.round((new Date(upcoming+'T00:00:00')-new Date(todayStr+'T00:00:00'))/86400000):null
  const overdueEntry=!upcoming?entries.filter(r=>r.next&&r.next<todayStr).sort((a,b)=>b.next.localeCompare(a.next))[0]:null
  const overdueDays=overdueEntry?Math.round((new Date(todayStr+'T00:00:00')-new Date(overdueEntry.next+'T00:00:00'))/86400000):null
  const photoCount=entries.filter(r=>r.photo).length
  box.innerHTML=`<div class="between"><h2>我的时间线</h2><button id="lock" class="btn outline">立即锁定</button></div>
  <div class="kpi-strip" style="grid-template-columns:repeat(2,1fr)">
   <div class="kpi-card accent"><small>已加密记录</small><span class="kpi-val" id="diaryCount">0</span></div>
   <div class="kpi-card"><small>已填写费用合计</small><span class="kpi-val" id="diaryCost">¥0.00</span></div>
  </div>
  ${upcoming?`<div class="followup-banner"><div><strong>📅 下次复诊：${esc(upcoming)}</strong> <span>${daysLeft===0?'就在今天，别忘带就诊清单':'还有 '+daysLeft+' 天'}</span></div><button type="button" class="toggle-all" id="exportNextIcs">加入日历 .ics</button></div>`:''}
  ${!upcoming&&overdueEntry?`<div class="followup-banner overdue" id="overdueBanner"><div><strong>📅 上次填写的复诊日期：<span class="nowrap">${esc(overdueEntry.next)}</span></strong> <span>已过去 ${overdueDays} 天 · 如果已经复诊，记一笔新的「复诊」并填写下次复诊日期，这里会自动更新</span></div><button type="button" class="toggle-all" id="logOverdueReview">记一笔复诊</button></div>`:''}
  <div class="actions"><button class="btn" id="addEntry">＋ 记一笔</button>${photoCount>=2?'<button type="button" class="btn outline" id="comparePhotos">对比两张照片</button>':''}${entries.length?'<button type="button" class="btn outline" id="openPrepCard">复诊备战单</button>':''}<button id="archive" class="more">导出加密备份</button></div>
  <p class="backup-hint" id="backupHint" ${s.dirty?'':'hidden'}>${esc(backupHintText(s.v))}</p>
  <p role="status">${message}</p><div id="pendingArchiveSlot"></div><div id="visitPrepSlot"></div><div id="editor"></div>
  ${entries.length?`<div class="chips diary-view-chips" id="diaryViewChips" style="margin:14px 0 8px"><button type="button" data-dview="timeline" aria-pressed="true">时间线</button><button type="button" data-dview="area" aria-pressed="false">按部位汇总</button><button type="button" data-dview="cost" aria-pressed="false">费用统计</button></div>`:''}
  ${entries.length?`<div class="chips" id="diaryChips" style="margin:4px 0 8px">${['全部','日常变化','治疗','复诊','费用'].map((t,i)=>`<button type="button" data-dtype="${t}" aria-pressed="${i===0}">${t}</button>`).join('')}</div>`:''}
  ${entries.length?`<div class="diary-filter-bar" id="diaryFilterBar"><label class="df-search"><span>搜索部位或内容</span><input type="search" id="diarySearchInput" maxlength="60" autocomplete="off" placeholder="例如：光疗、发红、左手…"></label><label class="df-range"><span>时间范围</span><select id="diaryRangeSelect"><option value="all">全部时间</option><option value="sinceReview">上次复诊之后</option><option value="30">近 30 天</option><option value="90">近 90 天</option><option value="180">近 180 天</option></select></label></div>
  <div class="diary-filter-foot" id="diaryFilterFoot"><span id="diaryFilterCount" role="status">共 ${entries.length} 条记录</span><div class="diary-filter-actions"><button type="button" class="more" id="clearDiaryFilters" hidden>清除筛选</button><button type="button" class="btn outline df-print-btn" id="printDiaryBtn">打印 / 存为 PDF</button><button type="button" class="btn outline df-export-btn" id="exportPlainTxt">导出当前显示记录 .txt</button></div></div>
  <p class="df-empty" id="diaryFilterEmpty" hidden>没有符合当前筛选条件的记录。<button type="button" class="more" id="emptyResetFilters">清除筛选条件</button></p>`:''}
  <div id="timeline">${entries.map((r,i)=>`<article class="entry" data-etype="${esc(r.type)}"><div><small>${esc(r.date)}　${esc(r.type)}</small><h3>${esc(r.area)}</h3><p class="personal">${esc(r.note)}</p>
  <p>${r.cost?'¥'+esc(r.cost):''}　${r.next?`复诊日期 ${esc(r.next)}${r.next<todayStr?'（已过）':''}`:''}</p>
  <button data-edit="${i}">编辑</button>　<button data-remove="${i}">删除</button>${r.next?`　<button type="button" data-ics="${i}">日历提醒</button>`:''}</div>
  ${r.photo?`<a href="#" data-zoom="${i}"><img alt="放大查看本次记录照片" src="${esc(r.photo)}"></a>`:''}</article>`).join('')||'<p>尚无记录。可以从第一次发现白斑或最近一次复诊开始。</p>'}</div>
  <div id="areaSummary" hidden></div>
  <div id="costSummary" hidden></div>
  <details class="vault-settings"><summary>修改密码 · 带入就诊清单</summary>
   <form id="changePwForm" autocomplete="off"><h3>修改日记密码</h3><p class="form-note">验证当前解锁状态后，用新密码和盐重新加密全部记录。修改后旧密码失效，旧备份仍需旧密码打开。</p>
   <label>新密码（至少 12 个字符）<div class="pw-wrap"><input type="password" id="newPw" minlength="12" maxlength="256" required autocomplete="new-password"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="newPw">显示</span></div></label>
   <label>再次输入新密码<div class="pw-wrap"><input type="password" id="newPw2" minlength="12" maxlength="256" required autocomplete="new-password"><span role="button" tabindex="0" class="pw-toggle" data-pw-toggle="newPw2">显示</span></div></label>
   <button type="submit" class="btn outline">更新密码并重新加密</button><p id="changePwFeedback" role="status"></p></form>
   <h3 class="sub">复诊前整理给医生看</h3>
   <p class="form-note">把最近最多 8 条记录整理成文字摘要放进「就诊清单」的补充记录（不含照片）。带入后内容为明文，仅在当前标签页会话暂存，日记随即自动锁定。</p>
   <button type="button" class="btn outline" id="sendToVisit" ${entries.length?'':'disabled'}>把近期记录带入就诊清单</button>
  </details>
  <button type="button" id="erase">删除本机日记</button><p id="warning" role="alert"></p>`
  const syncBackupHint=()=>{if(s===session&&$('#backupHint'))$('#backupHint').hidden=!s.dirty}
  ui.animateNumber($('#diaryCount'),entries.length,{suffix:' 条'})
  ui.animateNumber($('#diaryCost'),totalCost,{prefix:'¥',decimals:2})
  if($('#exportNextIcs'))$('#exportNextIcs').onclick=()=>exportIcs(upcoming,upcomingEntry.area)
  if($('#logOverdueReview'))$('#logOverdueReview').onclick=()=>editor(-1,'复诊')
  if($('#comparePhotos'))$('#comparePhotos').onclick=()=>openPhotoCompare(entries)
  if($('#openPrepCard'))$('#openPrepCard').onclick=()=>{
   const slot=$('#visitPrepSlot');if(!slot||s!==session||s.busy)return
   if(slot.innerHTML){slot.innerHTML='';prepText='';return}
   const nextDate=upcoming||''
   const reviews=entries.filter(r=>r.type==='复诊').slice().sort((a,b)=>b.date.localeCompare(a.date))
   const lastReview=reviews[0]||null
   const recent=lastReview?entries.filter(r=>r.date>lastReview.date):entries.slice(0,8)
   const areas=[...new Set(recent.map(r=>r.area).filter(Boolean))].slice(0,6)
   const cost=Math.round(recent.reduce((n,r)=>n+(Number(r.cost)>0?Number(r.cost):0),0)*100)/100
   const lines=[nextDate?`下次复诊：${nextDate}`:(overdueEntry?`下次复诊：待确认（上次填写的 ${overdueEntry.next} 已过去 ${overdueDays} 天，如已复诊请更新）`:'下次复诊：待与医生确认（可在日记记录里填写「下次复诊」日期）'),`整理日期：${todayStr}`]
   if(lastReview){
    const sinceDays=Math.round((new Date(todayStr+'T00:00:00')-new Date(lastReview.date+'T00:00:00'))/86400000)
    const ago=sinceDays>=0?(sinceDays===0?'今天':'距今 '+sinceDays+' 天'):''
    lines.push(`上次医嘱参考（${lastReview.date}${ago?' · '+ago:''} · ${lastReview.area||'复诊'}）：${reviewAdviceDigest(lastReview.note)}`)
    lines.push(`自上次复诊（${lastReview.date}）以来：新增 ${recent.length} 条记录`+(areas.length?`（部位：${areas.join('、')}）`:'')+(cost>0?`，新花费 ¥${cost}`:'')+(recent.length?'':'，可补充近期变化或直接口述'))
    const un=unansweredVisitQuestions(lastReview.note)
    if(un.total)lines.push(`上次未记录答复的问题（${un.total} 条，可带去这次问问医生）：\n`+un.items.map(q=>`- ${q}`).join('\n')+(un.total>un.items.length?`\n（另有 ${un.total-un.items.length} 条未列出）`:''))
   }else{
    lines.push('日记里还没有「复诊」类型记录。本次看诊后可在「类型」里选「复诊」记下医嘱，下次这里会自动对照。')
   }
   const pts=recent.filter(r=>(r.note||'').trim()).slice(0,5)
   if(pts.length)lines.push('近期记录要点：\n'+pts.map(r=>`- ${r.date}${r.area?' '+r.area:''}：${r.note.trim().replace(/\s+/g,' ').slice(0,70)}`).join('\n')+(recent.length>5?`\n（共 ${recent.length} 条新增记录，此处列出最近 5 条要点）`:''))
   const text=`【复诊备战摘要】\n${lines.join('\n')}`.slice(0,1600)
   prepText=text
   slot.innerHTML=`<div class="prep-card" id="visitPrepCard"><div class="between"><strong>本次复诊备战摘要</strong><button type="button" class="more" id="closePrepCard">收起</button></div><div class="prep-preview" id="prepPreview"></div><div class="actions prep-actions" style="margin:10px 0 0"><button type="button" class="btn" id="usePrepForVisitBtn">带入就诊清单</button><button type="button" class="btn outline" id="copyPrepBtn">复制摘要</button><button type="button" class="btn outline" id="printPrepBtn">打印 / 存为 PDF</button><button type="button" class="btn outline" id="exportPrepTxtBtn">导出 .txt</button></div><p class="archive-hint-note">带入后日记会自动锁定；摘要明文暂存在当前标签页的就诊清单里，可继续勾选问题或修改。</p></div>`
   slot.querySelector('#prepPreview').textContent=text
   slot.querySelector('#closePrepCard').onclick=()=>{slot.innerHTML='';prepText=''}
   slot.querySelector('#copyPrepBtn').onclick=async()=>{const ok=await ui.copyText(text);ui.toast(ok?'备战摘要已复制':'复制失败，请直接全选文字复制',{type:ok?'success':'error',id:'prep-copy'})}
   slot.querySelector('#printPrepBtn').onclick=()=>{
    if(s!==session||s.busy)return
    prepPrint=true
    try{
     const paper=document.querySelector('pre#paper')
     if(paper)paper.textContent=buildPrepText(text,'print')
     window.print()
    }finally{prepPrint=false}
   }
   slot.querySelector('#exportPrepTxtBtn').onclick=()=>{
    if(s!==session||s.busy)return
    if(!confirm(`即将导出这份复诊备战摘要（约 ${text.length} 字）为「未加密」的 .txt 明文文件（不含照片）。\n\n文件可能保存在共享下载目录或浏览器下载记录中。确定导出吗？`)){
     ui.toast('已取消导出，未生成任何文件',{type:'info',id:'prep-txt-cancel'})
     return
    }
    download(`白与光-复诊备战单-${todayStr}.txt`,'\ufeff'+buildPrepText(text,'txt'))
    ui.toast('复诊备战单已导出为 .txt',{type:'success',description:'明文文件请妥善保管，勿发进群聊或共享相册',id:'prep-txt-export'})
   }
   slot.querySelector('#usePrepForVisitBtn').onclick=()=>{
    if(s!==session||s.busy)return
    if(!confirm('将把这份复诊备战摘要放入就诊清单的补充记录（明文暂存于当前标签页），并自动锁定日记。确定继续吗？'))return
    bringDiaryToVisit(text,nextDate)
   }
  }
  let filterType='全部',filterQ='',filterRange='all',viewMode='timeline',prepPrint=false,prepText=''
  const reviewDates=entries.filter(r=>r.type==='复诊'&&ui.isValidYmd(r.date)).map(r=>r.date).sort()
  const lastReviewDate=reviewDates.length?reviewDates[reviewDates.length-1]:''
  const rangeCutoff=()=>{
   if(filterRange==='all')return ''
   if(filterRange==='sinceReview')return lastReviewDate
   const n=+filterRange
   return n>0?shiftYmdLocal(todayStr,-(n-1)):''
  }
  const filteredEntries=()=>{
   const fq=filterQ.trim().toLowerCase()
   const cut=rangeCutoff()
   return entries.map((r,idx)=>({r,idx})).filter(({r})=>{
    if(filterType!=='全部'&&r.type!==filterType)return false
    if(filterRange==='sinceReview'){if(!lastReviewDate||!(r.date>lastReviewDate))return false}
    else if(filterRange!=='all'&&cut&&!(r.date>=cut))return false
    if(fq&&!(String(r.note||'')+' '+String(r.area||'')+' '+String(r.type||'')).toLowerCase().includes(fq))return false
    return true
   })
  }
  const filterSummaryLabel=()=>{
   const bits=[]
   bits.push(filterType==='全部'?'全部类型':`类型「${filterType}」`)
   if(filterRange==='all')bits.push('全部时间')
   else if(filterRange==='sinceReview')bits.push(lastReviewDate?`上次复诊（${lastReviewDate}）之后`:'上次复诊之后（日记中暂无复诊记录）')
   else bits.push(`近 ${filterRange} 天（自 ${rangeCutoff()} 起，含今天）`)
   if(filterQ.trim())bits.push(`关键词「${filterQ.trim().slice(0,60)}」`)
   return bits.join(' · ')
  }
  const applyDiaryFilters=()=>{
   const list=filteredEntries()
   const matchIdx=new Set(list.map(x=>x.idx))
   const tl=$('#timeline')
   if(tl)tl.querySelectorAll('.entry').forEach((el,i)=>{el.hidden=!matchIdx.has(i)})
   const active=filterType!=='全部'||filterRange!=='all'||!!filterQ.trim()
   if($('#diaryFilterCount'))$('#diaryFilterCount').textContent=active?`筛选出 ${list.length} / 共 ${entries.length} 条记录`:`共 ${entries.length} 条记录`
   if($('#clearDiaryFilters'))$('#clearDiaryFilters').hidden=!active
   if($('#diaryFilterEmpty'))$('#diaryFilterEmpty').hidden=!(active&&list.length===0)
   if($('#exportPlainTxt'))$('#exportPlainTxt').disabled=list.length===0
   if($('#printDiaryBtn'))$('#printDiaryBtn').disabled=list.length===0
   return list
  }
  const resetDiaryFilters=()=>{
   filterType='全部';filterQ='';filterRange='all'
   if($('#diarySearchInput'))$('#diarySearchInput').value=''
   if($('#diaryRangeSelect'))$('#diaryRangeSelect').value='all'
   if($('#diaryChips'))$('#diaryChips').querySelectorAll('button').forEach((x,i)=>x.setAttribute('aria-pressed',i===0?'true':'false'))
   applyDiaryFilters()
  }
  if($('#diaryChips'))$('#diaryChips').onclick=e=>{
   const b=e.target.closest('[data-dtype]')
   if(!b)return
   $('#diaryChips').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'))
   filterType=b.dataset.dtype
   applyDiaryFilters()
  }
  if($('#diarySearchInput'))$('#diarySearchInput').oninput=e=>{filterQ=e.target.value;applyDiaryFilters()}
  if($('#diaryRangeSelect'))$('#diaryRangeSelect').onchange=e=>{filterRange=e.target.value;applyDiaryFilters()}
  if($('#clearDiaryFilters'))$('#clearDiaryFilters').onclick=resetDiaryFilters
  if($('#emptyResetFilters'))$('#emptyResetFilters').onclick=resetDiaryFilters
  if($('#exportPlainTxt'))$('#exportPlainTxt').onclick=()=>{
   if(s!==session||s.busy)return
   const list=filteredEntries().slice().sort((a,b)=>a.r.date.localeCompare(b.r.date)||a.idx-b.idx)
   if(!list.length){ui.toast('当前筛选没有可导出的记录',{type:'info',id:'diary-txt-empty'});return}
   if(!confirm(`即将导出当前显示的 ${list.length} 条日记记录为「未加密」的 .txt 明文文件（不含照片原图）。\n\n文件可能保存在共享下载目录或浏览器下载记录中。确定导出吗？`)){
    ui.toast('已取消导出，未生成任何文件',{type:'info',id:'diary-txt-cancel'})
    return
   }
   download(`白与光-治疗时间线-${todayStr}.txt`,'\ufeff'+buildTimelineText(list,'txt',filterSummaryLabel()))
   ui.toast('治疗时间线已导出为 .txt',{type:'success',description:'明文文件请妥善保管，勿发进群聊或共享相册',id:'diary-txt-export'})
  }
  const sortedFiltered=()=>filteredEntries().slice().sort((a,b)=>a.r.date.localeCompare(b.r.date)||a.idx-b.idx)
  if($('#printDiaryBtn'))$('#printDiaryBtn').onclick=()=>{
   if(s!==session||s.busy)return
   const list=sortedFiltered()
   if(!list.length){ui.toast('当前筛选没有可打印的记录',{type:'info',id:'diary-print-empty'});return}
   const paper=document.querySelector('pre#paper')
   if(paper)paper.textContent=buildTimelineText(list,'print',filterSummaryLabel())
   window.print()
  }
  {
   let paper=document.querySelector('pre#paper')
   if(!paper){paper=document.createElement('pre');paper.id='paper';paper.dataset.diaryPaper='1';$('#main').appendChild(paper)}
   window.__diaryPaperText=()=>{
    if(prepPrint&&prepText)return buildPrepText(prepText,'print')
    if(viewMode==='cost'){
     const rows=costEntries().map(({r})=>r)
     return rows.length?buildCostText(rows,'print',entries.length):`白与光 · 私人治疗费用明细（打印日期：${todayStr}）\n\n还没有填写费用的记录。`
    }
    if(viewMode==='area')return buildAreaText(areaGroups(),'print')
    const list=sortedFiltered()
    return list.length?buildTimelineText(list,'print',filterSummaryLabel()):`白与光 · 私人治疗时间线（打印日期：${todayStr}）\n\n当前筛选没有可打印的记录。`
   }
  }
  const areaGroups=()=>{
   const map=new Map()
   entries.forEach((r,i)=>{const key=(r.area||'').trim()||'（未填部位）';if(!map.has(key))map.set(key,[]);map.get(key).push({...r,_idx:i})})
   return [...map.entries()].map(([area,items])=>{
    items.sort((a,b)=>b.date.localeCompare(a.date))
    const dates=items.map(r=>r.date).sort()
    const cost=Math.round(items.reduce((n,r)=>n+(Number(r.cost)>0?Number(r.cost):0),0)*100)/100
    const photoN=items.filter(r=>r.photo).length
    const nexts=items.filter(r=>r.next).map(r=>r.next).sort()
    const futureNext=nexts.find(d=>d>=todayStr)||''
    const next=futureNext||nexts[nexts.length-1]||''
    return {area,items,first:dates[0],last:dates[dates.length-1],cost,photoN,next,nextPast:!futureNext&&!!next}
   }).sort((a,b)=>b.last.localeCompare(a.last)||b.items.length-a.items.length)
  }
  const areaSummaryText=g=>{
   const lines=[`【${g.area} · 随访小结】`,`共 ${g.items.length} 次记录（${g.first} 至 ${g.last}）`+(g.cost>0?`，累计支出 ¥${g.cost}`:'')+(g.next?(g.nextPast?`，复诊日期 ${g.next}（已过）`:`，下次复诊 ${g.next}`):'')]
   g.items.slice(0,8).forEach(r=>{lines.push(`- ${r.date}｜${r.type}`+(r.note.trim()?`：${r.note.trim().replace(/\s+/g,' ').slice(0,120)}`:'')+(+r.cost>0?`（¥${r.cost}）`:''))})
   if(g.items.length>8)lines.push(`（其余 ${g.items.length-8} 条见日记原文）`)
   lines.push('（照片保留在本机，复诊时可现场出示）')
   return lines.join('\n')
  }
  const renderAreaSummary=()=>{
   const el=$('#areaSummary');if(!el)return
   const groups=areaGroups()
   el.innerHTML=`<div class="area-tools"><p class="area-tools-note">按部位聚合全部 ${groups.length} 个部位（仅本机解锁内存统计，不上传）。</p><div class="area-tools-actions"><button type="button" class="btn outline df-print-btn" id="printAreaBtn">打印 / 存为 PDF</button><button type="button" class="btn outline df-export-btn" id="exportAreaTxt">导出部位小结 .txt</button></div></div>`+groups.map((g,gi)=>{
    const latest=g.items[0]
    return `<article class="area-group"><div class="between area-group-head"><h3>${esc(g.area)}</h3><small>${g.items.length} 次记录 · ${esc(g.first)} ～ ${esc(g.last)}</small></div>
    <p class="area-group-meta">${g.cost>0?`<span>累计支出 ¥${esc(g.cost)}</span>`:''}${g.next?`<span>${g.nextPast?`复诊日期 ${esc(g.next)}（已过）`:`下次复诊 ${esc(g.next)}`}</span>`:''}<span>${g.photoN?`照片 ${g.photoN} 张`:'暂无照片'}</span></p>
    <p class="area-group-latest"><strong>最近（${esc(latest.date)} · ${esc(latest.type)}）：</strong>${latest.note.trim()?esc(latest.note.trim().slice(0,120)):'无文字备注'}</p>
    <div class="area-group-actions"><button type="button" class="btn outline" data-area-cmp="${gi}" ${g.photoN>=2?'':'disabled'}>对比该部位照片</button><button type="button" class="more" data-area-copy="${gi}">复制部位小结</button></div></article>`
   }).join('')
   el.querySelector('#printAreaBtn').onclick=()=>{
    if(s!==session||s.busy)return
    const paper=document.querySelector('pre#paper')
    if(paper)paper.textContent=buildAreaText(areaGroups(),'print')
    window.print()
   }
   el.querySelector('#exportAreaTxt').onclick=()=>{
    if(s!==session||s.busy)return
    const now=areaGroups()
    if(!confirm(`即将导出全部 ${now.length} 个部位的随访小结为「未加密」的 .txt 明文文件（不含照片原图）。\n\n文件可能保存在共享下载目录或浏览器下载记录中。确定导出吗？`)){
     ui.toast('已取消导出，未生成任何文件',{type:'info',id:'area-txt-cancel'})
     return
    }
    download(`白与光-部位随访小结-${todayStr}.txt`,'\ufeff'+buildAreaText(now,'txt'))
    ui.toast('部位小结已导出为 .txt',{type:'success',description:'明文文件请妥善保管，勿发进群聊或共享相册',id:'area-txt-export'})
   }
  }
  const costEntries=()=>entries.map((r,i)=>({r,i})).filter(({r})=>Number.isFinite(Number(r.cost))&&Number(r.cost)>0)
  const costGroups=(list,keyFn)=>{
   const map=new Map()
   list.forEach(({r})=>{
    const k=keyFn(r),g=map.get(k)||{key:k,sum:0,n:0}
    g.sum+=Number(r.cost);g.n++;map.set(k,g)
   })
   return [...map.values()].map(g=>({...g,sum:Math.round(g.sum*100)/100})).sort((a,b)=>b.sum-a.sum||b.n-a.n||a.key.localeCompare(b.key))
  }
  const renderCostSummary=()=>{
   const el=$('#costSummary');if(!el)return
   const list=costEntries().slice().sort((a,b)=>b.r.date.localeCompare(a.r.date)||a.i-b.i)
   if(!list.length){
    el.innerHTML='<div class="between"><h2>费用统计</h2><small class="badge badge-recruiting">仅本机内存汇总</small></div><p class="cost-empty" id="costEmpty">还没有填写过费用的记录。在「＋ 记一笔」里填入支出金额（如挂号、药费、照光一次的费用），这里会自动按月、类型和部位汇总。记录只在本机解锁内存中统计，不上传也不另存副本。</p>'
    return
   }
   const total=Math.round(list.reduce((n,{r})=>n+Number(r.cost),0)*100)/100
   const noCost=entries.length-list.length
   const months=costGroups(list,r=>String(r.date||'').slice(0,7)||'未知月份').sort((a,b)=>b.key.localeCompare(a.key))
   const types=costGroups(list,r=>r.type||'未填类型')
   const areas=costGroups(list,r=>String(r.area||'').trim()||'（未填部位）')
   const max=Math.max(...months.map(g=>g.sum))||1
   el.innerHTML=`<div class="between"><h2>费用统计</h2><small class="badge badge-recruiting">仅本机内存汇总</small></div>
   <div class="kpi-strip" style="grid-template-columns:repeat(2,1fr)">
    <div class="kpi-card accent"><small>累计费用</small><span class="kpi-val" id="costTotal">¥${total.toFixed(2)}</span></div>
    <div class="kpi-card"><small>含费用记录</small><span class="kpi-val" id="costCount">${list.length} 条</span></div>
   </div>
   <p class="cost-note">涉及 ${types.length} 种类型、${areas.length} 个部位${noCost?`；另有 ${noCost} 条记录未填写费用，不计入统计`:''}。金额按记录里填写的支出相加，仅作个人记账参考。</p>
   <h3 class="sub">按月支出</h3>
   <div class="cost-bars" id="costMonths">${months.map(g=>`<div class="cost-bar-row"><span class="cost-bar-label">${esc(g.key)}</span><span class="cost-bar-track" aria-hidden="true"><i style="width:${Math.max(6,Math.round(g.sum/max*100))}%"></i></span><span class="cost-bar-val">¥${g.sum} · ${g.n} 条</span></div>`).join('')}</div>
   <div class="cost-split">
    <div class="cost-group"><h3 class="sub">按类型</h3><ul class="cost-list" id="costTypes">${types.map(g=>`<li><span>${esc(g.key)}</span><small>${g.n} 条</small><b>¥${g.sum}</b></li>`).join('')}</ul></div>
    <div class="cost-group"><h3 class="sub">按部位</h3><ul class="cost-list" id="costAreas">${areas.map(g=>`<li><span>${esc(g.key)}</span><small>${g.n} 条</small><b>¥${g.sum}</b></li>`).join('')}</ul></div>
   </div>
   <div class="cost-actions"><button type="button" class="btn outline df-print-btn" id="printCostBtn">打印 / 存为 PDF</button><button type="button" class="btn outline df-export-btn" id="exportCostCsv">导出费用明细 .csv</button></div>
   <h3 class="sub">费用明细（按日期倒序）</h3>
   <div class="cost-rows" id="costRows">${list.map(({r})=>{const nt=(r.note||'').trim();return `<div class="cost-row"><div class="cost-row-top"><span>${esc(r.date)}</span><small>${esc(r.type)}${r.area?' · '+esc(r.area):''}</small><b>¥${esc(r.cost)}</b></div>${nt?`<p class="personal">${esc(nt.length>160?nt.slice(0,160)+'…':nt)}</p>`:''}</div>`}).join('')}</div>`
   const rowsAsc=()=>costEntries().map(({r})=>r)
   el.querySelector('#printCostBtn').onclick=()=>{
    if(s!==session||s.busy)return
    const rows=rowsAsc()
    if(!rows.length){ui.toast('还没有填写费用的记录',{type:'info',id:'cost-print-empty'});return}
    const paper=document.querySelector('pre#paper')
    if(paper)paper.textContent=buildCostText(rows,'print',entries.length)
    window.print()
   }
   el.querySelector('#exportCostCsv').onclick=()=>{
    if(s!==session||s.busy)return
    const rows=rowsAsc()
    if(!rows.length){ui.toast('还没有填写费用的记录',{type:'info',id:'cost-csv-empty'});return}
    if(!confirm(`即将导出 ${rows.length} 条含费用记录为「未加密」的 .csv 明文表格（不含照片）。\n\n文件可能保存在共享下载目录或浏览器下载记录中。确定导出吗？`)){
     ui.toast('已取消导出，未生成任何文件',{type:'info',id:'cost-csv-cancel'})
     return
    }
    download(`白与光-治疗费用明细-${todayStr}.csv`,'\ufeff'+buildCostCsv(rows))
    ui.toast('费用明细已导出为 .csv',{type:'success',description:'明文文件请妥善保管，勿发进群聊或共享相册',id:'cost-csv-export'})
   }
  }
  if($('#diaryViewChips'))$('#diaryViewChips').onclick=e=>{
   const b=e.target.closest('[data-dview]');if(!b||s.busy)return
   const mode=b.dataset.dview
   viewMode=mode
   $('#diaryViewChips').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))
   if($('#diaryChips'))$('#diaryChips').hidden=mode!=='timeline'
   if($('#diaryFilterBar'))$('#diaryFilterBar').hidden=mode!=='timeline'
   if($('#diaryFilterFoot'))$('#diaryFilterFoot').hidden=mode!=='timeline'
   if($('#diaryFilterEmpty')&&mode!=='timeline')$('#diaryFilterEmpty').hidden=true
   $('#timeline').hidden=mode!=='timeline'
   $('#areaSummary').hidden=mode!=='area'
   if($('#costSummary'))$('#costSummary').hidden=mode!=='cost'
   if(mode==='area')renderAreaSummary()
   else if(mode==='cost')renderCostSummary()
   else applyDiaryFilters()
  }
  $('#areaSummary').onclick=async e=>{
   const b=e.target.closest('button');if(!b||s.busy||b.disabled)return
   const groups=areaGroups()
   if(b.dataset.areaCmp!==undefined){const g=groups[+b.dataset.areaCmp];if(g)openPhotoCompare(entries,g.area)}
   if(b.dataset.areaCopy!==undefined){const g=groups[+b.dataset.areaCopy];if(!g)return;const ok=await ui.copyText(areaSummaryText(g));ui.toast(ok?'部位小结已复制':'复制失败，请重试',{type:ok?'success':'error',description:ok?'可直接粘贴给医生或家人，照片仍需现场出示':'',id:'area-copy'})}
  }
  $('#lock').onclick=()=>{lock();ui.toast('日记已锁定',{type:'info',duration:2200})}
  $('#archive').onclick=async()=>{
   const stamped={...s.v,lastBackupAt:nowIso()}
   backup(stamped)
   s.v=stamped;s.dirty=false;syncBackupHint()
   try{await record(stamped,stamped)}catch{}
  }
  $('#addEntry').onclick=()=>editor(-1)
  box.querySelectorAll('.vault-settings [data-pw-toggle]').forEach(btn=>{
   const flip=()=>{const inp=btn.closest('.pw-wrap').querySelector('input');const showPw=inp.type==='password';inp.type=showPw?'text':'password';btn.textContent=showPw?'隐藏':'显示'}
   btn.onclick=flip;btn.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip()}}
  })
  $('#changePwForm').onsubmit=async e=>{
   e.preventDefault();e.stopPropagation()
   if(s!==session||s.busy)return
   const p1=$('#newPw').value,p2=$('#newPw2').value,fb=$('#changePwFeedback'),btn=e.target.querySelector('button[type=submit]')
   if(p1.trim().length<12||p1!==p2){fb.textContent='两次新密码必须一致，且至少 12 个非首尾空格字符。';return}
   s.busy=true;btn.disabled=true;fb.textContent='正在重新加密…'
   try{
    const salt=encode(random(16)),key=await keyFor(p1,salt)
    const next={...await seal(key,salt,s.entries),modifiedAt:nowIso(),lastBackupAt:s.v.lastBackupAt}
    if(s!==session)return
    await record(s.v,next)
    if(s!==session)return
    s.key=key;s.v=next;s.dirty=true;s.busy=false
    show('密码已更新，下次解锁请使用新密码。')
    ui.toast('日记密码已修改',{type:'success',description:'旧备份仍需旧密码打开；建议导出一份新备份'})
   }catch(err){s.busy=false;fb.textContent='修改未完成：'+(err.message||'请稍后重试')}
   finally{btn.disabled=false}
  }
  $('#sendToVisit').onclick=()=>{
   if(!entries.length)return
   if(!confirm('将把近期记录整理为文字摘要放入就诊清单（明文暂存于当前标签页），照片不会复制，日记随后自动锁定。确定继续吗？'))return
   const text=summaryText()
   bringDiaryToVisit(text,upcoming||'')
  }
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
  const renderPendingArchive=()=>{
   const slot=$('#pendingArchiveSlot');if(!slot||s!==session)return
   const p=pendingArchive()
   if(!p){slot.innerHTML='';return}
   slot.innerHTML=`<div class="archive-banner" role="region" aria-label="待归档的就诊小结"><div class="archive-banner-text"><strong>有一份待归档的就诊清单小结</strong><small>${p.savedAt?`整理于 ${esc(p.savedAt)} · `:''}部位：${esc(p.area)} · 将保存为「复诊」记录${p.next?` · 下次复诊 ${esc(p.next)}`:''}（不含照片）</small></div><div class="archive-banner-actions"><button type="button" class="btn" id="confirmArchiveBtn">确认写入加密日记</button><button type="button" class="more" id="dismissArchiveBtn">丢弃</button></div></div>`
   slot.querySelector('#dismissArchiveBtn').onclick=()=>{
    if(s.busy)return
    try{sessionStorage.removeItem(ARCHIVE_KEY)}catch{}
    renderPendingArchive()
    ui.toast('已丢弃待归档小结',{type:'info',description:'未写入加密日记',id:'archive-dismiss'})
   }
   slot.querySelector('#confirmArchiveBtn').onclick=async e=>{
    if(s!==session||s.busy)return
    const btn=e.currentTarget,disBtn=slot.querySelector('#dismissArchiveBtn')
    btn.disabled=true;disBtn.disabled=true;btn.textContent='正在加密写入…'
    const entry={date:ui.todayStr(),type:'复诊',area:p.area,note:p.note,cost:'',next:p.next,photo:''}
    const ok=await save(s,[entry,...s.entries])
    if(ok){
     try{sessionStorage.removeItem(ARCHIVE_KEY)}catch{}
     if(s===session){
      const slotNow=$('#pendingArchiveSlot');if(slotNow)slotNow.innerHTML=''
      ui.toast('就诊小结已加密归档',{type:'success',description:'已写入「复诊」类型记录，建议顺手导出一份加密备份',id:'archive-done'})
     }
    }else if(s===session){renderPendingArchive()}
   }
  }
  renderPendingArchive()
 }
 async function save(s,items){
  if(s!==session||s.busy)return false
  s.busy=true
  try{
   items.sort((a,b)=>b.date.localeCompare(a.date))
   const next={...await seal(s.key,s.v.salt,items),modifiedAt:nowIso(),lastBackupAt:s.v.lastBackupAt}
   if(s!==session)return false
   await record(s.v,next)
   if(s!==session)return false
   s.v=next;s.entries=items;s.dirty=true;show('已加密保存。')
   ui.toast('已加密保存',{type:'success',duration:2400,id:'diary-save'})
   return true
  }catch(err){if(s===session){const warn=$('#warning');if(warn){warn.textContent='未保存。'+err.message;warn.scrollIntoView()}}return false}
  finally{s.busy=false}
 }
 function editor(i,presetType){
  const s=session,r=s.entries[i]
  if(s.busy)return
  const today=ui.todayStr()
  $('#editor').innerHTML=`<form class="safe" autocomplete="off" id="entryForm">
  <div class="compare"><label>日期<input type="date" name="date" required max="${today}" value="${today}"></label>
  <label>类型<select name="type">${['日常变化','治疗','复诊','费用'].map(x=>`<option>${x}</option>`).join('')}</select></label>
  <label>支出（元）<input name="cost" min="0" max="9999999" step="0.01" type="number"></label><label>下次复诊<input name="next" type="date"></label></div>
  <label>部位或标题<input name="area" maxlength="60" required placeholder="例如：左手手背、右侧额角"></label>
  <p class="last-area-ref" id="lastAreaRef" hidden></p>
  <label>变化、治疗经过或医生嘱咐<textarea name="note" maxlength="4000" placeholder="例如：照光第 4 周，白斑边缘有少量色素点；医生嘱咐…"></textarea></label>
  <div class="dropzone" id="photoZone"><label style="margin:0">照片（可选，支持拖拽，最长边压缩到 1400 像素）<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="dz-meta">支持 JPEG、PNG 或 WebP（12 MB 以内），仅本地加密保存</div><div class="dz-preview" hidden></div></div>
  <p class="photo-guide-tip">拍照小抄：尽量固定时间、同一光源（如固定的窗边自然光）和相近距离角度拍摄，手掌或手机位置可作参照，擦干表面药膏后再拍。条件越一致，「滑动分界」与「渐变融合」越容易看出真实变化。</p>
  ${r?.photo?'<label><input type="checkbox" name="drop"> 移除原照片</label>':''}
  <div class="actions"><button type="submit" class="btn">加密保存</button><button type="button" id="dismiss">取消</button></div><p role="alert" id="formError"></p></form>`
  const f=$('#entryForm')
  ui.bindDropzone($('#photoZone'),{emptyText:'支持 JPEG、PNG 或 WebP（12 MB 以内），仅本地加密保存'})
  if(r)for(const k of ['date','type','area','cost','next','note'])f.elements[k].value=r[k]
  else if(presetType&&['日常变化','治疗','复诊','费用'].includes(presetType))f.elements.type.value=presetType
  f._initial={};for(const k of ['date','type','cost','next','area','note'])f._initial[k]=f.elements[k].value
  const updateLastRef=()=>{
   const ref=f.querySelector('#lastAreaRef');if(!ref||!session)return
   const a=f.elements.area.value.trim()
   const prev=a?s.entries.find((r,idx)=>idx!==i&&r.area===a):null
   if(prev){ref.textContent=`上次同部位记录（${prev.date} · ${prev.type}）：${(prev.note||'无文字备注').slice(0,80)}`;ref.hidden=false}
   else ref.hidden=true
  }
  f.elements.area.addEventListener('input',updateLastRef)
  updateLastRef()
  $('#dismiss').onclick=()=>f.remove()
  f.scrollIntoView({block:'nearest'})
  f.onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(f)),button=f.querySelector('button[type=submit]')
   button.disabled=true
   try{
    const pf=f.elements.photo,photoFile=(pf.files&&pf.files[0])||pf._droppedFile||null
    data.photo=photoFile?await picture(photoFile):data.drop?'':r?.photo||''
    delete data.drop
    if(!f.isConnected||session!==s)return
    const items=[...s.entries]
    if(i<0)items.unshift(data);else items[i]=data
    await save(s,items)
   }catch{if(f.isConnected)$('#formError').textContent='照片读取失败，请使用 12 MB 以内的 JPEG、PNG 或 WebP。'}
   finally{button.disabled=false}
  }
 }
 return {init,stop,hasUnsaved}
})()

