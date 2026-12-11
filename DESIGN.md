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

### Semantic Shift & Status Badges (Soft Tinted System)

| Shift / Status          | Background | Text / Border | Token               | Semantic Meaning                                                                            |
| :---------------------- | :--------- | :------------ | :------------------ | :------------------------------------------------------------------------------------------ |
| **`P` & `P (Guide)`**   | `#FEF3C7`  | `#92400E`     | `--badge-morning`   | _Warm Amber_ — morning shift opening; visually anchors $H-1$ before `OFF`                   |
| **`M` (Middle)**        | `#E0E7FF`  | `#3730A3`     | `--badge-middle`    | _Soft Indigo_ — mid-day bridge shift                                                        |
| **`S` (Siang)**         | `#DBEAFE`  | `#1E40AF`     | `--badge-afternoon` | _Sky Blue_ — afternoon-to-closing shift                                                     |
| **`HP` & `HP/S`**       | `#F3E8FF`  | `#6B21A8`     | `--badge-short`     | _Muted Lavender_ — 5.5-hour short shift; instantly highlights $H+1$ post-`OFF`              |
| **`MOD` & `FULL`**      | `#D1FAE5`  | `#065F46`     | `--badge-full`      | _Sage Emerald_ — Manager on Duty rotation & full-day Security shift                         |
| **`OFF`**               | `#FEE2E2`  | `#991B1B`     | `--badge-off`       | _Soft Rose_ — weekly day off; high legibility without neon glare                            |
| **`X` (Backup)**        | `#F8FAFC`  | `#94A3B8`     | `--badge-empty`     | _Ghost Gray_ — recedes visually so inactive backup rows don't distract                      |
| **`RYL` / `NGL` (BKO)** | `#FFEDD5`  | `#9A3412`     | `--badge-branch`    | _Soft Peach_ — external branch assignment; alerts SPV of off-site headcount                 |
| **Warning / Fatigue**   | `#FEF9C3`  | `#854D0E`     | `--status-warn`     | _Soft Gold_ — non-blocking guardrails (_clopening_ `S → P`, Guide `< 2`, _Perlu Perhatian_) |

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

### 2. Shift Badge Pill (`ShiftBadge`)

- Centered inline pill inside each matrix cell (`min-width: 54px`, `height: 24px`, `6px` radius).
- Uses exact semantic background/text pairs defined in Color Tokens (`P` Amber, `M` Indigo, `S` Sky, `HP/S` Lavender, `OFF` Rose, `MOD/FULL` Emerald, `BKO` Peach).

### 3. Quick-Picker Popover & Mobile Bottom-Sheet (`ShiftPicker`)

- **Desktop:** Anchored `220px` popover triggered on cell click or `Enter`, grouping codes into **Reguler** (`P`, `M`, `S`), **Hari Pendek** (`HP`, `HP/S`), **Khusus** (`OFF`, `MOD`, `FULL`, `P (Guide)`), and **Cabang Luar** (`RYL`, `NGL`, etc.).
- **Mobile (`< 768px`):** Renders as a thumb-friendly bottom-sheet with `44px × 44px` tap buttons so SPVs can edit shifts one-handed on the cinema floor.

### 4. Guardrail Alert Banner (`GuardrailStrip`)

- Compact `36px` contextual strip above the matrix displaying non-blocking operational warnings in Soft Gold (`#FEF9C3`): e.g., _"Selasa: Slot Guide kurang (1/2) — Tugaskan Cashier P (Guide) atau aktifkan Backup"_, or _"Rabu: Nazhwa transisi S → P"_.

### 5. Export PNG Canvas (`ExportCanvas`)

- Off-screen or modal-preview container locked at `width: 1200px`, `background: #FFFFFF`, `padding: 24px`.
- Strips all interactive controls, guardrail warnings, and off-site headcount breakdowns—rendering clean division headers, crisp `ShiftBadge` pills, `BAKING` PIC row, and `TOTAL MASUK / OFF` rows ready for WhatsApp compression.

### 6. Monthly Employee Analytics Card / Row (`AnalyticsTable`)

- Displays each crew member's monthly shift distribution as inline micro-pills (`P: 4`, `M: 5`, `S: 4`, `HP: 1`, `HP/S: 3`, `OFF: 3`), total estimated hours, **Fairness Badge** (`Seimbang` Emerald, `Terlalu Banyak HP` Amber, `Minim HP` Indigo), and **Fatigue Badge** (`Aman` Emerald, `Perlu Perhatian` Gold, `Rawan Lelah` Rose).

---

## Motion & Interaction Feedback

- **Optimistic Cell Update:** `0ms` delay — local Zustand state mutates immediately upon keypress (`P`, `M`, `S`, `O` for `OFF`) or click.
- **Save Status Indicator:** Subtle pill in the top toolbar transitions smoothly (`150ms ease`) between `Menyimpan...` (Iron text + pulse dot) and `Tersimpan` (Emerald check).
- **Popover / Bottom-Sheet:** `120ms cubic-bezier(0.16, 1, 0.3, 1)` fade-and-scale entrance. Respects `prefers-reduced-motion`.

---

## Accessibility & Ergonomics

- **Contrast Compliance:** Every pastel badge background/foreground pair maintains a minimum **7:1 WCAG AAA** contrast ratio (`#991B1B` on `#FEE2E2`, `#92400E` on `#FEF3C7`, `#1E40AF` on `#DBEAFE`, `#065F46` on `#D1FAE5`).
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

  /* Semantic Shift Badges */
  --color-shift-p-bg: #fef3c7;
  --color-shift-p-text: #92400e;
  --color-shift-m-bg: #e0e7ff;
  --color-shift-m-text: #3730a3;
  --color-shift-s-bg: #dbeafe;
  --color-shift-s-text: #1e40af;
  --color-shift-hp-bg: #f3e8ff;
  --color-shift-hp-text: #6b21a8;
  --color-shift-full-bg: #d1fae5;
  --color-shift-full-text: #065f46;
  --color-shift-off-bg: #fee2e2;
  --color-shift-off-text: #991b1b;
  --color-shift-x-bg: #f8fafc;
  --color-shift-x-text: #94a3b8;
  --color-shift-bko-bg: #ffedd5;
  --color-shift-bko-text: #9a3412;

  /* Fonts */
  --font-sans:
    "Inter", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}
```
