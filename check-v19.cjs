// Automated end-to-end verification for v19: overdue next-visit hint in the diary + prep card + timeline marker.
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
    await p.goto(base)
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v19-overdue-passphrase-2026'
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
    const past10 = await ymdShift(-10), past20 = await ymdShift(-20), past30 = await ymdShift(-30), past40 = await ymdShift(-40)
    const today = await ymdShift(0), fut5 = await ymdShift(5)

    const addEntry = async ({ type = '日常变化', area, date, note = '', next = '' }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (next) await p.fill('#entryForm [name=next]', next)
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    const entryText = async note => p.evaluate(note => {
      const el = [...document.querySelectorAll('#timeline .entry')].find(e => e.textContent.includes(note))
      return el ? el.textContent : ''
    }, note)

    // ---------- 1. Single past next-visit date -> overdue hint, timeline marker ----------
    await addEntry({ type: '治疗', area: '左手手背', date: past30, note: '照光第 2 周', next: past10 })
    assert.equal(await p.isVisible('#overdueBanner'), true, 'overdue banner shown when only past next dates exist')
    const ob = await p.textContent('#overdueBanner')
    assert(ob.includes(`上次填写的复诊日期：${past10}`) && ob.includes('已过去 10 天'), 'overdue banner shows last written date & elapsed days: ' + ob)
    assert(ob.includes('记一笔新的「复诊」并填写下次复诊日期'))
    assert.equal(await p.locator('#exportNextIcs').count(), 0, 'no ics button on overdue banner')
    assert.equal(await p.locator('.followup-banner:not(.overdue)').count(), 0, 'no upcoming banner while overdue')
    assert((await entryText('照光第 2 周')).includes(`复诊日期 ${past10}（已过）`), 'timeline marks past next date as 已过')

    // prep summary acknowledges the overdue date
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    let prep = await p.innerText('#prepPreview')
    assert(prep.includes(`下次复诊：待确认（上次填写的 ${past10} 已过去 10 天，如已复诊请更新）`), 'prep summary notes overdue date: ' + prep)
    await p.click('#closePrepCard')

    // ---------- 2. Multiple past next dates -> the most recent past one is used ----------
    await addEntry({ area: '面部', date: past40, note: '旧记录', next: past20 })
    assert((await p.textContent('#overdueBanner')).includes(`上次填写的复诊日期：${past10}`), 'most recent past next date wins')
    assert((await entryText('旧记录')).includes(`复诊日期 ${past20}（已过）`), 'second past next date also marked 已过')
    assert.equal(await p.isVisible('#overdueBanner'), true)

    // ---------- 3. Future next date -> upcoming banner replaces overdue hint ----------
    await addEntry({ type: '复诊', area: '面部', date: today, note: '新复诊安排', next: fut5 })
    assert.equal(await p.locator('#overdueBanner').count(), 0, 'overdue hint hidden once a future next date exists')
    const up = await p.locator('.followup-banner:not(.overdue)').count()
    assert.equal(up, 1, 'upcoming banner shown')
    const upText = await p.textContent('.followup-banner:not(.overdue)')
    assert(upText.includes(`下次复诊：${fut5}`) && upText.includes('还有 5 天'), 'upcoming banner text: ' + upText)
    assert.equal(await p.isVisible('#exportNextIcs'), true)
    const futEntry = await entryText('新复诊安排')
    assert(futEntry.includes(`复诊日期 ${fut5}`) && !futEntry.includes('（已过）'), 'future next date not marked 已过')
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    prep = await p.innerText('#prepPreview')
    assert(prep.includes(`下次复诊：${fut5}`) && !prep.includes('待确认'), 'prep summary uses future date when present')
    await p.click('#closePrepCard')

    // ---------- 4. Deleting the future entry brings the overdue hint back ----------
    p.once('dialog', d => d.accept())
    await p.click('#timeline .entry [data-remove="0"]')
    await p.waitForFunction(() => document.querySelectorAll('#timeline .entry').length === 2)
    assert.equal(await p.isVisible('#overdueBanner'), true, 'overdue hint returns after removing the future next date')
    assert((await p.textContent('#overdueBanner')).includes(`上次填写的复诊日期：${past10}`))

    // ---------- 5. Prep bridge does not prefill a past date into the visit checklist ----------
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    p.once('dialog', d => d.accept())
    await p.click('#usePrepForVisitBtn')
    await p.waitForSelector('#note')
    await p.waitForFunction(() => location.hash === '#visit')
    assert((await p.inputValue('#note')).includes('复诊备战摘要'))
    assert.equal(await p.inputValue('#visitNextDate'), '', 'past next date is not prefilled as the next visit date')
    await go('diary')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.locator('#timeline .entry').count(), 2)

    // ---------- 6. Responsive 390 / 320 with overdue banner ----------
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `overdue banner no horizontal overflow at ${w}px`)
      const bb = await p.locator('#overdueBanner').boundingBox()
      assert(bb && bb.x >= 0 && bb.x + bb.width <= w + 1, `overdue banner within viewport at ${w}px`)
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v19 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: overdue next-visit hint, timeline marker, prep text, bridge safety, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
