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
- **Notifications**: Use `ui.toast(title, { type, description, action, id })` instead of raw `alert()` or silent state changes.
- **Live numbers**: Use `ui.animateNumber(el, value, opts)` with `tabular-nums` for dynamic counts and totals.
- **File uploads**: Wrap `<input type="file">` inside `.dropzone` and bind `ui.bindDropzone(...)`.
- **Grid safety**: Any flex/scroll container (such as carousels or code blocks) placed inside a CSS Grid child must have `min-width: 0` on the grid item to prevent 320px horizontal overflow.
- **Offline guarantee**: Never load remote fonts, icons, or CDN scripts on page load. Keep everything self-contained so `build.cjs` produces a 100% offline `白与光.html`.

## Step 3: Build & Functional Regression
Run inside `vitiligo-guide`:
```powershell
node build.cjs
node verify.cjs
$env:GUIDE_FILE="白与光.html"; node verify.cjs; Remove-Item Env:GUIDE_FILE
node check-v2.cjs
```
All 96+ viewport checks and interactive flows must pass with zero console errors, zero page errors, and zero unintended network requests.

## Step 4: Rendered Screenshot Visual Audit (Mandatory)
1. Capture rendered screenshots of key pages (`home`, `treatment`, `trials`, `diary`, `map`) at both **desktop (`1440×900`)** and **mobile (`390×844`)** using Playwright into the scratch/temp directory.
2. Inspect the screenshots directly using `read_file` and check:
   - **Alignment**: Header items, cards, comparison columns, KPI cards, and badges align cleanly on their grid tracks.
   - **Whitespace & Breathing Room**: Generous margins around headings, sections, and cards; no cramped text or touching borders.
   - **Visual Hierarchy**: Clear contrast between headings, body copy, metadata, and primary vs. secondary CTAs.
   - **Mobile Adaptation**: No clipped labels, no squeezed buttons (`>= 44px` touch target), no awkward wrapping or horizontal overflow.
3. If any visual flaw is spotted, fix it in `style.css` / JS, rebuild, re-screenshot, and re-verify before concluding.
