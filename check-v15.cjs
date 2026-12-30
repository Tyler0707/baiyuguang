// Automated end-to-end verification for v15: photo compare image export (.jpg) covering
// overlay / fade / side modes, plaintext confirm, pixels, footer, vault immutability & responsive.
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
    const pw = 'v15-compare-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const today = await p.evaluate(() => ui.todayStr())

    const solidPng = color => p.evaluate(c => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200)
      return cv.toDataURL('image/png').split(',')[1]
    }, color).then(s => Buffer.from(s, 'base64'))

    const addEntry = async ({ type = '治疗', area, date, note = '', photoBuf = null }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (photoBuf) await p.setInputFiles('#entryForm [name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photoBuf })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    const redBuf = await solidPng('#e02020')
    const blueBuf = await solidPng('#2040e0')
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-10-15', note: '第一次拍照', photoBuf: redBuf })
    await addEntry({ type: '治疗', area: '左手手背', date: '2026-12-20', note: '三个月后', photoBuf: blueBuf })

    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    await p.waitForSelector('#cmpSaveImgBtn')
    assert.equal((await p.textContent('#cmpSaveImgBtn')).trim(), '保存对比图 .jpg')
    const sb = await p.locator('#cmpSaveImgBtn').boundingBox()
    assert(sb && sb.height >= 44, 'save compare image button >= 44px')
    const bodyBefore = await readVaultBody()

    // cancel branch -> no download
    const dls = []
    p.on('download', d => dls.push(d.suggestedFilename()))
    let cancelMsg = ''
    p.once('dialog', d => { cancelMsg = d.message(); d.dismiss() })
    await p.click('#cmpSaveImgBtn')
    await p.waitForTimeout(400)
    assert.equal(dls.length, 0, 'dismissing save confirm downloads nothing')
    assert(cancelMsg.includes('未加密') && cancelMsg.includes('.jpg'), 'save confirm warns about plaintext jpg: ' + cancelMsg)
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消保存'), 'cancel toast shown')

    const saveImg = async () => {
      let msg = ''
      const [dl] = await Promise.all([
        p.waitForEvent('download'),
        (async () => { p.once('dialog', d => { msg = d.message(); d.accept() }); await p.click('#cmpSaveImgBtn') })()
      ])
      assert(msg.includes('未加密'), 'accept confirm warns plaintext')
      const buf = fs.readFileSync(await dl.path())
      assert(buf[0] === 0xFF && buf[1] === 0xD8, 'export is a JPEG (SOI marker)')
      assert(buf.length > 4000, 'exported JPEG has real content')
      assert.equal(dl.suggestedFilename(), `白与光-照片对比-左手手背-${today}.jpg`, 'compare image filename')
      return buf
    }
    const inspect = buf => p.evaluate(async b64 => {
      const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode()
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
      const x = c.getContext('2d'); x.drawImage(img, 0, 0)
      const px = (fx, fy) => Array.from(x.getImageData(Math.round((c.width - 1) * fx), Math.round((c.height - 1) * fy), 1, 1).data).slice(0, 3)
      const footH = Math.round(c.width * 0.105)
      const fy = c.height - footH
      const imgH = fy
      const centerRow = Array.from(x.getImageData(Math.round(c.width * 0.5) - 4, Math.round(imgH * 0.5), 9, 1).data)
      let centerMax = 0
      for (let i = 0; i < centerRow.length; i += 4) centerMax = Math.max(centerMax, centerRow[i] + centerRow[i + 1] + centerRow[i + 2])
      const fd = x.getImageData(0, fy, c.width, footH).data
      let dark = 0
      for (let i = 0; i < fd.length; i += 4) if (fd[i] < 120 && fd[i + 1] < 120 && fd[i + 2] < 120) dark++
      const fbg = Array.from(x.getImageData(2, c.height - 2, 1, 1).data).slice(0, 3)
      return { w: c.width, h: c.height, imgH, footH, left: px(0.15, 0.4), right: px(0.85, 0.4), mid: px(0.5, 0.4), centerMax, dark, fbg }
    }, buf.toString('base64'))
    const isRed = q => q[0] > 160 && q[1] < 100 && q[2] < 100
    const isBlue = q => q[2] > 150 && q[0] < 100 && q[1] < 120
    const checkFrame = (r, label) => {
      assert(r.w >= 960 && r.w <= 1600 && r.w % 2 === 0, `${label}: export width ${r.w} in 960..1600 and even`)
      assert(r.h > r.w * 0.4 && r.h < r.w * 2, `${label}: export height ${r.h} plausible`)
      assert.equal(r.footH, Math.round(r.w * 0.105), `${label}: footer band height`)
      assert(r.dark > 80, `${label}: footer contains caption text pixels (${r.dark})`)
      assert(r.fbg.every(v => v > 225), `${label}: footer background is light (${r.fbg})`)
    }

    // 1. Overlay (default pos 50): left A red, right B blue, divider visible
    const overlay = await inspect(await saveImg())
    checkFrame(overlay, 'overlay')
    assert(isRed(overlay.left), 'overlay left 15% is photo A (red): ' + overlay.left)
    assert(isBlue(overlay.right), 'overlay right 85% is photo B (blue): ' + overlay.right)
    assert(overlay.centerMax > 600, 'overlay divider line is bright at center: ' + overlay.centerMax)

    // 2. Fade: slider 100 -> blue only; slider 0 -> red only
    await p.click('#cmpModeFade')
    await p.evaluate(() => { const s = document.querySelector('#cmpSlider'); s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true })) })
    const fade100 = await inspect(await saveImg())
    checkFrame(fade100, 'fade100')
    assert(isBlue(fade100.mid) && isBlue(fade100.left), 'fade 100% shows photo B (blue): ' + fade100.mid)
    await p.evaluate(() => { const s = document.querySelector('#cmpSlider'); s.value = '0'; s.dispatchEvent(new Event('input', { bubbles: true })) })
    const fade0 = await inspect(await saveImg())
    checkFrame(fade0, 'fade0')
    assert(isRed(fade0.mid) && isRed(fade0.left), 'fade 0% shows photo A (red): ' + fade0.mid)
    await p.evaluate(() => { const s = document.querySelector('#cmpSlider'); s.value = '50'; s.dispatchEvent(new Event('input', { bubbles: true })) })
    const fade50 = await inspect(await saveImg())
    const mix = fade50.mid
    assert(mix[0] > 60 && mix[2] > 60 && Math.abs(mix[0] - mix[2]) < 120, 'fade 50% blends red and blue: ' + mix)

    // 3. Side: left half red, right half blue, center gap neutral gray
    await p.click('#cmpModeSide')
    const side = await inspect(await saveImg())
    checkFrame(side, 'side')
    assert(isRed(side.left), 'side left 15% is photo A (red): ' + side.left)
    assert(isBlue(side.right), 'side right 85% is photo B (blue): ' + side.right)
    assert(Math.abs(side.mid[0] - side.mid[2]) < 70 && side.mid[1] > 100, 'side gap at center is neutral gray: ' + side.mid)

    assert((await p.evaluate(() => document.body.innerText)).includes('对比图已保存为 .jpg'), 'success toast shown')
    assert.equal(await readVaultBody(), bodyBefore, 'saving compare image never rewrites vault')
    await p.click('#closeCompare')
    assert.equal(await p.evaluate(() => document.querySelector('#photoCompare').open), false, 'compare dialog closed')

    // 4. Responsive 390 / 320 with export button reachable
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(150)
      await p.click('#comparePhotos')
      await p.waitForSelector('#photoCompare[open]')
      await p.waitForTimeout(200)
      const b = await p.locator('#cmpSaveImgBtn').boundingBox()
      assert(b && b.height >= 44, `save button >= 44px at ${w}px`)
      assert(b.x >= 0 && b.x + b.width <= w + 1, `save button within viewport at ${w}px (x=${b.x}, w=${b.width})`)
      assert.equal(await p.evaluate(() => document.querySelector('#photoCompare').scrollWidth <= document.querySelector('#photoCompare').clientWidth + 1), true, `compare dialog no horizontal overflow at ${w}px`)
      await p.click('#closeCompare')
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v15 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: compare image export modes, pixels, footer, confirm, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
