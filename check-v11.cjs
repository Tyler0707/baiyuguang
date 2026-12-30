// Automated end-to-end verification for v11: diary timeline keyword/range/type filters, clear & empty states, plain-text export for doctor visits.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const errors = [], network = []
  try {
    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 860 } })
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(10000)

    const go = async (pg, k) => {
      await pg.evaluate(k => { location.hash = k }, k)
      await pg.waitForFunction(k => document.title.startsWith(pages[k.split('/')[0]]), k)
      await pg.waitForTimeout(80)
    }
    const ymdLocal = off => {
      const n = new Date()
      const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + off)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const today = ymdLocal(0)
    const readVaultBody = pg => pg.evaluate(() => new Promise((res, rej) => {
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
    const visibleDates = pg => pg.evaluate(() =>
      [...document.querySelectorAll('#timeline .entry')].filter(el => !el.hidden)
        .map(el => el.querySelector('small').textContent.split('　')[0].trim()).sort())
    const visibleCount = async pg => (await visibleDates(pg)).length
    const countText = pg => pg.textContent('#diaryFilterCount')
    const entryCount = pg => pg.locator('#timeline .entry').count()

    // ---------- 1. Filters: default state, keyword/type/range combos, index integrity ----------
    await p.goto(base)
    await go(p, 'diary')
    await p.waitForSelector('#secret')
    const pw = 'v11-diary-filter-passphrase-1'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const mkImg = c => p.evaluate(c => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200)
      return cv.toDataURL('image/png').split(',')[1]
    }, c).then(s => Buffer.from(s, 'base64'))
    const photo = await mkImg('#d4672e')

    const addEntry = async (pg, { type = '日常变化', area, date, note = '', cost = '', next = '', photoBuf = null }) => {
      const before = await entryCount(pg)
      await pg.click('#addEntry')
      await pg.selectOption('#entryForm [name=type]', type)
      await pg.fill('#entryForm [name=area]', area)
      await pg.fill('#entryForm [name=date]', date)
      await pg.fill('#entryForm [name=note]', note)
      if (cost !== '') await pg.fill('#entryForm [name=cost]', String(cost))
      if (next) await pg.fill('#entryForm [name=next]', next)
      if (photoBuf) await pg.setInputFiles('#entryForm [name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photoBuf })
      await pg.click('#entryForm button[type="submit"]')
      await pg.waitForFunction(([b]) => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), [before])
    }

    const D = {
      e1: ymdLocal(-200), e2: ymdLocal(-95), e3: ymdLocal(-31), e4: ymdLocal(-30),
      e5: ymdLocal(-10), e7: ymdLocal(-5), e6: ymdLocal(0)
    }
    await addEntry(p, { type: '复诊', area: '左手手背', date: D.e1, note: '初诊确诊，医生开了外用药，嘱定期复查', cost: 120 })
    await addEntry(p, { type: '治疗', area: '面部', date: D.e2, note: 'NBUVB 光疗第 4 周，轻微发红', cost: 80 })
    await addEntry(p, { type: '复诊', area: '左手手背', date: D.e3, note: '上次复诊：继续目前方案，三个月后复查', cost: 150 })
    await addEntry(p, { type: '日常变化', area: '左手手背', date: D.e4, note: '边缘出现色素点，边界清晰', next: ymdLocal(30) })
    await addEntry(p, { type: '治疗', area: '面部', date: D.e5, note: '308 准分子局部照光，未红', cost: 50, next: ymdLocal(25) })
    await addEntry(p, { type: '治疗', area: '后颈', date: D.e7, note: '局部复色观察', photoBuf: photo })
    await addEntry(p, { type: '费用', area: '线上购药', date: D.e6, note: '购买温和保湿霜与防晒乳', cost: 66.5 })

    assert.equal(await entryCount(p), 7, '7 entries rendered in timeline')
    assert.equal(await p.isVisible('#diaryFilterBar'), true, 'filter bar visible when entries exist')
    assert.equal(await p.isVisible('#diarySearchInput'), true)
    assert.equal(await p.isVisible('#diaryRangeSelect'), true)
    assert.equal(await p.inputValue('#diarySearchInput'), '')
    assert.equal(await p.inputValue('#diaryRangeSelect'), 'all')
    assert.equal(await countText(p), '共 7 条记录', 'default count text')
    assert.equal(await p.isVisible('#clearDiaryFilters'), false, 'clear button hidden when no filter active')
    assert.equal(await p.isVisible('#diaryFilterEmpty'), false)
    assert.equal(await p.isEnabled('#exportPlainTxt'), true)
    assert.equal(await visibleCount(p), 7, 'all entries visible by default')

    // Type chip + keyword combined
    await p.click('#diaryChips [data-dtype="治疗"]')
    assert.deepEqual(await visibleDates(p), [D.e2, D.e5, D.e7].sort(), 'type chip 治疗 shows 3 records')
    assert.equal(await countText(p), '筛选出 3 / 共 7 条记录')
    assert.equal(await p.isVisible('#clearDiaryFilters'), true)
    await p.fill('#diarySearchInput', '308')
    assert.deepEqual(await visibleDates(p), [D.e5], 'keyword narrows within selected type')
    assert.equal(await countText(p), '筛选出 1 / 共 7 条记录')

    // Filtering must not rebuild/reorder DOM: data-edit index still edits the right record
    const visEditNote = await p.evaluate(() => {
      const el = [...document.querySelectorAll('#timeline .entry')].find(x => !x.hidden)
      return el.querySelector('[data-edit]').dataset.edit
    })
    await p.click(`#timeline [data-edit="${visEditNote}"]`)
    await p.waitForSelector('#entryForm')
    assert.equal(await p.inputValue('#entryForm [name=note]'), '308 准分子局部照光，未红', 'data-edit index still maps to the right entry while filtered')
    await p.click('#dismiss')
    await p.waitForSelector('#entryForm', { state: 'detached' })

    // Clear filters restores everything
    await p.click('#clearDiaryFilters')
    assert.equal(await visibleCount(p), 7, 'clear filters shows all entries again')
    assert.equal(await countText(p), '共 7 条记录')
    assert.equal(await p.isVisible('#clearDiaryFilters'), false)
    assert.equal(await p.isVisible('#diaryFilterEmpty'), false)
    assert.equal(await p.inputValue('#diarySearchInput'), '')
    assert.equal(await p.inputValue('#diaryRangeSelect'), 'all')
    assert.equal(await p.getAttribute('#diaryChips [data-dtype="全部"]', 'aria-pressed'), 'true')
    assert.equal(await p.getAttribute('#diaryChips [data-dtype="治疗"]', 'aria-pressed'), 'false')

    // Keyword matches: case-insensitive English, area, type
    await p.fill('#diarySearchInput', 'nbuvb')
    assert.deepEqual(await visibleDates(p), [D.e2], 'lowercase english keyword matches NBUVB notes')
    await p.click('#clearDiaryFilters')
    await p.fill('#diarySearchInput', '手背')
    assert.deepEqual(await visibleDates(p), [D.e1, D.e3, D.e4].sort(), 'keyword matches area')
    await p.click('#clearDiaryFilters')
    await p.fill('#diarySearchInput', '复诊')
    assert.deepEqual(await visibleDates(p), [D.e1, D.e3].sort(), 'keyword also matches record type')
    await p.click('#clearDiaryFilters')

    // Zero-result empty state + one-click reset
    await p.fill('#diarySearchInput', '绝不可能存在的关键词zzz')
    assert.equal(await visibleCount(p), 0, 'no entries match nonsense keyword')
    assert.equal(await p.isVisible('#diaryFilterEmpty'), true, 'empty-state notice shown')
    assert.equal(await countText(p), '筛选出 0 / 共 7 条记录')
    assert.equal(await p.isEnabled('#exportPlainTxt'), false, 'export disabled when nothing matches')
    assert.equal(await entryCount(p), 7, 'DOM entry count unchanged while filtered to zero')
    await p.click('#emptyResetFilters')
    assert.equal(await visibleCount(p), 7)
    assert.equal(await p.isVisible('#diaryFilterEmpty'), false)
    assert.equal(await p.isEnabled('#exportPlainTxt'), true)

    // Time ranges
    await p.selectOption('#diaryRangeSelect', 'sinceReview')
    assert.deepEqual(await visibleDates(p), [D.e4, D.e5, D.e7, D.e6].sort(), 'sinceReview shows records strictly after last review date (excludes the review day itself)')
    await p.selectOption('#diaryRangeSelect', '30')
    assert.deepEqual(await visibleDates(p), [D.e5, D.e7, D.e6].sort(), 'last 30 days includes today, excludes 31 days ago')
    await p.selectOption('#diaryRangeSelect', '90')
    assert.deepEqual(await visibleDates(p), [D.e3, D.e4, D.e5, D.e7, D.e6].sort(), 'last 90 days boundary correct')
    await p.selectOption('#diaryRangeSelect', '180')
    assert.deepEqual(await visibleDates(p), [D.e2, D.e3, D.e4, D.e5, D.e7, D.e6].sort(), 'last 180 days boundary correct')
    await p.click('#clearDiaryFilters')
    assert.deepEqual(await visibleDates(p), [D.e1, D.e2, D.e3, D.e4, D.e5, D.e7, D.e6].sort())

    // ---------- 2. Area view hides filter bar; return to timeline restores state ----------
    await p.click('#diaryViewChips [data-dview="area"]')
    assert.equal(await p.isVisible('#diaryFilterBar'), false, 'filter bar hidden in area view')
    assert.equal(await p.isVisible('#diaryFilterFoot'), false, 'filter foot hidden in area view')
    assert.equal(await p.isVisible('#areaSummary'), true)
    assert.equal(await p.isVisible('#timeline'), false)
    assert((await p.locator('#areaSummary .area-group').count()) >= 3, 'area summary still renders')
    await p.click('#diaryViewChips [data-dview="timeline"]')
    assert.equal(await p.isVisible('#diaryFilterBar'), true, 'filter bar back in timeline view')
    assert.equal(await p.isVisible('#timeline'), true)
    // 0-result filter then switch to area: empty notice must not leak into area view
    await p.fill('#diarySearchInput', '绝不可能存在的关键词zzz')
    assert.equal(await p.isVisible('#diaryFilterEmpty'), true)
    await p.click('#diaryViewChips [data-dview="area"]')
    assert.equal(await p.isVisible('#diaryFilterEmpty'), false, 'empty-state notice hidden in area view')
    await p.click('#diaryViewChips [data-dview="timeline"]')
    assert.equal(await p.isVisible('#diaryFilterEmpty'), true, 'empty-state notice returns with active filter')
    await p.click('#emptyResetFilters')
    assert.equal(await visibleCount(p), 7)

    // ---------- 3. Plain-text export: confirm/cancel, BOM, content, cost sum, no photos, vault untouched ----------
    const bodyBefore = await readVaultBody(p)
    await p.click('#diaryChips [data-dtype="治疗"]')
    assert.deepEqual(await visibleDates(p), [D.e2, D.e5, D.e7].sort())

    // Cancel branch -> no download, toast
    const dls = []
    p.on('download', d => dls.push(d.suggestedFilename()))
    let cancelMsg = ''
    p.once('dialog', d => { cancelMsg = d.message(); d.dismiss() })
    await p.click('#exportPlainTxt')
    await p.waitForTimeout(450)
    assert(dls.length === 0, 'dismissing the confirm dialog downloads nothing')
    assert(cancelMsg.includes('未加密') && cancelMsg.includes('3 条'), 'confirm dialog warns about plaintext & count: ' + cancelMsg)
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消导出'), 'cancel toast shown')

    // Confirm branch -> download UTF-8 BOM txt
    let okMsg = ''
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      (async () => { p.once('dialog', d => { okMsg = d.message(); d.accept() }); await p.click('#exportPlainTxt') })()
    ])
    assert.equal(dl.suggestedFilename(), `白与光-治疗时间线-${today}.txt`, 'download filename has export date')
    assert(okMsg.includes('未加密'))
    const buf = fs.readFileSync(await dl.path())
    assert(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, 'txt starts with UTF-8 BOM')
    const txt = buf.toString('utf8')
    assert(txt.includes('白与光 · 私人治疗时间线'), 'title line present')
    assert(txt.includes(`导出日期：${today}`), 'export date present')
    assert(txt.includes('类型「治疗」') && txt.includes('全部时间'), 'filter summary present: ' + txt.slice(0, 200))
    assert(txt.includes('共 3 条记录') && txt.includes('本页费用合计 ¥130'), 'count and cost sum (80+50) correct')
    const i2 = txt.indexOf('NBUVB 光疗第 4 周'), i5 = txt.indexOf('308 准分子局部照光'), i7 = txt.indexOf('局部复色观察')
    assert(i2 > 0 && i5 > i2 && i7 > i5, 'records sorted ascending by date')
    assert(txt.includes(`下次复诊 ${ymdLocal(25)}`), 'next visit date included when present')
    assert(txt.includes('（附照片，存在本机日记内）'), 'photo record annotated without embedding image')
    assert(!txt.includes('初诊确诊') && !txt.includes('购买温和保湿霜') && !txt.includes('边缘出现色素点'), 'records outside filter are not exported')
    assert(!txt.includes('data:image') && !txt.includes('base64'), 'no image data embedded in plaintext export')
    assert(txt.includes('具体用药与光疗安排以医生处方和医嘱为准'), 'medical disclaimer footer present')
    await p.waitForTimeout(300)
    assert((await p.evaluate(() => document.body.innerText)).includes('治疗时间线已导出'), 'success toast shown')
    const bodyAfter = await readVaultBody(p)
    assert.equal(bodyAfter, bodyBefore, 'plaintext export does not rewrite encrypted vault')

    // ---------- 4. Lock -> unlock still decrypts cleanly, filters reset to default ----------
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await entryCount(p), 7, 'all 7 entries survive relock/unlock')
    assert.equal(await countText(p), '共 7 条记录')
    assert.equal(await visibleCount(p), 7)
    assert.equal(await p.inputValue('#diarySearchInput'), '')
    assert.equal(await p.getAttribute('#diaryChips [data-dtype="全部"]', 'aria-pressed'), 'true')

    // ---------- 5. No-review vault: sinceReview yields empty state with clear hint ----------
    const p2 = await browser.newPage({ acceptDownloads: true, viewport: { width: 1000, height: 800 } })
    p2.on('pageerror', e => errors.push('[p2] ' + e.message))
    p2.on('console', m => { if (m.type() === 'error') errors.push('[p2] ' + m.text()) })
    p2.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p2.setDefaultTimeout(10000)
    await p2.goto(base)
    await go(p2, 'diary')
    await p2.waitForSelector('#secret')
    const pw2 = 'v11-no-review-passphrase-2'
    await p2.fill('#secret', pw2)
    await p2.fill('#repeat', pw2)
    await p2.click('#unlock button')
    await p2.waitForSelector('#addEntry')
    await addEntry(p2, { type: '日常变化', area: '左脸', date: ymdLocal(-1), note: '普通日常记录' })
    await p2.selectOption('#diaryRangeSelect', 'sinceReview')
    assert.equal(await visibleCount(p2), 0, 'sinceReview with no review records matches nothing')
    assert.equal(await p2.isVisible('#diaryFilterEmpty'), true)
    assert.equal(await countText(p2), '筛选出 0 / 共 1 条记录')
    await p2.click('#emptyResetFilters')
    assert.equal(await visibleCount(p2), 1)
    await p2.close()

    // ---------- 6. Responsive 320 / 390: no horizontal overflow, touch targets >= 44px ----------
    await p.fill('#diarySearchInput', '光疗')
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `diary filter active no horizontal overflow at ${w}px`)
      for (const sel of ['#diarySearchInput', '#diaryRangeSelect', '#exportPlainTxt', '#clearDiaryFilters']) {
        const bb = await p.locator(sel).boundingBox()
        assert(bb && bb.height >= 44, `${sel} touch target >= 44px at ${w}px (got ${bb && bb.height})`)
      }
    }
    await p.fill('#diarySearchInput', '绝不可能存在的关键词zzz')
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `diary empty state no horizontal overflow at ${w}px`)
      assert.equal(await p.isVisible('#diaryFilterEmpty'), true)
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v11 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: filters, empty state, plaintext export, relock, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
