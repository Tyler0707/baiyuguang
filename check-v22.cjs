// Automated end-to-end verification for v22: persistent backup-freshness tracking.
// The stored vault record carries non-sensitive modifiedAt / lastBackupAt metadata so the
// "unbacked changes" hint survives reloads and shows the last export date.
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

    const readRecord = () => p.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('baiyuguang-diary-v1')
      rq.onsuccess = () => {
        try {
          const db = rq.result
          const g = db.transaction('vault', 'readonly').objectStore('vault').get('main')
          g.onsuccess = () => { const r = g.result; db.close(); res(r ? { format: r.format, salt: r.salt, iv: r.iv, body: r.body, modifiedAt: r.modifiedAt, lastBackupAt: r.lastBackupAt } : null) }
          g.onerror = () => { db.close(); rej(g.error) }
        } catch (e) { rej(e) }
      }
      rq.onerror = () => rej(rq.error)
    }))
    const waitRec = async (fn, label) => {
      for (let i = 0; i < 80; i++) {
        const r = await readRecord()
        if (r && fn(r)) return r
        await p.waitForTimeout(100)
      }
      throw new Error('record wait failed: ' + label)
    }

    await p.goto(base + '#diary')
    await p.waitForSelector('#secret')
    const pw = 'v22-backup-freshness-passphrase'
    await p.fill('#secret', pw)
    await p.fill('#repeat', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    const today = await p.evaluate(() => ui.todayStr())

    const addEntry = async (area, note) => {
      const before = await p.locator('#timeline .entry').count()
      await p.click('#addEntry')
      await p.fill('#entryForm [name=area]', area)
      await p.fill('#entryForm [name=note]', note)
      await p.click('#entryForm button[type="submit"]')
      await p.waitForFunction(b => document.querySelectorAll('#timeline .entry').length === b + 1 && !document.querySelector('#entryForm'), before)
    }
    const exportBackup = async () => {
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#archive')])
      return { name: dl.suggestedFilename(), json: JSON.parse(fs.readFileSync(await dl.path(), 'utf8')) }
    }

    // ---------- 1. First entry -> never-backed-up hint & metadata ----------
    await addEntry('左手手背', '第一次记录')
    assert.equal(await p.isVisible('#backupHint'), true, 'backup hint visible after first save')
    assert((await p.textContent('#backupHint')).includes('还没有导出过加密备份'), 'hint says no backup yet: ' + await p.textContent('#backupHint'))
    let rec = await readRecord()
    assert(typeof rec.modifiedAt === 'string' && !isNaN(new Date(rec.modifiedAt).getTime()), 'modifiedAt ISO stamped on save')
    assert.equal(rec.lastBackupAt, undefined, 'no lastBackupAt before first export')

    // ---------- 2. Export stamps lastBackupAt without re-encrypting ----------
    const bkp1 = await exportBackup()
    assert.equal(bkp1.name, `白与光-加密备份-${today}.json`, 'backup filename')
    assert(typeof bkp1.json.lastBackupAt === 'string' && !isNaN(new Date(bkp1.json.lastBackupAt).getTime()), 'backup carries lastBackupAt')
    assert.equal(bkp1.json.modifiedAt, rec.modifiedAt, 'backup keeps modifiedAt')
    assert.equal(bkp1.json.body, rec.body, 'export does not re-encrypt ciphertext')
    assert.equal(bkp1.json.iv, rec.iv, 'export keeps the same IV')
    assert(new Date(bkp1.json.lastBackupAt).getTime() >= new Date(bkp1.json.modifiedAt).getTime(), 'lastBackupAt >= modifiedAt')
    await p.waitForFunction(() => document.querySelector('#backupHint')?.hidden === true)
    rec = await waitRec(r => r.lastBackupAt === bkp1.json.lastBackupAt, 'lastBackupAt persisted')
    assert.equal(rec.body, bkp1.json.body, 'ciphertext unchanged by export')
    assert.equal(rec.modifiedAt, bkp1.json.modifiedAt)

    // ---------- 3. Reload with no changes -> clean, hint stays hidden ----------
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), false, 'no hint after reload when backup is fresh')
    assert.equal((await p.locator('#backupHint').textContent()).includes(`自上次导出备份（${today}）`), true, 'hint text carries last backup date')

    // ---------- 4. New change -> hint persists across reload (the key fix) ----------
    await addEntry('面部', '第二次记录')
    assert.equal(await p.isVisible('#backupHint'), true, 'hint visible after new change')
    let hintTxt = await p.textContent('#backupHint')
    assert(hintTxt.includes(`自上次导出备份（${today}）后又有新改动尚未备份`), 'hint shows last backup date: ' + hintTxt)
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), true, 'unbacked hint survives reload')
    hintTxt = await p.textContent('#backupHint')
    assert(hintTxt.includes(`自上次导出备份（${today}）后又有新改动尚未备份`), 'hint still shows last backup date after reload: ' + hintTxt)

    // ---------- 5. Export again clears and advances lastBackupAt ----------
    const bkp2 = await exportBackup()
    assert(new Date(bkp2.json.lastBackupAt).getTime() > new Date(bkp1.json.lastBackupAt).getTime(), 'second export advances lastBackupAt')
    await p.waitForFunction(() => document.querySelector('#backupHint')?.hidden === true)
    rec = await waitRec(r => r.lastBackupAt === bkp2.json.lastBackupAt, 'second backup persisted')

    // ---------- 6. Lock-screen export also stamps lastBackupAt ----------
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.click('#journal summary')
    const bkp3 = await exportBackup()
    assert(typeof bkp3.json.lastBackupAt === 'string' && new Date(bkp3.json.lastBackupAt).getTime() >= new Date(bkp2.json.lastBackupAt).getTime(), 'lock-screen export stamps fresh lastBackupAt')
    await waitRec(r => r.lastBackupAt === bkp3.json.lastBackupAt, 'lock-screen backup persisted')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), false, 'fresh after lock-screen export')

    // ---------- 7. Legacy vault record without metadata still unlocks & prompts backup ----------
    await p.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('baiyuguang-diary-v1')
      rq.onsuccess = () => {
        const db = rq.result, tx = db.transaction('vault', 'readwrite'), st = tx.objectStore('vault')
        const g = st.get('main')
        g.onsuccess = () => { const r = g.result; delete r.modifiedAt; delete r.lastBackupAt; st.put(r, 'main') }
        tx.oncomplete = () => { db.close(); res() }
        tx.onerror = () => { db.close(); rej(tx.error) }
      }
      rq.onerror = () => rej(rq.error)
    }))
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), true, 'legacy vault prompts for a first backup')
    assert((await p.textContent('#backupHint')).includes('还没有导出过加密备份'), 'legacy vault hint wording')
    assert.equal(await p.locator('#timeline .entry').count(), 2, 'legacy record still decrypts')
    const bkp4 = await exportBackup()
    assert(typeof bkp4.json.lastBackupAt === 'string', 'export after legacy migration stamps lastBackupAt')
    await p.waitForFunction(() => document.querySelector('#backupHint')?.hidden === true)
    await waitRec(r => r.lastBackupAt === bkp4.json.lastBackupAt && typeof r.modifiedAt !== 'string', 'legacy export keeps missing modifiedAt but stamps backup')
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#secret')
    await p.fill('#secret', pw)
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), false, 'legacy vault clean after export')

    // ---------- 8. Password change keeps lastBackupAt and marks new modification ----------
    const beforePwChange = await readRecord()
    await p.click('.vault-settings summary')
    await p.fill('#newPw', 'v22-new-passphrase-2026')
    await p.fill('#newPw2', 'v22-new-passphrase-2026')
    await p.click('#changePwForm button[type="submit"]')
    await p.waitForFunction(() => document.querySelector('#backupHint') && !document.querySelector('#backupHint').hidden)
    rec = await waitRec(r => r.iv !== beforePwChange.iv, 'password change re-sealed')
    assert.equal(rec.lastBackupAt, beforePwChange.lastBackupAt, 'password change keeps lastBackupAt')
    assert(typeof rec.modifiedAt === 'string' && (!beforePwChange.modifiedAt || new Date(rec.modifiedAt).getTime() >= new Date(beforePwChange.modifiedAt).getTime()), 'password change bumps modifiedAt')
    assert((await p.textContent('#backupHint')).includes('自上次导出备份'), 'hint shows after password change')
    await p.click('#lock')
    await p.waitForSelector('#secret')
    await p.fill('#secret', 'v22-new-passphrase-2026')
    await p.click('#unlock button')
    await p.waitForSelector('#addEntry')
    assert.equal(await p.isVisible('#backupHint'), true, 're-encrypted vault still unbacked after relock')

    assert.deepEqual(errors, [], 'no page errors / console errors: ' + errors.join(' | '))
    assert.deepEqual(network, [], 'no external HTTP requests: ' + network.join(' | '))
    console.log(`v22 (${process.env.GUIDE_FILE || 'index.html'}) ALL OK: persistent backup freshness (modifiedAt/lastBackupAt), lock-screen stamp, legacy migration, password change`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) })
