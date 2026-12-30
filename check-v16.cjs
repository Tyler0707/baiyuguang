// Automated end-to-end verification for v16: 复诊备战单 surfaces questions from the last archived
// visit that have no recorded doctor answer (parsed in memory, plain text only).
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const errors = [], network = []
  try {
    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 900 } })
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(10000)

    const go = async k => {
      await p.evaluate(k => { location.hash = k }, k)
      await p.waitForFunction(k => document.title.startsWith(pages[k.split('/')[0]]), k)
      await p.waitForTimeout(100)
    }
    const readVaultBody = () => p.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('baiyuguang-diary-v1')
      rq.onsuccess = () => {
        try {
          const db = rq.result
          const g = db.transaction('vault', 'readonly').objectStore('vault').get('main')
          g.onsuccess = () => { res(g.result ? g.result.body : null); db.close() }
          g.onerror = () => { db.close(); rej(g.error) }
        } catch (e) { rej(e) }
      }
      rq.onerror = () => rej(rq.error)
    }))

    await p.goto(base)
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v16-unanswered-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const addEntry = async ({ type = '日常变化', area, date, note = '', cost = '', next = '' }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (cost !== '') await p.fill('#entryForm [name=cost]', String(cost))
      if (next) await p.fill('#entryForm [name=next]', next)
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    const archive1 = [
      '【就诊小结归档】',
      '病情速览：3 个月前发现左手手背白斑。',
      '',
      '医嘱速记：继续他克莫司，三个月后复查',
      '',
      '就诊问答：',
      '1. 需要做哪些检查？',
      '   医生答复：做伍德灯和甲状腺功能',
      '2. 照光后发红正常吗？',
      '   医生答复：（未记录）',
      '3. <img src=x onerror=alert(1)> 家用光疗仪能用吗？',
      '   医生答复：（未记录）',
      '4. 需要忌口吗？',
      '   医生答复：不用特别忌口',
      '5. 备孕要注意什么？',
      '   医生答复：',
      '6. 复诊间隔多久？',
      '   医生答复：（未记录）',
      '7. 能游泳吗？',
      '   医生答复：（未记录）',
      '8. 可以晒太阳吗？',
      '   医生答复：（未记录）',
      '9. 药膏能涂眼周吗？',
      '   医生答复：（未记录）',
      '',
      '补充记录：无',
      '',
      '下次复诊日期：2027-01-20'
    ].join('\n')
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-11-10', note: archive1, next: '2027-01-20' })
    await addEntry({ type: '治疗', area: '面部', date: '2026-12-20', cost: 40, note: '308 准分子照光' })
    const body1 = await readVaultBody()

    // ---------- 1. Prep card lists unanswered questions from the last archived visit ----------
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText = await p.innerText('#prepPreview')
    assert(prepText.length <= 1600, 'prep text stays within 1600 chars')
    assert(prepText.includes('继续他克莫司，三个月后复查'), 'last advice digest still shown')
    assert(prepText.includes('上次未记录答复的问题（7 条，可带去这次问问医生）：'), 'unanswered header with total count: ' + prepText)
    const iAdvice = prepText.indexOf('上次医嘱参考'), iUn = prepText.indexOf('上次未记录答复的问题'), iRecent = prepText.indexOf('近期记录要点')
    assert(iAdvice > 0 && iUn > iAdvice && (iRecent < 0 || iRecent > iUn), 'unanswered block sits after advice digest and before recent points')
    for (const q of ['- 照光后发红正常吗？', '- <img src=x onerror=alert(1)> 家用光疗仪能用吗？', '- 备孕要注意什么？', '- 复诊间隔多久？', '- 能游泳吗？']) {
      assert(prepText.includes(q), 'unanswered question listed: ' + q)
    }
    assert(prepText.includes('（另有 2 条未列出）'), 'overflow note for more than 5 unanswered questions')
    assert(!prepText.includes('需要做哪些检查'), 'answered question must not be listed as unanswered')
    assert(!prepText.includes('不用特别忌口') && !prepText.includes('做伍德灯和甲状腺功能'), 'answered questions are not in the unanswered block')
    assert(!prepText.includes('可以晒太阳吗') && !prepText.includes('药膏能涂眼周吗'), '6th+ unanswered questions stay out of the 5-item list')
    assert.equal(await p.locator('#prepPreview img, #prepPreview b, #prepPreview script').count(), 0, 'unanswered questions render as plain text only')

    // prep print carries the unanswered block too
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.onbeforeprint() } })
    await p.click('#printPrepBtn')
    assert.equal(await p.evaluate(() => window.__printed), 1)
    const paper = await p.textContent('pre#paper')
    assert(paper.includes('上次未记录答复的问题（7 条，可带去这次问问医生）：') && paper.includes('（另有 2 条未列出）'), 'prep print includes unanswered block')
    assert(paper.includes('- <img src=x onerror=alert(1)> 家用光疗仪能用吗？'), 'prep print keeps literal text of HTML-looking question')
    assert.equal(await readVaultBody(), body1, 'prep digest generation / print never rewrites vault')

    // ---------- 2. Newer archived review with all questions answered -> no unanswered block ----------
    const archive2 = [
      '【就诊小结归档】',
      '就诊问答：',
      '1. 需要复查甲功吗？',
      '   医生答复：半年后复查',
      '2. 能停药吗？',
      '   医生答复：先继续用',
      '',
      '下次复诊日期：2027-02-01'
    ].join('\n')
    await addEntry({ type: '复诊', area: '面部', date: '2026-12-25', note: archive2, next: '2027-02-01' })
    const body2 = await readVaultBody()
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText2 = await p.innerText('#prepPreview')
    assert(prepText2.includes('上次医嘱参考（2026-12-25'), 'newer review becomes the reference')
    assert(prepText2.includes('摘自上次就诊问答（2 题有答复）：半年后复查；先继续用'), 'answered answers still digested')
    assert(!prepText2.includes('上次未记录答复的问题'), 'no unanswered block when every question has an answer')
    assert.equal(await readVaultBody(), body2, 'opening prep card never rewrites vault')

    // ---------- 3. Plain (non-archive) review note -> no unanswered block ----------
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-12-30', note: '医生说恢复不错，继续观察' })
    const body3 = await readVaultBody()
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText3 = await p.innerText('#prepPreview')
    assert(prepText3.includes('医生说恢复不错，继续观察') && !prepText3.includes('上次未记录答复的问题'), 'plain review note never shows an unanswered block')

    // ---------- 3b. Archive whose first section is 医嘱速记 (no 病情速览) still digests the advice ----------
    const archive3 = [
      '【就诊小结归档】',
      '医嘱速记：光疗每周两次，注意保湿',
      '',
      '就诊问答：',
      '1. 能晒太阳吗？',
      '   医生答复：避免暴晒'
    ].join('\n')
    await addEntry({ type: '复诊', area: '面部', date: '2026-12-31', note: archive3 })
    const body4 = await readVaultBody()
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText4 = await p.innerText('#prepPreview')
    assert(prepText4.includes('上次医嘱参考（2026-12-31'), 'newest review used')
    assert(prepText4.includes('继续他克莫司') === false && prepText4.includes('光疗每周两次，注意保湿'), '医嘱速记 as the first archive section is digested: ' + prepText4)
    assert(!prepText4.includes('摘自上次就诊问答'), 'advice digest takes priority over answers when 医嘱速记 present')
    assert(!prepText4.includes('上次未记录答复的问题'), 'all-answered archive has no unanswered block')

    // ---------- 4. Vault identical & close card ----------
    await p.click('#closePrepCard')
    assert.equal(await readVaultBody(), body4, 'prep digest generation / print never rewrites vault')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, 'desktop no horizontal overflow with unanswered block')

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v16 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: unanswered questions surfaced in prep summary, plain text, print, caps`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
