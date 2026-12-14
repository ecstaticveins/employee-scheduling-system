# DESIGN.md — XXI Shift Planner (TSM Rungkut)

> crisp operational grid with soft tinted shift badges

**Theme:** light

XXI Shift Planner runs a high-clarity, low-fatigue productivity interface built for rapid weekly shift scheduling and monthly workforce analytics. Inspired by Linear, Notion, and Findmyshift, the canvas uses cool slate neutrals (`#F8FAFC` floor, `#FFFFFF` elevated surfaces) to eliminate eye strain during long editing sessions, paired with **Soft Tinted Badges** that distinguish 8+ shift types at a glance without relying on harsh primary colors. Brand Indigo (`#4F46E5`) anchors primary actions and keyboard focus rings, while semantic pastel washes communicate shift rhythms (`P` → `OFF` → `HP/S`), fairness ratios, and fatigue alerts cleanly both on-screen and when exported as a `1200px` PNG for WhatsApp approval.

---

## Tokens — Colors

### Surface & Neutral Palette (Cool Slate)

| Name               | Value     | Token              | Role                                                                         |
| :----------------- | :-------- | :----------------- | :--------------------------------------------------------------------------- |
| Canvas             | `#F8FAFC` | `--surface-canvas` | Page background — soft cool-gray floor that tables and cards sit on          |
| Card / Grid        | `#FFFFFF` | `--surface-card`   | Matrix table background, modal surface, elevated cards                       |
| Sunken / Subheader | `#F1F5F9` | `--surface-sunken` | Table column headers, date subheaders, `TOTAL` summary footer                |
| Division Banner    | `#E2E8F0` | `--surface-banner` | Division separator bars (`CAFE`, `GUIDE`, `TEKNIKAL & SECURITY`, `CLEANING`) |
| Border Subtle      | `#E2E8F0` | `--border-subtle`  | Hairline table gridlines and card outlines                                   |
| Border Strong      | `#CBD5E1` | `--border-strong`  | Input borders, sticky column divider shadow edge, popover borders            |
| Ink Primary        | `#0F172A` | `--text-primary`   | Employee names, headings, primary cell values — deep slate near-black        |
| Ink Secondary      | `#475569` | `--text-secondary` | Jobdesk labels, table headers, analytical subtitles                          |
| Ink Muted          | `#94A3B8` | `--text-muted`     | Helper copy, timestamps, inactive `X` backup codes                           |

### Brand & Action Tokens

| Name         | Value     | Token                 | Role                                                                                 |
| :----------- | :-------- | :-------------------- | :----------------------------------------------------------------------------------- |
| Brand Indigo | `#4F46E5` | `--color-brand`       | Primary CTAs (`Buat Jadwal`, `Auto-Fill Pola`, `Export PNG`), active cell focus ring |
| Indigo Hover | `#4338CA` | `--color-brand-hover` | Hover state on primary buttons                                                       |
| Indigo Soft  | `#EEF2FF` | `--color-brand-soft`  | Active navigation tab fill, selected row highlight                                   |

### Semantic Shift & Status Badges (Curated High-Contrast System)

| Shift / Status          | Background | Text / Border         | Token               | Semantic Meaning                                                                                          |
| :---------------------- | :--------- | :-------------------- | :------------------ | :-------------------------------------------------------------------------------------------------------- |
| **`P`**                 | `#0284C7`  | `#FFFFFF` / `#0369A1` | `--shift-p`         | _Ocean Blue_ — morning shift opening; visually anchors $H-1$ before `OFF`                                 |
| **`P (Guide)`**         | `#EA580C`  | `#FFFFFF` / `#C2410C` | `--shift-pguide`    | _Burnt Tangerine_ — cashier covering front-of-house Guide slot; clearly distinct from regular `P`        |
| **`M`**                 | `#F59E0B`  | `#18181B` / `#D97706` | `--shift-m`         | _Marigold Gold_ — mid-day bridge shift with high-legibility dark ink                                       |
| **`HP`**                | `#0D9488`  | `#FFFFFF` / `#0F766E` | `--shift-hp`        | _Deep Teal_ — 5.5-hour half-part morning/mid shift                                                        |
| **`S`**                 | `#4338CA`  | `#FFFFFF` / `#3730A3` | `--shift-s`         | _Deep Indigo_ — afternoon-to-closing shift aligned with brand indigo                                      |
| **`HP/S`**              | `#7C3AED`  | `#FFFFFF` / `#6D28D9` | `--shift-hps`       | _Royal Violet_ — 5.5-hour recovery/short closing shift; distinct from `S` and `HP`                        |
| **`MOD`**               | `#16A34A`  | `#FFFFFF` / `#15803D` | `--shift-mod`       | _Emerald Green_ — Manager on Duty rotation                                                                |
| **`FULL`**              | `#854D0E`  | `#FFFFFF` / `#713F12` | `--shift-full`      | _Warm Bronze_ — full-day operational / Security coverage shift                                            |
| **`OFF`**               | `#DC2626`  | `#FFFFFF` / `#B91C1C` | `--shift-off`       | _Ruby Crimson_ — weekly day off; unmistakable focal alert without raw `#FF0000` neon                      |
| **`X` (Backup)**        | `#E2E8F0`  | `#475569` / `#CBD5E1` | `--shift-x`         | _Muted Slate_ — neutral tone so inactive backup slots stay calm and secondary                             |
| **`RYL` / `NGL` (Luar Cabang)** | Shift base | `+ CABANG` white pill | `--shift-bko`       | Keeps the shift code's base solid color above and adds a white branch pill (`#FFFFFF` / `#0F172A`)        |
| **Warning / Fatigue**   | `#FEF9C3`  | `#854D0E`             | `--status-warn`     | _Soft Gold_ — non-blocking guardrails (_clopening_ `S → P`, Guide `< 2`, _Perlu Perhatian_)               |

---

## Tokens — Typography

### Inter & JetBrains Mono — Geometric UI sans paired with tabular monospace for dates, shift codes, and analytical metrics.

- **Primary UI Sans (`--font-sans`):** `Inter`, `Plus Jakarta Sans`, `system-ui`, `-apple-system`, sans-serif. Compact horizontal metrics keep 10-column schedule matrices readable without excessive horizontal scrolling.
- **Tabular Mono (`--font-mono`):** `JetBrains Mono`, `ui-monospace`, monospace. Used for shift codes (`HP/S`, `MOD`), dates (`7–13`), and monthly shift counters (`P: 4 | M: 5 | S: 4`).
- **Tabular Numerals:** `font-variant-numeric: tabular-nums` is mandatory on all date headers, `TOTAL MASUK`/`OFF` footers, and monthly analytics tables so columns align vertically.

### Type Scale

| Role          | Family | Weight | Size   | Line Height | Letter Spacing | Token            |
| :------------ | :----- | :----- | :----- | :---------- | :------------- | :--------------- |
| micro-badge   | Mono   | 600    | 11px   | 1.2         | +0.02em        | `--text-micro`   |
| caption       | Sans   | 500    | 12px   | 1.4         | 0              | `--text-caption` |
| cell-code     | Mono   | 700    | 12.5px | 1.2         | +0.01em        | `--text-cell`    |
| body-sm       | Sans   | 500    | 13.5px | 1.45        | -0.005em       | `--text-body-sm` |
| body          | Sans   | 400    | 15px   | 1.5         | -0.01em        | `--text-body`    |
| section-title | Sans   | 700    | 16px   | 1.35        | -0.01em        | `--text-section` |
| page-title    | Sans   | 700    | 22px   | 1.25        | -0.02em        | `--text-title`   |

---

## Tokens — Spacing, Density & Shapes

- **Base Unit:** `4px`
- **Density:** Compact-Comfortable (optimized for 10 columns × ~28 rows per screen)
- **Page Max-Width:** `1440px` (fluid workspace with `24px` desktop padding, `12px` mobile padding)
- **Matrix Row Height:** `36px` desktop (`42px` minimum touch height on mobile viewports)

### Border Radius

| Element                  | Value                                          | Token              |
| :----------------------- | :--------------------------------------------- | :----------------- |
| Matrix Cells             | `0px` (flush grid) with `6px` inner badge pill | `--radius-cell`    |
| Shift & Status Badges    | `6px`                                          | `--radius-badge`   |
| Buttons & Inputs         | `8px`                                          | `--radius-control` |
| Cards, Popovers & Modals | `12px`                                         | `--radius-card`    |
| Mobile Bottom-Sheet      | `16px` (top corners)                           | `--radius-sheet`   |

---

## Elevation & Shadows

Flat-first architecture separated by `1px` `#E2E8F0` borders; shadows are reserved strictly for floating overlays and sticky column cues:

- **Cards & Matrix Container:** `0 1px 3px rgba(15, 23, 42, 0.04)` (`--shadow-card`)
- **Sticky Column Edge (Mobile):** `4px 0 8px -2px rgba(15, 23, 42, 0.06)` (`--shadow-sticky`)
- **Quick-Picker Popover / Modal:** `0 12px 28px -4px rgba(15, 23, 42, 0.12)` (`--shadow-overlay`)

---

## Components

### 1. Schedule Matrix Grid (`ScheduleMatrix`)

- **Structure:** 10 columns (`No`, `Nama`, `Jobdesk`, `Senin`–`Minggu`) grouped into 4 collapsible/banded divisions (`CAFE`, `GUIDE`, `TEKNIKAL & SECURITY`, `CLEANING`), followed by a pinned `TOTAL` summary footer (`MASUK` & `OFF`).
- **Sticky Behavior:** Header dates stick to top (`top: 0`), while `Nama` sticks to left (`left: 0`) on mobile screens.
- **Cell Focus State:** Active cell receives a `2px solid #4F46E5` inset ring without shifting layout dimensions. Auto-filled cells (`P` before `OFF`, `HP/S` after `OFF`) display a subtle `4px` corner dot indicator (`#6B21A8`) until manually confirmed or edited.

### 2. Shift Badge Pill (`ShiftBadge`) & Legend (`ShiftLegend`)

- Centered inline pill inside each matrix cell (`min-width: 54px`, `height: 24px`, `6px` radius).
- Uses a distinct high-contrast solid color block for each of the 10 shift codes (`P` Ocean Blue, `P (Guide)` Burnt Tangerine, `M` Marigold Gold, `HP` Deep Teal, `S` Deep Indigo, `HP/S` Royal Violet, `MOD` Emerald Green, `FULL` Warm Bronze, `OFF` Ruby Crimson, `X` Muted Slate). For external branch assignments (`branch_code !== homeBranchCode`), the pill preserves the shift code's base color and appends a high-contrast white branch pill (`RYL`, `NGL`).
- A compact `ShiftLegend` bar (`P = Pagi`, `P (Guide) = Guide`, `M = Mid`, `HP = Half Pagi`, `S = Closing`, `HP/S = Pemulihan`, `MOD = Duty`, `FULL = Full Day`, `OFF = Libur`, `X = Backup`, and external branch tag) sits below the matrix table in both `ScheduleMatrix` and `ExportCanvas`.

### 3. Quick-Picker Popover & Mobile Bottom-Sheet (`ShiftPicker`)

- **Desktop:** Anchored `220px` popover triggered on cell click or `Enter`, grouping codes into **Reguler** (`P`, `M`, `S`), **Hari Pendek** (`HP`, `HP/S`), **Khusus** (`OFF`, `MOD`, `FULL`, `P (Guide)`), and **Cabang Luar** (`RYL`, `NGL`, etc.).
- **Mobile (`< 768px`):** Renders as a thumb-friendly bottom-sheet with `44px × 44px` tap buttons so SPVs can edit shifts one-handed on the cinema floor.

### 4. Guardrail Alert Banner (`GuardrailStrip`)

- Compact `36px` contextual strip above the matrix displaying non-blocking operational warnings in Soft Gold (`#FEF9C3`): e.g., _"Selasa: Slot Guide kurang (1/2) — Tugaskan Cashier P (Guide) atau aktifkan Backup"_, or _"Rabu: Nazhwa transisi S → P"_.

### 5. Export PNG Canvas (`ExportCanvas`)

- Off-screen or modal-preview container with cool-slate floor (`background: #F8FAFC`) supporting two modes via **`Detail (ON/OFF)`** toggle:
  - **Detail (AM) — `1200px` fixed width:** Separate modern cards per division (`CAFE`, `GUIDE`, `TEKNIKAL & SECURITY`, `CLEANING`) with Indigo left accent bars, repeated weekday/weekend headers on every card, full-cell WCAG-verified pastel tints with deep hue-matched dark text (`#E0F2FE`/`#0369A1` `P`, `#FEF3C7`/`#B45309` `M`, `#E0E7FF`/`#3730A3` `S`, `#EDE9FE`/`#6D28D9` `HP/S`, `#CCFBF1`/`#0F766E` `HP`, `#FFEDD5`/`#C2410C` `P (Guide)`/Luar Cabang, `#DCFCE7`/`#15803D` `MOD`, `#F1F5F9`/`#334155` `FULL`, `#FEE2E2`/`#B91C1C` `OFF`, `#F8FAFC`/`#94A3B8` `X`), highlighted `BAKING (CAFE)` strip, standalone `TOTAL MASUK / OFF / FISIK / LUAR CABANG` summary card, `ShiftLegend`, and approval signatures.
  - **Compact (Crew) — `820px` phone-optimized width:** High-legibility proportional sizing for WhatsApp on mobile screens, keeping division cards, repeated day headers, `BAKING (CAFE)`, and full-cell pastel shift codes without jobdesk, `Rekap` column, team totals, notes, or signatures.

### 6. Monthly Employee Analytics Card / Row (`AnalyticsTable`)

- Displays each crew member's monthly shift distribution as inline micro-pills (`P: 4`, `M: 5`, `S: 4`, `HP: 1`, `HP/S: 3`, `OFF: 3`), total estimated hours, **Fairness Badge** (`Seimbang` Emerald, `Terlalu Banyak HP` Amber, `Minim HP` Indigo), and **Fatigue Badge** (`Aman` Emerald, `Perlu Perhatian` Gold, `Rawan Lelah` Rose).

---

## Motion & Interaction Feedback

- **Optimistic Cell Update:** `0ms` delay — local Zustand state mutates immediately upon keypress (`P`, `M`, `S`, `O` for `OFF`) or click.
- **Save Status Indicator:** Subtle pill in the top toolbar transitions smoothly (`150ms ease`) between `Menyimpan...` (Iron text + pulse dot) and `Tersimpan` (Emerald check).
- **Popover / Bottom-Sheet:** `120ms cubic-bezier(0.16, 1, 0.3, 1)` fade-and-scale entrance. Respects `prefers-reduced-motion`.

---

## Accessibility & Ergonomics

- **Contrast Compliance:** Every solid badge background/foreground pair maintains accessible **WCAG AA/AAA** contrast (`#FFFFFF` on `#0284C7`, `#EA580C`, `#0D9488`, `#4338CA`, `#7C3AED`, `#16A34A`, `#854D0E`, and `#DC2626`; `#18181B` on `#F59E0B`; `#475569` on `#E2E8F0`). All `<select>` controls also apply consistent `appearance: none` + `padding-right: 2.25rem` with a custom `16px` chevron at `right 0.65rem center` so labels never collide with the dropdown arrow.
- **Non-Color Redundancy:** Statuses never rely on color alone—each cell carries an explicit uppercase code (`OFF`, `HP/S`, `RYL`), and guardrail warnings pair Soft Gold fills with alert icons and descriptive text.
- **Keyboard-First Navigation:** Full arrow-key grid traversal (`↑` `↓` `←` `→`), `Delete`/`Backspace` to clear cell, `Escape` to close picker, and `Ctrl/Cmd + Z` undo support in local store.

---

## Do's and Don'ts

### Do

- **Do** keep matrix cells compact (`36px` row height) so an entire division fits cleanly in view without excessive scrolling.
- **Do** use `tabular-nums` on all date columns, headcount totals, and monthly shift counters.
- **Do** render PNG exports inside the fixed `1200px` `ExportCanvas` container regardless of whether the user clicks Export from a laptop or mobile phone.
- **Do** reserve Brand Indigo (`#4F46E5`) strictly for primary actions and active focus rings so it never competes with shift badge colors.

### Don't

- **Don't** use pure primary colors (`#FF0000`, `#FFFF00`, `#00FF00`) anywhere in the UI or exported image.
- **Don't** add large marketing-style card paddings (`24px+` gaps) or oversized `16px+` body fonts inside the schedule grid.
- **Don't** block saving or exporting when a soft guardrail (like Guide `< 2` or `S → P`) triggers—cinema traffic fluctuates by movie release, so warnings must remain advisory.
- **Don't** include internal SPV warnings or off-site headcount splits inside the `ExportCanvas` intended for the Area Manager.

---

## Quick Start — Tailwind v4 (`app/globals.css`)

```css
@import "tailwindcss";

@theme {
  /* Surfaces & Neutrals */
  --color-canvas: #f8fafc;
  --color-card: #ffffff;
  --color-sunken: #f1f5f9;
  --color-banner: #e2e8f0;
  --color-border-subtle: #e2e8f0;
  --color-border-strong: #cbd5e1;

  /* Typography Colors */
  --color-ink: #0f172a;
  --color-ink-secondary: #475569;
  --color-ink-muted: #94a3b8;

  /* Brand Actions */
  --color-brand: #4f46e5;
  --color-brand-hover: #4338ca;
  --color-brand-soft: #eef2ff;

  /* Semantic Shift Badges (10 Curated High-Contrast Solid Hues) */
  --color-shift-p-bg: #0284c7;
  --color-shift-p-text: #ffffff;
  --color-shift-p-border: #0369a1;
  --color-shift-pguide-bg: #ea580c;
  --color-shift-pguide-text: #ffffff;
  --color-shift-pguide-border: #c2410c;
  --color-shift-m-bg: #f59e0b;
  --color-shift-m-text: #18181b;
  --color-shift-m-border: #d97706;
  --color-shift-hp-bg: #0d9488;
  --color-shift-hp-text: #ffffff;
  --color-shift-hp-border: #0f766e;
  --color-shift-s-bg: #4338ca;
  --color-shift-s-text: #ffffff;
  --color-shift-s-border: #3730a3;
  --color-shift-hps-bg: #7c3aed;
  --color-shift-hps-text: #ffffff;
  --color-shift-hps-border: #6d28d9;
  --color-shift-mod-bg: #16a34a;
  --color-shift-mod-text: #ffffff;
  --color-shift-mod-border: #15803d;
  --color-shift-full-bg: #854d0e;
  --color-shift-full-text: #ffffff;
  --color-shift-full-border: #713f12;
  --color-shift-off-bg: #dc2626;
  --color-shift-off-text: #ffffff;
  --color-shift-off-border: #b91c1c;
  --color-shift-x-bg: #e2e8f0;
  --color-shift-x-text: #475569;
  --color-shift-x-border: #cbd5e1;
  --color-shift-bko-bg: #ffedd5;
  --color-shift-bko-text: #9a3412;

  /* UI Operational Status Tokens (Decoupled from Shift Codes) */
  --color-status-success-bg: #dcfce7;
  --color-status-success-text: #15803d;
  --color-status-success-border: #bbf7d0;
  --color-status-danger-bg: #ffe4e6;
  --color-status-danger-text: #be123c;
  --color-status-danger-border: #fecdd3;
  --color-status-amber-bg: #fef3c7;
  --color-status-amber-text: #b45309;

  /* Fonts */
  --font-sans:
    "Inter", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}

@layer base {
  select {
    appearance: none;
    -webkit-appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-position: right 0.65rem center;
    background-repeat: no-repeat;
    background-size: 16px 16px;
    padding-right: 2.25rem;
  }
}
```
