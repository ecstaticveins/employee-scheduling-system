# AGENTS.md — XXI Shift Planner (TSM Rungkut)

Dokumen ini adalah instruksi sistem wajib bagi seluruh AI coding agents yang bekerja di repositori ini. Selalu baca dan patuhi aturan di bawah ini sebelum menulis atau memodifikasi kode.

---

## 1. Konteks Proyek & Referensi Utama

- **Tujuan Aplikasi:** Aplikasi penjadwalan shift mingguan (Senin–Minggu) dan analitik bulanan untuk operasional bioskop **XXI Transmart (TSM) Rungkut**.
- **Sumber Kebenaran (_Source of Truth_):** Seluruh kebutuhan fitur, aturan bisnis, palet warna, dan struktur database mengacu pada file **`PRD.md`** di root repositori.
- **Batasan Ruang Lingkup (_Strict Out-of-Scope_):** DILARANG membuat fitur absensi GPS/selfie, _payroll_/perhitungan gaji, integrasi POS/WhatsApp API otomatis, atau arsitektur _multi-tenant_ SaaS. Fokus hanya pada kebutuhan internal XXI TSM Rungkut.

---

## 2. Tech Stack & Standar Arsitektur

- **Framework:** Next.js (App Router) dengan TypeScript (`strict: true`).
- **Styling:** Tailwind CSS (gunakan kelas utilitas standar dengan palet warna dari `PRD.md`).
- **State Management:** Zustand (atau React State terpusat) untuk mengelola matriks jadwal secara lokal (_Optimistic UI_).
- **Backend & Database:** Supabase (`@supabase/ssr` & `@supabase/supabase-js`) untuk PostgreSQL dan Autentikasi.
- **Export Engine:** `html-to-image` (atau `@vercel/og`) untuk render jadwal ke PNG resolusi tinggi.
- Gunakan `process.env.NEXT_PUBLIC_SUPABASE_URL` dan `process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (format key baru Supabase `sb_publishable_...`) untuk inisialisasi `@supabase/ssr`. Jangan gunakan `ANON_KEY`.

---

## 3. Aturan Skema Database & Keamanan

1. **Jangan Mengubah Skema Sepihak:** Gunakan struktur tabel yang tertulis di `PRD.md` (`branches`, `divisions`, `employees`, `schedules`, `shift_entries`, `daily_tasks`, `shift_requests`). Jangan mengubah nama kolom atau menambah tabel baru tanpa persetujuan eksplisit.
2. **Keamanan & RLS:**
   - Semua akses data wajib dilindungi Supabase Auth dan Row Level Security (RLS).
   - Jangan membuat halaman pendaftaran publik (`/register` atau `/signup`); akun SPV dibuat langsung melalui dashboard Supabase.
3. **Integritas Data:** Gunakan operasi `upsert` dengan constraint `(schedule_id, employee_id, shift_date)` saat menyimpan perubahan sel matriks.

---

## 4. Pemisahan Logika Bisnis (_Pure Functions_)

JANGAN menaruh rumus kompleks, validasi shift, atau kalkulasi analitik langsung di dalam komponen UI React (`.tsx`). Pisahkan ke dalam modul murni di folder `/lib`:

- **`lib/schedule-engine.ts`:**
  - Logika _Auto-Fill_ pola **`P` → `OFF` → `HP/S`** (termasuk pengecualian akhir pekan Sabtu/Minggu dan pengecekan hari Minggu periode sebelumnya).
  - Kalkulator `TOTAL MASUK` dan `TOTAL OFF` (memisahkan kru yang hadir fisik di `RKT` vs yang bertugas ke cabang luar seperti `RYL`/`NGL`).
  - Validasi peringatan lunak (_non-blocking_): deteksi _clopening_ (`S` bertemu `P` esok hari) dan kekurangan slot divisi `GUIDE` (`< 2` orang).
  - Filter daftar kru `CAFE` yang valid untuk sub-tugas harian `BAKING` (mengecualikan yang `OFF` atau bertugas di cabang lain).
- **`lib/analytics-engine.ts`:**
  - Agregasi jumlah shift bulanan per karyawan (`P`, `M`, `S`, `HP`, `HP/S`, `MOD`, `FULL`, `OFF`, dan tugas luar cabang).
  - Kalkulasi status **Fairness** (perbandingan rasio shift 5,5 jam `HP`/`HP/S` dan closing `S` terhadap rata-rata divisi).
  - Kalkulasi **Fatigue Status** (`Aman`, `Perlu Perhatian`, `Rawan Lelah`) berdasarkan hari kerja berturut-turut tanpa `OFF` lintas minggu dan transisi `S` → `P`.

---

## 5. Standar UI/UX & Kode Shift

- **Optimistic UI (Wajib):** Setiap klik atau ketik kode shift pada matriks jadwal HARUS memperbarui state tampilan secara instan (`< 50ms`) tanpa menampilkan _loading spinner_ per sel. Sinkronisasi ke Supabase dilakukan di latar belakang menggunakan _debounce_ (`400ms–500ms`) dengan indikator status simpan halus di header (`Menyimpan...` / `Tersimpan`).
- **Navigasi Cepat Ala Spreadsheet:** Sel matriks harus mendukung navigasi tombol panah keyboard (`↑` `↓` `←` `→`), ketik langsung kode shift (`P`, `M`, `S`, `OFF`), serta menu/popover cepat untuk opsi lanjutan (`HP`, `HP/S`, `MOD`, `P (Guide)`, dan pilihan cabang dari tabel `branches`).
- **Responsivitas Mobile:** Pada layar ponsel, kolom `Nama` pada tabel matriks wajib menggunakan `position: sticky; left: 0` dan pemilihan shift menggunakan _bottom-sheet_.
- **Komponen Ekspor PNG Terpisah:** Buat komponen render khusus (`components/schedule/ExportCanvas.tsx`) dengan lebar tetap `1200px` agar hasil unduhan gambar selalu tajam, rapi, dan tidak terpotong saat dikirim ke Area Manager via WhatsApp.
- **Palet Warna Semantik (Soft Tinted Badges):** Gunakan warna lembut yang ramah di mata sesuai `PRD.md`:
  - `P` / `P (Guide)`: Warm Amber (`bg-[#FEF3C7] text-[#92400E]`)
  - `M`: Soft Indigo (`bg-[#E0E7FF] text-[#3730A3]`)
  - `S`: Sky Blue (`bg-[#DBEAFE] text-[#1E40AF]`)
  - `HP` / `HP/S`: Muted Lavender (`bg-[#F3E8FF] text-[#6B21A8]`)
  - `MOD` / `FULL`: Sage Emerald (`bg-[#D1FAE5] text-[#065F46]`)
  - `OFF`: Soft Rose (`bg-[#FEE2E2] text-[#991B1B]`)
  - `X`: Ghost Gray (`bg-[#F8FAFC] text-[#94A3B8]`)
  - Cabang Luar (`RYL`, `NGL`, dll.): Soft Peach (`bg-[#FFEDD5] text-[#9A3412]`)

---

## 6. Struktur Folder Proyek

Pertahankan struktur folder berikut agar kode tetap modular dan mudah dipelihara:

```text
├── app/
│   ├── (auth)/login/          # Halaman login khusus SPV
│   ├── (dashboard)/
│   │   ├── schedule/[id]/     # Editor matriks jadwal mingguan & preview export
│   │   ├── analytics/         # Dashboard analitik bulanan (Fairness & Fatigue)
│   │   └── settings/          # CRUD Master Data (Employees & Branches)
├── components/
│   ├── schedule/              # Komponen Grid, Cell, BakingRow, SummaryFooter, ExportCanvas
│   ├── analytics/             # Kartu & tabel rekap bulanan karyawan
│   └── ui/                    # Komponen dasar (Badge, Modal, BottomSheet, Toast)
├── lib/
│   ├── supabase/              # Client, Server, dan Middleware Supabase
│   ├── schedule-engine.ts     # Pure functions logika jadwal & auto-fill
│   └── analytics-engine.ts    # Pure functions kalkulasi Fairness & Fatigue
├── store/
│   └── useScheduleStore.ts    # Zustand store untuk Optimistic UI & auto-save
└── types/
    └── database.ts            # Generated TypeScript types dari Supabase
```

---

## 7. Alur Kerja Agent (_Execution Protocol_)

1. **Kerjakan Bertahap (_Vertical Slices_):** Bangun fitur satu per satu sesuai fase di `PRD.md`. Jangan membuat seluruh halaman sekaligus dalam satu langkah besar.
2. **Validasi Sebelum Selesai:** Pastikan tidak ada error TypeScript (`npm run build` / `tsc --noEmit`) sebelum menyatakan suatu tugas selesai.
3. **Konfirmasi Perubahan Besar:** Jika menemukan kebutuhan perubahan struktur database atau alur bisnis yang berbeda dari `PRD.md`, tanyakan dan konfirmasi terlebih dahulu sebelum mengubah kode.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
