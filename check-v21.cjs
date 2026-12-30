// Automated end-to-end verification for v21: overdue banner quick action (记一笔复诊) and
// past next-visit dates labelled 已过 consistently in area summary cards / copy / print.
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

    await p.goto(base + '#diary')
    await p.waitForSelector('#secret')
    const pw = 'v21-overdue-action-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const ymdShift = off => p.evaluate(off => {
      const [y, m, d] = ui.todayStr().split('-').map(Number)
      const dt = new Date(y, m - 1, d + off)
      const pad = n => String(n).padStart(2, '0')
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
    }, off)
    const today = await ymdShift(0), past10 = await ymdShift(-10), past20 = await ymdShift(-20), past30 = await ymdShift(-30), past40 = await ymdShift(-40), fut5 = await ymdShift(5)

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
    await addEntry({ type: '治疗', area: '左手手背', date: past30, note: 'A-照光', cost: 40, next: past10 })
    await addEntry({ type: '复诊', area: '面部', date: past40, note: 'B-复诊', next: past20 })

    // ---------- 1. Overdue banner quick action presets the type to 复诊 ----------
    assert.equal(await p.isVisible('#overdueBanner'), true)
    assert.equal(await p.isVisible('#logOverdueReview'), true, 'quick action button visible on overdue banner')
    assert.equal((await p.textContent('#logOverdueReview')).trim(), '记一笔复诊')
    const qb = await p.locator('#logOverdueReview').boundingBox()
    assert(qb && qb.height >= 44, 'quick action >= 44px tall')
    await p.click('#logOverdueReview')
    await p.waitForSelector('#entryForm')
    assert.equal(await p.inputValue('#entryForm [name=type]'), '复诊', 'quick action presets type 复诊')
    assert.equal(await p.inputValue('#entryForm [name=date]'), today, 'date defaults to today')
    await p.click('#dismiss')
    assert.equal(await p.locator('#entryForm').count(), 0)
    assert.equal(await p.locator('#timeline .entry').count(), 2, 'dismissing quick action adds no entry')
    // normal add button still defaults to 日常变化
    await p.click('#addEntry')
    await p.waitForSelector('#entryForm')
    assert.equal(await p.inputValue('#entryForm [name=type]'), '日常变化', 'regular add still defaults to 日常变化')
    await p.click('#dismiss')

    // ---------- 2. Responsive overdue banner with action button ----------
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `overdue banner no horizontal overflow at ${w}px`)
      const b = await p.locator('#logOverdueReview').boundingBox()
      assert(b && b.height >= 44 && b.x >= 0 && b.x + b.width <= w + 1, `quick action within viewport & >=44px at ${w}px: ${JSON.stringify(b)}`)
    }
    await p.setViewportSize({ width: 1366, height: 900 })
    await p.waitForTimeout(150)

    // ---------- 3. Area summary labels past next dates as 已过 ----------
    await p.click('#diaryViewChips [data-dview="area"]')
    assert.equal(await p.isVisible('#areaSummary'), true)
    let meta0 = await p.locator('#areaSummary .area-group').nth(0).innerText()
    let meta1 = await p.locator('#areaSummary .area-group').nth(1).innerText()
    assert(meta0.includes('左手手背') && meta0.includes(`复诊日期 ${past10}（已过）`) && !meta0.includes(`下次复诊 ${past10}`), 'group A past next labelled 已过: ' + meta0)
    assert(meta1.includes('面部') && meta1.includes(`复诊日期 ${past20}（已过）`) && !meta1.includes('下次复诊'), 'group B past next labelled 已过: ' + meta1)

    await p.evaluate(() => { window.__copied = ''; ui.copyText = async t => { window.__copied = t; return true } })
    await p.click('#areaSummary [data-area-copy="0"]')
    await p.waitForFunction(() => window.__copied.length > 0)
    const copied = await p.evaluate(() => window.__copied)
    assert(copied.includes(`复诊日期 ${past10}（已过）`) && !copied.includes(`下次复诊 ${past10}`), 'copied area summary labels past date: ' + copied)

    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.onbeforeprint() } })
    await p.click('#printAreaBtn')
    const paper1 = await p.textContent('pre#paper')
    assert(paper1.includes(`复诊日期 ${past10}（已过）`) && paper1.includes(`复诊日期 ${past20}（已过）`) && !paper1.includes('下次复诊'), 'area print labels past dates 已过')
    await p.click('#diaryViewChips [data-dview="timeline"]')

    // ---------- 4. Future next date for one area -> 下次复诊; other area stays 已过 ----------
    await addEntry({ type: '复诊', area: '左手手背', date: today, note: '新复诊安排', next: fut5 })
    assert.equal(await p.locator('#overdueBanner').count(), 0, 'overdue banner gone after adding a future next date')
    assert.equal(await p.locator('.followup-banner:not(.overdue)').count(), 1)
    await p.click('#diaryViewChips [data-dview="area"]')
    meta0 = await p.locator('#areaSummary .area-group').nth(0).innerText()
    meta1 = await p.locator('#areaSummary .area-group').nth(1).innerText()
    assert(meta0.includes(`下次复诊 ${fut5}`) && !meta0.includes('（已过）'), 'future next shows 下次复诊 for its area: ' + meta0)
    assert(meta1.includes(`复诊日期 ${past20}（已过）`), 'other area keeps 已过 label')
    await p.click('#printAreaBtn')
    const paper2 = await p.textContent('pre#paper')
    assert(paper2.includes(`下次复诊 ${fut5}`) && !paper2.includes('下次复诊 ' + past10), 'area print uses future next when present')
    assert(paper2.includes(`复诊日期 ${past20}（已过）`), 'area print keeps past label for the other area')
    await p.click('#areaSummary [data-area-copy="0"]')
    await p.waitForFunction(fut => window.__copied.includes('下次复诊 ' + fut), fut5)

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v21 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: overdue quick action preset, past-date labels in area summary/copy/print, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
