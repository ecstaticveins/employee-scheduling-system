# Product Requirements Document (PRD)

**Nama Produk:** XXI Shift Planner — Transmart (TSM) Rungkut  
**Versi:** 3.0 (Production-Ready Specification for Vibecoding)  
**Target Pengguna:** Supervisor (SPV) Operasional & Crew Bioskop XXI TSM Rungkut  
**Tech Stack:** Next.js (App Router), TypeScript, Tailwind CSS, Zustand, Supabase (PostgreSQL + Auth), Vercel

---

## 1. Problem Statement (Latar Belakang Masalah)

Penyusunan jadwal mingguan kru (Senin–Minggu) di bioskop XXI Transmart (TSM) Rungkut saat ini dilakukan secara manual menggunakan Excel. Setiap minggu, Supervisor (SPV) harus menghapus isi sel jadwal lama satu per satu, mengetik ulang kode shift untuk 17 karyawan reguler dan 3 slot _backup_, mewarnai sel secara manual, serta menghitung ulang jumlah kru yang masuk dan libur (`OFF`).

Proses manual ini menimbulkan empat masalah utama di lapangan:

1. **Inefisiensi Waktu:** Pengisian ulang berulang setiap minggu memakan waktu dan rentan kesalahan ketik (_typo_).
2. **Anomali Perhitungan:** Angka rekap `TOTAL MASUK` dan `OFF` sering meleset karena sisa angka minggu sebelumnya tidak terhapus atau tidak memisahkan kru yang sedang bertugas ke luar cabang (`RYL`, `NGL`).
3. **Ketiadaan Memori Lintas Minggu:** Sistem manual tidak melacak jadwal hari Minggu periode sebelumnya, sehingga pola istirahat ideal (`P` → `OFF` → `HP/S`) atau potensi kelelahan lintas minggu harus diingat secara manual oleh SPV.
4. **Minim Visibilitas Kesejahteraan Kru:** SPV kesulitan memantau secara cepat apakah pembagian shift pendek (`HP`/`HP/S` berdurasi 5,5 jam) dan shift berat dalam satu bulan sudah merata (_fair_) dan aman dari kelelahan (_fatigue_).

---

## 2. Goals & Success Metrics (Tujuan & Indikator Keberhasilan)

### 2.1 Product Goals

1. **Mempercepat Penyusunan Jadwal:** Mengubah proses penyusunan jadwal dari pengisian manual satu per satu menjadi _1-click period generation_ dan _smart auto-fill_.
2. **Menjamin Akurasi Data Operasional:** Menghilangkan 100% kesalahan hitung rekap harian dan memisahkan kehadiran fisik di TSM Rungkut dengan tugas luar cabang.
3. **Menjaga Kesejahteraan & Keadilan Tim:** Menyediakan **Dashboard Analitik Bulanan** untuk memantau rincian shift tiap kru beserta indikator **Fairness** dan **Fatigue Status**.
4. **Mempermudah Proses Persetujuan (Approval):** Menghasilkan gambar jadwal beresolusi tinggi dengan palet warna nyaman di mata untuk dikirim ke Area Manager (AM) via WhatsApp.

### 2.2 Success Metrics (Target Terukur)

- Waktu penyusunan jadwal mingguan dari nol hingga siap kirim ke AM turun menjadi **< 10 menit**.
- Tingkat akurasi kalkulasi `TOTAL MASUK`, `TOTAL OFF`, dan filter petugas `BAKING` mencapai **100%** (otomatis tanpa rumus manual).
- Waktu respons UI saat mengedit sel matriks berjalan instan (**< 50ms** _perceived latency_ via _Optimistic UI_).

---

## 3. Target Users & Roles (Pengguna & Peran)

1. **Supervisor (SPV — Admin Utama / Authenticated):**
   - Putri & Akbar (atau SPV operasional yang bertugas).
   - Memiliki akses penuh untuk membuat/mengedit jadwal, menjalankan _auto-fill_, melihat Dashboard Analitik Bulanan, mengelola master data kru & cabang, menyetujui pengajuan kru, mengubah status persetujuan AM, dan mengekspor gambar jadwal.
2. **Crew / Karyawan Bioskop (Fase 3 — Self-Service Portal):**
   - 17 karyawan reguler di divisi Cafe, Guide, Teknikal & Security, dan Cleaning.
   - Mengakses portal untuk melihat jadwal final, mengecek rekap shift pribadi bulan berjalan, mengajukan _request_ tanggal `OFF`, dan mengajukan tukar shift (`Shift Swap`).
3. **Area Manager (AM — External Reviewer / Non-Login):**
   - Tidak perlu login ke aplikasi. Menerima hasil ekspor gambar jadwal (`PNG`) melalui WhatsApp untuk ditinjau dan disetujui.

---

## 4. User Stories

### 4.1 Penyusunan & Otomatisasi Jadwal (SPV)

- **US-01:** _Sebagai SPV, saya ingin membuat periode jadwal baru cukup dengan memilih tanggal hari Senin, agar seluruh tanggal Senin–Minggu, daftar 17 kru aktif, dan nilai default (`FULL` untuk Security, `X` untuk Backup) terisi otomatis tanpa menghapus data lama secara manual._
- **US-02:** _Sebagai SPV, saya ingin saat menentukan hari `OFF` seorang kru, aplikasi otomatis mengisi hari sebelumnya dengan `P` dan hari sesudahnya dengan `HP/S` (pada hari kerja), agar masa libur kru terasa lebih panjang tanpa saya harus mengetiknya satu per satu._
- **US-03:** _Sebagai SPV, saya ingin diberi pilihan cepat saat hari setelah `OFF` jatuh pada akhir pekan (Sabtu/Minggu), agar saya bisa menyesuaikan apakah kru tersebut masuk `HP/S` atau shift penuh (`P`/`M`/`S`) tergantung keramaian film._
- **US-04:** _Sebagai SPV, saya ingin aplikasi mengingat jadwal hari Minggu minggu lalu, agar saat saya menaruh `OFF` di hari Senin minggu baru, sistem otomatis mengisi `HP/S` di hari Selasa dan mengingatkan jika hari Minggu lalu belum diset `P`._
- **US-05:** _Sebagai SPV, saya ingin memilih petugas `BAKING` harian dari daftar yang otomatis menyaring kru Cafe yang sedang `OFF` atau bertugas di luar cabang, agar tidak terjadi jadwal bentrok._

### 4.2 Validasi, Approval & Ekspor (SPV)

- **US-06:** _Sebagai SPV, saya ingin melihat pemisahan jumlah kru yang hadir fisik di TSM Rungkut vs yang sedang bertugas di cabang lain (`RYL`/`NGL`), agar saya tidak salah menghitung kekuatan personel di lokasi._
- **US-07:** _Sebagai SPV, saya ingin mendapat peringatan visual (tanpa memblokir penyimpanan) jika divisi Guide kurang dari 2 orang atau ada kru yang mendapat shift `S` ketemu `P` keesokan harinya, agar saya bisa langsung memperbaikinya._
- **US-08:** _Sebagai SPV, saya ingin mengunduh gambar jadwal (`PNG`) yang tajam dan rapi untuk diajukan ke Area Manager, lalu mengunci jadwal menjadi `APPROVED` setelah disetujui agar siap disebar ke grup kru._

### 4.3 Analitik Bulanan & Portal Kru (SPV & Crew)

- **US-09:** _Sebagai SPV, saya ingin melihat Dashboard Analitik Bulanan yang merinci jumlah perolehan shift (`P`, `M`, `S`, `HP`, `HP/S`, `OFF`) tiap karyawan beserta status **Fairness** dan **Fatigue**, agar pembagian jam kerja bulan berikutnya lebih adil dan sehat._
- **US-10 (Fase 3):** _Sebagai Crew, saya ingin mengajukan tanggal `OFF` atau tukar shift lewat HP saya, agar SPV langsung melihat pengajuan tersebut saat menyusun jadwal mingguan._

---

## 5. Functional Requirements (Spesifikasi Fungsional)

### 5.1 Master Data & Kamus Kode Shift

Sistem mengelola 4 divisi utama dengan 17 kru reguler dan 3 slot _backup_:

1. **CAFE (7 Reguler + 1 Backup):** Putri (Supervisor), Caca (Cashier), Nazhwa (Cashier), Shela (Cashier), Dimas (Commies), Rio (Commies), Iras (Mixologist), `(BACKUP)` Cafe, serta sub-baris khusus **`BAKING`**.
2. **GUIDE (2 Reguler + 1 Backup):** Luluk (Guide), Ela (Guide), `(BACKUP)` Guide.
3. **TEKNIKAL & SECURITY (4 Reguler + 1 Backup):** Akbar (Supervisor), Elbi (Team Lead Teknikal), Nafiul (Teknikal), Andi (Security — default `FULL`), `(BACKUP)` Teknikal.
4. **CLEANING (4 Reguler):** Eka, Alfan, Reta, Hadi (Cleaning).

**Kamus Kode Shift & Skema Warna UI (Soft Tinted Badges):**

| Kode                | Arti / Kategori    | Durasi & Aturan                                          | Warna Latar / Teks                       |
| :------------------ | :----------------- | :------------------------------------------------------- | :--------------------------------------- |
| **`P`**             | Shift Pagi         | Full shift pembukaan operasional bioskop.                | _Warm Amber_ (`#FEF3C7` / `#92400E`)     |
| **`M`**             | Shift Middle       | Full shift tengah (menjembatani jam ramai pagi ke sore). | _Soft Indigo_ (`#E0E7FF` / `#3730A3`)    |
| **`S`**             | Shift Siang        | Full shift siang hingga operasional tutup (_closing_).   | _Sky Blue_ (`#DBEAFE` / `#1E40AF`)       |
| **`HP`**            | Hari Pendek (Pagi) | **5,5 jam** — masuk pagi, pulang lebih awal.             | _Muted Lavender_ (`#F3E8FF` / `#6B21A8`) |
| **`HP/S`**          | Hari Pendek (Sore) | **5,5 jam** — masuk sore hingga tutup.                   | _Muted Lavender_ (`#F3E8FF` / `#6B21A8`) |
| **`MOD`**           | _Manager on Duty_  | Penanggung jawab operasional harian (rotasi SPV).        | _Sage Emerald_ (`#D1FAE5` / `#065F46`)   |
| **`FULL`**          | Full Shift         | Khusus posisi Security (Andi) pada hari kerja.           | _Sage Emerald_ (`#D1FAE5` / `#065F46`)   |
| **`OFF`**           | Libur Mingguan     | Wajib 1x per minggu untuk setiap kru reguler.            | _Soft Rose_ (`#FEE2E2` / `#991B1B`)      |
| **`X`**             | Slot Kosong        | Penanda baris `(BACKUP)` tidak digunakan.                | _Ghost Gray_ (`#F8FAFC` / `#94A3B8`)     |
| **`P (Guide)`**     | _Cross-Jobdesk_    | Crew Cashier yang diperbantukan mengisi pos Guide.       | _Warm Amber_ (`#FEF3C7` / `#92400E`)     |
| **`[Kode Cabang]`** | Tugas Luar Cabang  | Kode cabang dari tabel `branches` (misal: `RYL`, `NGL`). | _Soft Peach_ (`#FFEDD5` / `#9A3412`)     |

### 5.2 High-Speed Schedule Matrix Editor

- **Inisiasi & Reset:** Tombol **Buat Jadwal Baru** (pilih tanggal Senin) dan tombol **Clear / Reset Jadwal** (dengan modal konfirmasi) untuk mengembalikan grid ke kondisi bersih tanpa hapus manual.
- **Navigasi Keyboard & Quick Input:** Mendukung tombol panah (`↑` `↓` `←` `→`), ketik cepat langsung di sel (`P`, `M`, `S`, `OFF`), _copy-paste_ sel, serta _popover/bottom-sheet_ untuk memilih kode shift, cabang luar (`branches`), atau penugasan `P (Guide)`.
- **Mesin Auto-Fill Pola Libur (`P` → `OFF` → `HP/S`):**
  - Otomatis berjalan saat sel diubah menjadi `OFF` (atau melalui tombol batch **"Auto-Fill Pola Istirahat"**).
  - Mengisi $H-1$ dengan `P` (jika kosong, termasuk mengecek hari Minggu periode sebelumnya jika `OFF` di hari Senin).
  - Mengisi $H+1$ dengan `HP/S` jika jatuh pada Senin–Jumat; jika jatuh pada Sabtu/Minggu, memunculkan pilihan cepat (`HP/S` vs shift penuh).
- **Smart Guardrails (Non-Blocking Warnings):**
  - Peringatan _clopening_ jika shift `S` bertemu shift `P` keesokan harinya.
  - Peringatan kekurangan personel Guide (`< 2` orang) beserta tombol saran cepat untuk menugaskan Cashier (`P (Guide)`) atau mengaktifkan baris `(BACKUP)`.
- **Kalkulasi Footer Real-Time:**
  - Menghitung `TOTAL MASUK` dan `TOTAL OFF` secara otomatis.
  - Di editor SPV, menampilkan rincian kehadiran fisik di lokasi vs tugas luar cabang (misal: `16 Masuk (15 Rungkut, 1 Cabang Lain)`).

### 5.3 Siklus Persetujuan (Approval) & Ekspor Gambar PNG

- **Status Jadwal:** `DRAFT` → `REVIEW_AM` → `APPROVED` (mengunci grid menjadi _read-only_ dengan tombol _Unlock/Revisi_ jika AM meminta perubahan).
- **Image Exporter:** Merender tabel jadwal pada kontainer berlebar tetap (`1200px`) dengan skema warna _Modern Slate & Pastel Tints_ agar teks dan badge tetap tajam saat dikirim ke WhatsApp AM maupun grup kru.

### 5.4 Dashboard Analitik Bulanan (Shift Breakdown, Fairness & Fatigue)

Menampilkan ringkasan performa distribusi jadwal seluruh karyawan dalam bulan berjalan (dapat difilter per bulan dan per divisi):

1. **Rincian Shift per Karyawan:** Menghitung jumlah aktual setiap kode shift yang telah dijalani kru pada bulan tersebut (contoh: **Rio — `P: 4` | `M: 5` | `S: 4` | `HP: 1` | `HP/S: 3` | `OFF: 3`**), estimasi total jam kerja, dan riwayat tugas luar cabang.
2. **Analisis Fairness (Pemerataan Beban):**
   - Membandingkan rasio perolehan hari pendek (`HP` + `HP/S` berdurasi 5,5 jam) dan shift closing (`S`) tiap kru terhadap rata-rata divisinya.
   - Melabeli status: **`Seimbang`**, **`Terlalu Banyak HP`** (jam kerja di bawah rata-rata), atau **`Minim HP`** (beban full shift di atas rata-rata).
3. **Analisis Fatigue Status (Tingkat Kelelahan):**
   - Melabeli status: **`Aman / Bugar`**, **`Perlu Perhatian`**, atau **`Rawan Lelah`** berdasarkan jumlah hari kerja berturut-turut tanpa `OFF` (termasuk lintas minggu), frekuensi transisi pendek (`S` → `P`), dan terpenuhinya pola istirahat ideal `P → OFF → HP/S`.

### 5.5 Pengaturan Master Data (Settings)

- CRUD sederhana untuk mengelola daftar karyawan (`employees`: tambah kru, ubah jabatan, urutkan tampilan, atau nonaktifkan kru tanpa menghapus riwayat jadwal lama) serta daftar cabang (`branches`: TSM Rungkut sebagai _home branch_, Royal `RYL`, Ngagel `NGL`, dan cabang tambahan lainnya).

---

## 6. Non-Functional Requirements (Kebutuhan Non-Fungsional)

1. **Performa & Responsivitas Interaksi:**
   - Seluruh perubahan pada matriks jadwal wajib menerapkan **Optimistic UI** (pembaruan state lokal instan di bawah `50ms`) dengan penyimpanan latar belakang (_debounced auto-save_ `400ms`) ke Supabase agar alur kerja terasa secepat aplikasi desktop/spreadsheet lokal.
2. **Kompatibilitas Perangkat (Desktop & Mobile):**
   - Antarmuka responsif berbasis Tailwind CSS. Pada layar ponsel (_viewport_ kecil), kolom `Nama` pada tabel jadwal wajib menggunakan `position: sticky` di sisi kiri dan pemilihan kode shift menggunakan _bottom-sheet_ yang ramah sentuhan jempol.
3. **Konsistensi Visual Ekspor Gambar:**
   - Proses render gambar `PNG` wajib menggunakan ukuran kanvas tetap (`1200px`) terlepas dari ukuran layar perangkat SPV (laptop maupun HP) agar hasil tangkapan layar tidak terpotong atau berubah tata letaknya.
4. **Keamanan & Integritas Data:**
   - Akses baca/tulis database dilindungi menggunakan **Supabase Auth** dan **Row Level Security (RLS)** sehingga hanya akun terautentikasi yang dapat mengakses dan memodifikasi data jadwal.
   - Integritas relasi dijaga melalui _unique constraint_ pada tingkat database agar tidak terjadi duplikasi periode tanggal atau duplikasi shift karyawan pada hari yang sama.

---

## 7. Scope & Out-of-Scope (Batasan Proyek)

### 7.1 In-Scope (Berdasarkan Fase)

- **Fase 1 (MVP — Core Scheduler):** Setup proyek Next.js + Supabase, autentikasi SPV, Matrix Schedule Editor, _Auto-Fill_ pola `P → OFF → HP/S` (dengan memori lintas minggu), filter `BAKING`, dan kalkulasi `TOTAL` otomatis.
- **Fase 2 (Analytics, Export & Master Data):** Dashboard Analitik Bulanan (rincian shift, _Fairness_, _Fatigue_), siklus status `DRAFT` → `REVIEW_AM` → `APPROVED`, ekspor gambar `PNG` resolusi tinggi, serta halaman pengaturan `employees` dan `branches`.
- **Fase 3 (Self-Service Crew Portal):** Portal login khusus kru untuk melihat jadwal final, melihat rekap shift pribadi, mengajukan _request_ `OFF`, dan mengajukan tukar shift (`Shift Swap`).

### 7.2 Out-of-Scope (Dilarang Dibangun)

Untuk menjaga aplikasi tetap ringan, fokus, dan bebas fitur berlebih (_bloatware_), hal-hal berikut **tidak termasuk** dalam ruang lingkup proyek:

- **Sistem Absensi / Time Clock:** Tidak ada fitur _check-in/check-out_ harian, pelacakan GPS lokasi, atau swafoto kehadiran.
- **Sistem Penggajian (Payroll):** Tidak ada perhitungan nominal gaji, uang lembur, potongan pajak, atau slip gaji.
- **Integrasi Eksternal:** Tidak ada integrasi API langsung ke sistem HR pusat perusahaan, mesin POS kasir, atau WhatsApp Business API otomatis (ekspor cukup berupa unduhan file gambar `PNG` siap kirim).
- **Multi-Tenant SaaS:** Aplikasi dirancang khusus untuk operasional internal XXI Transmart Rungkut (bukan platform komersial untuk banyak perusahaan berbeda).

---

## 8. Skema Database (Supabase / PostgreSQL)

```sql
-- 1. Master Cabang (Cabang utama Rungkut & cabang tujuan perbantuan)
CREATE TABLE branches (
  code VARCHAR(10) PRIMARY KEY,            -- Contoh: 'RKT' (TSM Rungkut), 'RYL' (Royal), 'NGL' (Ngagel)
  name VARCHAR(100) NOT NULL,
  is_home_branch BOOLEAN DEFAULT FALSE,    -- TRUE khusus untuk XXI TSM Rungkut
  is_active BOOLEAN DEFAULT TRUE
);

-- 2. Master Divisi (CAFE, GUIDE, TEKNIKAL & SECURITY, CLEANING)
CREATE TABLE divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) NOT NULL,
  sort_order INT NOT NULL
);

-- 3. Master Karyawan & Slot Backup
CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE DEFAULT NULL,
  division_id UUID REFERENCES divisions(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  jobdesk VARCHAR(50) NOT NULL,
  role VARCHAR(20) DEFAULT 'CREW' CHECK (role IN ('SPV', 'CREW')),
  is_backup BOOLEAN DEFAULT FALSE,
  default_shift VARCHAR(20) DEFAULT NULL,  -- Contoh: 'FULL' untuk Security, 'X' untuk Backup
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INT NOT NULL
);

-- 4. Header Periode Jadwal Mingguan
CREATE TABLE schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_date DATE NOT NULL UNIQUE,         -- Wajib hari Senin
  end_date DATE NOT NULL,                  -- Otomatis start_date + 6 hari (Minggu)
  status VARCHAR(20) DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW_AM', 'APPROVED')),
  revision_count INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Detail Shift Harian (Sumber data utama Matriks & Dashboard Analitik)
CREATE TABLE shift_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES schedules(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  branch_code VARCHAR(10) REFERENCES branches(code) DEFAULT 'RKT',
  shift_date DATE NOT NULL,
  shift_code VARCHAR(20) NOT NULL,         -- 'P', 'M', 'S', 'HP', 'HP/S', 'MOD', 'FULL', 'OFF', 'X', 'P (Guide)', atau kode cabang
  is_auto_filled BOOLEAN DEFAULT FALSE,
  UNIQUE (schedule_id, employee_id, shift_date)
);

-- 6. Sub-Tugas Harian (BAKING)
CREATE TABLE daily_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES schedules(id) ON DELETE CASCADE,
  task_date DATE NOT NULL,
  task_name VARCHAR(50) DEFAULT 'BAKING',
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  UNIQUE (schedule_id, task_date, task_name)
);

-- 7. Pengajuan Request OFF & Tukar Shift Crew (Fase 3)
CREATE TABLE shift_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('TIME_OFF', 'SHIFT_SWAP')),
  requester_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  target_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  target_date DATE NOT NULL,
  reason TEXT,
  status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```
