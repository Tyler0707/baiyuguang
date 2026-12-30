// Automated end-to-end verification for v10: scenario question packs, cross-page "ask doctor" handoffs (trials, compare, ad check), caps & dedup.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = require('node:url')

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const errors = [], network = []
  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 900 } })
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    p.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()) })
    p.setDefaultTimeout(10000)

    const base = url.pathToFileURL(process.cwd() + '/' + (process.env.GUIDE_FILE || 'index.html')).href
    await p.goto(base)
    const go = async h => {
      await p.evaluate(h => { location.hash = h }, h)
      await p.waitForFunction(h => document.title.startsWith(pages[h.split('/')[0]]), h)
      await p.waitForTimeout(120)
    }
    const draft = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('baiyuguang-visit-draft-v1') || '{}'))
    const clearVisitDraft = async () => {
      await p.evaluate(() => sessionStorage.removeItem('baiyuguang-visit-draft-v1'))
    }

    // ---------- 1. Scenario packs: apply, dedupe, merge with existing, preserve answers ----------
    await go('visit')
    await p.waitForSelector('#scenePackCard')
    assert.equal(await p.locator('#scenePackCard [data-scene]').count(), 6, '6 scenario pack buttons rendered')

    // Pre-check question 0 manually and add one overlapping custom manually
    await p.locator('input[data-id="0"]').first().check()
    await p.fill('#customQInput', '白癜风会遗传给家人或下一代吗？家人需要做什么检查吗？')
    await p.click('#addCustomQ')
    assert((await p.innerText('#count')).includes('2'))

    await p.click('[data-scene="first"]')
    assert((await p.innerText('#count')).includes('6'), 'first pack adds 4 new built-ins (0 was already selected) + 0 dup custom -> total 6')
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 1, 'overlapping custom question not duplicated')
    assert((await p.innerText('#status')).includes('自动跳过'), 'status reports skipped duplicates: ' + await p.innerText('#status'))

    // Re-click same pack -> idempotent
    await p.click('[data-scene="first"]')
    assert((await p.innerText('#count')).includes('6'), 're-applying identical pack is a no-op')
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 1)
    assert((await p.innerText('#status')).includes('已经全部在清单里'))

    // Answer an existing question, then apply another pack -> answer preserved
    const firstKey = await p.evaluate(() => document.querySelector('#priorityBox [data-answer-for]').dataset.answerFor)
    await p.fill(`#priorityBox [data-answer-for="${firstKey}"]`, '医生答复保留测试')
    await p.click('[data-scene="light"]')
    assert((await p.innerText('#count')).includes('9'), 'light pack adds 3 custom questions: 6 + 3 = 9')
    assert.equal(await p.inputValue(`#priorityBox [data-answer-for="${firstKey}"]`), '医生答复保留测试')
    assert.equal(await p.locator('input[data-id="0"]').isChecked(), true)

    // Scene card hidden in consult mode, answers still intact
    await p.click('#consultToggle')
    await p.waitForSelector('#consultBar')
    assert.equal(await p.locator('#scenePackCard').isVisible(), false, 'scene pack card hidden in consult mode')
    assert.equal(await p.inputValue(`#priorityBox [data-answer-for="${firstKey}"]`), '医生答复保留测试')
    await p.click('#consultExit')
    await p.waitForSelector('#consultBar', { state: 'detached' })

    // Reload keeps scene-added questions (sessionStorage)
    await p.reload()
    await p.waitForSelector('#scenePackCard')
    assert((await p.innerText('#count')).includes('9'), 'scene pack selections persisted in sessionStorage across reload')
    console.log('1. Scenario packs apply, dedupe, answer preservation & persistence OK')

    // ---------- 2. 20-custom cap: never exceeds 20, truthful cap message ----------
    for (let i = 0; i < 20; i++) {
      await p.fill('#customQInput', '手动问题编号' + (i + 1))
      await p.click('#addCustomQ')
    }
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 20, 'custom questions filled to 20 limit')
    await p.click('[data-scene="meds"]')
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 20, 'custom questions never exceed 20 even from scene packs')
    assert((await p.innerText('#status')).includes('20 条上限'), 'status explains 20-item cap honestly: ' + await p.innerText('#status'))
    assert((await p.innerText('#count')).includes('26'), 'meds pack adds its 1 built-in id 5 (5 previously selected -> 6) + 20 customs = 26: ' + await p.innerText('#count'))
    console.log('2. 20-item custom question cap enforced & explained OK')

    // ---------- 3. Cross-page: clinical trials -> collect multiple questions without forced jump ----------
    await clearVisitDraft()
    await p.evaluate(() => sessionStorage.setItem('baiyuguang-visit-draft-v1', JSON.stringify({ selected: [], custom: [], note: '', advice: '' })))
    await p.reload()
    await go('trials')
    await p.waitForSelector('#matches details')
    assert.equal(await p.locator('#matches details').count(), 27, '27 trials listed')

    const firstBtn = p.locator('#matches [data-ask-trial]').first()
    await p.evaluate(() => { document.querySelector('#matches details').open = true })
    const nct1 = await firstBtn.getAttribute('data-ask-trial')
    assert(/^NCT\d{8}$/.test(nct1), 'data-ask-trial carries NCT id: ' + nct1)
    await firstBtn.click()
    assert.equal(p.url().includes('#trials'), true, 'stays on trials page when adding a trial question')
    await p.waitForSelector('.toast-action')
    assert.equal(await p.evaluate(() => sessionStorage.getItem('baiyuguang-visit-draft-v1') && JSON.parse(sessionStorage.getItem('baiyuguang-visit-draft-v1')).custom.length), 1)

    // Duplicate click -> still 1
    await firstBtn.click()
    assert.equal((await draft()).custom.length, 1, 'same trial question deduplicated')

    // Add two more trials
    const ids = await p.evaluate(() => [...document.querySelectorAll('#matches [data-ask-trial]')].slice(1, 3).map(b => b.dataset.askTrial))
    await p.evaluate(() => document.querySelectorAll('#matches details').forEach((d, i) => { if (i < 3) d.open = true }))
    for (const id of ids) await p.click(`#matches [data-ask-trial="${id}"]`)
    const dAfterTrials = await draft()
    assert.equal(dAfterTrials.custom.length, 3, 'collected 3 distinct trial questions')
    assert.equal(new Set(dAfterTrials.custom).size, 3)
    for (const n of [nct1, ...ids]) assert(dAfterTrials.custom.some(q => q.includes(n)), 'question contains NCT id ' + n)

    // Toast action navigates to visit checklist
    await p.click('.toast-action')
    await p.waitForSelector('#priorityBox .pq-custom')
    assert.equal(await p.evaluate(() => location.hash), '#visit')
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 3, '3 trial questions appear as custom items in checklist')
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')])
    const txt = fs.readFileSync(await dl.path(), 'utf8')
    assert(txt.includes(nct1), 'exported .txt includes trial question with NCT id')
    console.log('3. Trials -> checklist collection, dedupe & export OK')

    // ---------- 4. Cross-page: treatment compare & ad-verify entry points ----------
    await clearVisitDraft()
    await p.reload()
    await go('treatment')
    await p.selectOption('select[data-side="0"]', '0')
    await p.selectOption('select[data-side="1"]', '3')
    await p.click('#bringCompareToVisit')
    await p.waitForSelector('#scenePackCard')
    await p.waitForFunction(() => location.hash === '#visit')
    const cmpDraft = await draft()
    const plen = await p.evaluate(() => prompts.length)
    const expectQ0 = await p.evaluate(() => questions[prompts.length + 0])
    const expectQ3 = await p.evaluate(() => questions[prompts.length + 3])
    const selectedTexts = await p.evaluate(() => [...document.querySelectorAll('#priorityBox .pq-text')].map(e => e.innerText))
    assert(selectedTexts.some(t => t.includes(expectQ0)), 'option 0 question in checklist')
    assert(selectedTexts.some(t => t.includes(expectQ3)), 'option 3 question in checklist')
    assert(cmpDraft.selected.includes(plen + 0) && cmpDraft.selected.includes(plen + 3))

    // Ad-verify button on life/3 article and on treatment page dedupe to one custom question
    await go('life/3')
    await p.waitForSelector('#item3[open] [data-ask-q]')
    await p.click('#item3[open] [data-ask-q]')
    assert.equal(p.url().includes('#life/3'), true, 'stays on article page when adding ad-verify question')
    await p.click('.toast-action')
    await p.waitForSelector('#priorityBox .pq-custom')
    assert.equal(await p.locator('#priorityBox .pq-custom').count(), 1, 'ad-verify added once')

    await go('treatment')
    await p.click('#askVerifyTherapy')
    const d2 = await draft()
    const adMatches = d2.custom.filter(q => q.includes('宣称能治白癜风的方法或产品'))
    assert.equal(adMatches.length, 1, 'ad-verify question shared & deduplicated across entry points')
    console.log('4. Treatment compare & ad-verify cross-page handoffs OK')

    // ---------- 5. Responsive 320/390px overflow checks on new UI ----------
    for (const route of ['visit', 'trials', 'treatment']) {
      await go(route)
      if (route === 'trials') await p.evaluate(() => { document.querySelector('#matches details').open = true })
      for (const w of [320, 390]) {
        await p.setViewportSize({ width: w, height: 844 })
        await p.waitForTimeout(120)
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `${route} horizontal overflow at ${w}px`)
      }
      await p.setViewportSize({ width: 1366, height: 900 })
      await p.waitForTimeout(80)
    }
    // Scene buttons touch height >=44px
    await go('visit')
    const minSceneH = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.scene-btn')].map(b => b.getBoundingClientRect().height)))
    assert(minSceneH >= 44, 'scene buttons are >=44px tall: ' + minSceneH)

    assert.deepEqual(errors, [], 'zero console/page errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'zero external HTTP requests: ' + network.join(' | '))
    console.log('ALL V10 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
