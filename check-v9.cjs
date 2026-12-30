// Automated end-to-end verification for v9: consultation focus mode, doctor advice note in export/archive, and smart prep-brief advice digest.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const errors = [], network = []
  const attachGuards = p => {
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(10000)
  }
  const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
  const ymdLocal = offsetDays => {
    const d = new Date(Date.now() + offsetDays * 86400000)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const readVaultBody = p => p.evaluate(() => new Promise((res, rej) => {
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
  const createVaultWithEntry = async (p, pw, entry) => {
    await p.goto(base)
    await p.evaluate(() => { location.hash = 'diary' })
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    if (entry) await addEntry(p, entry)
  }
  const addEntry = async (p, { type = '日常变化', area = '左手手背', date, note = '', cost = '', next = '' }) => {
    await p.click('#addEntry')
    await p.selectOption('[name=type]', type)
    await p.fill('[name=area]', area)
    if (date) await p.fill('[name=date]', date)
    await p.fill('[name=note]', note)
    if (cost !== '') await p.fill('[name=cost]', String(cost))
    if (next) await p.fill('[name=next]', next)
    await p.click('#entryForm button[type="submit"]')
    await p.waitForFunction(() => !document.querySelector('#entryForm'))
  }

  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 860 } })
    attachGuards(p)
    await p.goto(base)
    const go = async k => {
      await p.evaluate(k => { location.hash = k }, k)
      await p.waitForFunction(k => document.title.startsWith(pages[k.split('/')[0]]), k)
      await p.waitForTimeout(120)
    }

    // ---------- 1. Default visit view & consult mode toggle ----------
    await go('visit')
    await p.waitForSelector('#visitRoot')
    assert.equal(await p.locator('#visitRoot.consult-mode').count(), 0, 'visit opens in normal edit mode by default')
    assert.equal(await p.getAttribute('#consultToggle', 'aria-pressed'), 'false')
    assert(await p.isVisible('#note'))

    // Empty guard before any input
    await p.click('#archiveVisitBtn')
    assert((await p.innerText('#status')).includes('请先填写'))
    assert.equal(await p.evaluate(() => sessionStorage.getItem('baiyuguang-pending-archive-v1')), null)

    await p.fill('#briefSince', '半年前')
    await p.fill('#briefArea', '左手手背')
    await p.click('[data-trend="缓慢变大或变白"]')
    await p.fill('#briefTreat', '外涂他克莫司')
    await p.locator('input[data-id="0"]').first().check()
    await p.locator('input[data-id="2"]').first().check()
    await p.locator('input[data-id="5"]').first().check()
    await p.click('#treatQPicker summary')
    await p.locator('#treatQPicker input[data-id]').first().check()
    await p.fill('#customQInput', '平时运动出汗要注意什么')
    await p.click('#addCustomQ')
    assert.equal(await p.locator('#priorityBox [data-answer-for]').count(), 5, '4 built-in + 1 custom = 5 questions')
    assert((await p.innerText('#count')).includes('5'))

    await p.click('#consultToggle')
    await p.waitForSelector('#consultBar')
    assert.equal(await p.locator('#visitRoot.consult-mode').count(), 1)
    assert.equal(await p.evaluate(() => document.body.classList.contains('consult-mode-active')), true)
    assert.equal(await p.getAttribute('#consultToggle', 'aria-pressed'), 'true')
    for (const sel of ['.q input[data-id="0"]', '#treatQPicker', '#customQInput', '#note', '#priorityBox .pq-ops', '#priorityBox .pq-del', '#pickStarter']) {
      assert.equal(await p.locator(sel).first().isVisible(), false, sel + ' must be hidden in consult mode')
    }
    for (const sel of ['#briefPreview', '#visitAdvice', '#visitNextCard', '#save', '#consultNextBlank', '#consultExit']) {
      assert(await p.locator(sel).isVisible(), sel + ' must stay visible in consult mode')
    }
    assert.equal(await p.locator('#consultToggle').isVisible(), false, 'no duplicate exit button in header when banner exit exists')
    assert((await p.innerText('#briefPreview')).includes('左手手背'), 'compact brief preview still visible')
    assert.equal(await p.locator('#priorityBox [data-answer-for]').count(), 5, 'answer inputs stay in DOM in consult mode')

    const inputMetrics = await p.evaluate(() => {
      const inp = document.querySelector('#priorityBox .pq-ans-input')
      const txt = document.querySelector('#priorityBox .pq-text')
      const cs = getComputedStyle(inp), ts = getComputedStyle(txt)
      return { fontSize: cs.fontSize, h: inp.getBoundingClientRect().height, alignDiff: Math.abs(inp.getBoundingClientRect().left - txt.getBoundingClientRect().left), txtFont: parseFloat(ts.fontSize) }
    })
    assert.equal(inputMetrics.fontSize, '16px', 'consult answer input uses 16px font to avoid mobile zoom')
    assert(inputMetrics.h >= 48, 'consult answer input at least 48px tall')
    assert(inputMetrics.alignDiff < 2, 'consult answer input aligns with question text')
    assert(inputMetrics.txtFont >= 16, 'consult question text enlarged')
    console.log('1. Consult mode toggle, clutter hiding & layout OK')

    // ---------- 2. Meter, Enter-to-next, jump-to-blank, all-done fallback ----------
    const keys = await p.evaluate(() => [...document.querySelectorAll('#priorityBox [data-answer-for]')].map(el => el.dataset.answerFor))
    assert.equal(await p.innerText('#consultDone'), '0')
    assert.equal(await p.innerText('#consultTotal'), '5')

    await p.focus(`#priorityBox [data-answer-for="${keys[0]}"]`)
    await p.keyboard.type('继续观察3个月复查')
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.answerFor), keys[0], 'typing must not lose focus')
    assert.equal(await p.innerText('#consultDone'), '1')
    const w1 = await p.evaluate(() => document.getElementById('consultMeterFill').style.width)
    assert.equal(w1, '20%')

    await p.keyboard.press('Enter')
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.answerFor), keys[1], 'Enter jumps to next answer input')

    await p.fill(`#priorityBox [data-answer-for="${keys[1]}"]`, '可以涂保湿霜')
    await p.click('#consultNextBlank')
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.answerFor), keys[2], 'jump-to-blank focuses first unanswered question')

    for (let i = 2; i < keys.length; i++) await p.fill(`#priorityBox [data-answer-for="${keys[i]}"]`, '答复' + (i + 1))
    assert.equal(await p.innerText('#consultDone'), '5')
    assert.equal(await p.evaluate(() => document.getElementById('consultMeterFill').style.width), '100%')

    // All answered -> jump-to-blank falls back to advice textarea
    await p.click('#consultNextBlank')
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'visitAdvice')

    const adviceText = '继续外涂他克莫司，配合 308 光疗\n注意防晒，穿宽松衣物 <b>字面</b>'
    await p.fill('#visitAdvice', adviceText)
    await p.dispatchEvent('#visitAdvice', 'input')
    const draftAdvice = await p.evaluate(() => JSON.parse(sessionStorage.getItem('baiyuguang-visit-draft-v1') || '{}').advice)
    assert.equal(draftAdvice, adviceText, 'advice persisted in sessionStorage draft')
    console.log('2. Answer meter, Enter navigation, jump-to-blank & draft persistence OK')

    // ---------- 3. Export .txt writes advice into doctor-advice section ----------
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')])
    const txt = fs.readFileSync(await dl.path(), 'utf8')
    assert(txt.includes('【医生建议与复诊时间】'))
    assert(txt.includes('继续外涂他克莫司，配合 308 光疗'))
    assert(txt.includes('注意防晒，穿宽松衣物 <b>字面</b>'))
    const sec = txt.split('【医生建议与复诊时间】')[1]
    assert(!sec.includes('________________________________________'), 'blank underscores replaced by real advice when advice present')
    assert(sec.includes('下次复诊日期：'))
    console.log('3. Advice exported into doctor-advice section OK')

    // ---------- 4. Reload persistence, route-change reset of consult mode ----------
    await p.reload()
    await p.waitForSelector('#visitRoot')
    assert.equal(await p.locator('#visitRoot.consult-mode').count(), 0, 'reload starts in normal edit mode')
    assert.equal(await p.evaluate(() => document.body.classList.contains('consult-mode-active')), false)
    assert(await p.isVisible('#note'))
    assert.equal(await p.inputValue('#visitAdvice'), adviceText, 'advice survives reload via sessionStorage')
    assert.equal(await p.inputValue(`#priorityBox [data-answer-for="${keys[0]}"]`), '继续观察3个月复查')

    await p.click('#consultToggle')
    await p.waitForSelector('#consultBar')
    await p.evaluate(() => { location.hash = 'treatment' })
    await p.waitForFunction(() => document.title.startsWith(pages.treatment))
    assert.equal(await p.evaluate(() => document.body.classList.contains('consult-mode-active')), false, 'body class cleared after leaving visit')
    await go('visit')
    assert.equal(await p.locator('#visitRoot.consult-mode').count(), 0, 'returning to visit starts in normal mode')
    assert.equal(await p.inputValue('#visitAdvice'), adviceText)
    console.log('4. Reload & route-change state behavior OK')

    // ---------- 5. Archive with advice into encrypted diary (two-step confirm, ciphertext unchanged until confirm) ----------
    const fut = ymdLocal(20)
    await p.fill('#visitNextDate', fut)
    await p.fill('#visitNextLabel', '手背复诊')
    p.once('dialog', d => d.accept())
    await p.click('#archiveVisitBtn')
    await p.waitForSelector('#secret')
    assert(p.url().includes('#diary'), 'archive navigates to diary')

    const staged = JSON.parse(await p.evaluate(() => sessionStorage.getItem('baiyuguang-pending-archive-v1')))
    assert.equal(staged.area, '左手手背')
    assert.equal(staged.next, fut)
    assert(staged.note.includes('医嘱速记：继续外涂他克莫司，配合 308 光疗 注意防晒，穿宽松衣物 <b>字面</b>'), 'advice archived as single-line section')
    assert(staged.note.includes('医生答复：继续观察3个月复查'))
    assert(staged.note.includes('下次复诊日期：' + fut))

    const pw = 'v9-consult-passphrase-123'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#confirmArchiveBtn')
    const bodyBefore = await readVaultBody(p)
    assert((await p.innerText('.archive-banner')).includes('左手手背'))
    assert.equal(await p.locator('.archive-banner b:has-text("字面")').count(), 0, 'advice HTML-like text never becomes markup in banner')
    await p.click('#confirmArchiveBtn')
    await p.waitForSelector('.archive-banner', { state: 'detached' })
    assert(bodyBefore !== (await readVaultBody(p)), 'confirming archive writes encrypted record')
    assert.equal(await p.evaluate(() => sessionStorage.getItem('baiyuguang-pending-archive-v1')), null)

    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert(await p.locator('#timeline .entry[data-etype="复诊"]').count() >= 1, 'archived record survives relock/unseal')
    assert((await p.innerText('#timeline .entry[data-etype="复诊"]')).includes('医嘱速记：'))

    // Prep brief from this v9 archive extracts advice cleanly (not whole Q&A dump)
    await p.click('#openPrepCard')
    await p.waitForSelector('#prepPreview')
    const prep1 = await p.innerText('#prepPreview')
    const adviceLine1 = prep1.split('\n').find(l => l.startsWith('上次医嘱参考'))
    assert(adviceLine1 && adviceLine1.includes('继续外涂他克莫司'), 'v9 advice digest uses 医嘱速记 section')
    assert(!adviceLine1.includes('病情速览') && !adviceLine1.includes('就诊问答'), 'digest does not dump brief or Q&A sections')
    assert(adviceLine1.length < 340, 'digest line bounded in length')
    assert(prep1.includes('下次复诊：' + fut))
    await p.click('#closePrepCard')
    await p.waitForSelector('#visitPrepCard', { state: 'detached' })
    console.log('5. Encrypted archive with advice & clean next-prep digest OK')

    // ---------- 6. Giant legacy archive note does not blow up prep brief ----------
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } })
    const p2 = await ctx2.newPage()
    attachGuards(p2)
    const pw2 = 'v9-legacy-passphrase-456'
    const lastDate = ymdLocal(-20), fut2 = ymdLocal(12)
    const legacyLines = ['【就诊小结归档】', '病情速览：20 天前发现左手手背出现白斑，缓慢变大；正在或曾经用过的治疗：照光。', '', '就诊问答：']
    for (let i = 1; i <= 12; i++) {
      legacyLines.push(`${i}. 关于第${i}个问题的详细询问内容（这里是一段用来模拟超长历史归档的填充文字，确保旧版整段塞入会超过一千六百字上限）。`, `   医生答复：医嘱答第${i}条-保持干燥按时复查，${'补充解释'.repeat(55)}`)
    }
    legacyLines.push('', '下次复诊日期：' + fut2)
    const legacyNote = legacyLines.join('\n').slice(0, 3900)
    assert(legacyNote.length > 3000, 'fixture note is genuinely large: ' + legacyNote.length)

    await createVaultWithEntry(p2, pw2, { type: '复诊', area: '左手手背', date: lastDate, note: legacyNote, cost: 300, next: fut2 })
    await addEntry(p2, { type: '日常变化', area: '左手手背', date: ymdLocal(-10), note: '边缘出现色素点 <img src=x onerror="window.__xss=1">', cost: 180 })
    await addEntry(p2, { type: '治疗', area: '面部', date: ymdLocal(-3), note: '光疗后轻微发红', cost: 70 })
    await addEntry(p2, { type: '日常变化', area: '额头', date: ymdLocal(-25), note: '复诊前旧记录不应计入', cost: 999 })

    await p2.click('#openPrepCard')
    await p2.waitForSelector('#prepPreview')
    const prep2 = await p2.innerText('#prepPreview')
    assert(prep2.includes('下次复诊：' + fut2))
    assert(prep2.includes('距今 20 天'), 'shows days since last review: ' + prep2)
    assert(prep2.includes('新增 2 条记录'), 'only post-review entries counted')
    assert(prep2.includes('新花费 ¥250'), 'only post-review costs summed')
    assert(!prep2.includes('999') && !prep2.includes('复诊前旧记录不应计入'))
    assert(prep2.includes('医嘱答第1条-保持干燥按时复查'), 'extracts recorded doctor answers from legacy Q&A archive')
    assert(prep2.includes('近期记录要点：'), 'recent highlights survive (not truncated away)')
    assert(prep2.includes('光疗后轻微发红'), 'recent bullets included in full')
    assert(prep2.length < 1200, 'overall summary stays compact despite 3900-char source note: ' + prep2.length)
    assert(prep2.includes('<img src=x onerror='), 'HTML-like note stays literal text')
    assert.equal(await p2.locator('#prepPreview img, #prepPreview script').count(), 0)
    assert.equal(await p2.evaluate(() => window.__xss), undefined)
    for (const w of [320, 390]) {
      await p2.setViewportSize({ width: w, height: 844 })
      await p2.waitForTimeout(80)
      assert.equal(await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `diary prep card no horizontal overflow at ${w}px`)
    }
    await ctx2.close()
    console.log('6. Legacy 3900-char archive digest stays compact, accurate & XSS-safe OK')

    // ---------- 7. Narrow viewports: normal & consult mode overflow + touch targets ----------
    await go('visit')
    await p.evaluate(() => window.scrollTo(0, 0))
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(120)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `normal visit no overflow at ${w}px`)
      await p.click('#consultToggle')
      await p.waitForSelector('#consultBar')
      await p.waitForTimeout(120)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `consult mode no overflow at ${w}px`)
      const jumpBox = await p.locator('#consultNextBlank').boundingBox()
      assert(jumpBox && jumpBox.height >= 44, `jump-to-blank button >=44px at ${w}px`)
      const adviceBox = await p.locator('#visitAdvice').boundingBox()
      assert(adviceBox && adviceBox.x >= 0 && adviceBox.x + adviceBox.width <= w + 1, `advice textarea fits viewport at ${w}px`)
      await p.click('#consultExit')
      await p.waitForSelector('#consultBar', { state: 'detached' })
      assert.equal(await p.locator('#visitRoot.consult-mode').count(), 0)
      await p.waitForTimeout(80)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `after exit no overflow at ${w}px`)
    }
    await p.setViewportSize({ width: 1280, height: 860 })
    console.log('7. 320/390px normal & consult mode layout checks OK')

    assert.deepEqual(errors, [], 'zero console/page errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'zero external HTTP requests: ' + network.join(' | '))
    console.log('ALL V9 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
