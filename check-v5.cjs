// Automated end-to-end verification for v5: 30s visit brief, area-filtered & fade photo compare, same-area last record hint.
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

    // 1. 30s visit brief: auto sentence, toggle chip, XSS safety, top placement, persistence, reset, brief-only export
    await go('visit')
    await p.waitForSelector('#briefSince')
    assert(await p.locator('#briefArea').isVisible())
    assert.equal(await p.locator('#briefTrend [data-trend]').count(), 4)

    await p.fill('#briefSince', '今年春天')
    await p.click('[data-trend="缓慢变大或变白"]')
    assert.equal(await p.getAttribute('[data-trend="缓慢变大或变白"]', 'aria-pressed'), 'true')
    assert((await p.innerText('#briefPreview')).includes('今年春天发现（部位待补充）出现白斑，缓慢变大或变白'))

    // Clicking same trend again toggles off
    await p.click('[data-trend="缓慢变大或变白"]')
    assert.equal(await p.getAttribute('[data-trend="缓慢变大或变白"]', 'aria-pressed'), 'false')
    await p.click('[data-trend="说不清楚"]')
    await p.fill('#briefArea', '<b>bold</b>手背')
    assert.equal(await p.locator('#briefPreview b').count(), 0, 'brief preview must render plain text only')
    await p.fill('#briefArea', '左手手背')
    await p.fill('#briefTreat', '外用他克莫司')
    assert.equal((await p.innerText('#briefPreview')).trim(), '今年春天发现左手手背出现白斑，说不清楚；正在或曾经用过的治疗：外用他克莫司。')

    // Brief-only export works without any checked question
    const dl1 = p.waitForEvent('download')
    await p.click('#save')
    const txt1 = fs.readFileSync(await (await dl1).path(), 'utf8')
    assert(txt1.includes('【病情速览】') && txt1.includes('今年春天发现左手手背出现白斑') && txt1.includes('（本次未勾选具体问题）'))

    // Add questions -> brief must appear before ☐ 1. and before 补充记录
    await p.click('#pickStarter')
    await p.fill('#note', '额外补充一句')
    const dl2 = p.waitForEvent('download')
    await p.click('#save')
    const txt2 = fs.readFileSync(await (await dl2).path(), 'utf8')
    assert(txt2.indexOf('【病情速览】') < txt2.indexOf('☐ 1.'))
    assert(txt2.indexOf('☐ 1.') < txt2.indexOf('【补充记录】'))

    // Persist across reload (sessionStorage)
    await p.reload()
    await p.waitForSelector('#briefSince')
    assert.equal(await p.inputValue('#briefSince'), '今年春天')
    assert.equal(await p.inputValue('#briefArea'), '左手手背')
    assert.equal(await p.getAttribute('[data-trend="说不清楚"]', 'aria-pressed'), 'true')

    // Reset clears brief too
    p.once('dialog', d => d.accept())
    await p.click('#reset')
    await p.waitForSelector('#briefSince')
    assert.equal(await p.inputValue('#briefSince'), '')
    assert.equal(await p.inputValue('#briefTreat'), '')
    assert.match(await p.innerText('#count'), /已选 0/)
    console.log('1. 30s visit brief OK')

    // 2. Diary: same-area last record reference + XSS safety
    const pw = 'v5-diary-test-passphrase-77'
    await go('diary')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')

    const makeImg = color => p.evaluate(c => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200)
      g.fillStyle = '#ffffff'; g.fillRect(60, 40, 180, 120)
      return cv.toDataURL('image/png').split(',')[1]
    }, color).then(s => Buffer.from(s, 'base64'))

    const orange = await makeImg('#d4672e'), teal = await makeImg('#237c6b'), blue = await makeImg('#2b5f8a')

    // Helper to add an entry (area, date, note, photoBuf)
    async function addEntry(area, date, note, photo) {
      await p.click('#addEntry')
      await p.fill('[name=area]', area)
      if (date) await p.fill('[name=date]', date)
      if (note) await p.fill('[name=note]', note)
      if (photo) await p.setInputFiles('[name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photo })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(() => !document.querySelector('#entryForm'))
    }

    await addEntry('左手指背', '2026-12-01', '首次记录 <b>小黑点</b> 边缘清晰', orange)
    await addEntry('右额角', '2026-12-05', '额角只有一张照片', blue)
    await addEntry('左手指背', '2026-12-20', '第二次同部位照光后颜色变淡', teal)

    // Edit newest entry to include HTML-looking text and verify last-area hint renders it literally
    await p.locator('[data-edit]').first().click()
    await p.fill('[name=note]', '第二次记录 <b>加粗测试</b>')
    await p.click('#entryForm button[type="submit"]')
    await p.waitForFunction(() => !document.querySelector('#entryForm'))
    assert.equal(await p.locator('#toast-host .toast').count(), 1, 'repeated saves must reuse one deduped toast')

    await p.click('#addEntry')
    assert(await p.isHidden('#lastAreaRef'), 'empty area input should keep last-area hint hidden')
    await p.fill('[name=area]', '左手指背')
    assert(await p.isVisible('#lastAreaRef'))
    assert.match(await p.innerText('#lastAreaRef'), /上次同部位记录（2026-12-20/)
    assert((await p.innerText('#lastAreaRef')).includes('<b>加粗测试</b>'))
    assert.equal(await p.locator('#lastAreaRef b').count(), 0, 'last-area reference must not inject HTML')
    // Partial non-exact area should hide hint (exact match avoids wrong-body-area hints)
    await p.fill('[name=area]', '左手指')
    assert(await p.isHidden('#lastAreaRef'))
    await p.fill('[name=area]', '完全没记过的部位')
    assert(await p.isHidden('#lastAreaRef'))
    await p.click('#dismiss')
    console.log('2. Same-area last record reference OK')

    // 3. Photo compare area filter + fade mode (strict 2 <img>)
    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    // Area filter exists and only offers areas with >=2 photos (左手指背 has 2, 右额角 has 1)
    assert.equal(await p.locator('#cmpAreaFilter option').count(), 2)
    await p.selectOption('#cmpAreaFilter', '左手指背')
    assert.equal(await p.locator('#cmpLeft option').count(), 2)
    assert.equal(await p.locator('#cmpRight option').count(), 2)
    assert((await p.innerText('#cmpCapL')).includes('左手指背') && (await p.innerText('#cmpCapR')).includes('左手指背'))
    assert(await p.isHidden('#cmpMismatch'), 'same-area pair must not show mismatch warning')
    assert.equal(await p.locator('#photoCompare img').count(), 2)

    // Fade mode
    await p.click('#cmpModeFade')
    assert(await p.locator('#cmpStage.fade').count() === 1)
    assert.equal(await p.getAttribute('#cmpModeFade', 'aria-pressed'), 'true')
    assert.equal(await p.getAttribute('#cmpModeOverlay', 'aria-pressed'), 'false')
    assert(await p.isVisible('.cmp-slider-label'))
    assert.equal((await p.innerText('#cmpSliderText')).trim(), '照片 B 不透明度')
    assert((await p.innerText('#cmpLabelA')).includes('底层') && !(await p.innerText('#cmpLabelA')).includes('左'))
    await p.locator('#cmpSlider').evaluate(el => { el.value = '25'; el.dispatchEvent(new Event('input', { bubbles: true })) })
    assert((await p.getAttribute('#cmpStage', 'style')).includes('--fade: 0.25') || (await p.getAttribute('#cmpStage', 'style')).includes('--fade:0.25'))
    const fadeStyle = await p.evaluate(() => {
      const el = document.querySelector('.cmp-cell-b'), cs = getComputedStyle(el)
      return { clip: cs.clipPath, op: parseFloat(cs.opacity) }
    })
    assert.equal(fadeStyle.clip, 'none', 'fade mode must not clip B cell')
    assert(Math.abs(fadeStyle.op - 0.25) < 0.01, 'fade mode B opacity should be 0.25, got ' + fadeStyle.op)
    assert.equal(await p.locator('#photoCompare img').count(), 2)

    // Back to overlay restores clip & opacity
    await p.click('#cmpModeOverlay')
    const ovStyle = await p.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('.cmp-cell-b'))
      return { clip: cs.clipPath, op: parseFloat(cs.opacity) }
    })
    assert.notEqual(ovStyle.clip, 'none')
    assert.equal(ovStyle.op, 1)
    // Switch to side-by-side still hides slider
    await p.click('#cmpModeSide')
    assert(await p.locator('.cmp-slider-label').isHidden())
    assert.equal((await p.innerText('#cmpLabelA')).trim(), '照片 A（左）')
    assert.equal((await p.innerText('#cmpLabelB')).trim(), '照片 B（右）')
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    await p.click('#closeCompare')
    await p.waitForFunction(() => !document.querySelector('#photoCompare').open)
    console.log('3. Area filter & fade mode photo compare OK')

    // 4. Narrow viewport checks (320px & 390px) for new components
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      await go('visit')
      await p.fill('#briefSince', '2025年冬天')
      await p.fill('#briefArea', '手背和手腕交界处')
      await p.click('#briefTrend button')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `visit brief overflows at ${w}px`)
      await go('diary')
      await p.waitForSelector('#secret')
      await p.fill('#secret', pw)
      await p.click('#unlock button')
      await p.waitForSelector('#comparePhotos')
      await p.click('#comparePhotos')
      await p.waitForSelector('#photoCompare[open]')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `compare dialog overflows at ${w}px`)
      await p.click('#closeCompare')
    }
    console.log('4. Narrow viewport checks OK')

    assert.deepEqual(network, [], 'no external HTTP requests allowed')
    assert.deepEqual(errors, [], 'no console/page errors allowed')
    console.log('ALL V5 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
