// Run with Node.js to refresh directory.js and the offline edition.
const fs=require("node:fs")
process.chdir(__dirname)
const read=name=>fs.readFileSync(name,"utf8")
const records = [...read("resources.html").matchAll(/<article data-topic="(.*?)" lang="(.*?)"><small[^>]*>(.*?)<\/small><a [^>]*?href="(.*?)"[^>]*><span[^>]*>↗<\/span>(.*?)<\/a><p[^>]*>(.*?)<\/p><\/article>/g)]
const resources=records.map(([,topic,lang,detail,url,title,desc])=>({topic,lang,detail,url,title,desc}))
if(resources.length!==16)throw Error("Check directory markup and expected record count")
fs.writeFileSync("directory.js","const resources="+JSON.stringify(resources,null,2)+"\n")
const standalone=read('index.html')
 .replace('<link rel="icon" type="image/svg+xml" href="favicon.svg">',()=>'<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'+encodeURIComponent(read('favicon.svg').trim())+'">')
 .replace(/<link rel="stylesheet" href="style.css"\s*\/?\s*>/,()=>'<style>'+read('style.css')+'</style>')
 .replace(/<script defer src="(.*?)"><\/script>/g,'')
 .replace(/<noscript>.*?<\/noscript>/,'<noscript>请在浏览器中启用 JavaScript。</noscript>')
 .replace('</body>',()=>['landscape.js','content.js','directory.js','registry.js','snapshot.js','centers.js','ui.js','tools.js','diary.js','editorial.js','review.js','app.js'].map(src=>'<script>'+read(src)+'</script>').join('\n')+'</body>')
fs.writeFileSync('白与光.html',standalone)

