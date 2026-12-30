// Automated end-to-end verification for v20: trial favorites polish —
// ★ 已关注 badge in collapsed summaries, open-state preservation + focus on toggle,
// and 把关注的试验带去问医生 batch handoff with dedupe and 20-item cap.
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

    await p.goto(base + '#trials')
    await p.waitForSelector('#matches details')
    await p.waitForTimeout(150)
    const ids = await p.evaluate(() => [...document.querySelectorAll('#matches details')].map(d => d.id.replace(/^item/, '')))
    assert.equal(ids.length, 27)
    assert.equal(await p.locator('.badge-fav').count(), 0, 'no favorite badges initially')
    assert.equal(await p.isVisible('#askFavBtn'), false, 'batch ask button hidden without favorites')

    const openFav = async id => {
      await p.evaluate(id => { const d = document.querySelector('#matches details#item' + id); if (d) d.open = true }, id)
      await p.click(`#matches details#item${id} [data-fav]`)
    }

    // ---------- 1. Star -> badge in summary, open state preserved, focus kept ----------
    await openFav(ids[0])
    assert.equal(await p.evaluate(id => document.querySelector('#matches details#item' + id).open, ids[0]), true, 'open detail stays open after starring')
    assert.equal(await p.locator(`#matches details#item${ids[0]} summary .badge-fav`).count(), 1, 'favorite badge appears in summary')
    assert.equal((await p.textContent(`#matches details#item${ids[0]} summary .badge-fav`)).trim(), '★ 已关注')
    assert.equal(await p.evaluate(() => document.activeElement?.dataset?.fav || ''), ids[0], 'focus returns to the star button after re-render')
    assert.equal(await p.isVisible('#askFavBtn'), true, 'batch ask button visible with favorites')
    assert.equal((await p.textContent('#askFavBtn')).trim(), '把关注的试验带去问医生（1）')

    await openFav(ids[1])
    assert.equal(await p.locator('#matches details[open]').count(), 2, 'both opened details stay open')
    assert.equal(await p.locator('#matches .badge-fav').count(), 2, 'two favorite badges')
    assert.equal((await p.textContent('#askFavBtn')).trim(), '把关注的试验带去问医生（2）')
    // collapsing keeps the badge visible in the summary line
    await p.evaluate(() => document.querySelectorAll('#matches details').forEach(d => { d.open = false }))
    assert((await p.textContent(`#matches details#item${ids[0]} summary`)).includes('★ 已关注'), 'badge visible on collapsed summary')

    // ---------- 2. Batch handoff to visit checklist ----------
    await p.click('#askFavBtn')
    await p.waitForTimeout(150)
    let cq = await p.evaluate(() => customQuestions.slice())
    assert.equal(cq.length, 2, 'two questions added to visit checklist')
    assert(cq.some(q => q.includes(ids[0]) && q.includes('入组条件')) && cq.some(q => q.includes(ids[1]) && q.includes('入组条件')), 'questions mention trial ids and enrollment criteria: ' + JSON.stringify(cq))
    let draft = await p.evaluate(() => JSON.parse(sessionStorage.getItem('baiyuguang-visit-draft-v1')))
    assert.equal(draft.custom.length, 2, 'visit draft sessionStorage updated')
    let body = await p.evaluate(() => document.body.innerText)
    assert(body.includes('已把关注的试验加入就诊清单') && body.includes('新增 2 条'), 'batch ask success toast: ' + body.slice(0, 200))
    assert((await p.textContent('.listLink')).includes('2'), 'header checklist badge shows 2')
    // clicking again is idempotent
    await p.click('#askFavBtn')
    await p.waitForTimeout(150)
    cq = await p.evaluate(() => customQuestions.slice())
    assert.equal(cq.length, 2, 'no duplicate questions on second click')
    body = await p.evaluate(() => document.body.innerText)
    assert(body.includes('关注的试验问题已在清单里了') && body.includes('跳过 2 条重复'), 'duplicate toast shown')
    // 20-item cap: 19 placeholders + 2 favorites -> 1 added, 1 capped
    await p.evaluate(() => { customQuestions.length = 0; for (let i = 0; i < 19; i++) customQuestions.push('占位问题' + i); saveVisitDraft(); counter() })
    await p.click('#askFavBtn')
    await p.waitForTimeout(150)
    cq = await p.evaluate(() => customQuestions.slice())
    assert.equal(cq.length, 20, 'custom questions capped at 20')
    assert(cq[19].includes(ids[0]) && !cq.some(q => q.includes(ids[1])), 'first favorite added, second capped')
    body = await p.evaluate(() => document.body.innerText)
    assert(body.includes('新增 1 条') && body.includes('1 条因满 20 条上限未加'), 'cap toast explains the skipped item')
    await p.evaluate(() => { customQuestions.length = 0; saveVisitDraft(); counter() })

    // ---------- 3. Unstar inside only-fav -> removes row, updates button & badges ----------
    await p.click('#onlyFav')
    assert.equal(await p.locator('#matches details').count(), 2)
    await openFav(ids[0])
    assert.equal(await p.locator('#matches details').count(), 1, 'unstarred row removed in only-fav view')
    assert.equal(await p.locator('#matches .badge-fav').count(), 1)
    assert.equal((await p.textContent('#askFavBtn')).trim(), '把关注的试验带去问医生（1）')
    await openFav(ids[1])
    assert.equal(await p.locator('#matches details').count(), 0)
    assert.equal(await p.isVisible('#favEmpty'), true)
    assert.equal(await p.isVisible('#askFavBtn'), false, 'batch ask hidden when favorites empty')
    await p.click('#onlyFav')
    assert.equal(await p.locator('#matches details').count(), 27)
    assert.equal(await p.locator('#matches .badge-fav').count(), 0, 'badges gone after unstarring all')

    // ---------- 4. Responsive 390 / 320 with a favorite & batch button ----------
    await openFav(ids[0])
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `no horizontal overflow at ${w}px`)
      await p.evaluate(() => document.querySelector('#askFavBtn').scrollIntoView({ block: 'center', behavior: 'instant' }))
      const b = await p.locator('#askFavBtn').boundingBox()
      assert(b && b.height >= 44 && b.x >= 0 && b.x + b.width <= w + 1, `askFavBtn within viewport & >=44px at ${w}px: ${JSON.stringify(b)}`)
      const badge = await p.locator(`#matches details#item${ids[0]} summary .badge-fav`).count()
      assert.equal(badge, 1, `summary badge present at ${w}px`)
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v20 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: favorite badge, open/focus preservation, batch ask-to-visit with dedupe & cap, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
