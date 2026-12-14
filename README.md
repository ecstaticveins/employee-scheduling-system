# XXI Shift Planner — TSM Rungkut

Aplikasi web internal untuk penyusunan jadwal shift mingguan (Senin–Minggu), otomatisasi pola istirahat, persetujuan Area Manager (ekspor PNG), analitik beban kerja bulanan, dan portal pengajuan kru operasional bioskop **XXI Transmart (TSM) Rungkut**.

---

## Fitur Utama

- **Manajemen Periode & Matriks Jadwal (`/` & `/schedule/[id]`):**
  - Pembuatan periode mingguan terkunci hari Senin dengan pengisian otomatis shift default (`FULL` untuk Security dan `X` untuk baris `(BACKUP)`).
  - Editor matriks *Optimistic UI* (pembaruan seketika + *debounced auto-save* `450ms` ke Supabase), dukungan pintasan keyboard (`↑` `↓` `←` `→`, `P`, `M`, `S`, `O` untuk `OFF`, `X`, `Delete`/`Backspace`, `Enter`), *Quick-Picker* popover di desktop dan *bottom-sheet* di ponsel, serta baris `BAKING (CAFE)` terfilter otomatis.
  - Rekap harian *real-time* memisahkan `TOTAL MASUK`, `TOTAL OFF`, `FISIK TSM`, dan `LUAR CABANG`, disertai peringatan *non-blocking* (slot Guide `< 2`, risiko *clopening*, dan `OFF` akhir pekan).
- **Hybrid Auto-Fill Mingguan & Pola Istirahat (`P → OFF → HP/S`):**
  - Otomatis mengisi `D - 1` dengan `P` dan `D + 1` hari kerja dengan `HP/S` saat memilih `OFF` (termasuk pengecekan hari Minggu periode sebelumnya).
  - Tombol **Auto-Fill Jadwal** (4 tahap) hanya mengisi sel kosong tanpa menimpa sel manual/approval, mematuhi *Supervisor Pair Rule* (`PUTRI` ↔ `AKBAR`), rotasi `OFF` Senin–Kamis, anti-clopening Minggu→Senin, kuota minimal 2 personel Guide, serta rotasi PIC `BAKING` berdasarkan jumlah tugas bulanan terendah.
- **Alur Persetujuan & Ekspor PNG (`1200px`):**
  - Siklus status `DRAFT` → `REVIEW_AM` → `APPROVED` (mengunci matriks menjadi *read-only* dengan tombol **Buka Revisi**).
  - Tombol **Ekspor Gambar AM** merender kanvas tetap `1200px` (2x Retina PNG) siap unduh maupun salin langsung ke clipboard untuk dikirim ke WhatsApp Area Manager.
- **Dashboard Analitik Bulanan (`/analytics`):**
  - Ringkasan KPI bulanan, distribusi shift per kru (`Masuk`, `Est. Jam`, `OFF`, `Pagi`, `Mid/HP`, `Closing (S)`, `Luar Cabang`), skor & status **Fairness** divisi, indeks keadilan libur akhir pekan (*Weekend Fairness*), deteksi kelelahan (*Clopening* & *streak* kerja `>= 6` hari beruntun lintas bulan), serta grafik batang rotasi `BAKING` Cafe.
- **Master Data (`/settings`):**
  - Pengelolaan data kru per divisi (tambah, edit dengan pilihan jobdesk terstruktur dari database, urutan, atur/acak PIN 4-digit, status aktif/nonaktif tanpa menghapus riwayat `shift_entries` lama), pengelolaan **Master Jobdesk** (hirarki `RM` hingga `Daily Worker` & outsourcing, peran `Lead/Support SPV`, `Cover Guide`, prioritas `BAKING`), dan manajemen kode cabang luar (`TSM` terkunci sebagai *Home Branch*).
- **Portal Pengajuan Kru (`/request`):**
  - Halaman publik *mobile-first* tanpa login bagi kru untuk mengajukan `Request OFF` atau `Tukar Shift` serta memantau status persetujuan (`PENDING`, `APPROVED`, `REJECTED`). Pengajuan `PENDING` tampil langsung di panel persetujuan pada halaman `/schedule/[id]`.

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, Cache Components & Proxy) + TypeScript (`strict: true`)
- **UI & Styling:** Tailwind CSS v4 + `lucide-react` + Google Fonts (`Poppins` & `JetBrains Mono`)
- **State Management:** Zustand (`store/useScheduleStore.ts`)
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`)
- **Export PNG:** `html-to-image`

---

## Persiapan & Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js (disarankan v20+ LTS; proyek diuji pada Node.js) dan `npm`
- Akun & proyek **Supabase**

### 2. Instalasi Dependensi

```bash
npm install
```

### 3. Konfigurasi Environment (`.env.local`)

Buat file `.env.local` di root proyek dan isi dengan kredensial proyek Supabase Anda:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxxxxxxxxxx
```

> **Catatan:** Aplikasi ini menggunakan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (format key baru Supabase `sb_publishable_...`), **bukan** `ANON_KEY`.

### 4. Setup Skema Database & Kebijakan RLS di Supabase

Buka **Supabase Dashboard → SQL Editor**, lalu jalankan skrip berikut secara berurutan:

1. [supabase/schema.sql](supabase/schema.sql) — membuat struktur tabel inti (`branches`, `divisions`, `jobdesks`, `employees`, `schedules`, `shift_entries`, `daily_tasks`, `shift_requests`), constraint, index, trigger `updated_at`, dan Row Level Security (RLS) dasar untuk role `authenticated`.
2. [supabase/seed.sql](supabase/seed.sql) — mengisi data master awal cabang (`TSM`, `RYL`, `NGL`), 4 divisi, 16 posisi standar Cinema XXI di `jobdesks`, serta 17 karyawan reguler + 3 slot `(BACKUP)` TSM Rungkut.
3. [supabase/migrations/20261212_crew_request_rls.sql](supabase/migrations/20261212_crew_request_rls.sql) — mengizinkan akses terbatas role `anon` untuk halaman `/request` (membaca daftar kru aktif non-backup dan status pengajuan) tanpa membuka akses ke `schedules` maupun `shift_entries`.
4. [supabase/migrations/20261212_crew_pin_security.sql](supabase/migrations/20261212_crew_pin_security.sql) — menambahkan kolom `pin_code` pada `employees` (terproteksi dari query `anon`) serta fungsi RPC `SECURITY DEFINER` `get_crew_swappable_dates` dan `submit_verified_shift_request` untuk validasi PIN 4-digit dan batas tanggal WIB (`>= H+1`).
5. [supabase/migrations/20261214_jobdesks_master.sql](supabase/migrations/20261214_jobdesks_master.sql) — membuat/menyelaraskan master tabel `public.jobdesks`, memblokir akses `anon` ke `jobdesks`, menambah FK `employees.jobdesk_id` + trigger sinkronisasi nama otomatis, serta memigrasikan data kru lama (`PUTRI` → `Lead Supervisor`, `AKBAR` → `Supervisor`, `Backup Cafe` → `Cashier`, dll.).

### 5. Menjalankan Server Development

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

---

## Prosedur Pembuatan Akun Supervisor (SPV)

Demi keamanan operasional internal, fitur pendaftaran publik (`/register` atau `/signup`) **sengaja tidak disediakan**. Seluruh akun SPV dibuat langsung oleh administrator melalui dashboard Supabase:

1. Buka **Supabase Dashboard → Authentication → Users**.
2. Klik **Add user** → **Create new user**.
3. Masukkan **Email** dan **Password** akun SPV (misalnya untuk SPV Putri atau Akbar).
4. Pastikan opsi **Auto Confirm User** dicentang agar akun dapat langsung digunakan tanpa konfirmasi email ulang.
5. Klik **Create user**. SPV kini dapat masuk melalui halaman `/login`.

---

## Membagikan Portal Pengajuan Kru (`/request`) ke WhatsApp

Portal pengajuan kru dapat diakses langsung oleh seluruh kru tanpa login melalui rute:

```text
https://<domain-aplikasi-anda>/request
```

Bagikan tautan tersebut ke grup WhatsApp kru TSM Rungkut:
1. Kru memilih nama sendiri (tersimpan otomatis di browser HP untuk kunjungan berikutnya).
2. Kru memilih jenis pengajuan (**Request OFF** atau **Tukar Shift** beserta rekan pengganti), tanggal target, dan alasan singkat.
3. Status pengajuan (`Menunggu SPV`, `Disetujui`, `Ditolak`) dapat dipantau mandiri di halaman yang sama.
4. Pengajuan yang masuk pada rentang tanggal periode aktif akan otomatis muncul di **Panel Pengajuan Kru** pada halaman `/schedule/[id]`. Ketika SPV menekan **Setujui** pada `Request OFF`, sel jadwal kru pada tanggal tersebut otomatis berubah menjadi `OFF` dan memicu pola istirahat.

---

## Deploy ke Vercel

1. Push repositori ke GitHub/GitLab/Bitbucket.
2. Buka [Vercel Dashboard](https://vercel.com), klik **Add New… → Project**, lalu pilih repositori ini.
3. Pada bagian **Environment Variables**, tambahkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Klik **Deploy** dan tunggu proses `next build` selesai.
5. Setelah mendapatkan domain produksi Vercel (mis. `https://xxi-shift-planner.vercel.app`), buka **Supabase Dashboard → Authentication → URL Configuration** dan tambahkan domain tersebut ke **Site URL** serta **Redirect URLs**.

---

## Perintah Pengujian & Validasi

```bash
# Pengecekan tipe TypeScript
npx tsc --noEmit

# Pengecekan ESLint
npm run lint

# Build produksi Next.js
npm run build
```
