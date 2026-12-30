# Frontend Architecture & Design System

## Four Exact Theme Tokens

Themes are bound to `:root[data-theme="..."]` in `src/app/globals.css` (default: `dark`). A tiny static inline `<script>` inside `src/app/layout.tsx` reads `localStorage.getItem('tm-prefs-v1')` before hydration so theme, font scale, and line spacing apply on frame 0 with zero flash and zero React hydration warning (`suppressHydrationWarning` on `<html>`).

| Token | `dark` (Obsidian Telemetry) | `light` (Alabaster Gallery) | `abyss` (Deep Trench Biolume) | `paper` (Palm-Leaf / ஓலைச்சுவடி) |
|-------|-----------------------------|-----------------------------|-------------------------------|----------------------------------|
| `--bg-canvas` | `#06080F` + dual radial ambient light | `#F7F8FB` | `#02060B` + teal glow | `#F3EBD8` + SVG grain (`0.035`) |
| `--bg-surface` | `rgba(13, 18, 30, 0.76)` (blur `22px`) | `rgba(255, 255, 255, 0.88)` (blur `16px`) | `rgba(4, 14, 24, 0.82)` (blur `24px`) | `#FAF4E6` |
| `--bg-elevated` | `rgba(20, 27, 45, 0.90)` | `#FFFFFF` | `rgba(7, 22, 36, 0.94)` | `#FFFBF0` |
| `--text-primary` | `#F4F6FB` | `#0F172A` | `#E6FFFA` | `#2B2118` |
| `--text-secondary` | `#9AA6BD` | `#475569` | `#7FA8AD` | `#6B5844` |
| `--accent-primary` | `#D4A853` (Chola Gold) | `#9A6B16` | `#2DD4BF` | `#8C4A1C` |
| `--accent-secondary` | `#22D3EE` (Signal Cyan) | `#0284C7` | `#38BDF8` | `#3D6B59` |
| `--accent-secondary-text` | `#22D3EE` | `#0369A1` (WCAG AA companion) | `#38BDF8` | `#3D6B59` |
| `--status-grammar` | `#F59E0B` | `#B45309` | `#FBBF24` | `#A14A00` |
| `--border-hairline` | `rgba(255, 255, 255, 0.09)` | `rgba(15, 23, 42, 0.10)` | `rgba(45, 212, 191, 0.16)` | `rgba(43, 33, 24, 0.14)` |

### WCAG 4.5:1 Contrast Audit

- `dark`: all foreground/accent pairs vs surface & elevated ≥ `7.14:1` (PASS).
- `abyss`: all foreground/accent pairs vs surface & elevated ≥ `7.11:1` (PASS).
- `paper`: all foreground/accent pairs vs surface & elevated ≥ `5.48:1` (PASS).
- `light`: `--accent-secondary: #0284C7` measures `4.06:1` on surface (`4.10:1` on elevated), passing WCAG 1.4.11 non-text UI (`>= 3:1`) but below WCAG 1.4.3 normal text (`>= 4.5:1`). Therefore `--accent-secondary` is reserved for rails, dots, and borders, while small text badges use `--accent-secondary-text: #0369A1` (`5.93:1` on `#FFFFFF`).

## Typography & Tamil Script Fidelity

Loaded via `next/font/google` (`display: 'swap'`):
- `Noto Sans Tamil` (`400`, `500`, `600`, `700`; subsets `tamil`, `latin`; `--font-tamil`)
- `Space Grotesk` (`500`, `600`, `700`; subset `latin`; `--font-display`)
- `JetBrains Mono` (`400`, `500`; subset `latin`; `--font-mono`)

Classical `கலிவிருத்தம்` verse lines render at `calc(clamp(1.125rem, 1.4vw, 1.375rem) * var(--font-scale-factor))` with unitless line-height (`1.95` classic, `2.22` airy) and vertical padding so Tamil vowel signs (`உயிர்மெய்`, `கொம்பு`, `புள்ளி`) never clip. Font scales map to `data-font-scale`: `S=0.9`, `M=1.0`, `L=1.15`, `XL=1.3`.

## Component Map (`src/components/`)

| Component | Responsibility |
|-----------|----------------|
| `ReaderCockpit.tsx` | Thin `'use client'` orchestrator owning page state, `localStorage` persistence, URL `?page=<n>` sync, keyboard shortcuts (`ArrowLeft`/`ArrowRight`, `Ctrl+K`), Web Speech (`ta-IN`) lifecycle, and toast notifications |
| `TopCommandBar.tsx` | Floating `56px` bar with monogram (`தி`), active Tantram/Chapter breadcrumb, dual-numeral telemetry pill (`பாடல் ௧ · #1`), 4-theme selector, typography menu, bookmark toggle, grammar overlay toggle, speech toggle, and drawer trigger |
| `SplitFolioStage.tsx` | `React.memo` 7/5 asymmetric desktop split (focus mode collapses to centered verse), luminous hairline divider, `10px × 1px` corner registration marks, non-destructive grammar highlighting, copy attribution button, and mobile segmented tabs (`பாடல்` \| `தரவு` \| `இலக்கணம்`) with horizontal swipe |
| `ScrubberDock.tsx` | Prev/Next buttons, direct Arabic/Tamil jump input (`1155` or `௧௧௫௫`), and DPR-scaled `<canvas>` timeline plotting all 3,047 ticks, Tantram boundaries, amber grammar ticks, hollow missing-field ticks, cyan bookmark dots, and hover preview tooltip |
| `CommandDrawer.tsx` | Native modal `<dialog>` (`showModal()`, `closedby="any"` + Safari pointer-outside fallback), debounced Tamil/Tanglish/`tm-XXXX`/`10.XX.YY` search, bitmask filter chips (`shaivam_org` kept visible at `0` with `122` ref-match tooltip), paginated rows (`80` per batch), and `Export Audit JSON` (full chunk details for `<= 300` matches, manifest summary above) |
| `ErrorBoundary.tsx` | React class boundary around the folio stage with retry and return-to-song-`#1` recovery actions |

## Accessibility & Modern Web Patterns

- **Native `<dialog>` modal**: inherits top layer, inert background, focus containment, `Esc` dismiss, and focus return to opener without manual trap hacks.
- **Scroll containment**: `overscroll-behavior: contain` on `dialog:modal` and `overflow: hidden; overscroll-behavior: contain` on `dialog::backdrop` (never locks `html`/`body` overflow).
- **Motion safety**: GPU-composited `translate3d` + `opacity` transitions (`260ms cubic-bezier(0.22, 1, 0.36, 1)`) opt in strictly inside `@media (prefers-reduced-motion: no-preference)`.
- **Rendering containment**: `content-visibility: auto; contain-intrinsic-size: auto none auto 74px; contain: layout style paint` is applied only to off-screen drawer rows — never to the above-the-fold folio card.
- **Visible keyboard focus**: `2px solid var(--accent-secondary)` with `2px` offset on `:focus-visible`.
- **Web Speech (`ta-IN`)**: detects `ta*` voices via `getVoices()` and `voiceschanged`, cancels active speech on song change, stop click, `pagehide`, or unmount, and displays a persistent dismissible alert when no Tamil voice exists.

## Client Persistence & URL Contract

- **URL query**: `?page=<1..3047>` (also accepts Tamil numerals on load; updated via `window.history.replaceState`).
- **`localStorage['tm-prefs-v1']`**:
  ```json
  {
    "theme": "dark",
    "fontScale": "M",
    "lineSpacing": "normal",
    "lastPage": 1,
    "showGrammar": false,
    "showMeta": true
  }
  ```
- **`localStorage['tm-bookmarks-v1']`**: sorted array of unique 1-based song numbers (e.g., `[1, 235, 1155]`). All storage access is wrapped in `try/catch` for private browsing and quota safety.
