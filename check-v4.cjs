// Automated end-to-end verification for v4 real-world workflow & privacy upgrades.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const url = require('node:url')

async function withDialogs(page, actions, fn) {
  const queue = [...actions]
  const handler = d => {
    const a = queue.shift() || { action: 'dismiss' }
    if (a.action === 'accept') d.accept(a.text)
    else d.dismiss()
  }
  page.on('dialog', handler)
  try {
    await fn()
    await page.waitForTimeout(150)
    assert.equal(queue.length, 0, 'all expected dialogs should have appeared, remaining: ' + queue.length)
  } finally {
    page.removeListener('dialog', handler)
  }
}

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

    // 1. Command palette: compact empty state, combobox ARIA, unique option ids, keyboard active descendant
    await p.keyboard.press('Control+k')
    await p.waitForSelector('#search[open]')
    assert.equal(await p.getAttribute('#search input', 'aria-expanded'), 'true')
    const emptyLinks = await p.locator('#results a[role="option"]').count()
    assert(emptyLinks >= 10 && emptyLinks <= 14, 'empty query should show compact quick links, got ' + emptyLinks)
    assert.match(await p.innerText('#results'), /快捷操作/)
    assert.match(await p.innerText('#results'), /常用入口/)
    const ids = await p.locator('#results a[role="option"]').evaluateAll(as => as.map(a => a.id))
    assert.equal(new Set(ids).size, ids.length, 'option ids must be unique')
    assert.equal(await p.getAttribute('#search input', 'aria-activedescendant'), ids[0])

    await p.keyboard.press('ArrowDown')
    assert.equal(await p.getAttribute('#search input', 'aria-activedescendant'), ids[1])
    assert.equal(await p.locator('#results a').nth(1).getAttribute('aria-selected'), 'true')
    await p.keyboard.press('ArrowUp')
    assert.equal(await p.getAttribute('#search input', 'aria-activedescendant'), ids[0])

    // Multi-keyword AND + snippet + <mark> highlight
    await p.fill('#search input', '光疗')
    const singleCount = await p.locator('#results a[role="option"]').count()
    await p.fill('#search input', '光疗 费用')
    const multiCount = await p.locator('#results a[role="option"]').count()
    assert(multiCount > 0 && multiCount <= singleCount, 'AND search should narrow or keep results')
    assert(await p.locator('#results .cmd-snippet').count() > 0)

    await p.fill('#search input', '308')
    assert(await p.locator('#results mark').count() > 0, 'expected <mark> highlight')
    assert.equal(await p.locator('#results a').nth(0).getAttribute('href'), '#treatment/4')

    // XSS safety in query text
    await p.fill('#search input', '<img src=x onerror=alert(1)>')
    assert.equal(await p.locator('#results img').count(), 0)
    await p.keyboard.press('Escape')
    await p.waitForFunction(() => !document.querySelector('#search').open)
    assert.equal(await p.getAttribute('#search input', 'aria-expanded'), 'false')

    // '/' shortcut opens palette when not typing in an input
    await p.evaluate(() => document.activeElement && document.activeElement.blur())
    await p.keyboard.press('/')
    await p.waitForSelector('#search[open]')
    await p.keyboard.press('Escape')
    await p.waitForFunction(() => !document.querySelector('#search').open)
    console.log('1. Command palette v4 OK')

    // 2. Same-hash links must not reset page state or lock diary
    await go('treatment')
    await p.click('[data-preset="2"]')
    assert.equal(await p.inputValue('select[data-side="0"]'), '3')
    await p.click('nav a[href="#treatment"]')
    assert.equal(await p.inputValue('select[data-side="0"]'), '3', 'same-hash nav link must not re-render and reset preset')
    assert.equal(await p.inputValue('select[data-side="1"]'), '4')

    // 3. Diary v4 setup + same-hash diary link does not lock + unsaved guard confirm
    const pw1 = 'v4-first-passphrase-2026'
    const pw2 = 'v4-second-passphrase-88'
    await go('diary')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw1)
    await p.fill('#repeat', pw1)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    await p.click('#addEntry')
    await p.fill('[name=area]', '左手背, 测试;甲\\乙')
    await p.fill('[name=note]', '照光第 2 周, 边缘出现色素点')
    await p.fill('[name=cost]', '12.5')
    await p.fill('[name=next]', '2027-03-15')
    const imgBuf = await p.locator('header .brand').screenshot()
    await p.setInputFiles('[name=photo]', { name: 'a.png', mimeType: 'image/png', buffer: imgBuf })
    await p.click('#entryForm button[type="submit"]')
    await p.waitForSelector('.entry img')

    // Backup dirty hint visible after change, clears after export
    assert(await p.isVisible('#backupHint'), 'backup hint should show after unsaved-backup changes')
    const bkpDl = p.waitForEvent('download')
    await p.click('#archive')
    await bkpDl
    await p.waitForFunction(() => document.querySelector('#backupHint')?.hidden === true)

    // Same-hash toolLinks click must NOT lock diary
    await p.click('.toolLinks a[href="#diary"]')
    assert(await p.isVisible('#addEntry'), 'clicking #diary toolLink while on #diary must not lock diary')

    // Unsaved entry draft guard: cancel keeps user in diary, accept leaves and locks
    await p.click('#addEntry')
    await p.fill('[name=area]', '尚未保存的草稿内容')
    await withDialogs(p, [{ action: 'dismiss' }], async () => {
      await p.click('nav a[href="#home"]')
    })
    assert.equal(await p.evaluate(() => location.hash), '#diary')
    assert.equal(await p.inputValue('[name=area]'), '尚未保存的草稿内容')
    await withDialogs(p, [{ action: 'accept' }], async () => {
      await p.click('nav a[href="#home"]')
    })
    await p.waitForFunction(() => location.hash === '#home')
    await go('diary')
    await p.waitForSelector('#secret')
    console.log('2-3. Same-hash protection, unsaved guard & backup hint OK')

    // Unlock with pw1 -> ICS DTEND & RFC5545 escaping & line folding
    await p.fill('#secret', pw1)
    await p.click('#unlock button')
    await p.waitForSelector('.entry h3')
    const icsDl = p.waitForEvent('download')
    await p.click('button[data-ics]')
    const icsRaw = fs.readFileSync(await (await icsDl).path(), 'utf8')
    const icsUnfolded = icsRaw.replace(/\r\n /g, '')
    assert(icsUnfolded.includes('DTSTART;VALUE=DATE:20270315'), 'DTSTART should be 20270315')
    assert(icsUnfolded.includes('DTEND;VALUE=DATE:20270316'), 'DTEND must be next day 20270316')
    assert(icsUnfolded.includes('左手背\\, 测试\\;甲\\\\乙'), 'ICS special chars must be escaped, got: ' + icsUnfolded.split('\r\n').filter(l => l.startsWith('SUMMARY')).join('|'))
    for (const line of icsRaw.split('\r\n')) {
      assert(Buffer.byteLength(line, 'utf8') <= 75, 'ICS line exceeds 75 bytes: ' + line)
    }

    // Change password inside unlocked vault (with show/hide toggle) then verify old fails & new works
    await p.click('.vault-settings summary')
    await p.fill('#newPw', pw2)
    await p.click('[data-pw-toggle="newPw"]')
    assert.equal(await p.getAttribute('#newPw', 'type'), 'text')
    await p.fill('#newPw2', pw2)
    await p.click('#changePwForm button[type="submit"]')
    await p.waitForFunction(() => document.querySelector('#journal [role="status"]')?.textContent.includes('密码已更新'))
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw1)
    await p.click('#unlock button')
    await p.waitForFunction(() => document.querySelector('#feedback')?.textContent.includes('无法'))
    await p.fill('#secret', pw2)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    console.log('ICS DTEND/escaping/folding & change-password OK')

    // 4. Photo compare dual-mode: exactly 2 <img>, overlay clip/slider/zoom, side-by-side, swap
    await p.click('#addEntry')
    await p.fill('[name=area]', '左手背第二次')
    await p.setInputFiles('[name=photo]', { name: 'b.png', mimeType: 'image/png', buffer: imgBuf })
    await p.click('#entryForm button[type="submit"]')
    await p.waitForFunction(() => document.querySelectorAll('.entry').length >= 2)
    // Make first entry earlier than today so chronological default A/B is deterministic
    await p.locator('[data-edit]').last().click()
    await p.fill('#entryForm [name=date]', '2026-12-01')
    await p.click('#entryForm button[type="submit"]')
    await p.waitForFunction(() => !document.querySelector('#entryForm'))
    await p.click('#comparePhotos')
    await p.waitForSelector('#photoCompare[open]')
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    assert.equal(await p.locator('#cmpLeft option').count(), 2)
    // Default A = earliest date, B = latest date
    assert((await p.innerText('#cmpCapL')).startsWith('A：2026-12-01'), 'photo A should default to earliest date, got ' + await p.innerText('#cmpCapL'))
    assert(!(await p.innerText('#cmpCapR')).includes('2026-12-01'), 'photo B should default to later date')

    // Overlay slider + zoom: B clipped to right of divider (A visible on left, B visible on right)
    await p.locator('#cmpSlider').evaluate(el => { el.value = '72'; el.dispatchEvent(new Event('input', { bubbles: true })) })
    const stStyle = await p.getAttribute('#cmpStage', 'style')
    assert(stStyle.includes('--pos: 72%') || stStyle.includes('--pos:72%'), 'slider should update --pos, got ' + stStyle)
    const clipB = await p.evaluate(() => getComputedStyle(document.querySelector('.cmp-cell-b')).clipPath)
    assert(clipB.includes('72%') && clipB.startsWith('inset('), 'B cell must clip away left 72% (showing B on right), got clip-path: ' + clipB)
    await p.click('[data-cmp-zoom="1"]')
    assert.equal((await p.innerText('#cmpZoomLabel')).trim(), '125%')
    assert.equal(await p.getAttribute('#cmpModeOverlay', 'aria-pressed'), 'true')
    // Active chip hovered must keep white text on green (regression test for specificity bug)
    await p.hover('#cmpModeOverlay')
    await p.waitForTimeout(260)
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#cmpModeOverlay')).color), 'rgb(255, 255, 255)')

    // Switch to side-by-side
    await p.click('#cmpModeSide')
    assert.equal(await p.locator('#cmpStage.side').count(), 1)
    assert.equal(await p.getAttribute('#cmpModeSide', 'aria-pressed'), 'true')
    assert(await p.locator('.cmp-slider-label').isHidden())
    assert.equal(await p.locator('#photoCompare img').count(), 2)

    // Swap A/B
    const lBefore = await p.inputValue('#cmpLeft'), rBefore = await p.inputValue('#cmpRight')
    await p.click('#cmpSwap')
    assert.equal(await p.inputValue('#cmpLeft'), rBefore)
    assert.equal(await p.inputValue('#cmpRight'), lBefore)
    assert.equal(await p.locator('#photoCompare img').count(), 2)
    await p.click('#closeCompare')
    await p.waitForFunction(() => !document.querySelector('#photoCompare').open)
    console.log('4. Dual-mode photo compare OK')

    // 5. Diary -> Visit summary bridge (locks diary, fills #note, keeps clean plain text)
    await p.click('.vault-settings summary')
    await withDialogs(p, [{ action: 'accept' }], async () => {
      await p.click('#sendToVisit')
    })
    await p.waitForFunction(() => location.hash === '#visit')
    await p.waitForSelector('#note')
    const bridged = await p.inputValue('#note')
    assert(bridged.includes('【日记复诊摘要') && bridged.includes('左手背第二次'), 'bridged summary must appear in #note')
    assert(!bridged.includes('data:image'), 'bridged summary must not contain image data URLs')
    await go('diary')
    await p.waitForSelector('#secret')
    console.log('5. Diary -> visit summary bridge OK')

    // 6. Visit priority list: local updates without scroll jump or focus loss, ordering, custom move/delete, treat picker stays
    await go('visit')
    await p.click('#pickStarter')
    assert.match(await p.innerText('#count'), /已选 5/)
    await p.fill('#customQInput', '备孕期间能否做局部光疗？')
    await p.evaluate(() => window.scrollTo(0, 500))
    await p.click('#addCustomQ')
    assert.match(await p.innerText('#count'), /已选 6/)
    assert(await p.evaluate(() => window.scrollY) > 200, 'adding custom question must not jump scroll back to top')
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'customQInput', 'custom input should keep focus after add')
    assert.equal(await p.inputValue('#customQInput'), '')

    // Enter key also adds custom question without form navigation
    await p.fill('#customQInput', '家用光疗仪怎么选？')
    await p.keyboard.press('Enter')
    assert.match(await p.innerText('#count'), /已选 7/)

    // Move first built-in question down one -> custom & next item order changes without render
    await p.locator('#priorityBox [data-pmove][data-step="1"]').first().click()
    const firstPqText = await p.locator('#priorityBox .pq-text').first().innerText()
    assert(!firstPqText.includes('我的白斑属于哪种类型'), 'first built-in question should have moved down')

    // Remove an item directly from priority list via 移除
    const checkedBefore = await p.locator('input[data-id]:checked').count()
    await p.locator('#priorityBox [data-unsel]').first().click()
    assert.equal(await p.locator('input[data-id]:checked').count(), checkedBefore - 1)
    assert.equal(await p.locator('#priorityBox .pq-item').count(), 6)

    // Treatment options live in a persistent picker (all 10 always in DOM, unchecking doesn't remove)
    assert.equal(await p.locator('#treatQPicker input[data-id]').count(), 10)
    await p.click('#treatQSummary')
    await p.locator('#treatQPicker input[data-id="12"]').check()
    assert((await p.locator('#priorityBox').innerText()).includes('UVB'))
    await p.locator('#treatQPicker input[data-id="12"]').uncheck()
    assert.equal(await p.locator('#treatQPicker input[data-id="12"]').count(), 1, 'treatment question checkbox must stay in DOM when unchecked')

    // Move custom question (data-cmove) down -> second custom appears before first in priority list & export
    const stripTag = s => s.replace(/\s*自定义\s*$/, '').trim()
    const customBefore = (await p.locator('#priorityBox .pq-custom .pq-text').allInnerTexts()).map(stripTag)
    await p.locator('#priorityBox .pq-custom [data-cmove][data-step="1"]').first().click()
    const customAfter = (await p.locator('#priorityBox .pq-custom .pq-text').allInnerTexts()).map(stripTag)
    assert.equal(customAfter[0], customBefore[1])
    assert.equal(customAfter[1], customBefore[0])

    // Reload keeps priority order, custom questions and note via sessionStorage
    await p.reload()
    await p.waitForSelector('#priorityBox .pq-item')
    const customReload = (await p.locator('#priorityBox .pq-custom .pq-text').allInnerTexts()).map(stripTag)
    assert.deepEqual(customReload, customAfter, 'custom order must persist across reload')
    assert.match(await p.innerText('#count'), /已选 6/)
    const dlTxt = p.waitForEvent('download')
    await p.click('#save')
    const txt = fs.readFileSync(await (await dlTxt).path(), 'utf8')
    assert(txt.includes(customAfter[0]), 'export must include custom question: ' + customAfter[0])
    assert(txt.includes('【日记复诊摘要'), 'export must include bridged summary in note')
    console.log('6. Priority visit list OK')

    // 7. Forgot-password erase: double confirmation, wrong word aborts, right word wipes vault and allows fresh create
    await go('diary')
    await p.fill('#secret', pw2)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.click('#journal details summary')
    await withDialogs(p, [{ action: 'accept' }, { action: 'accept', text: '随便输入' }], async () => {
      await p.click('#forgotErase')
    })
    assert((await p.innerText('#journal h2')).includes('解锁日记'), 'wrong confirmation word must NOT erase vault')
    await withDialogs(p, [{ action: 'dismiss' }], async () => {
      await p.click('#forgotErase')
    })
    assert((await p.innerText('#journal h2')).includes('解锁日记'), 'cancelled confirm must NOT erase vault')
    // Data must still be intact and unlockable with pw2 after aborted erase
    await p.fill('#secret', pw2)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert(await p.locator('.entry').count() >= 2, 'entries must survive cancelled erase')
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.click('#journal details summary')
    await withDialogs(p, [{ action: 'accept' }, { action: 'accept', text: '清除' }], async () => {
      await p.click('#forgotErase')
    })
    await p.waitForFunction(() => document.querySelector('#journal')?.textContent.includes('创建私人日记'))
    // Fresh vault can now be created cleanly
    await p.fill('#secret', pw1)
    await p.fill('#repeat', pw1)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert((await p.innerText('#journal')).includes('尚无记录'))
    await p.click('#lock')
    await p.waitForSelector('#secret')
    console.log('7. Forgot-password erase OK')

    // 8. Narrow viewport overflow checks (320px & 390px) across new components
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 844 })
      for (const k of ['home', 'visit', 'about', 'treatment', 'trials']) {
        await go(k)
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${k} overflows at ${w}px`)
      }
      await go('visit')
      await p.click('#pickStarter')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `visit priority list overflows at ${w}px`)
      await p.keyboard.press('Control+k')
      await p.fill('#search input', '光疗')
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `search dialog overflows at ${w}px`)
      await p.keyboard.press('Escape')
    }
    console.log('8. Narrow viewport overflow checks OK')

    assert.deepEqual(network, [], 'no external HTTP requests allowed')
    assert.deepEqual(errors, [], 'no console/page errors allowed')
    console.log('ALL V4 UPGRADES VERIFIED OK (' + (process.env.GUIDE_FILE || 'index.html') + ')')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
