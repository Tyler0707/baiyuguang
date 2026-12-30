// Automated end-to-end verification for v17: 按部位汇总 view print / save-as-PDF and plaintext .txt export.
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
    const pw = 'v17-area-passphrase-2026'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const today = await p.evaluate(() => ui.todayStr())

    const photoBuf = await p.evaluate(() => {
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200
      const g = cv.getContext('2d'); g.fillStyle = '#c98b6b'; g.fillRect(0, 0, 300, 200)
      return cv.toDataURL('image/png').split(',')[1]
    }).then(s => Buffer.from(s, 'base64'))

    const addEntry = async ({ type = '日常变化', area, date, note = '', cost = '', next = '', photo = false }) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.selectOption('#entryForm [name=type]', type)
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=date]', date)
      await p.fill('#entryForm [name=note]', note)
      if (cost !== '') await p.fill('#entryForm [name=cost]', String(cost))
      if (next) await p.fill('#entryForm [name=next]', next)
      if (photo) await p.setInputFiles('#entryForm [name=photo]', { name: 'p.png', mimeType: 'image/png', buffer: photoBuf })
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    // 左手手背: 9 entries (oldest falls outside the 8-item list), costs 120 + 40.5 + 15 = 175.5, one photo, one next date
    await addEntry({ type: '日常变化', area: '左手手背', date: '2026-10-01', note: 'A-最早-隐藏' })
    await addEntry({ type: '复诊', area: '左手手背', date: '2026-10-15', cost: 120, note: 'A-复诊-继续外用药' })
    await addEntry({ type: '治疗', area: '左手手背', date: '2026-11-01', cost: 40.5, note: 'A-308' })
    await addEntry({ area: '左手手背', date: '2026-11-10', note: 'A-11-10' })
    await addEntry({ area: '左手手背', date: '2026-11-20', note: 'A-11-20' })
    await addEntry({ area: '左手手背', date: '2026-12-01', note: 'A-12-01' })
    await addEntry({ type: '费用', area: '左手手背', date: '2026-12-10', cost: 15, note: 'A-停车费' })
    await addEntry({ type: '治疗', area: '左手手背', date: '2026-12-20', note: 'A-12-20', next: '2027-01-20', photo: true })
    await addEntry({ area: '左手手背', date: '2026-12-28', note: 'A-12-28' })
    // 面部: 2 entries, cost 70, no photo
    await addEntry({ type: '治疗', area: '面部', date: '2026-12-05', cost: 70, note: 'B-12-05' })
    await addEntry({ area: '面部', date: '2026-12-22', note: 'B-12-22' })
    const bodyBefore = await readVaultBody()

    // ---------- 1. Area view header & groups ----------
    await p.click('#diaryViewChips [data-dview="area"]')
    assert.equal(await p.isVisible('#areaSummary'), true)
    assert.equal(await p.isVisible('#timeline'), false, 'timeline hidden in area view')
    assert.equal(await p.isVisible('#diaryFilterFoot'), false, 'timeline filter foot hidden in area view')
    assert((await p.textContent('.area-tools-note')).includes('按部位聚合全部 2 个部位（仅本机解锁内存统计，不上传）。'))
    assert.equal((await p.textContent('#printAreaBtn')).trim(), '打印 / 存为 PDF')
    assert.equal((await p.textContent('#exportAreaTxt')).trim(), '导出部位小结 .txt')
    for (const sel of ['#printAreaBtn', '#exportAreaTxt']) {
      const b = await p.locator(sel).boundingBox()
      assert(b && b.height >= 44, `${sel} touch target >= 44px`)
    }
    const areaTitles = await p.evaluate(() => [...document.querySelectorAll('#areaSummary .area-group h3')].map(h => h.textContent))
    assert.deepEqual(areaTitles, ['左手手背', '面部'], 'area groups ordered by latest date desc')

    // ---------- 2. Print / save-as-PDF ----------
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.onbeforeprint() } })
    await p.click('#printAreaBtn')
    assert.equal(await p.evaluate(() => window.__printed), 1, 'window.print called from area view')
    const paper = await p.textContent('pre#paper')
    assert(paper.startsWith(`白与光 · 私人部位随访小结（打印日期：${today}）`), 'area print header: ' + paper.slice(0, 40))
    assert(paper.includes('说明：本页为本人主动整理打印的未加密明文记录，不含照片原图（带图记录仅标注「（附照片）」，原图仍在加密日记内）。'))
    assert(paper.includes('共 2 个部位、11 条记录，累计支出 ¥245.5，照片 1 张（仅存于本机日记内）'), 'area print totals')
    assert(paper.includes('【左手手背】') && paper.includes('【面部】'))
    assert(paper.includes('共 9 次记录（2026-10-01 至 2026-12-28），累计支出 ¥175.5，下次复诊 2027-01-20，照片 1 张'), 'group A header')
    assert(paper.includes('共 2 次记录（2026-12-05 至 2026-12-22），累计支出 ¥70，暂无照片'), 'group B header')
    const iA = paper.indexOf('【左手手背】'), iB = paper.indexOf('【面部】')
    assert(iA > 0 && iB > iA, 'group A before group B')
    const aLines = paper.slice(iA, iB)
    assert(aLines.includes('- 2026-12-28｜日常变化：A-12-28') && aLines.includes('- 2026-12-20｜治疗：A-12-20（附照片）'), 'group A items & photo marker')
    assert(aLines.includes('- 2026-12-10｜费用：A-停车费（¥15）') && aLines.includes('- 2026-10-15｜复诊：A-复诊-继续外用药（¥120）'), 'group A costs & notes')
    assert(aLines.includes('（其余 1 条见日记原文）'), 'group A overflow line')
    assert(!paper.includes('A-最早-隐藏'), '9th item not listed in print')
    const o0 = aLines.indexOf('A-12-28'), o1 = aLines.indexOf('A-12-20'), o2 = aLines.indexOf('A-12-01'), o3 = aLines.indexOf('A-复诊-继续外用药')
    assert(o0 > 0 && o1 > o0 && o2 > o1 && o3 > o2, 'group items newest first')
    assert(paper.includes('- 2026-12-05｜治疗：B-12-05（¥70）') && paper.includes('- 2026-12-22｜日常变化：B-12-22'))
    assert(paper.endsWith('本记录仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。'), 'area print disclaimer')
    assert(!paper.includes('data:image'), 'no photo data in area print')
    // native print in area view follows the area hook
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人部位随访小结'), 'beforeprint follows area view')

    // ---------- 3. Hook follows each view ----------
    await p.click('#diaryViewChips [data-dview="timeline"]')
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗时间线'), 'hook back to timeline')
    await p.click('#diaryViewChips [data-dview="cost"]')
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人治疗费用明细'), 'hook follows cost view')
    await p.click('#diaryViewChips [data-dview="area"]')
    await p.evaluate(() => window.onbeforeprint())
    assert((await p.textContent('pre#paper')).startsWith('白与光 · 私人部位随访小结'), 'hook back to area view')

    // ---------- 4. Plaintext .txt export ----------
    const dls = []
    p.on('download', d => dls.push(d.suggestedFilename()))
    let cancelMsg = ''
    p.once('dialog', d => { cancelMsg = d.message(); d.dismiss() })
    await p.click('#exportAreaTxt')
    await p.waitForTimeout(400)
    assert.equal(dls.length, 0, 'dismissing area txt confirm downloads nothing')
    assert(cancelMsg.includes('未加密') && cancelMsg.includes('2 个部位'), 'area txt confirm warns plaintext & count: ' + cancelMsg)
    assert((await p.evaluate(() => document.body.innerText)).includes('已取消导出'), 'area txt cancel toast shown')
    let okMsg = ''
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      (async () => { p.once('dialog', d => { okMsg = d.message(); d.accept() }); await p.click('#exportAreaTxt') })()
    ])
    assert(okMsg.includes('未加密'), 'accept confirm message')
    assert.equal(dl.suggestedFilename(), `白与光-部位随访小结-${today}.txt`, 'area txt filename')
    const buf = fs.readFileSync(await dl.path())
    assert(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, 'area txt has UTF-8 BOM')
    const txt = buf.toString('utf8').replace(/^\ufeff/, '')
    assert(txt.startsWith(`白与光 · 私人部位随访小结（导出日期：${today}）`), 'area txt header')
    assert(txt.includes('说明：本文件为本人主动导出的未加密明文记录，不含照片原图（带图记录仅标注「（附照片）」）。'))
    assert(txt.includes('共 2 个部位、11 条记录，累计支出 ¥245.5，照片 1 张（仅存于本机日记内）'))
    assert(txt.includes('【左手手背】') && txt.includes('- 2026-12-20｜治疗：A-12-20（附照片）') && txt.includes('（其余 1 条见日记原文）'))
    assert(txt.includes('【面部】') && txt.includes('- 2026-12-05｜治疗：B-12-05（¥70）'))
    assert(txt.endsWith('本记录仅供个人复诊沟通参考，具体用药与光疗安排以医生处方和医嘱为准。'), 'area txt disclaimer')
    assert(!txt.includes('A-最早-隐藏') && !txt.includes('data:image'), 'area txt excludes 9th item and image data')
    assert((await p.evaluate(() => document.body.innerText)).includes('部位小结已导出为 .txt'), 'area txt success toast')
    assert.equal(await readVaultBody(), bodyBefore, 'area print/export never rewrites vault')
    await p.click('#printAreaBtn')
    assert.equal(await p.evaluate(() => window.__printed), 2, 'area print works again after view round-trip')

    // ---------- 5. Responsive 390 / 320 in area view ----------
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: 844 })
      await p.waitForTimeout(180)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `area view no horizontal overflow at ${w}px`)
      for (const sel of ['#printAreaBtn', '#exportAreaTxt']) {
        const b = await p.locator(sel).boundingBox()
        assert(b && b.height >= 44, `${sel} >= 44px at ${w}px`)
        assert(b.x >= 0 && b.x + b.width <= w + 1, `${sel} within viewport at ${w}px`)
      }
    }

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v17 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: area summary print/PDF & txt export, hook views, vault, responsive`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
