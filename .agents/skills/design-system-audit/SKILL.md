---
name: design-system-audit
description: >-
  Enforce the 「白与光」 DESIGN.md design system (Apple HIG + Material Design 3 + 4px/8px spacing tokens),
  component reuse patterns (cmdk, Sonner, NumberFlow, Dropzone, Carousel), and mandatory Playwright
  screenshot visual verification before finishing any frontend change.
---

# Design System & Visual Audit Workflow

Use this skill whenever creating or modifying any HTML, CSS, or UI JavaScript in `vitiligo-guide` (or adapting the same workflow to other frontend projects).

## Step 1: Read the Single Source of Truth
1. Before writing any CSS or markup, read `DESIGN.md` at the repository root.
2. Check existing tokens in `style.css` (`:root`) and existing reusable primitives in `ui.js` (`ui.toast`, `ui.animateNumber`, `ui.bindDropzone`, `ui.bindCarousel`, `ui.initChrome`).
3. Never invent ad-hoc spacing, radius, color, or font-size values when a token exists. Stick strictly to the 4px/8px spacing scale (`--space-1` to `--space-16`) and semantic color/radius tokens.

## Step 2: Reuse & Harmonize Components
- **Command search**: Extend the `#search` cmdk-style modal rather than adding separate search boxes.
- **Notifications**: Use `ui.toast(title, { type, description, action, id })` instead of raw `alert()` or silent state changes. Pass a stable `id` (e.g. `id: 'diary-save'`) for repeated identical confirmations so they refresh one toast instead of stacking duplicates.
- **Live numbers**: Use `ui.animateNumber(el, value, opts)` with `tabular-nums` for dynamic counts and totals.
- **File uploads**: Wrap `<input type="file">` inside `.dropzone` and bind `ui.bindDropzone(...)`.
- **Grid safety**: Any flex/scroll container (such as carousels or code blocks) placed inside a CSS Grid child must have `min-width: 0` on the grid item to prevent 320px horizontal overflow.
- **Active chip contrast (`:hover`)**: `.chips button:hover` has specificity `(0,2,1)` and overrides `.chips [aria-pressed=true]` `(0,2,0)`. Always keep `.chips button[aria-pressed=true]:hover { background: var(--green-dark); color: #fff }` so hovering an active filter/mode chip never turns text green-on-green (invisible). Also avoid stacking single-item grid children with `grid-column: 1/-1` in the middle of DOM order on mobile; place A / swap / B explicitly on `grid-row: 1` with `grid-template-columns: minmax(0,1fr) 40px minmax(0,1fr)`.
- **Photo compare layout**: Keep overlay, fade, and side-by-side modes inside the same `.cmp-stage` with `overflow:hidden` `.cmp-cell` wrappers around the two `<img>` nodes. Overlay: left of `--pos` is photo A (unclipped bottom), right is photo B (`clip-path: inset(0 0 0 var(--pos))` and `opacity:1`). Fade: `.cmp-cell-b` has `clip-path:none` and `opacity:var(--fade)`. Keep the total `<img>` count at 2. Update `#cmpLabelA` / `#cmpLabelB` per mode (no "左/右" wording in fade mode). `#cmpAreaFilter` lists only areas with ≥2 photos; mobile toolbar uses a 3-column equal chip grid and a compact stage (`min(32vh,250px)`) so captions fit without scrolling. The reference grid is a `<div class="cmp-grid-lines">` overlay (never a third `<img>`) toggled by `#cmpGridToggle` (`aria-pressed`); B-image alignment nudge (`[data-nudge]`, ±4px step, clamped to ±80px, `#cmpNudgeReset`) only updates `--bx`/`--by` on `.cmp-cell-b img` in overlay/fade modes (`transform: translate(...) scale(var(--zoom))`), resets on reopen, and hides `.cmp-nudge` in side mode. Keep `.cmp-zoom` left-aligned (`margin-left:0`) on mobile so it lines up under the full-width chip grid.
- **Visit prep summary (复诊备战单)**: `#openPrepCard` toggles `#visitPrepSlot` and renders `.prep-card#visitPrepCard` with `#prepPreview` via `textContent` only (notes may contain literal `<b>` and must never become markup). Count only entries strictly after the latest `type==='复诊'` record (when none exists, say so explicitly instead of implying a baseline). Handoff goes through `bringDiaryToVisit(text, nextDate)` after `confirm`, replaces any prior summary block matched by `/(?:^|\n\n)【(?:日记复诊摘要|复诊备战摘要)/` (never stacks duplicates at index 0), preserves user-written notes, prefills `visitNext.date` only for valid `ui.isValidYmd` dates, and locks the diary via the route change to `#visit`. Never paste `lastReview.note` raw into the prep summary (archived visit summaries are up to 4000 chars and would crowd out everything after `.slice(0,1600)`); always go through `reviewAdviceDigest` (extract `医嘱速记：` section → top 3 filled `医生答复：` → collapsed plain note ≤180 chars).
- **Consultation focus mode (`#visit`)**: `consultMode` is in-memory only (reset on reload and when `render()` sees route `k !== 'visit'`) and toggles `.consult-mode` on `#visitRoot` plus `body.consult-mode-active`. Hide editing-only controls via `.visit-hide-consult` / CSS `display:none` without removing `#note`, `#customQInput`, `#treatQPicker` from DOM (`render()` and `syncVisitUi()` still reference them). Consult answer inputs must stay 16px font (prevents iOS zoom) and ≥48px tall, aligned under question text (`padding-left:36px` on desktop, `0` on ≤740px); hide duplicate exit controls (`.consult-mode #consultToggle { display:none!important }`, keep `#consultExit` in `#consultBar`), hide `.badge` and `.consult-tip` on mobile so question 1's input fits in the first screen. Keep `#visitAdvice` (医嘱速记, ≤1000 chars, persisted in `VISIT_KEY` draft as `advice`) outside `.visit-hide-consult`; in `output()` only replace the blank `____` lines under `【医生建议与复诊时间】` when `advice.trim()` is non-empty, and in `buildVisitArchive()` place `医嘱速记：...` (newlines flattened) right after `病情速览` and before `就诊问答`. Meter updates on `[data-answer-for]` input must only update `#consultDone`/`#consultMeterFill` text/width, never re-render `#priorityBox` (keeps focus).
- **Scenario packs & cross-page "ask doctor" handoffs**: `SCENE_PACKS` (`data-scene` buttons inside `#scenePackCard`) and cross-page buttons (`[data-ask-trial]`, `[data-ask-q]`, `#askVerifyTherapy`) must all funnel through `addCustomQuestionsOnce(list)` (whitespace-normalized, ≤160 chars, deduped against trimmed `customQuestions`, hard cap of 20 customs, returns `{added, skippedDup, skippedCap}`) or built-in `selected.add(id)`. Report duplicate-skips and 20-cap-skips truthfully in distinct messages. Never clear `selected` or `answers` when applying a pack; refresh locally via `syncVisitUi()` + `counter(true)`. `data-ask-trial` buttons stay on `#trials` (with toast `.toast-action` → `#visit`) so users can collect several trials; handle dynamic buttons in the global document click delegate (never bind inside `tools.js` `draw()` which re-renders on filter). Hide `#scenePackCard` in `.consult-mode` (`visit-hide-consult`); hide its `.badge` at ≤480px so the title never wraps against a chip. Remember `loadVisitDraft()` only runs at script startup — after tests write `sessionStorage` directly they must `reload()` before asserting in-memory checklist state.
- **Local calendar dates & `.ics`**: Use `ui.todayStr()` instead of `new Date().toISOString().slice(0,10)` for default dates, `max` attributes, countdowns, and filenames so UTC+8 early mornings (00:00–08:00) do not shift to yesterday. For `.ics` all-day events, always go through `ui.buildIcs` / `ui.downloadIcs` (`ui.isValidYmd` round-trip check rejects Feb 31, `DTEND` is exclusive next day via `Date.UTC`, `\ ; ,` newlines escaped, lines folded at ≤73 UTF-8 bytes, `VALARM` `-P1D`). Never paste backticks inside JS template literals (use plain `.ics` text).
- **Diary timeline filters & plaintext export**: Filter state (`filterType`, `filterQ`, `filterRange`) lives only in the unlocked `show()` closure (never persisted). `applyDiaryFilters()` may only toggle `el.hidden` on existing `#timeline .entry` nodes — never rebuild or reorder the list, because `data-edit`/`data-remove`/`data-ics`/`data-zoom` indices map straight to `entries` and tests assert `.entry` `count()` stays constant. Keyword search matches `note + ' ' + area + ' ' + type` case-insensitively; `sinceReview` uses strict `r.date > lastReviewDate` (excludes the review day; zero matches + empty state when no review exists); `近 N 天` uses local-date `shiftYmdLocal(today, -(N-1))` inclusive. Hide `#diaryFilterBar`, `#diaryFilterFoot` and `#diaryFilterEmpty` when switching to the `area` view, and re-run `applyDiaryFilters()` when returning to `timeline`. `#exportPlainTxt` must be `disabled` when the current filter matches 0 records, must `confirm()` with explicit「未加密」wording (dismiss = zero download + info toast), and must only read in-memory filtered entries: never call `save()`, never touch IndexedDB or `s.dirty`, never embed photo base64 (annotate photo records with「（附照片，存在本机日记内）」). Output `\ufeff` + UTF-8 text via global `download(name, text)` in `tools.js`, filename `白与光-治疗时间线-YYYY-MM-DD.txt`, records sorted ascending by date, with count, in-file cost sum, and a disclaimer footer.
- **Test runtime note**: `node` in the project shell resolves playwright from the global cache path, but scripts placed outside the repo need `NODE_PATH="C:/Users/tyler/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"`. Never run Playwright tests through `ctx_execute` (its runtime is Bun and Edge launch hangs); always use real Node via Bash.
- **Visit priority list markup**: Each item is `<li class="pq-entry">` wrapping `<div class="pq-item">` (which keeps only `.pq-num`, `.pq-text`, `.pq-ops`, `.pq-del` unchanged for tests) plus a sibling `.pq-ans-line` holding `[data-answer-for]` text input outside `.q`. Custom class `pq-custom` goes on the `<li>` only (never nested on inner `.pq-item`). On input, save state without re-rendering `#priorityBox` so focus stays; on mobile (≤740px) `.pq-ans-line` stacks tag above a full-width 44px input. In diary area-summary view, wrap meta phrases like `照片 N 张` in `white-space:nowrap` spans so they never split mid-phrase.
- **Offline guarantee**: Never load remote fonts, icons, or CDN scripts on page load. Keep everything self-contained so `build.cjs` produces a 100% offline `白与光.html`.
- **Encrypted diary archive safety**: Writing anything into IndexedDB must only happen via `save(s, items)` after explicit user confirmation in an unlocked session (never silently on unlock, route change, or banner render). Stored entries must contain exactly string fields `date,type,note,cost,next,area,photo` with `photo:''` (or a `data:image/jpeg;base64,` URL) and numeric-compatible `cost` so `unseal` passes on next unlock; `note` ≤4000 chars. Verify non-writes in tests by comparing raw IndexedDB `body` ciphertext before and after.

## Step 3: Build & Functional Regression
Run inside `vitiligo-guide`:
```powershell
node build.cjs
node verify.cjs
$env:GUIDE_FILE="白与光.html"; node verify.cjs; Remove-Item Env:GUIDE_FILE
node check-v2.cjs
node check-v3.cjs
node check-v4.cjs
$env:GUIDE_FILE="白与光.html"; node check-v4.cjs; Remove-Item Env:GUIDE_FILE
node check-v5.cjs
$env:GUIDE_FILE="白与光.html"; node check-v5.cjs; Remove-Item Env:GUIDE_FILE
node check-v6.cjs
$env:GUIDE_FILE="白与光.html"; node check-v6.cjs; Remove-Item Env:GUIDE_FILE
node check-v7.cjs
$env:GUIDE_FILE="白与光.html"; node check-v7.cjs; Remove-Item Env:GUIDE_FILE
node check-v8.cjs
$env:GUIDE_FILE="白与光.html"; node check-v8.cjs; Remove-Item Env:GUIDE_FILE
node check-v9.cjs
$env:GUIDE_FILE="白与光.html"; node check-v9.cjs; Remove-Item Env:GUIDE_FILE
node check-v10.cjs
$env:GUIDE_FILE="白与光.html"; node check-v10.cjs; Remove-Item Env:GUIDE_FILE
node check-v11.cjs
$env:GUIDE_FILE="白与光.html"; node check-v11.cjs; Remove-Item Env:GUIDE_FILE
```
All viewport checks and interactive flows must pass with zero console errors, zero page errors, and zero unintended network requests.

## Step 4: Rendered Screenshot Visual Audit (Mandatory)
1. Capture rendered screenshots of key pages (`home`, `treatment`, `trials`, `diary`, `map`) at both **desktop (`1440×900`)** and **mobile (`390×844`)** using Playwright into the scratch/temp directory.
2. Also capture interactive states: `#search[open]` (empty and typed query), `.brief-card` (filled brief preview), `.pq-entry` with filled `.pq-ans-input` answers, `#visitNextCard`, `.vault-settings[open]`, `#lastAreaRef` hint in `#entryForm`, `#areaSummary .area-group` cards, `.archive-banner` (pending archive confirm prompt), and all three `#photoCompare` modes (`.cmp-stage.overlay`, `.cmp-stage.fade`, `.cmp-stage.side`) with `#cmpAreaFilter`, `.cmp-grid-lines` enabled with non-zero nudge offset (`#cmpGridToggle` + `#cmpNudgeBar`), `#visitPrepCard` (`.prep-card` summary), `#visitRoot.consult-mode` (desktop 1440 + mobile 390 first screen and `#adviceBlock` region), `#scenePackCard` (desktop 3-col and mobile 2-col/1-col grids), an expanded `#matches details` showing `.trial-ask`, `#treatment` `#bringCompareToVisit` action row, `#diaryFilterBar` + `#diaryFilterFoot` (default, active filter with `#clearDiaryFilters` and count, zero-result `#diaryFilterEmpty` with disabled `#exportPlainTxt`), plus hovered active `.chips` buttons.
   - Always wait `>= 300ms` after route render (`render()`) or dialog open before screenshotting so the route fade-in animation has finished (mid-animation captures look greyed out / semi-transparent and cause false-positive findings).
3. Inspect the screenshots directly using `Read` and check:
   - **Alignment**: Header items, cards, comparison columns, KPI cards, and badges align cleanly on their grid tracks.
   - **Whitespace & Breathing Room**: Generous margins around headings, sections, and cards; no cramped text or touching borders.
   - **Visual Hierarchy**: Clear contrast between headings, body copy, metadata, and primary vs. secondary CTAs.
   - **Mobile Adaptation**: No clipped labels, no squeezed buttons (`>= 44px` touch target), no awkward wrapping or horizontal overflow, and key dialog controls/captions reachable within the first screen.
4. If any visual flaw is spotted, fix it in `style.css` / JS, rebuild, re-screenshot, and re-verify before concluding.
