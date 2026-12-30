// Automated end-to-end verification for v7: explicit two-step visit-summary archive into encrypted diary + photo guide tip.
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
    const readVaultBody = () => p.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('baiyuguang-diary-v1')
      rq.onsuccess = () => {
        try {
          const db = rq.result
          const tx = db.transaction('vault', 'readonly')
          const g = tx.objectStore('vault').get('main')
          g.onsuccess = () => { res(g.result ? g.result.body : null); db.close() }
          g.onerror = () => { db.close(); rej(g.error) }
        } catch (e) { rej(e) }
      }
      rq.onerror = () => rej(rq.error)
    }))
    const readDraftArchive = () => p.evaluate(() => sessionStorage.getItem('baiyuguang-pending-archive-v1'))

    // Seed an existing vault with 1 record
    await go('diary')
    await p.waitForSelector('#secret')
    const pw = 'v7-archive-passphrase-777'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    await p.click('#addEntry')
    await p.fill('[name=area]', '右肩')
    await p.fill('[name=note]', '原有记录不可丢失')
    await p.click('#entryForm button[type="submit"]')
    await p.waitForFunction(() => !document.querySelector('#entryForm'))
    // Photo guide tip present inside entry editor
    await p.click('#addEntry')
    assert(await p.isVisible('.photo-guide-tip'))
    assert((await p.innerText('.photo-guide-tip')).includes('同一光源'))
    await p.click('#dismiss')
    assert.equal(await p.locator('#timeline .entry').count(), 1)
    await p.click('#lock')
    await p.waitForSelector('#secret')
    const vaultBody0 = await readVaultBody()
    assert(vaultBody0 && vaultBody0.length > 20)

    // 1. Visit entry: empty guard, cancel-confirm abort
    await go('visit')
    await p.waitForSelector('#archiveVisitBtn')
    await p.click('#archiveVisitBtn')
    assert((await p.innerText('#status')).includes('请先填写'))
    assert.equal(await readDraftArchive(), null)
    assert(p.url().includes('#visit'))

    await p.fill('#briefSince', '3 个月前')
    await p.fill('#briefArea', '左手手背')
    await p.click('[data-trend="缓慢变大或变白"]')
    await p.fill('#briefTreat', '外涂他克莫司')
    await p.locator('input[data-id="0"]').first().check()
    await p.locator('input[data-id="1"]').first().check()
    await p.fill('[data-answer-for="0"]', '非节段型 <img src=x onerror=alert(1)>')
    await p.fill('#customQInput', '需要注意什么饮食')
    await p.click('#addCustomQ')
    await p.fill('[data-answer-for="c0"]', '正常均衡饮食即可')
    const fut = await p.evaluate(() => {
      const d = new Date(Date.now() + 20 * 86400000)
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    })
    await p.fill('#visitNextDate', fut)
    await p.fill('#note', '患者本人补充：最近睡眠偏少。')

    // Cancel confirm -> nothing staged, stays on visit
    p.once('dialog', d => d.dismiss())
    await p.click('#archiveVisitBtn')
    await p.waitForTimeout(200)
    assert.equal(await readDraftArchive(), null, 'dismissing initial confirm must not stage archive')
    assert(p.url().includes('#visit'), 'dismissing initial confirm must stay on visit')
    console.log('1. Entry guards & cancel branch OK')

    // 2. Confirm -> jumps to diary locked, unlock shows banner WITHOUT writing, dismiss leaves ciphertext unchanged
    p.once('dialog', d => d.accept())
    await p.click('#archiveVisitBtn')
    await p.waitForSelector('#secret')
    assert(p.url().includes('#diary'), 'confirming archive must navigate to diary')
    assert(await readDraftArchive(), 'pending archive must be staged in sessionStorage')

    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#confirmArchiveBtn')
    assert(await p.isVisible('.archive-banner'))
    assert((await p.innerText('.archive-banner')).includes('左手手背'))
    assert((await p.innerText('.archive-banner')).includes(fut))
    assert.equal(await p.locator('#timeline .entry').count(), 1, 'unlocking must NOT auto-write pending archive into timeline')
    assert.equal(await readVaultBody(), vaultBody0, 'vault ciphertext must be byte-identical before explicit archive confirm')
    assert.equal(await p.locator('.archive-banner script, .archive-banner img').count(), 0)

    await p.click('#dismissArchiveBtn')
    await p.waitForSelector('.archive-banner', { state: 'detached' })
    assert.equal(await readDraftArchive(), null)
    assert.equal(await readVaultBody(), vaultBody0, 'dismissing archive must not write anything to vault')
    assert.equal(await p.locator('#timeline .entry').count(), 1)
    console.log('2. Locked handoff, no auto-write & discard branch OK (ciphertext unchanged)')

    // 3. Confirm write -> encrypted at rest, type=复诊, next set, no photo, XSS-safe, survives lock + re-unlock, cleared from session
    await go('visit')
    await p.waitForSelector('#archiveVisitBtn')
    p.once('dialog', d => d.accept())
    await p.click('#archiveVisitBtn')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#confirmArchiveBtn')
    await p.click('#confirmArchiveBtn')
    await p.waitForSelector('.archive-banner', { state: 'detached' })
    assert.equal(await readDraftArchive(), null, 'confirmed archive must clear pending session marker')
    assert(await p.isVisible('#backupHint'), 'new archive write must flag unsaved-backup reminder')

    assert.equal(await p.locator('#timeline .entry').count(), 2)
    const archLoc = p.locator('#timeline .entry[data-etype="复诊"]').first()
    assert.equal(await archLoc.count(), 1)
    assert((await archLoc.locator('h3').innerText()).includes('左手手背'))
    const bodyText = await archLoc.locator('p.personal').innerText()
    assert(bodyText.includes('【就诊小结归档】'))
    assert(bodyText.includes('病情速览：3 个月前发现左手手背出现白斑'))
    assert(bodyText.includes('医生答复：正常均衡饮食即可'))
    assert(bodyText.includes('补充记录：患者本人补充：最近睡眠偏少。'))
    assert(bodyText.includes('下次复诊日期：' + fut))
    assert(bodyText.includes('<img src=x onerror=alert(1)>'), 'XSS payload must render as literal text')
    assert.equal(await archLoc.locator('img, script').count(), 0, 'archive record must contain no photo and inject no elements')
    assert(!(await archLoc.innerText()).includes('NaN'))
    assert((await archLoc.innerText()).includes('复诊日期 ' + fut))

    // Lock and re-unlock to prove AES-GCM persistence and unseal schema validity
    await p.click('#lock')
    await p.waitForSelector('#secret')
    const vaultBody1 = await readVaultBody()
    assert(vaultBody1 && vaultBody1 !== vaultBody0, 'ciphertext must change after archiving')
    assert(!vaultBody1.includes('就诊小结'), 'stored ciphertext must not leak plaintext archive content')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#diaryViewChips')
    assert.equal(await p.locator('#timeline .entry').count(), 2, 'archived entry must survive lock and re-unlock')
    assert.equal(await p.locator('.archive-banner').count(), 0, 'archived banner must not reappear after successful write')

    // Works in area summary view too
    await p.click('[data-dview="area"]')
    const areas = await p.locator('#areaSummary .area-group h3').allInnerTexts()
    assert(areas.some(a => a.includes('左手手背')) && areas.some(a => a.includes('右肩')))
    console.log('3. Confirmed archive write + encryption roundtrip OK')

    // 4. Oversized note truncation (<=4000 chars) still passes unseal on reload
    await go('visit')
    await p.waitForSelector('#archiveVisitBtn')
    await p.fill('#note', '长'.repeat(1900))
    for (let i = 0; i < 8; i++) {
      await p.fill('#customQInput', `第${i}条补充问题` + '问'.repeat(140))
      await p.click('#addCustomQ')
      const idx = await p.locator('.pq-custom').count() - 1
      await p.fill(`[data-answer-for="c${idx}"]`, '答'.repeat(200))
    }
    p.once('dialog', d => d.accept())
    await p.click('#archiveVisitBtn')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#confirmArchiveBtn')
    await p.click('#confirmArchiveBtn')
    await p.waitForSelector('.archive-banner', { state: 'detached' })
    const notes = await p.locator('#timeline .entry[data-etype="复诊"] p.personal').allInnerTexts()
    assert(notes.some(t => t.length >= 3900 && t.length <= 4000), 'oversized archive note should be truncated to <=4000 chars: ' + notes.map(t => t.length))
    await p.reload()
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#diaryViewChips')
    assert.equal(await p.locator('#timeline .entry').count(), 3, 'all 3 records must pass strict unseal after reload')
    console.log('4. Long-note truncation + reload validation OK')

    // 5. Narrow viewports: next-card with archive button & archive banner at 320px / 390px
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      await go('visit')
      await p.waitForSelector('#archiveVisitBtn')
      await p.fill('#briefArea', '左手手背和手腕交界部位')
      await p.fill('#note', '一段补充记录用于撑开布局测试窄屏表现')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `visit archive card overflows at ${w}px`)
      p.once('dialog', d => d.accept())
      await p.click('#archiveVisitBtn')
      await p.waitForSelector('#secret')
      await p.fill('#secret', pw)
      await p.click('#unlock button')
      await p.waitForSelector('#confirmArchiveBtn')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `archive banner overflows at ${w}px`)
      await p.click('#dismissArchiveBtn')
      await p.waitForSelector('.archive-banner', { state: 'detached' })
      await p.click('#lock')
      await p.waitForSelector('#secret')
    }
    console.log('5. Narrow viewport checks OK')

    assert.deepEqual(network, [], 'no external HTTP requests allowed')
    assert.deepEqual(errors, [], 'no console/page errors allowed')
    console.log('ALL V7 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
