// Automated end-to-end verification for v8: compare grid & B-layer nudge, diary visit-prep card, summary dedupe on re-bridge.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 860 } })
    const errors = [], network = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(8000)

    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    await p.goto(base)
    const go = async k => {
      await p.evaluate(k => { location.hash = k }, k)
      await p.waitForFunction(k => document.title.startsWith(pages[k.split('/')[0]]), k)
    }

    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v8-compare-prep-passphrase-1'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const mkImg = c => p.evaluate(c => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200)
      return cv.toDataURL('image/png').split(',')[1]
    }, c).then(s => Buffer.from(s, 'base64'))
    const c1 = await mkImg('#d4672e'), c2 = await mkImg('#237c6b')

    const fut = await p.evaluate(() => {
      const d = new Date(Date.now() + 25 * 86400000)
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    })

    async function addEntry(type, area, date, note, cost, next, photo) {
      await p.click('#addEntry')
      await p.selectOption('[name=type]', type)
      await p.fill('[name=area]', area)
      await p.fill('[name=date]', date)
      if (note) await p.fill('[name=note]', note)
      if (cost !== '' && cost != null) await p.fill('[name=cost]', String(cost))
      if (next) await p.fill('[name=next]', next)
      if (photo) await p.setInputFiles('[name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photo })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(() => !document.querySelector('#entryForm'))
    }
    await addEntry('复诊', '左手手背', '2026-11-10', '医嘱：继续照光观察，三月后复查', '', '', null)
    await addEntry('日常变化', '左脸', '2026-11-05', '复诊前的旧记录不应计入', 999, '', null)
    await addEntry('日常变化', '左手手背', '2026-11-20', '边缘色素点增多', 200, '', c1)
    await addEntry('治疗', '右手手背', '2026-11-25', '<b>字面标签</b>与连续字母abcdefgh12345678abcdefgh12345678', 50, fut, c2)

    // 1. Compare grid & B-layer nudge
    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    assert(await p.locator('#cmpGridLines').isHidden())
    assert.equal(await p.getAttribute('#cmpGridToggle', 'aria-pressed'), 'false')
    assert(await p.isVisible('#cmpNudgeBar'))
    assert.equal((await p.innerText('#cmpOffsetLabel')).trim(), '0, 0')

    await p.click('#cmpGridToggle')
    assert(await p.isVisible('#cmpGridLines') && (await p.getAttribute('#cmpGridToggle', 'aria-pressed')) === 'true')
    await p.click('#cmpGridToggle')
    assert(await p.locator('#cmpGridLines').isHidden())

    // Nudge B by +12, +4
    await p.click('[data-nudge="4,0"]')
    await p.click('[data-nudge="4,0"]')
    await p.click('[data-nudge="4,0"]')
    await p.click('[data-nudge="0,4"]')
    assert.equal((await p.innerText('#cmpOffsetLabel')).trim(), '12, 4')
    const tr = await p.evaluate(() => ({
      top: getComputedStyle(document.querySelector('.cmp-top')).transform,
      base: getComputedStyle(document.querySelector('.cmp-base')).transform
    }))
    assert.match(tr.top, /matrix\(1, 0, 0, 1, 12, 4\)/, 'B image must translate by 12px,4px: ' + tr.top)
    assert(/matrix\(1, 0, 0, 1, 0, 0\)|none/.test(tr.base), 'A base image must NOT move when nudging B: ' + tr.base)

    // Clamp at -80 / +80
    for (let i = 0; i < 30; i++) await p.click('[data-nudge="-4,0"]')
    assert((await p.innerText('#cmpOffsetLabel')).trim().startsWith('-80,'), 'nudge must clamp at -80px')
    for (let i = 0; i < 30; i++) await p.click('[data-nudge="0,4"]')
    assert((await p.innerText('#cmpOffsetLabel')).trim().endsWith(', 80'), 'nudge must clamp at +80px')

    // Reset + zoom combination
    await p.click('#cmpNudgeReset')
    assert.equal((await p.innerText('#cmpOffsetLabel')).trim(), '0, 0')
    await p.click('[data-nudge="4,0"]')
    await p.click('[data-nudge="4,0"]')
    await p.click('[data-cmp-zoom="1"]')
    const tr2 = await p.evaluate(() => getComputedStyle(document.querySelector('.cmp-top')).transform)
    const m = tr2.match(/matrix\(([^)]+)\)/)
    assert(m, 'expected matrix transform: ' + tr2)
    const parts = m[1].split(',').map(s => parseFloat(s))
    assert(Math.abs(parts[0] - 1.25) < 0.001 && parts[4] === 8, 'translate(8px) scale(1.25) must combine on B layer: ' + tr2)

    // Fade shows nudge, side hides nudge and removes offset from layout
    await p.click('#cmpModeFade')
    assert(await p.isVisible('#cmpNudgeBar'))
    await p.click('#cmpModeSide')
    assert(await p.locator('#cmpNudgeBar').isHidden())
    const sideTr = await p.evaluate(() => getComputedStyle(document.querySelector('.cmp-top')).transform)
    assert(/matrix\(1.25, 0, 0, 1.25, 0, 0\)|matrix\(1, 0, 0, 1, 0, 0\)|none|scale/.test(sideTr), 'side mode must not carry translate offset: ' + sideTr)
    assert(!sideTr.includes(', 8,'), 'side mode translate x must be 0: ' + sideTr)
    await p.click('#cmpModeOverlay')
    assert(await p.isVisible('#cmpNudgeBar'))
    assert.equal(await p.locator('#photoCompare img').count(), 2)

    // Close & reopen resets offsets and grid
    await p.click('#closeCompare')
    await p.waitForFunction(() => !document.querySelector('#photoCompare').open)
    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    assert.equal((await p.innerText('#cmpOffsetLabel')).trim(), '0, 0')
    assert(await p.locator('#cmpGridLines').isHidden())
    await p.click('#closeCompare')
    console.log('1. Compare grid & B-layer nudge OK')

    // 2. Visit prep card summary accuracy & date boundary
    await p.click('#openPrepCard')
    await p.waitForSelector('#visitPrepCard')
    const prepText = await p.innerText('#prepPreview')
    assert(prepText.includes('【复诊备战摘要】'))
    assert(prepText.includes(`下次复诊：${fut}`))
    assert(prepText.includes('2026-11-10') && prepText.includes('继续照光观察'), 'must include last review advice')
    assert(prepText.includes('新增 2 条记录'), 'only entries after last review date count: ' + prepText)
    assert(prepText.includes('新花费 ¥250'), 'only post-review costs sum up: ' + prepText)
    assert(!prepText.includes('999') && !prepText.includes('复诊前的旧记录不应计入'), 'pre-review entry must be excluded from summary')
    assert(prepText.includes('左手手背') && prepText.includes('右手手背'))
    assert(prepText.includes('<b>字面标签</b>'), 'literal HTML-looking note stays literal')
    assert.equal(await p.locator('#prepPreview b, #prepPreview script').count(), 0, 'prep preview must render via textContent (no HTML injection)')

    await p.evaluate(() => { window.__copied = ''; ui.copyText = async t => { window.__copied = t; return true } })
    await p.click('#copyPrepBtn')
    await p.waitForFunction(() => window.__copied.includes('复诊备战摘要'))
    assert.equal(await p.evaluate(() => window.__copied), prepText)
    console.log('2. Visit prep summary accuracy OK')

    // 3. Bridge prep to visit -> next date prefilled, diary locks, repeated bridge replaces old summary instead of stacking
    p.once('dialog', d => d.accept())
    await p.click('#usePrepForVisitBtn')
    await p.waitForSelector('#note')
    await p.waitForFunction(() => location.hash === '#visit' && document.querySelector('#note').value.includes('复诊备战摘要'))
    assert.equal(await p.inputValue('#visitNextDate'), fut, 'prep bridge must carry next visit date')
    const firstNote = await p.inputValue('#note')
    assert((firstNote.match(/【复诊备战摘要】/g) || []).length === 1)

    // Bridge again from diary with additional changes -> must NOT stack a second summary on top of the previous one
    await go('diary')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#openPrepCard')
    await p.click('#openPrepCard')
    await p.waitForSelector('#usePrepForVisitBtn')
    p.once('dialog', d => d.accept())
    await p.click('#usePrepForVisitBtn')
    await p.waitForSelector('#note')
    await p.waitForFunction(() => location.hash === '#visit')
    const secondNote = await p.inputValue('#note')
    assert.equal((secondNote.match(/【复诊备战摘要】/g) || []).length, 1, 're-bridging must replace previous summary, not stack: ' + secondNote.slice(0, 120))

    // Cross-format bridge dedupe + user note preservation via global helper
    const crossCheck = await p.evaluate(() => {
      const n0 = document.querySelector('#note')
      // Simulate user note + diary summary bridge twice via internal state on #note input events
      n0.value = '用户手写备注'; n0.dispatchEvent(new Event('input', { bubbles: true }))
      bringDiaryToVisit('【日记复诊摘要（最近 2 条）】\n旧A', '2027-03-03')
      bringDiaryToVisit('【日记复诊摘要（最近 2 条）】\n旧B', '2027-03-04')
      bringDiaryToVisit('【复诊备战摘要】\n新备战', '2027-03-05')
      const val = document.querySelector('#note').value
      return { val, countA: (val.match(/旧A/g) || []).length, countB: (val.match(/旧B/g) || []).length, countNew: (val.match(/新备战/g) || []).length, keepUser: val.includes('用户手写备注') }
    })
    assert(crossCheck.keepUser, 'user-typed note before summary must be preserved')
    assert.equal(crossCheck.countA, 0, 'previous diary summary A must be replaced')
    assert.equal(crossCheck.countB, 0, 'previous diary summary B must be replaced')
    assert.equal(crossCheck.countNew, 1, 'new prep summary appears exactly once')
    console.log('3. Prep bridge & dedupe replacement OK')

    // 4. Narrow viewports (320 / 390) with grid+nudge dialog and prep card (long unbroken strings)
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      await go('diary')
      await p.waitForSelector('#secret')
      await p.fill('#secret', pw)
      await p.click('#unlock button')
      await p.waitForSelector('#openPrepCard')
      await p.click('#openPrepCard')
      await p.waitForSelector('#visitPrepCard')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `prep card overflows at ${w}px`)
      await p.click('#comparePhotos')
      await p.waitForSelector('#photoCompare[open]')
      await p.click('#cmpGridToggle')
      await p.click('[data-nudge="4,0"]')
      assert(await p.evaluate(() => {
        const d = document.querySelector('#photoCompare')
        return d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth
      }), `compare dialog with nudge/grid overflows at ${w}px`)
      assert.equal(await p.locator('#photoCompare img').count(), 2)
      await p.click('#closeCompare')
      await p.click('#lock')
      await p.waitForSelector('#secret')
    }
    console.log('4. Narrow viewport checks OK')

    assert.deepEqual(network, [], 'no external HTTP requests allowed')
    assert.deepEqual(errors, [], 'no console/page errors allowed')
    console.log('ALL V8 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
