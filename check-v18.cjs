// Automated end-to-end verification for v18: favoriting trials (local-only) with a "只看关注" filter.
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

    const triIds = () => p.evaluate(() => [...document.querySelectorAll('#matches details')].map(d => d.id.replace(/^item/, '')))
    const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('baiyuguang-trial-favs-v1') || 'null'))
    const favState = id => p.evaluate(id => {
      const b = document.querySelector(`#matches [data-fav="${id}"]`)
      return b ? { pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim() } : null
    }, id)
    const openFav = async id => {
      await p.evaluate(id => { const d = document.querySelector('#matches details#item' + id); if (d) d.open = true }, id)
      await p.click(`#matches details#item${id} [data-fav]`)
    }

    await p.goto(base + '#trials')
    await p.waitForSelector('#matches details')
    await p.waitForTimeout(150)
    const allIds = await triIds()
    assert.equal(allIds.length, 27, 'built-in snapshot lists 27 trials')
    assert.equal((await p.textContent('#favCount')).trim(), '（0）', 'no favorites initially')
    assert.equal(await p.getAttribute('#onlyFav', 'aria-pressed'), 'false')
    assert.equal(await p.isVisible('#clearFilters'), false, 'clear filters hidden when nothing active')
    const fb0 = await p.locator('#matches details [data-fav]').count()
    assert.equal(fb0, 27, 'every trial has a favorite button')
    assert.equal((await favState(allIds[0])).text, '☆ 关注')

    // ---------- 1. Star two trials ----------
    await openFav(allIds[0])
    let st = await favState(allIds[0])
    assert.equal(st.pressed, 'true', 'star sets aria-pressed')
    assert.equal(st.text, '★ 已关注')
    assert.equal((await p.textContent('#favCount')).trim(), '（1）')
    assert.deepEqual(await stored(), [allIds[0]], 'favorite persisted as NCT id')
    assert((await p.evaluate(() => document.body.innerText)).includes('已关注这项试验'), 'star toast shown')
    await openFav(allIds[1])
    assert.equal((await p.textContent('#favCount')).trim(), '（2）')
    assert.deepEqual((await stored()).sort(), [allIds[0], allIds[1]].sort(), 'two favorites stored')
    assert.equal((await p.textContent('#found')).trim(), `27 项研究 · ${await p.evaluate(() => new Set(current.trials.map(t => t.name)).size)} 种药物或研究代号`, 'main list untouched by starring')

    // ---------- 2. Persist across reload ----------
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#matches details')
    await p.waitForTimeout(150)
    assert.equal((await p.textContent('#favCount')).trim(), '（2）', 'favorites survive reload')
    assert.equal((await favState(allIds[0])).pressed, 'true', 'star state restored after reload')
    assert.equal((await favState(allIds[0])).text, '★ 已关注')
    assert.equal((await favState(allIds[1])).pressed, 'true')
    assert.equal((await favState(allIds[2])).pressed, 'false', 'other trials stay unstarred')

    // ---------- 3. 只看关注 filter ----------
    await p.click('#onlyFav')
    assert.equal(await p.getAttribute('#onlyFav', 'aria-pressed'), 'true')
    assert.equal(await p.isVisible('#clearFilters'), true, 'clear filters visible when only-fav active')
    let only = await triIds()
    assert.equal(only.length, 2, 'only starred trials shown')
    assert.deepEqual(only.slice().sort(), [allIds[0], allIds[1]].sort())
    assert((await p.textContent('#found')).startsWith('2 项研究 ·'), 'found count reflects favorites filter')

    // unstar one inside only-fav view -> it disappears from the list
    await openFav(allIds[0])
    only = await triIds()
    assert.deepEqual(only, [allIds[1]], 'unstarred trial removed while only-fav active')
    assert.equal((await p.textContent('#favCount')).trim(), '（1）')
    assert.deepEqual(await stored(), [allIds[1]])
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消关注'), 'unstar toast shown')

    // clear filters resets only-fav but keeps favorites
    await p.click('#clearFilters')
    assert.equal(await p.getAttribute('#onlyFav', 'aria-pressed'), 'false')
    assert.equal((await triIds()).length, 27, 'all trials back after clear filters')
    assert.equal((await p.textContent('#favCount')).trim(), '（1）', 'reset filters keeps favorites')
    assert.equal(await p.isVisible('#clearFilters'), false)

    // ---------- 4. Empty favorites state ----------
    await p.click('#onlyFav')
    assert.deepEqual(await triIds(), [allIds[1]])
    await openFav(allIds[1])
    assert.equal((await triIds()).length, 0, 'no trials when favorites empty & filter on')
    assert.equal((await p.textContent('#favCount')).trim(), '（0）')
    assert.deepEqual(await stored(), [])
    assert.equal(await p.isVisible('#favEmpty'), true, 'empty favorites notice shown')
    assert((await p.textContent('#favEmpty')).includes('还没有关注的试验'))
    assert((await p.textContent('#found')).startsWith('0 项研究 ·'))
    await p.click('#onlyFav')
    assert.equal((await triIds()).length, 27, 'turning only-fav off restores all trials')
    assert.equal(await p.locator('#favEmpty').count(), 0)

    // corrupted storage is ignored safely
    await p.evaluate(() => localStorage.setItem('baiyuguang-trial-favs-v1', '{"bad":1}'))
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#matches details')
    assert.equal((await p.textContent('#favCount')).trim(), '（0）', 'malformed favorite storage ignored')

    // ---------- 5. Responsive 390 / 320 ----------
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `trials no horizontal overflow at ${w}px`)
      await p.evaluate(() => document.querySelector('#onlyFav').scrollIntoView({ block: 'center', behavior: 'instant' }))
      const ob = await p.locator('#onlyFav').boundingBox()
      assert(ob && ob.height >= 44 && ob.x >= 0 && ob.x + ob.width <= w + 1, `onlyFav within viewport & >=44px at ${w}px: ${JSON.stringify(ob)}`)
      await p.evaluate(() => { document.querySelector('#matches details').open = true })
      await p.evaluate(() => document.querySelector('#matches [data-fav]').scrollIntoView({ block: 'center', behavior: 'instant' }))
      const fb = await p.locator('#matches [data-fav]').first().boundingBox()
      assert(fb && fb.height >= 44 && fb.x >= 0 && fb.x + fb.width <= w + 1, `favorite button within viewport & >=44px at ${w}px: ${JSON.stringify(fb)}`)
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v18 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: trial favorites persisted locally, only-fav filter, empty state, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
