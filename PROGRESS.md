# PROGRESS.md — XXI Shift Planner (TSM Rungkut)

Dokumen ini berfungsi sebagai memori lintas sesi (_session memory_) bagi pengembang dan _AI coding agents_. Selalu perbarui file ini setiap kali menyelesaikan satu _task/slice_, mengambil keputusan teknis baru, atau menemukan _bug/edge case_ selama proses pengembangan.

---

## 1. Status Proyek Saat Ini

- **Fase Aktif:** Seluruh Fase (Fase 0 – Fase 4) Tuntas — Siap Rilis Produksi
- **Slice Terakhir Selesai:** Fase 4 / Item 4.12 (Master Tabel `jobdesks` Berbasis Database, Tab Kelola Jobdesk di `/settings`, Refactor Zero-Hardcode Engine, & Pengecualian Fairness `Daily Worker`)
- **Fokus Berikutnya:**
  1. Eksekusi `supabase/schema.sql`, `supabase/seed.sql`, `supabase/migrations/20261212_crew_request_rls.sql`, `supabase/migrations/20261212_crew_pin_security.sql`, dan **`supabase/migrations/20261214_jobdesks_master.sql`** di proyek Supabase produksi.
  2. Atur PIN awal kru di `/settings`, deploy ke Vercel, dan bagikan tautan `/request` ke grup WhatsApp kru TSM Rungkut.

---

## 2. Log Kemajuan per Fase (_Milestone Tracker_)

### Fase 0: Persiapan Pondasi & Database

- [x] **0.0 Dokumentasi & Arsitektur:** `PRD.md`, `AGENTS.md`, `PLAN.md`, dan `PROGRESS.md` selesai disusun.
- [x] **0.1 Inisialisasi Proyek Next.js:** Setup boilerplate Next.js, Tailwind CSS, Zustand, Supabase SDK, dan `html-to-image`.
- [x] **0.2 Setup Database Supabase:** Jalankan `schema.sql` (7 tabel + RLS) dan `seed.sql` (data divisi, cabang, dan karyawan TSM Rungkut).
- [x] **0.3 Konfigurasi Auth & Types:** Setup middleware proteksi rute `/schedule`, `/analytics`, `/settings` dan generate `types/database.ts`.

### Fase 1: Fondasi Autentikasi, App Shell & Core Schedule Matrix

- [x] **Fase 1 (Autentikasi & App Shell):**
  - Konfigurasi Google Fonts `Poppins` (400, 500, 600, 700) & `JetBrains Mono` di `app/layout.tsx`, serta CSS tokens di `app/globals.css` (`#F5F6F8`, `#FFFFFF`, `#D0D4E4`, `#6161FF`, plus semantic shift badges).
  - Konfigurasi Supabase SSR (`lib/supabase/client.ts`, `lib/supabase/server.ts` dengan `await cookies()`, `lib/supabase/middleware.ts`, dan `proxy.ts` Next.js 16) menggunakan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` & `<Database>`.
  - Halaman `/login` khusus SPV tanpa form/link pendaftaran.
  - Protected App Shell (`app/(dashboard)/layout.tsx`) dengan sticky Top Navigation Bar + `<Suspense>` session boundary dan halaman placeholder `/`, `/analytics`, `/settings`.
- [x] **Slice 1.1b (Manajemen Periode Jadwal):** Daftar periode jadwal mingguan di `/` (`ScheduleList`, format tanggal Indonesia, empty state), modal Buat Jadwal Baru (validasi hari Senin + pratinjau + auto-insert default shift `FULL`/`X`), serta kerangka `/schedule/[id]` (status switcher `DRAFT`/`REVIEW_AM`/`APPROVED` & Reset Jadwal dengan konfirmasi).
- [x] **Slice 1.2:** Pure logic engine (`lib/schedule-engine.ts` + `lib/date-utils.ts`) untuk pola `P → OFF → HP/S` (`applyRestPatternAutoFill` dengan pengecekan Minggu sebelumnya & pilihan akhir pekan), kalkulator `calculateDailyHeadcount`, filter `getAvailableBakingCrew`, validasi non-blocking `validateScheduleWarnings` (`GUIDE_UNDERSTAFFED`, `CLOPENING_RISK`, `WEEKEND_OFF`), serta **Hybrid Auto-Fill Mingguan** (`generateWeeklyAutoFill` 4 tahap: Supervisor Pair Rule, Rotasi OFF Senin–Kamis, Pola `P → OFF → HP/S` & anti-clopening Minggu→Senin, dan distribusi shift + rotasi `BAKING` Cafe).
- [x] **Slice 1.3:** Zustand store (`store/useScheduleStore.ts` — _Optimistic UI_ + _debounced auto-save_ 450ms + auto-fill `P → OFF → HP/S` + `runWeeklyAutoFill` batch save) & komponen `ScheduleMatrix.tsx` / `ScheduleDetailHeader.tsx` (`ShiftBadge`, `QuickPicker`, navigasi keyboard + pintasan, _sticky mobile column_, baris `BAKING (CAFE)`, rekap `TOTAL` real-time, peringatan non-blocking, & tombol `Auto-Fill Jadwal`).

### Fase 2: Approval Workflow, PNG Exporter & Master Data

- [x] **Slice 2.1:** Alur status `DRAFT` → `REVIEW_AM` → `APPROVED` (_read-only lock_ + tombol `Buka Revisi`), komponen `ExportCanvas.tsx` (`1200px` fixed width dengan header resmi, matriks utuh, baris `BAKING (CAFE)`, rekap harian, & blok tanda tangan SPV/AM), serta `ExportScheduleModal.tsx` (`html-to-image` `toPng` `pixelRatio: 2`, unduh `.png`, & salin ke clipboard).
- [x] **Slice 2.2:** Halaman `/settings` (`SettingsManager.tsx` & `settings/actions.ts`) untuk CRUD `employees` (per divisi, edit, toggle aktif tanpa menghapus histori `shift_entries`) dan `branches` (`TSM` terkunci sebagai Home Branch + tambah/toggle cabang tujuan luar cabang).

### Fase 3: Dashboard Analitik Bulanan (Fairness & Fatigue)

- [x] **Slice 3.1:** Pure logic engine (`lib/analytics-engine.ts`) untuk agregasi distribusi shift bulanan (`Masuk`, `OFF`, `Pagi`, `Mid/HP`, `Closing (S)`, `MOD`, `FULL`, `Luar Cabang`), indeks *Weekend Fairness*, deteksi risiko kelelahan (*clopening* `S`/`HP/S` → `P`/`HP` dan streak kerja beruntun `>= 6` hari lintas minggu), serta rekapitulasi tugas `BAKING` Cafe.
- [x] **Slice 3.2:** Halaman `/analytics` & `MonthlyAnalyticsDashboard.tsx` dengan filter bulan (`YYYY-MM`) dan divisi, 4 kartu KPI ringkas, tabel matriks keadilan & beban kerja (`JetBrains Mono` `tabular-nums` + badge peringatan lembut), serta panel bar horizontal rotasi PIC `BAKING` Cafe.

### Fase 4: Portal Pengajuan Kru, Production Hardening & Dokumentasi Rilis

- [x] **4.1 Production Hardening, Audit & Dokumentasi Rilis:** Audit responsivitas mobile (`375px–414px`) seluruh rute (`/`, `/schedule/[id]`, `/analytics`, `/settings`, `/request`, `/login`) untuk mencegah overflow horizontal (`min-w-0`, wrapping tab/tombol header, lebar sticky column optimal), audit konsistensi copy bahasa Indonesia, verifikasi `tsc --noEmit` & `npm run build`, serta penyusunan panduan operasional lengkap di `README.md`.
- [x] **4.2 Portal Pengajuan Libur & Tukar Shift Kru:** Portal pengajuan publik mobile-first (`/request`, dikecualikan dari login di `lib/supabase/middleware.ts`), migrasi RLS `anon` (`supabase/migrations/20261212_crew_request_rls.sql`), form pengajuan `OFF_REQUEST` & `SHIFT_SWAP` beserta daftar status pengajuan terbaru, serta `ShiftRequestsPanel` di `/schedule/[id]`.
- [x] **4.3 Keamanan PIN, Validasi Tanggal WIB & Approval Tukar Shift:** Migrasi `supabase/migrations/20261212_crew_pin_security.sql` (`employees.pin_code`, `REVOKE SELECT (pin_code)` dari `anon`, pencabutan `INSERT` langsung `anon` ke `shift_requests`, serta RPC `SECURITY DEFINER` `get_crew_swappable_dates` dan `submit_verified_shift_request` dengan batas H-1/H+14 WIB); pembaruan `/request` (verifikasi PIN 4-digit, batas `min`/`max` WIB untuk `Request OFF`, dropdown jadwal masuk `>= H+1` untuk `Tukar Shift`), manajemen PIN kru di `/settings` (ubah manual + acak PIN cepat), serta badge `Crosscheck ke Rekan Pengganti` & pertukaran atomik `shift_code`/`branch_code` (termasuk fallback `'OFF'` bila rekan belum punya entri) saat SPV menyetujui `SHIFT_SWAP`.
- [x] **4.4 Undo/Redo Matriks & Metrik Jam Kerja + Fairness Eksplisit:** Menambahkan stack riwayat `Undo`/`Redo` hingga 30 langkah pada `store/useScheduleStore.ts` (termasuk diff sync ke Supabase untuk perubahan sel, auto-fill pola, task `BAKING`, & batch Auto-Fill) beserta tombol toolbar dan pintasan keyboard `Ctrl/Cmd+Z` & `Ctrl/Cmd+Shift+Z` (atau `Ctrl+Y`) di `ScheduleMatrix.tsx`; memperkaya `lib/analytics-engine.ts` dan `MonthlyAnalyticsDashboard.tsx` dengan `getEstimatedShiftHours` (Reguler `8j`, `HP`/`HP/S` `5,5j`, `FULL` `12j`), kolom `Est. Jam` + selisih rata-rata divisi, serta `fairnessScore` (`0–100`) & badge `Seimbang` / `Terlalu Banyak HP` / `Minim HP` pada KPI dan tabel.
- [x] **4.5 Ringkasan "Hari Ini" di `/` & Akurasi Lintas Bulan di `/analytics`:** Menambahkan server component `TodayOperationalSummary.tsx` (terbungkus `<Suspense>` di `app/(dashboard)/page.tsx`) yang menampilkan kru masuk fisik/luar cabang, `OFF`, PIC `BAKING`, daftar pengajuan `PENDING`, serta rincian kru per shift (`P`, `M/HP`, `S/HP/S`, `MOD/FULL`) untuk hari berjalan (`Asia/Jakarta` WIB); memperbarui `analytics/page.tsx` dan `lib/analytics-engine.ts` agar mengambil 14 hari sebelum awal bulan khusus untuk mendeteksi *clopening* (mis. `30 Nov S -> 1 Des P`) dan streak beruntun `>= 6` hari lintas bulan tanpa memengaruhi total hari/jam bulan terpilih; serta menyelaraskan istilah UI dari `BKO` menjadi `Luar Cabang` sesuai `PRD.md`.
- [x] **4.6 Ambang Kelelahan 2-Level & Guardrail Streak Lintas Minggu (`Toggle Switch`):** Menyesuaikan deteksi kelelahan di `lib/analytics-engine.ts` & `MonthlyAnalyticsDashboard.tsx` menjadi 2 tingkat realistis operasional bioskop (`7 hari` = `Perlu Perhatian` amber tanpa menaikkan KPI bahaya, `≥ 8 hari` + `Clopening` = `Rawan Lelah` merah masuk KPI utama); menambahkan deteksi `STREAK_RISK` lintas minggu (`previousWeekEntries` + minggu aktif `≥ 8 hari`) di `validateScheduleWarnings` (`lib/schedule-engine.ts`) beserta tombol switch **`Cek Streak ≥8h`** di toolbar `ScheduleMatrix.tsx` (tersimpan di `localStorage`) agar SPV bisa menyalakan/mematikan saat mengisi jadwal fleksibel.
- [x] **4.7 Posisi Baris Baking, Sticky Header Matriks & Picker Senin Mobile:** Memindahkan baris `BAKING (CAFE)` ke tepat di bawah divisi `CAFE` (baik di editor `ScheduleMatrix.tsx` maupun `ExportCanvas.tsx`); membuat header hari (`Senin`–`Minggu`) dan pojok kiri `Karyawan / Jobdesk` pada `ScheduleMatrix.tsx` tetap lengket (`sticky top-0`) saat scroll vertikal dengan `overflow-auto` + `border-separate border-spacing-0`; serta memperbaiki modal `CreateScheduleModal.tsx` di iPhone/mobile dengan pemilih dropdown khusus daftar hari Senin (4 minggu lalu s.d. 12 minggu depan) dan auto-snap ke Senin apabila user memilih tanggal manual lewat kalender.
- [x] **4.8 Dual-Mode Ekspor PNG, Single Page Scroll & Compact Button Box:** Menambahkan switch **`Detail (ON/OFF)`** pada `ExportScheduleModal.tsx` & `ExportCanvas.tsx` (ON = format lengkap persetujuan AM; OFF = versi *compact* hanya nama karyawan, hari/tanggal, dan kode shift tanpa jobdesk, kolom rekap, `BAKING`, total masuk/off/fisik/luar cabang, keterangan, catatan, maupun TTD); menghapus inner vertical scrollbar pada `ScheduleMatrix.tsx` agar hanya memakai scroll utama halaman sambil tetap menjaga header hari sticky di bawah navbar lewat *floating header* tersinkron (`ResizeObserver` + bidirectional `scrollLeft` sync); serta memadatkan kontrol toolbar ke dalam box button `ScheduleDetailHeader.tsx` (`Status`, switch `Cek Streak ≥8h`, kapsul `Mode Baca | Buka Revisi`, `Auto-Fill`, `Reset`, `Ekspor PNG`) dengan indikator sinkronisasi & Undo/Redo berbentuk ikon ringkas di atas grid.
- [x] **4.9 Penyempurnaan Jadwal & Analitik Operasional F&B:** Memastikan baris `BAKING (CAFE)` tetap tampil pada mode ekspor PNG *Compact* (`Detail = OFF`); memindahkan ikon status sinkronisasi ke luar pembungkus box button tepat di sebelah `Status` di `ScheduleDetailHeader.tsx` (dan membersihkan bar Undo/Redo matriks); menyembunyikan panel `Pengajuan Kru` pada `/schedule/[id]` untuk periode yang sudah terlewat (`schedule.end_date < todayWIB`); melengkapi `computeMonthlyAnalytics` dengan daftar kejadian `clopeningEvents`, `workStreakEvents`, serta `weekendOffTakers` (dengan hitungan khusus OFF Minggu); menjadikan kartu **Peringatan Kelelahan** interaktif membuka modal popup rincian penyebab per kru; serta mengganti kartu **Weekend Off Terendah** menjadi **Ambil Off Weekend** (lengkap dengan modal rincian tanggal Jum–Min dan sorotan khusus untuk OFF hari Minggu).
- [x] **4.10 Desain Ulang Ekspor PNG Modern Ramah HP:** Merombak `ExportCanvas.tsx` dan `ExportScheduleModal.tsx` menggabungkan keterbacaan tabel mobile dengan estetika modern *cool-slate*: setiap divisi (`CAFE`, `GUIDE`, `TEKNIKAL & SECURITY`, `CLEANING`) dipisah menjadi kartu terpisah dengan aksen Indigo dan pengulangan header hari (`Senin`–`Minggu` + sorotan akhir pekan); sel kode shift menggunakan palet *full-cell soft pastel* dengan teks gelap kontras tinggi (`#E0F2FE`/`#0369A1`, `#E0E7FF`/`#3730A3`, `#EDE9FE`/`#6D28D9`, `#FEE2E2`/`#B91C1C` untuk `OFF`, dll.) agar tajam saat dikompres WhatsApp; lebar kanvas mode *Compact* dioptimalkan ke `820px` agar proporsi teks besar di layar HP (sementara mode *Detail AM* tetap `1200px` dengan kartu rekap terpisah); serta memperbarui dokumentasi token di `DESIGN.md`.
- [x] **4.11 Smart Auto-Fill v2 & Guardrail Supervisor (`lib/schedule-engine.ts`):** Memindahkan alokasi `OFF` sebelum *pairing* SPV agar `AKBAR` tetap menerima jatah `OFF` meski jadwal `PUTRI` Senin–Kamis sudah diisi manual (plus pencegahan streak `≥ 8` hari dari `previousWeekEntries` & fallback Jumat); menerapkan aturan Lead/Support (`PUTRI` prioritas utama, `AKBAR` penutup celah, `M` otomatis saat hanya 1 SPV bertugas di `TSM`, dan dilarang bentrok shift sama); menyeimbangkan `P/M/S` per sub-jobdesk (`Cashier` vs `Commies` vs `Mixologist`); memprioritaskan `Commies`/`Mixologist` Pagi/Mid untuk rotasi `BAKING (CAFE)`; serta menambahkan deteksi `SUPERVISOR_OVERLAP` & *clopening* `HP/S → P` pada `validateScheduleWarnings`.
- [x] **4.12 Master `jobdesks` Berbasis Database & Zero-Hardcode Engine (`supabase/migrations/20261214_jobdesks_master.sql`, `/settings`, `lib/schedule-engine.ts`, `lib/analytics-engine.ts`):** Menambahkan tabel master `public.jobdesks` (hierarki `RM` hingga `Daily Worker`, `Security`, `Cleaning`, `supervisor_role`, `employment_type`, `can_cover_guide`, `baking_priority`, `is_outlet_schedulable`) beserta FK `employees.jobdesk_id` dan trigger sinkronisasi nama; mengubah input jobdesk kru di `SettingsManager.tsx` menjadi grouped `<select>` yang menyembunyikan `RM`/`AM` + auto-fill divisi/shift default serta menambah tab **Master Jobdesk**; menghilangkan hardcode nama `PUTRI`/`AKBAR` & string jobdesk di `schedule-engine.ts`; mengelompokkan pool `Team Lead Teknikal` + `Teknikal`; mengecualikan `DAILY_WORKER` dari penalti/rata-rata Fairness di `analytics-engine.ts`; serta menambahkan unit test regresi zero-hardcode & `Daily Worker`.

---

## 3. Keputusan Teknis & Aturan Bisnis Terkunci (_Architectural Decisions_)

Agar _AI coding agent_ di sesi berikutnya tidak mengulang diskusi atau menyimpang dari kesepakatan awal, berikut keputusan inti yang sudah dikunci:

1. **Pivot dari Excel ke Web App:** Diputuskan membangun web app (Next.js + Supabase + Vercel) dibandingkan Excel Macro agar mendukung memori lintas minggu, analitik bulanan _Fairness & Fatigue_, dan ekspansi _Self-Service Crew Portal_.
2. **Standar Kode Shift & Durasi:**
   - `P` = Pagi, `M` = Middle (bukan Malam/Closing), `S` = Siang (hingga _closing_).
   - `HP` = Hari Pendek Pagi (5,5 jam), `HP/S` = Hari Pendek Sore (5,5 jam).
   - `MOD` = _Manager on Duty_ (rotasi SPV Putri & Akbar), `FULL` = Full shift (default Security: Andi), `X` = Slot `(BACKUP)` kosong.
3. **Aturan Pola Istirahat (`P → OFF → HP/S`):**
   - Saat sel diubah menjadi `OFF`, $H-1$ otomatis diisi `P` (jika kosong, termasuk mengecek hari Minggu jadwal periode sebelumnya jika `OFF` di Senin).
   - $H+1$ otomatis diisi `HP/S` jika jatuh pada hari kerja (Senin–Jumat). Jika jatuh pada Sabtu/Minggu, sistem memunculkan opsi pilihan (`HP/S` vs shift reguler) menyesuaikan keramaian film.
4. **Pemisahan Headcount Cabang:**
   - Tabel cabang menggunakan nama `branches` dengan penanda `is_home_branch = TRUE` untuk `RKT` (TSM Rungkut), dan `FALSE` untuk cabang tujuan perbantuan (`RYL`, `NGL`, dll.).
   - Kalkulator `TOTAL MASUK` memisahkan kru yang hadir fisik di Rungkut dengan kru yang sedang bertugas di cabang luar agar SPV tidak salah membaca kekuatan tim di lokasi.
5. **Visual & Ekspor:**
   - Menggunakan palet _Soft Tinted Badges_ (bukan warna primer terang) dan merender ekspor PNG untuk Area Manager melalui kontainer terpisah berlebar tetap `1200px`.
   - Sistem desain _marketing_ ber-padding besar (seperti monday.com/Skylearn) ditolak karena tidak sesuai untuk matriks data padat.
6. **Portal Kru Tanpa Login (`/request`) dengan Verifikasi PIN:**
   - Diputuskan menggunakan akses publik terbatas berbasis RLS `anon` (`supabase/migrations/20261212_crew_request_rls.sql` & `20261212_crew_pin_security.sql`) pada halaman `/request`. Kolom `employees.pin_code` dicabut hak bacanya dari `anon` (`REVOKE SELECT (pin_code)`) dan pengajuan wajib melalui RPC `SECURITY DEFINER` `submit_verified_shift_request` + `get_crew_swappable_dates` agar verifikasi PIN 4-digit, batas tanggal WIB (`>= H+1`), dan kepemilikan shift kerja tidak dapat dibypass dari sisi klien. `schedules` dan `shift_entries` tetap tertutup dari query langsung role `anon`.

---

## 4. Catatan Bug, Kendala & Solusi (_Troubleshooting Log_)

- [2026-12-11] **Masalah:** Next.js 16 dengan `cacheComponents: true` menolak pembacaan `cookies()` di top-level `app/(dashboard)/layout.tsx`, dan konvensi `middleware.ts` telah diganti menjadi `proxy.ts`. | **Solusi:** Membungkus komponen server `UserSessionControls` (yang memanggil `createClient()` + `supabase.auth.getUser()`) ke dalam `<Suspense>` di `app/(dashboard)/layout.tsx`, serta mengekspor `proxy()` di `proxy.ts` yang memanggil `updateSession` dari `lib/supabase/middleware.ts`.
- [2026-12-11] **Masalah:** `next build` Turbopack gagal menghubungkan child process CSS loader `@tailwindcss/turbopack` melalui socket loopback (`connect EPERM 127.0.0.1`), sedangkan `'workerThreads'` di-fallback ke `'childProcesses'` pada Node.js `v26.13.1`. | **Solusi:** Menambahkan `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` pada `next.config.ts` sehingga `next build` berjalan bersih.

- Format entri: `- [YYYY-MM-DD] **Masalah:** ... | **Solusi:** ...`

---

## 5. Instruksi Update untuk AI Agent

Setiap kali kamu menyelesaikan satu tugas dari `PLAN.md`:

1. Ubah status checkbox `[ ]` menjadi `[x]` pada bagian **Log Kemajuan per Fase**.
2. Perbarui bagian **Status Proyek Saat Ini** agar mengarah ke _slice_ berikutnya.
3. Catat setiap keputusan baru atau perbaikan _bug_ pada Bagian 3 atau Bagian 4 sebelum mengakhiri sesi.
