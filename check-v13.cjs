// Automated end-to-end verification for v13: diary cost summary view (month / type / area breakdown,
// CSV export and print / save-as-PDF), all derived in unlocked memory only.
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

    // ---------- 1. Empty cost state (only a no-cost entry) ----------
    await p.goto(base)
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v13-cost-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const todayStr = await p.evaluate(() => ui.todayStr())

    const addEntry = async ({ type = '日常变化', area, date, note = '', cost = '' }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (cost !== '') await p.fill('#entryForm [name=cost]', String(cost))
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    await addEntry({ type: '日常变化', area: '左手手背', date: '2026-12-29', note: '边缘出现色素点' })
    assert.equal(await p.locator('#diaryViewChips [data-dview]').count(), 3, 'three diary view chips')
    await p.click('#diaryViewChips [data-dview="cost"]')
    assert.equal(await p.isVisible('#costSummary'), true)
    assert.equal(await p.isVisible('#costEmpty'), true, 'empty cost state shown when no entry has a cost')
    assert((await p.textContent('#costEmpty')).includes('还没有填写过费用的记录'))
    assert.equal(await p.locator('#costRows').count(), 0)
    assert.equal(await p.locator('#printCostBtn').count(), 0)
    assert.equal(await p.locator('#exportCostCsv').count(), 0)
    assert.equal(await p.isVisible('#timeline'), false, 'timeline hidden in cost view')
    assert.equal(await p.isVisible('#diaryFilterFoot'), false, 'timeline filter foot hidden in cost view')
    const emptyHook = await p.evaluate(() => window.__diaryPaperText())
    assert(emptyHook.includes(`私人治疗费用明细（打印日期：${todayStr}）`) && emptyHook.includes('还没有填写费用的记录'), 'empty cost print hook text')
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).includes('还没有填写费用的记录'), 'beforeprint writes empty cost notice')

    // ---------- 2. Cost summary aggregation ----------
    await p.click('#diaryViewChips [data-dview="timeline"]')
    assert.equal(await p.isVisible('#costSummary'), false)
    assert.equal(await p.isVisible('#timeline'), true)
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-10-15', cost: 120, note: '挂号+药费, 含"自费"部分' })
    await addEntry({ type: '治疗', area: '面部', date: '2026-11-20', cost: 70, note: 'NBUVB 光疗第 3 周' })
    await addEntry({ type: '治疗', area: '面部', date: '2026-12-22', cost: 40.5, note: '308 准分子照光' })
    await addEntry({ type: '费用', area: '左手手背', date: '2026-12-28', cost: 15, note: '停车费\n复诊往返' })

    // set a timeline keyword filter first; cost view must ignore filters and keep them intact on return
    await p.fill('#diarySearchInput', '光疗')
    assert.equal(await p.textContent('#diaryFilterCount'), '筛选出 1 / 共 5 条记录')
    await p.click('#diaryViewChips [data-dview="cost"]')
    assert.equal(await p.isVisible('#costSummary'), true)
    assert.equal(await p.isVisible('#diaryChips'), false, 'type chips hidden in cost view')
    assert.equal(await p.isVisible('#diaryFilterBar'), false, 'filter bar hidden in cost view')
    assert.equal(await p.isVisible('#diaryFilterFoot'), false, 'filter foot hidden in cost view')
    assert.equal(await p.locator('#timeline .entry').count(), 5, 'timeline DOM entries untouched')
    assert.equal(await p.locator('#costSummary [aria-pressed]').count(), 0)
    assert.equal(await p.textContent('#costTotal'), '¥245.50', 'total cost including decimals')
    assert.equal(await p.textContent('#costCount'), '4 条', 'only entries with positive cost are counted')
    const note = await p.textContent('.cost-note')
    assert(note.includes('涉及 3 种类型、2 个部位') && note.includes('另有 1 条记录未填写费用'), 'cost note: ' + note)

    // monthly bars: descending month, width relative to max month, labels/values
    const months = await p.evaluate(() => [...document.querySelectorAll('#costMonths .cost-bar-row')].map(r => ({
      key: r.querySelector('.cost-bar-label').textContent,
      val: r.querySelector('.cost-bar-val').textContent,
      w: r.querySelector('.cost-bar-track i').style.width
    })))
    assert.deepEqual(months, [
      { key: '2026-12', val: '¥55.5 · 2 条', w: '46%' },
      { key: '2026-11', val: '¥70 · 1 条', w: '58%' },
      { key: '2026-10', val: '¥120 · 1 条', w: '100%' }
    ], 'monthly breakdown sorted descending with proportional bars: ' + JSON.stringify(months))

    const types = await p.evaluate(() => [...document.querySelectorAll('#costTypes li')].map(li => li.textContent))
    assert.deepEqual(types, ['复诊1 条¥120', '治疗2 条¥110.5', '费用1 条¥15'], 'type breakdown sorted by sum desc: ' + JSON.stringify(types))
    const areas = await p.evaluate(() => [...document.querySelectorAll('#costAreas li')].map(li => li.textContent))
    assert.deepEqual(areas, ['左手手背2 条¥135', '面部2 条¥110.5'], 'area breakdown sorted by sum desc: ' + JSON.stringify(areas))

    const rows = await p.evaluate(() => [...document.querySelectorAll('#costRows .cost-row')].map(r => r.textContent))
    assert.equal(rows.length, 4, 'detail rows only for cost entries')
    assert(rows[0].includes('2026-12-28') && rows[0].includes('费用') && rows[0].includes('左手手背') && rows[0].includes('¥15'), 'newest row first')
    assert(rows[3].includes('2026-10-15') && rows[3].includes('¥120'), 'oldest row last')
    assert(rows.every(t => !t.includes('边缘出现色素点')), 'no-cost entry not listed')
    assert(await p.isVisible('#printCostBtn') && await p.isVisible('#exportCostCsv'), 'cost actions visible')
    for (const sel of ['#printCostBtn', '#exportCostCsv']) {
      const b = await p.locator(sel).boundingBox()
      assert(b && b.height >= 44, `${sel} touch target >= 44px`)
    }

    // ---------- 3. Print / save-as-PDF from cost view ----------
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++ } })
    await p.click('#printCostBtn')
    assert.equal(await p.evaluate(() => window.__printed), 1, 'window.print called from cost view')
    const paper = await p.textContent('pre#paper')
    assert(paper.startsWith(`白与光 · 私人治疗费用明细（打印日期：${todayStr}）`), 'cost print header')
    assert(paper.includes('说明：本页为本人主动整理打印的未加密明文记录，不含照片。'))
    assert(paper.includes('共 4 条含费用记录，费用合计 ¥245.5（另有 1 条记录未填写费用，不计入统计）'), 'cost print summary')
    const pm12 = paper.indexOf('2026-12　¥55.5（2 条）'), pm11 = paper.indexOf('2026-11　¥70（1 条）'), pm10 = paper.indexOf('2026-10　¥120（1 条）')
    assert(pm12 > 0 && pm11 > pm12 && pm10 > pm11, 'print months descending')
    const pt = paper.indexOf('复诊　¥120（1 条）'), pt2 = paper.indexOf('治疗　¥110.5（2 条）'), pt3 = paper.indexOf('费用　¥15（1 条）')
    assert(pt > 0 && pt2 > pt && pt3 > pt2, 'print types by sum desc')
    const pa1 = paper.indexOf('左手手背　¥135（2 条）'), pa2 = paper.indexOf('面部　¥110.5（2 条）')
    assert(pa1 > 0 && pa2 > pa1, 'print areas by sum desc')
    const p1 = paper.indexOf('1. 2026-10-15｜复诊｜左手手背｜¥120'), p2 = paper.indexOf('2. 2026-11-20｜治疗｜面部｜¥70'), p3 = paper.indexOf('3. 2026-12-22｜治疗｜面部｜¥40.5'), p4 = paper.indexOf('4. 2026-12-28｜费用｜左手手背｜¥15')
    assert(p1 > 0 && p2 > p1 && p3 > p2 && p4 > p3, 'print details ascending by date')
    assert(paper.includes('挂号+药费, 含"自费"部分'), 'full note preserved in print')
    assert(paper.includes('   停车费\n   复诊往返'), 'multi-line note indented in print')
    assert(!paper.includes('边缘出现色素点') && !paper.includes('data:image'), 'no-cost entry and no image data in cost print')
    assert(paper.includes('具体收费与报销以医院收费票据和当地医保政策为准。'))
    // native print while in cost view follows cost hook, not timeline
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗费用明细'), 'beforeprint follows cost view')

    // print media + PDF; vault untouched
    const bodyBefore = await readVaultBody()
    await p.emulateMedia({ media: 'print' })
    await p.waitForTimeout(150)
    assert.equal(await p.isVisible('pre#paper'), true, 'paper visible under print media (cost view)')
    assert.equal(await p.isVisible('#costSummary'), false, 'cost UI hidden under print media')
    assert.equal(await p.isVisible('header'), false)
    const pdf = await p.pdf({ printBackground: true })
    assert.equal(pdf.slice(0, 5).toString(), '%PDF-', 'pdf produced from cost view')
    assert(pdf.length > 1000)
    await p.emulateMedia({ media: 'screen' })
    await p.waitForTimeout(120)
    assert.equal(await p.isVisible('#costSummary'), true, 'screen cost view restored')
    assert.equal(await readVaultBody(), bodyBefore, 'cost print/PDF never rewrites vault')

    // ---------- 4. CSV export (plaintext confirm, BOM, escaping) ----------
    const dls = []
    p.on('download', d => dls.push(d.suggestedFilename()))
    let cancelMsg = ''
    p.once('dialog', d => { cancelMsg = d.message(); d.dismiss() })
    await p.click('#exportCostCsv')
    await p.waitForTimeout(400)
    assert.equal(dls.length, 0, 'dismissing CSV confirm downloads nothing')
    assert(cancelMsg.includes('未加密') && cancelMsg.includes('4 条'), 'CSV confirm warns plaintext & count: ' + cancelMsg)
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消导出'), 'CSV cancel toast shown')
    let okMsg = ''
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      (async () => { p.once('dialog', d => { okMsg = d.message(); d.accept() }); await p.click('#exportCostCsv') })()
    ])
    assert(okMsg.includes('未加密'), 'accept path confirm message')
    assert.equal(dl.suggestedFilename(), `白与光-治疗费用明细-${todayStr}.csv`, 'CSV filename with export date')
    const buf = fs.readFileSync(await dl.path())
    assert(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, 'CSV has UTF-8 BOM')
    const csv = buf.toString('utf8').replace(/^\ufeff/, '')
    const expected = [
      '日期,类型,部位,费用,备注',
      '2026-10-15,复诊,左手手背,120,"挂号+药费, 含""自费""部分"',
      '2026-11-20,治疗,面部,70,NBUVB 光疗第 3 周',
      '2026-12-22,治疗,面部,40.5,308 准分子照光',
      '2026-12-28,费用,左手手背,15,停车费 复诊往返'
    ].join('\n')
    assert.equal(csv, expected, 'CSV content: header, asc date, quoted commas/quotes, flattened newlines')
    assert(!csv.includes('边缘出现色素点') && !csv.includes('data:image'))
    assert((await p.evaluate(() => document.body.innerText)).includes('费用明细已导出为 .csv'), 'CSV success toast shown')
    assert.equal(await readVaultBody(), bodyBefore, 'CSV export never rewrites vault')

    // ---------- 5. View switching keeps timeline filters and paper hook in sync ----------
    await p.click('#diaryViewChips [data-dview="timeline"]')
    assert.equal(await p.isVisible('#costSummary'), false)
    assert.equal(await p.isVisible('#timeline'), true)
    assert.equal(await p.textContent('#diaryFilterCount'), '筛选出 1 / 共 5 条记录', 'timeline keyword filter preserved across views')
    const hookTimeline = await p.evaluate(() => window.__diaryPaperText())
    assert(hookTimeline.includes('私人治疗时间线') && hookTimeline.includes('范围：全部类型 · 全部时间 · 关键词「光疗」'), 'hook returns timeline print text in timeline view')
    await p.click('#diaryViewChips [data-dview="area"]')
    assert.equal(await p.isVisible('#areaSummary'), true)
    assert.equal(await p.isVisible('#costSummary'), false, 'cost summary hidden in area view')
    assert((await p.evaluate(() => window.__diaryPaperText())).includes('私人治疗时间线'), 'hook returns timeline text in area view')
    await p.click('#diaryViewChips [data-dview="cost"]')
    assert.equal(await p.textContent('#costTotal'), '¥245.50', 'cost summary re-renders with data on revisit')
    assert((await p.evaluate(() => window.__diaryPaperText())).includes('私人治疗费用明细'), 'hook follows cost view again')

    // ---------- 6. Lock / unlock resets view and hook ----------
    await p.click('#lock')
    await p.waitForSelector('#secret')
    assert.equal(await p.evaluate(() => window.__diaryPaperText), null, 'lock clears diary print hook')
    assert.equal(await p.evaluate(() => !!document.querySelector('pre#paper')), false, 'lock removes diary paper')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#timeline'), true, 'unlock defaults back to timeline view')
    assert((await p.evaluate(() => window.__diaryPaperText())).includes('私人治疗时间线'), 'hook default timeline after unlock')
    await p.click('#diaryViewChips [data-dview="cost"]')
    await p.click('#printCostBtn')
    assert.equal(await p.evaluate(() => window.__printed), 2, 'cost print works after relock/unlock')
    assert((await p.textContent('pre#paper')).includes('共 4 条含费用记录'))

    // ---------- 7. Responsive 390 / 320 in cost view ----------
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `cost view no horizontal overflow at ${w}px`)
      for (const sel of ['#printCostBtn', '#exportCostCsv']) {
        const b = await p.locator(sel).boundingBox()
        assert(b && b.height >= 44, `${sel} >= 44px at ${w}px`)
      }
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v13 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: cost summary, CSV export, print/PDF, empty state, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
