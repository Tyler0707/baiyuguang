// Automated end-to-end verification for v6: doctor answer shorthand, unlock-free follow-up ICS, diary area summary & direct area compare.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 860 } })
    const errors = [], network = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(6000)

    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    await p.goto(base)
    const go = async k => {
      await p.evaluate(k => { location.hash = k }, k)
      await p.waitForFunction(k => document.title.startsWith(pages[k.split('/')[0]]), k)
    }
    const localPlus = days => {
      const d = new Date(Date.now() + days * 86400000)
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    }

    // 1. Doctor answer shorthand: inline inputs, focus preserved, custom move/delete index remap, export order, XSS safety, persistence
    await go('visit')
    await p.waitForSelector('#briefSince')
    await p.click('#pickStarter')
    assert.equal(await p.locator('#priorityBox .pq-ans-input').count(), 5)
    assert.equal(await p.locator('#priorityBox .pq-item').count(), 5, '.pq-item count must stay equal to question count')

    const firstAns = p.locator('[data-answer-for="0"]')
    await firstAns.click()
    await p.keyboard.type('先照308，<b>别暴晒</b>')
    assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-answer-for')), '0', 'typing answer must not lose focus')
    assert.equal(await p.locator('#priorityBox .pq-ans-line b').count(), 0, 'answer text must render as plain value, never HTML')

    // Custom questions answers follow the question when moving or deleting siblings
    const addCustom = async q => { await p.fill('#customQInput', q); await p.click('#addCustomQ') }
    await addCustom('自定义甲问题')
    await addCustom('自定义乙问题')
    await p.fill('[data-answer-for="c0"]', '甲的答复AAA')
    await p.fill('[data-answer-for="c1"]', '乙的答复BBB')
    await p.locator('#priorityBox .pq-custom [data-cmove][data-step="1"]').first().click()
    const customTexts = await p.locator('#priorityBox .pq-custom .pq-text').allInnerTexts()
    assert(customTexts[0].includes('自定义乙问题') && customTexts[1].includes('自定义甲问题'))
    assert.equal(await p.locator('[data-answer-for="c0"]').inputValue(), '乙的答复BBB', 'moving custom question must carry its answer along')
    assert.equal(await p.locator('[data-answer-for="c1"]').inputValue(), '甲的答复AAA')
    // Delete first custom (乙) -> 甲 moves back to c0 with its own answer
    await p.locator('#priorityBox [data-del-custom="0"]').click()
    assert.equal(await p.locator('.pq-custom').count(), 1)
    assert((await p.locator('.pq-custom .pq-text').innerText()).includes('自定义甲问题'))
    assert.equal(await p.locator('[data-answer-for="c0"]').inputValue(), '甲的答复AAA', 'deleting sibling custom must re-index remaining answer')

    // Export places answer right below its question and keeps brief first
    await p.fill('#briefArea', '左手手背')
    const dl1P = p.waitForEvent('download')
    await p.click('#save')
    const txt1 = fs.readFileSync(await (await dl1P).path(), 'utf8')
    assert(txt1.includes('【病情速览】') && txt1.indexOf('【病情速览】') < txt1.indexOf('☐ 1.'))
    assert(txt1.includes('医生答复：先照308，<b>别暴晒</b>'), 'export must include answer text literally')
    assert(txt1.includes('自定义甲问题\n   医生答复：甲的答复AAA'), 'custom answer must appear directly under its question')
    assert(!txt1.includes('乙的答复BBB'), 'deleted custom answer must not leak into export')

    // Unselecting a built-in question drops its answer
    await p.locator('#priorityBox [data-unsel="0"]').click()
    assert.equal(await p.locator('[data-answer-for="0"]').count(), 0)
    const dl2P = p.waitForEvent('download')
    await p.click('#save')
    assert(!(fs.readFileSync(await (await dl2P).path(), 'utf8')).includes('先照308'), 'unselected question answer must not be exported')
    // Re-add for persistence check
    await p.locator('input[data-id="0"]').first().check()
    await p.fill('[data-answer-for="0"]', '复诊确认后再开始')
    await p.reload()
    await p.waitForSelector('#priorityBox .pq-ans-input')
    assert.equal(await p.locator('[data-answer-for="0"]').inputValue(), '复诊确认后再开始', 'answers must persist in sessionStorage across reload')
    assert.equal(await p.locator('[data-answer-for="c0"]').inputValue(), '甲的答复AAA')
    console.log('1. Doctor answer shorthand OK')

    // 2. Unlock-free next-visit ICS card + prefill into paper list + validation
    assert(await p.isVisible('#visitNextCard'))
    assert.equal(await p.locator('#visitNextIcs').isVisible(), true)
    // Invalid calendar dates rejected by validator (Feb 31 rejected, leap Feb 29 accepted)
    const ymdCheck = await p.evaluate(() => [ui.isValidYmd('2026-02-31'), ui.isValidYmd('2028-02-29'), ui.isValidYmd('2027-4-1')])
    assert.deepEqual(ymdCheck, [false, true, false])
    // Empty date -> status error, no download
    let downloadedEmpty = false
    const onceDl = () => { downloadedEmpty = true }
    p.once('download', onceDl)
    await p.click('#visitNextIcs')
    await p.waitForTimeout(200)
    assert.equal(downloadedEmpty, false, 'empty date must not trigger ICS download')
    assert((await p.innerText('#status')).includes('请先选择有效的下次复诊日期'))

    await p.fill('#visitNextDate', '2027-04-12')
    await p.fill('#visitNextLabel', '左手照光,复诊;复查')
    const icsP = p.waitForEvent('download')
    await p.click('#visitNextIcs')
    const icsDl = await icsP
    const icsBuf = fs.readFileSync(await icsDl.path(), 'utf8')
    assert(icsDl.suggestedFilename().includes('2027-04-12'))
    assert(icsBuf.includes('DTSTART;VALUE=DATE:20270412') && icsBuf.includes('DTEND;VALUE=DATE:20270413'), 'ICS must span exact exclusive next day')
    assert(icsBuf.includes('TRIGGER:-P1D'))
    const unfolded = icsBuf.replace(/\r\n /g, '')
    assert(unfolded.includes('左手照光\\,复诊\\;复查'), 'comma and semicolon must be escaped in SUMMARY')
    for (const line of icsBuf.split('\r\n')) assert(Buffer.byteLength(line, 'utf8') <= 75, 'each physical ICS line must be <= 75 bytes')

    // Paper list carries selected next-visit date
    const dl3P = p.waitForEvent('download')
    await p.click('#save')
    assert(fs.readFileSync(await (await dl3P).path(), 'utf8').includes('下次复诊日期：2027-04-12'))
    await p.reload()
    await p.waitForSelector('#visitNextDate')
    assert.equal(await p.inputValue('#visitNextDate'), '2027-04-12')
    assert.equal(await p.inputValue('#visitNextLabel'), '左手照光,复诊;复查')
    console.log('2. Unlock-free follow-up ICS OK')

    // 3. Diary area summary view, direct per-area compare, copy summary, and bridge auto-filling next visit date
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v6-area-summary-passphrase-1'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const mkImg = color => p.evaluate(c => {
      const cv = document.createElement('canvas'); cv.width = 200; cv.height = 150
      const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 200, 150)
      return cv.toDataURL('image/png').split(',')[1]
    }, color).then(s => Buffer.from(s, 'base64'))
    const c1 = await mkImg('#d4672e'), c2 = await mkImg('#2b5f8a'), c3 = await mkImg('#237c6b')

    const fut = localPlus(30), futNextDay = localPlus(31), futCompact = fut.replace(/-/g, ''), futNextCompact = futNextDay.replace(/-/g, '')
    async function addEntry(area, date, note, cost, next, photo) {
      await p.click('#addEntry')
      await p.fill('[name=area]', area)
      await p.fill('[name=date]', date)
      if (note) await p.fill('[name=note]', note)
      if (cost) await p.fill('[name=cost]', String(cost))
      if (next) await p.fill('[name=next]', next)
      if (photo) await p.setInputFiles('[name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photo })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(() => !document.querySelector('#entryForm'))
    }
    await addEntry('左手手背', '2026-12-01', '首次发现色素岛', 120, fut, c1)
    await addEntry('右额角', '2026-12-05', '额角仅一张照片', 80, '', c2)
    await addEntry('左手手背', '2026-12-10', '色素点增多 <i>斜体</i>', 150, fut, c3)

    // Default stays timeline so existing flows/selectors are untouched
    assert(await p.isVisible('#timeline') && await p.isHidden('#areaSummary') && await p.isVisible('#diaryChips'))
    assert.equal(await p.getAttribute('[data-dview="timeline"]', 'aria-pressed'), 'true')

    // Area summary from timeline banner ICS still works (shared builder regression)
    const bannerIcsP = p.waitForEvent('download')
    await p.click('#exportNextIcs')
    const bannerIcs = fs.readFileSync(await (await bannerIcsP).path(), 'utf8')
    assert(bannerIcs.includes(`DTSTART;VALUE=DATE:${futCompact}`) && bannerIcs.includes(`DTEND;VALUE=DATE:${futNextCompact}`))

    await p.click('[data-dview="area"]')
    assert(await p.isHidden('#timeline') && await p.isVisible('#areaSummary') && await p.isHidden('#diaryChips'))
    assert.equal(await p.getAttribute('[data-dview="area"]', 'aria-pressed'), 'true')
    assert.equal(await p.locator('#areaSummary .area-group').count(), 2)
    const g0 = await p.locator('#areaSummary .area-group').first().innerText()
    assert(g0.includes('左手手背') && g0.includes('2 次记录') && g0.includes('累计支出 ¥270') && g0.includes(`下次复诊 ${fut}`))
    assert(g0.includes('色素点增多 <i>斜体</i>'), 'latest note must render literally')
    assert.equal(await p.locator('#areaSummary i').count(), 0, 'area summary must not inject HTML')

    // Area with only 1 photo cannot open compare; area with 2 opens compare pre-filtered to that area
    const areaBtns = await p.locator('#areaSummary [data-area-cmp]').all()
    let leftBtn = null, rightBtnDisabled = false
    for (const b of areaBtns) {
      const card = await b.evaluate(el => el.closest('.area-group').querySelector('h3').textContent)
      if (card === '左手手背') leftBtn = b
      if (card === '右额角') rightBtnDisabled = await b.isDisabled()
    }
    assert(rightBtnDisabled, 'area with <2 photos must have disabled compare button')
    assert(leftBtn)
    await leftBtn.click()
    await p.waitForSelector('#photoCompare[open]')
    assert.equal(await p.inputValue('#cmpAreaFilter'), '左手手背')
    assert.equal(await p.locator('#cmpLeft option').count(), 2)
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    assert((await p.innerText('#cmpCapL')).includes('左手手背'))
    await p.click('#closeCompare')
    await p.waitForFunction(() => !document.querySelector('#photoCompare').open)

    // Copy area summary (stub clipboard helper to verify exact text regardless of file:// permissions)
    await p.evaluate(() => { window.__copied = ''; ui.copyText = async t => { window.__copied = t; return true } })
    for (const b of await p.locator('#areaSummary [data-area-copy]').all()) {
      const areaName = await b.evaluate(el => el.closest('.area-group').querySelector('h3').textContent)
      if (areaName === '左手手背') { await b.click(); break }
    }
    await p.waitForFunction(() => window.__copied.includes('左手手背'))
    const copied = await p.evaluate(() => window.__copied)
    assert(copied.includes('【左手手背 · 随访小结】') && copied.includes('色素点增多') && copied.includes('首次发现色素岛'))
    assert(!copied.includes('额角仅一张照片'), 'area summary copy must only contain the chosen area')

    // Bring diary summary to visit -> auto-fills next-visit date, locks diary, persists across reload
    await p.evaluate(() => { document.querySelector('.vault-settings').open = true })
    p.once('dialog', d => d.accept())
    await p.click('#sendToVisit')
    await p.waitForSelector('#visitNextDate')
    await p.waitForFunction(() => document.querySelector('#visitNextDate').value !== '' || location.hash === '#visit')
    assert.equal(await p.inputValue('#visitNextDate'), fut, 'bridging diary summary must prefill next follow-up date')
    assert((await p.inputValue('#note')).includes('【日记复诊摘要'), 'bridged summary must be in note')
    await p.reload()
    await p.waitForSelector('#visitNextDate')
    assert.equal(await p.inputValue('#visitNextDate'), fut, 'prefilled next date must persist across reload')
    assert(await p.isVisible('#visitNextIcs'))

    // Reset clears answers, brief and next-visit fields
    p.once('dialog', d => d.accept())
    await p.click('#reset')
    await p.waitForSelector('#briefSince')
    assert.equal(await p.inputValue('#visitNextDate'), '')
    assert.equal(await p.locator('#priorityBox .pq-ans-input').count(), 0)
    console.log('3. Diary area summary + bridge auto-date OK')

    // 4. Narrow viewports (320px & 390px) with answers, next-visit card, and area summary open
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      await go('visit')
      await p.click('#pickStarter')
      await p.fill('[data-answer-for="0"]', '医生回复：每周两次照光，三个月后复诊看色素恢复情况')
      await p.fill('#visitNextDate', '2027-05-06')
      assert((await p.locator('[data-answer-for="0"]').boundingBox()).width >= 200, 'mobile answer input should span a wide row for fast typing')
      await p.evaluate(() => document.querySelector('#visitNextCard').scrollIntoView())
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `visit answers/next-card overflow at ${w}px`)

      await go('diary')
      await p.waitForSelector('#secret')
      await p.fill('#secret', pw)
      await p.click('#unlock button')
      await p.waitForSelector('#diaryViewChips')
      await p.click('[data-dview="area"]')
      await p.waitForSelector('#areaSummary .area-group')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `area summary overflow at ${w}px`)
      await p.click('#lock')
      await p.waitForSelector('#secret')
    }
    console.log('4. Narrow viewport checks OK')

    assert.deepEqual(network, [], 'no external HTTP requests allowed')
    assert.deepEqual(errors, [], 'no console/page errors allowed')
    console.log('ALL V6 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
