// Reusable UI primitives inspired by Sonner, cmdk, NumberFlow, and Dropzone
// Zero external dependencies so the offline single-file edition keeps working.

const ui = (() => {
  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Local calendar date helpers (avoid UTC ISO shifting dates in UTC+8 mornings)
  function todayStr(d = new Date()) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  }

  // 1. Sonner-style stacked toast notifications
  let toastHost = null
  function ensureToastHost() {
    if (toastHost && toastHost.isConnected) return toastHost
    toastHost = document.createElement('div')
    toastHost.id = 'toast-host'
    toastHost.className = 'toast-host'
    toastHost.setAttribute('aria-live', 'polite')
    toastHost.setAttribute('aria-atomic', 'false')
    document.body.appendChild(toastHost)
    return toastHost
  }

  const toastIcons = {
    success: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="m6.5 10.2 2.3 2.3 4.7-4.8"/></svg>',
    error: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M10 6.5v4.2M10 13.7h.01"/></svg>',
    info: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M10 9v4.5M10 6.3h.01"/></svg>',
    loading: '<svg class="spin" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 2a8 8 0 1 0 8 8"/></svg>'
  }

  function toast(message, opts = {}) {
    const { type = 'info', description = '', duration = 3600, action = null, id = null } = opts
    const host = ensureToastHost()
    let el = id ? host.querySelector(`[data-toast-id="${id}"]`) : null
    if (!el) {
      el = document.createElement('div')
      el.className = 'toast'
      if (id) el.dataset.toastId = id
      host.appendChild(el)
      // Keep at most 4 visible toasts
      const all = [...host.querySelectorAll('.toast:not(.leaving)')]
      if (all.length > 4) dismissToast(all[0])
    }
    el.setAttribute('role', type === 'error' ? 'alert' : 'status')
    if (el._timer) { clearTimeout(el._timer); el._timer = null }
    el.className = `toast toast-${type}`
    el.innerHTML = `<span class="toast-icon" aria-hidden="true">${toastIcons[type] || toastIcons.info}</span>`
      + `<div class="toast-body"><div class="toast-title"></div>${description ? '<div class="toast-desc"></div>' : ''}</div>`
      + (action ? `<button type="button" class="toast-action"></button>` : '')
      + `<button type="button" class="toast-close" aria-label="关闭通知">×</button>`
    el.querySelector('.toast-title').textContent = message
    if (description) el.querySelector('.toast-desc').textContent = description
    if (action) {
      const actBtn = el.querySelector('.toast-action')
      actBtn.textContent = action.label
      actBtn.onclick = () => { action.onClick(); dismissToast(el) }
    }
    el.querySelector('.toast-close').onclick = () => dismissToast(el)

    let remaining = duration
    let started = Date.now()
    const schedule = () => {
      if (duration <= 0 || type === 'loading') return
      started = Date.now()
      el._timer = setTimeout(() => dismissToast(el), remaining)
    }
    el.onmouseenter = () => {
      if (el._timer) { clearTimeout(el._timer); el._timer = null; remaining = Math.max(800, remaining - (Date.now() - started)) }
    }
    el.onmouseleave = schedule
    requestAnimationFrame(() => el.classList.add('in'))
    schedule()
    return el
  }

  function dismissToast(el) {
    if (!el || el.classList.contains('leaving')) return
    if (el._timer) clearTimeout(el._timer)
    el.classList.add('leaving')
    el.classList.remove('in')
    setTimeout(() => el.remove(), reducedMotion() ? 0 : 220)
  }

  // 2. NumberFlow-style smooth numeric transition
  function animateNumber(el, target, opts = {}) {
    if (!el) return
    const { prefix = '', suffix = '', decimals = 0, duration = 360 } = opts
    const to = Number(target)
    if (!Number.isFinite(to)) return
    const prev = el.dataset.numVal !== undefined ? Number(el.dataset.numVal) : to
    el.dataset.numVal = String(to)
    const fmt = v => prefix + (decimals > 0 ? v.toFixed(decimals) : String(Math.round(v))) + suffix
    if (reducedMotion() || prev === to || !Number.isFinite(prev)) {
      el.textContent = fmt(to)
      return
    }
    const start = performance.now()
    const ease = t => 1 - Math.pow(1 - t, 3)
    if (el._raf) cancelAnimationFrame(el._raf)
    const step = now => {
      const p = Math.min(1, (now - start) / duration)
      el.textContent = fmt(prev + (to - prev) * ease(p))
      if (p < 1) el._raf = requestAnimationFrame(step)
      else { el.textContent = fmt(to); el._raf = null }
    }
    el._raf = requestAnimationFrame(step)
  }

  // 3. Dropzone enhancement for <input type="file">
  function bindDropzone(zone, opts = {}) {
    if (!zone) return
    const input = zone.querySelector('input[type="file"]')
    const meta = zone.querySelector('.dz-meta')
    const preview = zone.querySelector('.dz-preview')
    if (!input) return

    const updateInfo = file => {
      if (!file) {
        if (meta) meta.textContent = opts.emptyText || '支持点击选择或直接拖拽文件到此处'
        if (preview) { preview.innerHTML = ''; preview.hidden = true }
        zone.classList.remove('has-file')
        return
      }
      zone.classList.add('has-file')
      const kb = file.size < 1048576 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1048576).toFixed(2)} MB`
      if (meta) meta.textContent = `已选择：${file.name}（${kb}）`
      if (preview && /^image\//.test(file.type)) {
        const url = URL.createObjectURL(file)
        preview.innerHTML = `<img alt="已选照片预览" src="${url}">`
        preview.hidden = false
        preview.querySelector('img').onload = () => URL.revokeObjectURL(url)
      }
    }

    input.addEventListener('change', () => {
      if (input.files.length) input._droppedFile = null
      updateInfo(input.files[0] || input._droppedFile)
    })
    ;['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => {
      e.preventDefault(); zone.classList.add('dragover')
    }))
    ;['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => {
      e.preventDefault(); zone.classList.remove('dragover')
    }))
    zone.addEventListener('drop', e => {
      const file = e.dataTransfer?.files?.[0]
      if (!file) return
      let assigned = false
      try {
        const dt = new DataTransfer()
        dt.items.add(file)
        input.files = dt.files
        assigned = input.files.length > 0
      } catch {}
      if (!assigned) {
        try { input.value = '' } catch {}
        input._droppedFile = file
      }
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  // 4. Embla-like smooth horizontal card carousel (scroll-snap + controls)
  function bindCarousel(root) {
    if (!root) return
    const track = root.querySelector('.carousel-track')
    const slides = [...root.querySelectorAll('.carousel-slide')]
    const prev = root.querySelector('[data-dir="prev"]')
    const next = root.querySelector('[data-dir="next"]')
    const dots = root.querySelector('.carousel-dots')
    if (!track || slides.length < 2) return

    let active = 0
    if (dots) {
      dots.innerHTML = slides.map((_, i) => `<button type="button" class="carousel-dot" aria-label="第 ${i + 1} 张" aria-current="${i === 0 ? 'true' : 'false'}" data-slide="${i}"></button>`).join('')
    }

    const syncDots = idx => {
      active = idx
      if (!dots) return
      dots.querySelectorAll('.carousel-dot').forEach((d, i) => d.setAttribute('aria-current', i === active ? 'true' : 'false'))
    }

    const go = idx => {
      const target = (idx + slides.length) % slides.length
      syncDots(target)
      track.scrollTo({ left: slides[target].offsetLeft - track.offsetLeft, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }

    if (prev) prev.onclick = () => go(active - 1)
    if (next) next.onclick = () => go(active + 1)
    if (dots) dots.onclick = e => {
      const b = e.target.closest('[data-slide]')
      if (b) go(+b.dataset.slide)
    }

    let scrollTimer
    track.addEventListener('scroll', () => {
      clearTimeout(scrollTimer)
      scrollTimer = setTimeout(() => {
        const center = track.scrollLeft + track.clientWidth / 2
        let best = 0, dist = Infinity
        slides.forEach((s, i) => {
          const d = Math.abs((s.offsetLeft - track.offsetLeft + s.clientWidth / 2) - center)
          if (d < dist) { dist = d; best = i }
        })
        syncDots(best)
      }, 60)
    }, { passive: true })
  }

  // 5. Scroll progress bar, sticky header elevation, and Back-to-Top button
  function initChrome() {
    const header = document.querySelector('header')
    let bar = document.getElementById('read-progress')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'read-progress'
      bar.setAttribute('aria-hidden', 'true')
      document.body.prepend(bar)
    }
    let topBtn = document.getElementById('backTop')
    if (!topBtn) {
      topBtn = document.createElement('button')
      topBtn.id = 'backTop'
      topBtn.type = 'button'
      topBtn.setAttribute('aria-label', '返回顶部')
      topBtn.title = '返回顶部'
      topBtn.textContent = '↑'
      topBtn.onclick = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
      document.body.appendChild(topBtn)
    }
    const onScroll = () => {
      const y = window.scrollY
      if (header) header.classList.toggle('scrolled', y > 8)
      topBtn.classList.toggle('show', y > 460)
      const h = document.documentElement.scrollHeight - window.innerHeight
      bar.style.transform = `scaleX(${h > 240 ? Math.min(1, Math.max(0, y / h)) : 0})`
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
  }

  function isValidYmd(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
    const [y, m, d] = s.split('-').map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  }

  function buildIcs({ date, title = '皮肤科复诊提醒', description = '记得携带就诊清单与既往检查记录。', alarmText = '明天有皮肤科复诊，请确认就诊清单与病历资料' }) {
    if (!isValidYmd(date)) return ''
    const [y, m, d] = date.split('-').map(Number)
    const pad = n => String(n).padStart(2, '0')
    const dt = `${y}${pad(m)}${pad(d)}`
    const end = new Date(Date.UTC(y, m - 1, d + 1))
    const nextDt = `${end.getUTCFullYear()}${pad(end.getUTCMonth() + 1)}${pad(end.getUTCDate())}`
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    const escIcs = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
    const enc = new TextEncoder()
    const fold = line => {
      const out = []; let cur = '', bytes = 0
      for (const ch of line) { const b = enc.encode(ch).length; if (bytes + b > 73) { out.push(cur); cur = ' ' + ch; bytes = 1 + b } else { cur += ch; bytes += b } }
      out.push(cur); return out.join('\r\n')
    }
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BaiYuGuang//Followup//CN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', `UID:byg-${dt}-${Math.random().toString(36).slice(2, 8)}@local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${dt}`, `DTEND;VALUE=DATE:${nextDt}`,
      fold('SUMMARY:' + escIcs(title)),
      fold('DESCRIPTION:' + escIcs(description)),
      'BEGIN:VALARM', 'ACTION:DISPLAY', fold('DESCRIPTION:' + escIcs(alarmText)), 'TRIGGER:-P1D', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n') + '\r\n'
  }

  function downloadIcs(opts = {}) {
    const ics = buildIcs(opts)
    if (!ics) return false
    const link = document.createElement('a')
    link.download = opts.filename || `复诊提醒-${opts.date}.ics`
    link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return true
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext !== false) { await navigator.clipboard.writeText(text); return true }
      throw new Error('fallback')
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
        document.body.appendChild(ta); ta.select()
        const ok = document.execCommand('copy'); ta.remove()
        return ok
      } catch { return false }
    }
  }

  return { toast, dismissToast, animateNumber, bindDropzone, bindCarousel, initChrome, todayStr, isValidYmd, buildIcs, downloadIcs, copyText }
})()
