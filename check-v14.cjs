// Automated end-to-end verification for v14: 复诊备战单 print / save-as-PDF and plaintext .txt export.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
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
    const pw = 'v14-prep-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const today = await p.evaluate(() => ui.todayStr())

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
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-10-15', cost: 120, note: '继续外用药，三个月后复查' })
    await addEntry({ type: '治疗', area: '面部', date: '2026-12-10', cost: 40, note: '308 准分子照光', next: '2027-01-20' })
    await addEntry({ type: '治疗', area: '左手手背', date: '2026-12-20', cost: 35, note: 'NBUVB 光疗第 3 周，轻微发红' })
    await addEntry({ type: '日常变化', area: '左手手背', date: '2026-12-29', note: '边缘出现色素点' })

    // ---------- 1. Prep card buttons ----------
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText = await p.innerText('#prepPreview')
    assert(prepText.includes('【复诊备战摘要】') && prepText.includes(`下次复诊：2027-01-20`) && prepText.includes('整理日期：' + today), 'prep summary content present')
    for (const [sel, label] of [['#printPrepBtn', '打印 / 存为 PDF'], ['#exportPrepTxtBtn', '导出 .txt'], ['#usePrepForVisitBtn', '带入就诊清单'], ['#copyPrepBtn', '复制摘要']]) {
      assert.equal(await p.isVisible(sel), true, `${sel} visible`)
      assert.equal((await p.textContent(sel)).trim(), label, `${sel} label`)
      const b = await p.locator(sel).boundingBox()
      assert(b && b.height >= 44, `${sel} touch target >= 44px`)
    }

    // ---------- 2. Print / save-as-PDF from the prep card ----------
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.onbeforeprint() } })
    // native print while card is open (not via card button) still follows the timeline view
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗时间线'), 'native print follows current view, not prep card')
    await p.click('#printPrepBtn')
    assert.equal(await p.evaluate(() => window.__printed), 1, 'window.print called from prep card')
    const paper = await p.textContent('pre#paper')
    assert(paper.startsWith(`白与光 · 复诊备战摘要（打印日期：${today}）`), 'prep print header: ' + paper.slice(0, 50))
    assert(paper.includes('说明：本页为本人主动整理打印的未加密明文记录，不含照片。'), 'prep print plaintext note')
    assert(paper.includes('【复诊备战摘要】'), 'prep body marker included')
    assert(paper.includes('下次复诊：2027-01-20') && paper.includes('上次医嘱参考（2026-10-15') && paper.includes('自上次复诊（2026-10-15）以来：新增 3 条记录'), 'prep digest lines included')
    assert(paper.includes('- 2026-12-29 左手手背：边缘出现色素点') && paper.includes('308 准分子照光'), 'recent points included')
    assert(paper.includes('本摘要仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。'), 'prep disclaimer')
    assert(!paper.includes('私人治疗时间线') && !paper.includes('data:image'), 'prep print is not mixed with timeline or images')
    // flag must not stick after print() returns
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗时间线'), 'prep print flag resets after printing')

    // ---------- 3. Plaintext .txt export ----------
    const bodyBefore = await readVaultBody()
    const dls = []
    p.on('download', d => dls.push(d.suggestedFilename()))
    let cancelMsg = ''
    p.once('dialog', d => { cancelMsg = d.message(); d.dismiss() })
    await p.click('#exportPrepTxtBtn')
    await p.waitForTimeout(400)
    assert.equal(dls.length, 0, 'dismissing confirm downloads nothing')
    assert(cancelMsg.includes('未加密') && cancelMsg.includes('复诊备战摘要'), 'prep txt confirm warns plaintext: ' + cancelMsg)
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消导出'), 'prep txt cancel toast shown')
    let okMsg = ''
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      (async () => { p.once('dialog', d => { okMsg = d.message(); d.accept() }); await p.click('#exportPrepTxtBtn') })()
    ])
    assert(okMsg.includes('未加密'), 'accept confirm message')
    assert.equal(dl.suggestedFilename(), `白与光-复诊备战单-${today}.txt`, 'prep txt filename')
    const buf = fs.readFileSync(await dl.path())
    assert(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, 'prep txt has UTF-8 BOM')
    const txt = buf.toString('utf8').replace(/^\ufeff/, '')
    assert(txt.startsWith(`白与光 · 复诊备战摘要（导出日期：${today}）`), 'prep txt header')
    assert(txt.includes('说明：本文件为本人主动导出的未加密明文记录，不含照片。'))
    for (const line of prepText.split('\n')) {
      if (line.trim()) assert(txt.includes(line), 'prep txt contains digest line: ' + line.slice(0, 30))
    }
    assert(txt.endsWith('本摘要仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。'), 'prep txt disclaimer')
    assert(!txt.includes('data:image'))
    assert((await p.evaluate(() => document.body.innerText)).includes('复诊备战单已导出为 .txt'), 'prep txt success toast')
    assert.equal(await readVaultBody(), bodyBefore, 'prep print/txt export never rewrites vault')

    // ---------- 4. Prep print takes precedence over cost view; close clears card ----------
    await p.click('#diaryViewChips [data-dview="cost"]')
    await p.click('#printPrepBtn')
    assert.equal(await p.evaluate(() => window.__printed), 2)
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 复诊备战摘要'), 'prep print overrides cost view hook while printing')
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗费用明细'), 'after prep print, native print follows cost view again')
    await p.click('#closePrepCard')
    assert.equal(await p.locator('#visitPrepCard').count(), 0, 'prep card closed')
    // toggle button reopens and closes again
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    await p.click('#openPrepCard')
    assert.equal(await p.locator('#visitPrepCard').count(), 0, 'openPrepCard toggles closed')
    await p.click('#diaryViewChips [data-dview="timeline"]')

    // ---------- 5. Responsive 390 / 320 with prep card open ----------
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `prep card no horizontal overflow at ${w}px`)
      for (const sel of ['#printPrepBtn', '#exportPrepTxtBtn', '#usePrepForVisitBtn', '#copyPrepBtn']) {
        const b = await p.locator(sel).boundingBox()
        assert(b && b.height >= 44, `${sel} >= 44px at ${w}px`)
      }
      const card = await p.locator('#visitPrepCard').boundingBox()
      assert(card && card.x >= 0 && card.x + card.width <= w + 1, `prep card within viewport at ${w}px`)
    }

    // ---------- 6. Lock clears hook & paper ----------
    await p.setViewportSize({ width: 1366, height: 900 })
    await p.click('#lock')
    await p.waitForSelector('#secret')
    assert.equal(await p.evaluate(() => window.__diaryPaperText), null, 'lock clears diary hook')
    assert.equal(await p.evaluate(() => !!document.querySelector('pre#paper')), false, 'lock removes diary paper')

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v14 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: prep card print/PDF & txt export, precedence, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
