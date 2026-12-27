// Automated end-to-end verification for v3 interactive upgrades & design polish.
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
    p.setDefaultTimeout(5000)

    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    await p.goto(base)

    // 1. Companion carousel on Home
    await p.click('.carousel [data-dir="next"]')
    assert.equal(await p.locator('.carousel-dot').nth(1).getAttribute('aria-current'), 'true')

    // 2. cmdk quick actions + keyboard navigation + single-Esc close
    await p.keyboard.press('Control+k')
    await p.waitForSelector('#search[open]')
    assert.match(await p.innerText('#results'), /快捷操作/)
    await p.fill('#search input', '光疗')
    await p.keyboard.press('Escape')
    await p.waitForFunction(() => !document.querySelector('#search').open)

    await p.keyboard.press('Control+k')
    await p.fill('#search input', '308')
    await p.keyboard.press('Enter')
    await p.waitForFunction(() => !document.querySelector('#search').open)
    await p.waitForSelector('#swapCompare')

    // 3. Treatment presets + swap + category badges
    await p.click('[data-preset="1"]')
    assert.equal(await p.inputValue('select[data-side="0"]'), '1')
    assert.equal(await p.inputValue('select[data-side="1"]'), '2')
    await p.click('#swapCompare')
    assert.equal(await p.inputValue('select[data-side="0"]'), '2')
    assert.equal(await p.inputValue('select[data-side="1"]'), '1')

    // 4. Trials phase pipeline + KPI + sort + reset
    await p.evaluate(() => location.hash = 'trials')
    await p.waitForSelector('#phasePipeline')
    await p.click('[data-pipe="3"]')
    assert.equal(await p.inputValue('#phase'), '3')
    assert.equal(await p.locator('[data-pipe="3"]').getAttribute('aria-pressed'), 'true')
    await p.selectOption('#sortTrials', 'date')
    await p.click('#clearFilters')
    assert.equal(await p.inputValue('#phase'), '')
    assert.equal(await p.inputValue('#sortTrials'), '')

    // 5. Map geo-zone chips + copy hospital
    await p.evaluate(() => location.hash = 'map')
    await p.waitForSelector('#geoChips')
    await p.click('[data-zone="华东"]')
    assert.equal(await p.locator('#cityList button').count(), 7)
    await p.click('[data-zone="全部"]')
    assert.equal(await p.locator('#cityList button').count(), 31)

    // 6. Visit custom question + starter pick + sessionStorage persistence + reset
    await p.evaluate(() => location.hash = 'visit')
    await p.waitForSelector('#customQInput')
    await p.click('#pickStarter')
    await p.fill('#customQInput', '备孕期间能否做局部光疗？')
    await p.click('#addCustomQ')
    assert.match(await p.innerText('#count'), /已选 6/)
    await p.reload()
    await p.waitForSelector('#count')
    assert.match(await p.innerText('#count'), /已选 6/)
    const dlTxt = p.waitForEvent('download')
    await p.click('#save')
    const txtContent = fs.readFileSync(await (await dlTxt).path(), 'utf8')
    assert(txtContent.includes('备孕期间能否做局部光疗？'))
    p.once('dialog', d => d.accept())
    await p.click('#reset')
    assert.match(await p.innerText('#count'), /已选 0/)

    // 7. Support quote copy + expand/collapse all
    await p.evaluate(() => location.hash = 'support')
    await p.waitForSelector('[data-toggle-all]')
    assert(await p.locator('[data-copy-quote]').count() > 0)
    await p.click('[data-toggle-all]')
    assert(await p.locator('#main details[open]').count() >= 4)

    // 8. Diary password meter + photo lightbox + Before/After comparison + ICS export
    await p.evaluate(() => location.hash = 'diary')
    await p.waitForSelector('#secret')
    const pw = 'v3-test-passphrase-2026'
    await p.fill('#secret', pw)
    assert.match(await p.innerText('#pwMeter'), /长度已达标/)
    await p.click('[data-pw-toggle="secret"]')
    assert.equal(await p.locator('#secret').getAttribute('type'), 'text')
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const imgBuf = await p.locator('header .brand').screenshot()

    for (const [area, nextDate] of [['手背记录 A', '2027-03-15'], ['手背记录 B', '']]) {
      await p.click('#addEntry')
      await p.fill('[name=area]', area)
      if (nextDate) await p.fill('[name=next]', nextDate)
      await p.setInputFiles('[name=photo]', { name: 'sample.png', mimeType: 'image/png', buffer: imgBuf })
      await p.click('#entryForm button')
      await p.waitForSelector('.entry img')
    }
    // Check follow-up banner & ICS export
    await p.waitForSelector('#exportNextIcs')
    const dlIcs = p.waitForEvent('download')
    await p.click('#exportNextIcs')
    const icsText = fs.readFileSync(await (await dlIcs).path(), 'utf8')
    assert(icsText.includes('BEGIN:VCALENDAR') && icsText.includes('DTSTART;VALUE=DATE:20270315'))

    // Check photo lightbox
    await p.locator('[data-zoom]').first().click()
    await p.waitForSelector('#photoLightbox[open]')
    await p.click('#closeLightbox')

    // Check Before/After photo comparison
    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    await p.click('#closeCompare')

    // Lock clears modals & data
    await p.click('#lock')
    await p.waitForSelector('#secret')

    // 9. Standalone resources.html check
    await p.goto(url.pathToFileURL(process.cwd() + '/resources.html').href)
    assert.equal(await p.locator('article:visible').count(), 16)
    await p.check('input[type=checkbox]')
    assert.equal(await p.locator('article:visible').count(), 7)

    assert.deepEqual(network, [])
    assert.deepEqual(errors, [])
    console.log('ALL V3 UPGRADES VERIFIED OK')
  } finally {
    await browser.close()
  }
})()
