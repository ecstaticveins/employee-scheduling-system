# Implementation Plan (`PLAN.md`) — XXI Shift Planner (TSM Rungkut)

Dokumen ini merupakan peta jalan eksekusi (_execution roadmap_) bertahap berdasarkan `PRD.md` v3.0 dan aturan arsitektur pada `AGENTS.md`. Pembangunan dibagi menjadi **6 Vertical Slices** agar setiap fitur dapat diuji langsung dan di-_commit_ secara bersih sebelum melangkah ke tahap berikutnya.

---

## Fase 0: Persiapan Pondasi & Database (Setup)

**Target:** Proyek Next.js berjalan lokal dan terhubung ke database Supabase yang sudah terisi data awal 17 kru TSM Rungkut.

- [ ] **0.1 Inisialisasi Proyek Next.js:**
  - Buat proyek Next.js (App Router, TypeScript, Tailwind CSS) dan pasang dependensi inti (`@supabase/ssr`, `@supabase/supabase-js`, `zustand`, `lucide-react`, `html-to-image`).
  - Letakkan `PRD.md`, `AGENTS.md`, dan `PLAN.md` di root repositori.
- [ ] **0.2 Setup Database Supabase (`schema.sql` & `seed.sql`):**
  - Buat 7 tabel sesuai spesifikasi `PRD.md` (`branches`, `divisions`, `employees`, `schedules`, `shift_entries`, `daily_tasks`, `shift_requests`).
  - Jalankan _seed data_ untuk 3 cabang awal (`RKT` sebagai _home branch_, `RYL`, `NGL`), 4 divisi, serta 17 karyawan reguler + 3 baris `(BACKUP)` TSM Rungkut.
  - Aktifkan Row Level Security (RLS) agar hanya pengguna terautentikasi yang dapat mengakses data.
- [ ] **0.3 Konfigurasi Auth & Type Generation:**
  - Buat 1–2 akun SPV manual melalui dashboard Supabase Auth.
  - Generate tipe TypeScript database ke `types/database.ts` dan siapkan helper Supabase Client/Server serta Middleware proteksi rute.

**Definition of Done (DoD):** Aplikasi dapat dijalankan (`npm run dev`), rute dashboard terlindungi login, dan koneksi query ke tabel `employees` berhasil mengembalikan 20 baris data (17 reguler + 3 backup).

---

## Fase 1: MVP — Core Schedule Matrix & Automation

**Target:** SPV dapat login, membuat jadwal minggu baru, mengisi shift dengan cepat, dan menjalankan otomatisasi pola istirahat tanpa hapus manual.

### Slice 1.1: Autentikasi SPV & Manajemen Periode Jadwal

- [ ] Buat halaman `/login` minimalis untuk SPV.
- [ ] Buat halaman utama `/schedule` yang menampilkan daftar riwayat periode mingguan beserta statusnya (`DRAFT`, `REVIEW_AM`, `APPROVED`).
- [ ] Buat modal **"Buat Jadwal Minggu Baru"** (pemilih tanggal wajib mengunci hari **Senin**). Saat dibuat, sistem otomatis membangkitkan header tanggal Senin–Minggu serta mengisi baris `(BACKUP)` dengan `X` dan Security (`Andi`) dengan `FULL`.
- [ ] Tambahkan fitur **"Clear / Reset Jadwal"** pada periode aktif dengan dialog konfirmasi.

### Slice 1.2: Pure Logic Engine (`lib/schedule-engine.ts`)

- [ ] Implementasikan fungsi _Auto-Fill_ pola **`P` → `OFF` → `HP/S`**:
  - Mengisi $H-1$ dengan `P` jika kosong (termasuk melakukan pengecekan ke jadwal hari Minggu periode sebelumnya jika `OFF` diletakkan pada hari Senin).
  - Mengisi $H+1$ dengan `HP/S` untuk hari kerja (Senin–Jumat), dan mengembalikan flag konfirmasi jika jatuh pada akhir pekan (Sabtu/Minggu).
- [ ] Implementasikan fungsi kalkulator `TOTAL MASUK` dan `TOTAL OFF` (memisahkan jumlah kru yang hadir fisik di `RKT` vs tugas ke cabang luar).
- [ ] Implementasikan fungsi filter petugas `BAKING` (hanya kru divisi `CAFE` yang statusnya tidak `OFF` dan tidak bertugas di cabang lain pada hari tersebut).
- [ ] Implementasikan fungsi validasi _non-blocking_ (_clopening_ `S` → `P` dan deteksi kekurangan personel `GUIDE` `< 2`).

### Slice 1.3: Matrix Editor UI & Optimistic State (`useScheduleStore.ts`)

- [ ] Bangun store Zustand untuk menampung state jadwal aktif dan menerapkan _Optimistic UI_ (perubahan langsung tampil `< 50ms` dengan _debounced auto-save_ `400ms` ke Supabase).
- [ ] Bangun komponen `ScheduleMatrix.tsx` dengan struktur 4 divisi, palet warna _Soft Tinted Badges_, dan baris rekap `TOTAL` otomatis di bagian bawah.
- [ ] Tambahkan interaksi navigasi keyboard (`↑` `↓` `←` `→`), ketik langsung kode shift, popover/bottom-sheet pilihan kode & cabang luar, serta _sticky column_ `Nama` untuk tampilan mobile.
- [ ] Tambahkan baris interaktif `BAKING` (dropdown kru Cafe terfilter) dan banner peringatan lunak jika ada slot _Guide_ kosong atau transisi _clopening_.

**Definition of Done (DoD):** SPV dapat menyusun jadwal 1 minggu penuh dari nol, pola `P → OFF → HP/S` berjalan otomatis (termasuk lintas minggu), hitungan `TOTAL` selalu akurat secara _real-time_, dan seluruh perubahan tersimpan otomatis di Supabase.

---

## Fase 2: Approval Workflow, PNG Exporter & Master Data

**Target:** Jadwal siap diajukan ke Area Manager dalam bentuk gambar `PNG` tajam, dan SPV dapat mengelola data karyawan maupun cabang mandiri.

### Slice 2.1: Siklus Persetujuan (Approval) & Ekspor Gambar PNG

- [ ] Tambahkan kontrol transisi status jadwal di header editor: `DRAFT` → `Ajukan ke AM (REVIEW_AM)` → `ACC / Kunci Jadwal (APPROVED)`.
- [ ] Kunci sel matriks menjadi _read-only_ saat status `APPROVED` (dengan tombol _"Buka Revisi"_ jika AM meminta perubahan).
- [ ] Buat komponen khusus `components/schedule/ExportCanvas.tsx` dengan lebar tetap `1200px` dan tata letak bersih (tanpa tombol aksi atau peringatan internal SPV).
- [ ] Integrasikan `html-to-image` untuk mengunduh file `.png` siap kirim ke WhatsApp Area Manager.

### Slice 2.2: Pengaturan Master Data (`/settings`)

- [ ] Buat tab **Manajemen Karyawan (`employees`)**: tambah kru baru, ubah jobdesk/divisi, atur urutan baris (`sort_order`), dan toggle status aktif/nonaktif.
- [ ] Buat tab **Manajemen Cabang (`branches`)**: tambah/edit kode cabang luar (misal `RYL`, `NGL`, atau cabang baru lainnya) untuk pilihan penugasan perbantuan.

**Definition of Done (DoD):** Gambar PNG yang diunduh memiliki resolusi tajam baik di-generate dari laptop maupun HP, dan penambahan cabang/karyawan baru di halaman Settings langsung muncul di editor jadwal minggu berikutnya.

---

## Fase 3: Dashboard Analitik Bulanan (Fairness & Fatigue)

**Target:** SPV memiliki visibilitas penuh terhadap distribusi beban kerja tiap karyawan dalam satu bulan berjalan.

### Slice 3.1: Analytics Engine (`lib/analytics-engine.ts`)

- [ ] Buat fungsi agregasi data `shift_entries` berdasarkan bulan terpilih untuk menghitung total masing-masing kode (`P`, `M`, `S`, `HP`, `HP/S`, `MOD`, `FULL`, `OFF`, dan tugas luar cabang) per karyawan.
- [ ] Buat rumus skor **Fairness**: membandingkan frekuensi shift pendek (`HP` + `HP/S`) dan shift _closing_ (`S`) tiap kru terhadap rata-rata divisinya (`Seimbang`, `Terlalu Banyak HP`, `Minim HP`).
- [ ] Buat rumus skor **Fatigue Status**: menghitung streak hari kerja berturut-turut tanpa `OFF` (termasuk lintas batas minggu/bulan) dan frekuensi transisi pendek `S` → `P` (`Aman`, `Perlu Perhatian`, `Rawan Lelah`).

### Slice 3.2: Halaman Dashboard Analitik (`/analytics`)

- [ ] Buat filter pemilih **Bulan & Tahun** serta filter **Divisi**.
- [ ] Tampilkan kartu ringkasan atas (rata-rata jam kerja tim, jumlah kru berstatus _Rawan Lelah_, dan distribusi hari pendek).
- [ ] Tampilkan tabel rincian bulanan seluruh karyawan lengkap dengan badge jumlah tiap shift (contoh: `P: 4 | M: 5 | S: 4 | HP/S: 3 | OFF: 3`), indikator **Fairness**, dan indikator **Fatigue Status**.

**Definition of Done (DoD):** Dashboard menampilkan angka agregasi aktual yang cocok 100% dengan data jadwal yang telah tersimpan pada bulan tersebut.

---

## Fase 4: Self-Service Crew Portal (Ekspansi Lanjutan)

**Target:** Mengurangi koordinasi manual lewat chat pribadi dengan memfasilitasi pengajuan libur dan tukar shift langsung oleh kru.

- [ ] **4.1 Autentikasi & Tampilan Khusus Crew:**
  - Hubungkan akun login kru ke kolom `employees.auth_user_id` dan batasi akses rute menggunakan role (`SPV` vs `CREW`).
  - Tampilkan halaman jadwal final (`APPROVED`) mingguan serta ringkasan rekap shift pribadi bulan berjalan.
- [ ] **4.2 Fitur Pengajuan (`shift_requests`):**
  - Form pengajuan **Request `OFF`** (memilih tanggal libur yang diinginkan sebelum jadwal minggu tersebut dibuat) dan **Tukar Shift (`Shift Swap`)** antar-kru satu divisi.
  - Panel persetujuan di dashboard SPV: saat pengajuan `TIME_OFF` atau `SHIFT_SWAP` di-approve, data otomatis masuk sebagai penanda/perubahan di matriks jadwal.

**Definition of Done (DoD):** Kru dapat login dari HP, melihat jadwal terbit, dan mengajukan _request_ libur yang langsung terbaca oleh SPV saat menyusun jadwal baru.
