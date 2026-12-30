// Automated end-to-end verification for v12: diary timeline print / save-as-PDF of the currently filtered entries.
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
    const ymdLocal = off => {
      const n = new Date()
      const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + off)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const today = ymdLocal(0)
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

    // ---------- 1. Diary paper node setup & print with all entries ----------
    await p.goto(base)
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v12-print-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const photo = await p.evaluate(() => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = '#d4672e'; g.fillRect(0, 0, 300, 200)
      return cv.toDataURL('image/png').split(',')[1]
    }).then(s => Buffer.from(s, 'base64'))

    const addEntry = async ({ type = '日常变化', area, date, note = '', cost = '', next = '', photoBuf = null }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (cost !== '') await p.fill('#entryForm [name=cost]', String(cost))
      if (next) await p.fill('#entryForm [name=next]', next)
      if (photoBuf) await p.setInputFiles('#entryForm [name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photoBuf })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    await addEntry({ type: '复诊', area: '左手手背', date: ymdLocal(-60), note: '上次复诊：继续外用药', cost: 120 })
    await addEntry({ type: '治疗', area: '面部', date: ymdLocal(-40), note: 'NBUVB 光疗第 3 周', cost: 70 })
    await addEntry({ type: '治疗', area: '面部', date: ymdLocal(-8), note: '308 准分子照光，轻微发红', cost: 40, next: ymdLocal(20), photoBuf: photo })
    await addEntry({ type: '日常变化', area: '左手手背', date: ymdLocal(-1), note: '边缘出现色素点' })

    assert.equal(await p.isVisible('#printDiaryBtn'), true, 'print button visible')
    assert.equal(await p.isEnabled('#printDiaryBtn'), true, 'print button enabled with records')
    assert.equal(await p.textContent('#printDiaryBtn'), '打印 / 存为 PDF')
    const pb = await p.locator('#printDiaryBtn').boundingBox()
    assert(pb && pb.height >= 44, 'print button >= 44px tall')

    const paperMeta = await p.evaluate(() => {
      const el = document.querySelector('#main > pre#paper')
      return el ? { diary: el.dataset.diaryPaper || '', visible: el.offsetParent !== null, disp: getComputedStyle(el).display } : null
    })
    assert(paperMeta && paperMeta.diary === '1', 'diary #paper is a direct child of #main')
    assert.equal(paperMeta.visible, false, 'paper node hidden on screen')
    assert.equal(paperMeta.disp, 'none')
    assert.equal(await p.evaluate(() => typeof window.__diaryPaperText), 'function', 'beforeprint hook installed for diary')

    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++ } })
    await p.click('#printDiaryBtn')
    assert.equal(await p.evaluate(() => window.__printed), 1, 'window.print called once')
    const paper1 = await p.textContent('#paper')
    assert(paper1.includes(`白与光 · 私人治疗时间线（打印日期：${today}）`), 'print header with local date')
    assert(paper1.includes('说明：本页为本人主动整理打印的未加密明文记录'), 'plaintext print note')
    assert(paper1.includes('范围：全部类型 · 全部时间'))
    assert(paper1.includes('共 4 条记录，本页费用合计 ¥230'), 'count and cost sum in print')
    assert(paper1.includes('（附照片，存在本机日记内）'), 'photo record annotated without image data')
    assert(paper1.includes(`下次复诊 ${ymdLocal(20)}`), 'next visit included')
    assert(!paper1.includes('data:image') && !paper1.includes('base64'), 'no image data in print text')
    const pi1 = paper1.indexOf('上次复诊：继续外用药'), pi2 = paper1.indexOf('NBUVB 光疗第 3 周'), pi3 = paper1.indexOf('308 准分子照光'), pi4 = paper1.indexOf('边缘出现色素点')
    assert(pi1 > 0 && pi2 > pi1 && pi3 > pi2 && pi4 > pi3, 'records ascending by date')
    assert(paper1.includes('具体用药与光疗安排以医生处方和医嘱为准'))

    // ---------- 2. Print respects current filter (type + keyword) ----------
    await p.click('#diaryChips [data-dtype="治疗"]')
    await p.click('#printDiaryBtn')
    assert.equal(await p.evaluate(() => window.__printed), 2)
    let paper2 = await p.textContent('#paper')
    assert(paper2.includes('范围：类型「治疗」 · 全部时间'))
    assert(paper2.includes('共 2 条记录，本页费用合计 ¥110'))
    assert(paper2.includes('NBUVB 光疗第 3 周') && paper2.includes('308 准分子照光'))
    assert(!paper2.includes('边缘出现色素点') && !paper2.includes('上次复诊：继续外用药'), 'filtered-out entries not printed')
    await p.fill('#diarySearchInput', '308')
    await p.click('#printDiaryBtn')
    assert.equal(await p.evaluate(() => window.__printed), 3)
    const paper3 = await p.textContent('#paper')
    assert(paper3.includes('范围：类型「治疗」 · 全部时间 · 关键词「308」'))
    assert(paper3.includes('共 1 条记录，本页费用合计 ¥40'))
    assert(paper3.includes('308 准分子照光') && !paper3.includes('NBUVB'))

    // ---------- 3. Empty filter disables print; beforeprint follows live filter ----------
    await p.click('#clearDiaryFilters')
    await p.fill('#diarySearchInput', '绝不可能存在的关键词zzz')
    assert.equal(await p.isEnabled('#printDiaryBtn'), false, 'print disabled when filter matches 0')
    await p.evaluate(() => window.onbeforeprint())
    const paperEmpty = await p.textContent('#paper')
    assert(paperEmpty.includes(`打印日期：${today}`) && paperEmpty.includes('当前筛选没有可打印的记录'), 'beforeprint shows empty notice instead of stale records')
    assert(!paperEmpty.includes('上次复诊：继续外用药'))
    await p.click('#emptyResetFilters')
    await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    const paper4 = await p.textContent('#paper')
    assert(paper4.includes('共 4 条记录') && paper4.includes('上次复诊：继续外用药') && paper4.includes('边缘出现色素点'), 'beforeprint event refreshes paper text from current filter')

    // ---------- 4. Print media CSS + PDF output; vault stays untouched ----------
    const bodyBefore = await readVaultBody()
    await p.emulateMedia({ media: 'print' })
    await p.waitForTimeout(150)
    assert.equal(await p.isVisible('#paper'), true, 'paper visible under print media')
    assert.equal(await p.isVisible('#journal'), false, 'journal hidden under print media')
    assert.equal(await p.isVisible('header'), false, 'site header hidden under print media')
    assert.equal(await p.isVisible('.launch'), false, 'launch links hidden under print media')
    assert.equal(await p.isVisible('#diaryFilterBar'), false, 'diary UI hidden under print media')
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#paper')).display), 'block')
    const pdf = await p.pdf({ printBackground: true })
    assert.equal(pdf.slice(0, 5).toString(), '%PDF-', 'page.pdf produces a PDF document')
    assert(pdf.length > 1000, 'PDF has content')
    await p.emulateMedia({ media: 'screen' })
    await p.waitForTimeout(120)
    assert.equal(await p.isVisible('#printDiaryBtn'), true, 'screen layout restored after print media')
    assert.equal(await readVaultBody(), bodyBefore, 'printing/PDF never rewrites encrypted vault')

    // ---------- 5. Route switch: diary paper removed, visit print hook still intact ----------
    await go('visit')
    assert.equal(await p.evaluate(() => window.__diaryPaperText), null, 'diary beforeprint hook cleared on leaving #diary')
    const visitPaper = await p.evaluate(() => {
      const el = document.querySelector('#main > pre#paper')
      return el ? { diary: !!el.dataset.diaryPaper } : null
    })
    assert(visitPaper && visitPaper.diary === false, 'visit paper is a separate fresh node')
    await p.evaluate(() => window.onbeforeprint())
    const vp = await p.textContent('pre#paper')
    assert(vp.includes('就诊清单') && !vp.includes('私人治疗时间线'), 'visit printing still uses visit checklist, not diary timeline: ' + vp.slice(0, 40))
    await go('home')
    assert.equal(await p.evaluate(() => !!document.querySelector('pre#paper')), false, 'diary paper removed on route change to home (home SVG <filter id="paper"> is not a pre)')
    // home print: landscape SVG filter must not trigger the paper-only print layout
    await p.emulateMedia({ media: 'print' })
    await p.waitForTimeout(120)
    const homePrint = await p.evaluate(() => ({ mainChildren: document.querySelectorAll('#main > *').length, svgHidden: getComputedStyle(document.querySelector('#main .scene')).display === 'none' }))
    assert.equal(homePrint.svgHidden, false, 'home print layout not hijacked by SVG <filter id="paper">')
    await p.emulateMedia({ media: 'screen' })
    await p.waitForTimeout(100)
    // back to diary: auto-locked, no paper/hook; unlock restores both
    await go('diary')
    await p.waitForSelector('#secret')
    assert.equal(await p.evaluate(() => window.__diaryPaperText), null)
    assert.equal(await p.evaluate(() => !!document.querySelector('pre#paper')), false, 'no paper node while locked')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.evaluate(() => typeof window.__diaryPaperText), 'function', 'beforeprint hook restored after unlock')
    await p.click('#printDiaryBtn')
    assert.equal(await p.evaluate(() => window.__printed), 4)
    assert((await p.textContent('#paper')).includes('共 4 条记录'))
    await p.click('#lock')
    await p.waitForSelector('#secret')
    assert.equal(await p.evaluate(() => window.__diaryPaperText), null, 'locking clears diary beforeprint hook')
    assert.equal(await p.evaluate(() => !!document.querySelector('pre#paper')), false, 'locking removes diary paper node')

    // ---------- 6. Responsive 390 / 320 with three action buttons ----------
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    await p.fill('#diarySearchInput', '光疗')
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `diary print controls no horizontal overflow at ${w}px`)
      for (const sel of ['#printDiaryBtn', '#exportPlainTxt', '#clearDiaryFilters', '#diarySearchInput', '#diaryRangeSelect']) {
        const b = await p.locator(sel).boundingBox()
        assert(b && b.height >= 44, `${sel} touch target >= 44px at ${w}px (got ${b && b.height})`)
      }
    }
    await p.fill('#diarySearchInput', '绝不可能存在的关键词zzz')
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `diary empty state no horizontal overflow at ${w}px`)
      assert.equal(await p.isEnabled('#printDiaryBtn'), false)
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v12 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: diary print/PDF follows filters, route isolation, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
