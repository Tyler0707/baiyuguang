
const registry={
 '芦可替尼 Ruxolitinib':'04052425 04057573 06548360 06804811 06719024',
 '乌帕替尼 Upadacitinib':'06118411 07896434 04927975',
 '利特昔替尼 Ritlecitinib':'06072183 06163326 05583526',
 'Povorcitinib':'07865312 06113445 06113471',
 'MH004':'07682506 07181187','VC005':'07828639 07172347','FXS5626':'07840820',
 'D-2570':'07625891','ICP-332':'07047612','TEV-53408':'06625177 07920211',
 'GIA632':'07431177','Zasocitinib':'07108283','ACT-777991':'07667569','LY4005130':'07533019'
}
const byID=Object.fromEntries(Object.entries(registry).flatMap(([name,ids])=>ids.split(' ').map(id=>['NCT'+id,name])))
const cityNames={Wuhu:'芜湖',Luoyang:'洛阳',Weihui:'卫辉',Shiyan:'十堰',Hengyang:'衡阳',Lianyungang:'连云港',Zibo:'淄博',Xian:'西安',Yiwu:'义乌',"Shanghai":"上海","Hangzhou":"杭州","Beijing":"北京","Guangzhou":"广州","Wuhan":"武汉","Xi’an":"西安","Jinan":"济南","Chengdu":"成都","Tianjin":"天津","Kunming":"昆明","Wenzhou":"温州","Hefei":"合肥","Chongqing":"重庆","Jiangmen":"江门","Shenzhen":"深圳","Nanning":"南宁","Chengde":"承德","Shijiazhuang":"石家庄","Xingtai":"邢台","Nanyang":"南阳","Sanmenxia":"三门峡","Zhengzhou":"郑州","Jingzhou":"荆州","Changde":"常德","Suzhou":"苏州","Zhenjiang":"镇江","Nanchang":"南昌","Changchun":"长春","Dalian":"大连","Shenyang":"沈阳","Taiyuan":"太原","Ürümqi":"乌鲁木齐","Ningbo":"宁波","Fuzhou":"福州","Guiyang":"贵阳","Changsha":"长沙","Baotou":"包头","Nanjing":"南京"}
async function getTrials(){
 const url='https://clinicaltrials.gov/api/v2/studies?filter.ids='+Object.keys(byID).join(',')+'&pageSize=100&fields=NCTId,BriefTitle,Phase,OverallStatus,LastUpdatePostDate,LocationCountry,LocationCity,LocationStatus,LocationFacility,HasResults'
 const result=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)})
 if(!result.ok)throw Error('HTTP '+result.status)
 const {studies}=await result.json()
 const trials=studies.map(({protocolSection:p,hasResults})=>{
  const {nctId:id,briefTitle:title}=p.identificationModule
  const countries=[...new Set((p.contactsLocationsModule?.locations||[]).map(x=>x.country).filter(Boolean))].sort()
  const status=p.statusModule.overallStatus, date=p.statusModule.lastUpdatePostDateStruct.date
  const phase=p.designModule.phases.map(x=>x.replace('PHASE','')).join('/')
  if(!Object.hasOwn(byID,id)||!/vitiligo/i.test(title)||!/^\d{4}-\d\d-\d\d$/.test(date)||!/^[1-4](\/[1-4])?$/.test(phase))throw Error('Unexpected record '+id)
  const sites=(p.contactsLocationsModule?.locations||[]).filter(l=>l.country==='China'&&l.city&&l.facility).map(l=>({
   city:cityNames[l.city.replaceAll("'","’")]||l.city,facility:l.facility,state:l.status||"UNKNOWN"
  }))
  return {name:byID[id],id,title,status,date,phase,countries,sites,results:!!hasResults}
 })
 if(new Set(trials.map(x=>x.id)).size!==Object.keys(byID).length||trials.length!==Object.keys(byID).length)throw Error('Partial result')
 return trials.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))
}
if(typeof module!=='undefined'&&module.exports){
 getTrials().then(trials=>{
  const fs=require('node:fs'), dest=require('node:path').join(__dirname,'snapshot.js')
  const data={checked:new Date().toISOString().slice(0,10),trials}
  fs.writeFileSync(dest+'.tmp','const snapshot = '+JSON.stringify(data,null,2).replaceAll('<','\\u003c')+'\n')
  fs.renameSync(dest+'.tmp',dest)
  console.log(data.checked,trials.length,'records')
  require('./build.cjs')
 }).catch(e=>{console.error(e);process.exitCode=1})
}

