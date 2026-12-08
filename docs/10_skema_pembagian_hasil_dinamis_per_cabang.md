# 10 - Skema Pembagian Hasil Dinamis per Cabang & Override per Transaksi (Inner KT)

> **Status:** Perencanaan Matang (Menunggu persetujuan sebelum eksekusi)  
> **Ketergantungan:** Berjalan di atas arsitektur `docs/07`–`docs/09` tanpa merusak data maupun alur transaksi yang sudah ada.  
> **Lingkup:** Membuat rasio pembagian hasil (`Gaji / Dividen / Kas`, default `45% / 50% / 5%`) menjadi **dinamis per cabang** untuk transaksi baru, serta menyediakan fitur **Ubah Skema Pool per transaksi** (termasuk menghapus/memperbarui otomatis mutasi Kas) untuk mengakomodasi transaksi historis maupun perubahan kebijakan di masa depan.

---

## 1. Masalah & Prinsip Desain (*Snapshot per Transaksi*)

### Masalah Saat Ini
1. Rasio `45% / 50% / 5%` masih di-*hardcode* di `src/lib/constants.ts`.
2. Untuk beberapa transaksi awal (masa lampau) yang belum memberlakukan Kas Bisnis (`0%`), sistem tetap memotong 5% dan otomatis mencatat baris `masuk` di tabel `mutasi_kas`.
3. Di masa depan, setiap cabang berpotensi memiliki kebijakan rasio bagi hasil yang berbeda atau berubah seiring waktu.

### Prinsip Desain Wajib
1. **Zero Impact ke Transaksi Lama (Snapshot Permanen):**
   - Mengubah skema default cabang **HANYA berlaku untuk transaksi baru yang diselesaikan setelah perubahan**.
   - Transaksi yang sudah selesai sebelumnya tetap menyimpan rasio & nominal aktualnya masing-masing secara permanen.
2. **100% Backward-Compatible pada Nama Kolom:**
   - Kolom `alokasi_gaji_45`, `alokasi_dividen_50`, dan `alokasi_kas_5` pada `public.pembagian_hasil` **tetap dipertahankan namanya** agar tidak merusak seluruh query existing di Dashboard, Laporan, dan Pembagian Hasil — sementara rasio aktualnya disimpan di kolom baru `persen_gaji`, `persen_dividen`, `persen_kas`.
3. **Sinkronisasi Otomatis Buku Kas (`mutasi_kas`):**
   - Jika skema pool suatu transaksi diubah (misal Kas menjadi `0%`), baris `mutasi_kas` yang tertaut ke `pembagian_hasil_id` tersebut **otomatis dihapus** (atau diperbarui nominalnya bila `> 0`), sehingga saldo Kas selalu akurat tanpa perlu input penyesuaian manual.

---

## 2. Perubahan Skema Database (`supabase/migrations/010_skema_pembagian_hasil_dinamis.sql`)

```sql
BEGIN;

-- 1. Skema default pembagian hasil per cabang (default tetap 45 / 50 / 5)
ALTER TABLE public.cabang
  ADD COLUMN IF NOT EXISTS persen_gaji NUMERIC(5, 2) NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS persen_dividen NUMERIC(5, 2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS persen_kas NUMERIC(5, 2) NOT NULL DEFAULT 5;

ALTER TABLE public.cabang
  DROP CONSTRAINT IF EXISTS cabang_persen_pembagian_check;
ALTER TABLE public.cabang
  ADD CONSTRAINT cabang_persen_pembagian_check
  CHECK (
    persen_gaji >= 0
    AND persen_dividen >= 0
    AND persen_kas >= 0
    AND (persen_gaji + persen_dividen + persen_kas) = 100
  );

-- 2. Snapshot rasio aktual per transaksi pada pembagian_hasil
ALTER TABLE public.pembagian_hasil
  ADD COLUMN IF NOT EXISTS persen_gaji NUMERIC(5, 2) NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS persen_dividen NUMERIC(5, 2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS persen_kas NUMERIC(5, 2) NOT NULL DEFAULT 5;

ALTER TABLE public.pembagian_hasil
  DROP CONSTRAINT IF EXISTS pembagian_hasil_persen_check;
ALTER TABLE public.pembagian_hasil
  ADD CONSTRAINT pembagian_hasil_persen_check
  CHECK (
    persen_gaji >= 0
    AND persen_dividen >= 0
    AND persen_kas >= 0
    AND (persen_gaji + persen_dividen + persen_kas) = 100
  );

COMMIT;
```

- **Tipe TypeScript (`src/types/database.ts`):**
  - Tambahkan `persen_gaji`, `persen_dividen`, `persen_kas` pada interface `Cabang` dan `PembagianHasil`.

---

## 3. Rincian Perubahan Fitur & UI

### A. Pengaturan Skema Default per Cabang (Khusus `owner`)
1. **Di Halaman `/cabang` (`src/app/(dashboard)/cabang/page.tsx`):**
   - Form Tambah & Edit Cabang mendapat 3 field ringkas: `Gaji (%)`, `Dividen (%)`, `Kas (%)` (default `45`, `50`, `5`), lengkap dengan indikator validasi total wajib `100%`.
   - Tabel daftar cabang menampilkan badge ringkas skema aktif cabang (misal `45% / 50% / 5%`).
2. **Tombol Pintas di `/pembagian-hasil` (`src/app/(dashboard)/pembagian-hasil/page.tsx`):**
   - Khusus `owner`, tambahkan tombol **"Atur Skema Cabang"** di header kanan.
   - Membuka modal ringkas berisi daftar cabang aktif + input `Gaji % / Dividen % / Kas %` per cabang (total wajib `100%`) beserta catatan: *"Perubahan hanya berlaku untuk transaksi baru yang diselesaikan setelah ini; transaksi lama tidak berubah."*

### B. Perhitungan Otomatis saat Transaksi Selesai (`src/lib/finance-utils.ts` & `/transaksi`)
1. **`generatePembagianHasil(...)`:**
   - Membaca `persen_gaji`, `persen_dividen`, `persen_kas` dari baris `public.cabang` milik transaksi (fallback ke `45 / 50 / 5` bila null).
   - Menghitung:
     - `alokasiGaji = Math.round(dasarPembagian * (persenGaji / 100))`
     - `alokasiDividen = Math.round(dasarPembagian * (persenDividen / 100))`
     - `alokasiKas = Math.max(0, dasarPembagian - alokasiGaji - alokasiDividen)` *(jika `persenKas === 0`, paksa `alokasiKas = 0` dan selisih pembulatan `Rp 1` masuk ke Dividen/Gaji agar tidak ada `Rp 1` nyasar ke Kas!)*
   - Menyimpan `persen_gaji`, `persen_dividen`, `persen_kas` ke `pembagian_hasil`.
   - Hanya membuat `mutasi_kas` jika `alokasiKas > 0` (keterangan: `Alokasi Kas ${persenKas}% dari transaksi ${kode}`).
2. **Dialog Selesaikan Penyewaan di `/transaksi` (`src/app/(dashboard)/transaksi/page.tsx`):**
   - Pratinjau estimasi pembagian hasil di dalam dialog otomatis memakai `persen_gaji / persen_dividen / persen_kas` milik cabang transaksi tersebut.

### C. Override per Transaksi — Tombol "Ubah Skema Pool" di `/pembagian-hasil/[id]`
1. **Kondisi Aktif:**
   - Hanya tampil untuk `owner` & `admin_cabang`.
   - Terkunci (`disabled` dengan ikon gembok) apabila **sudah ada item Gaji atau Dividen yang ditandai dibayar** (`isGajiLocked || isDividenLocked`), sehingga tidak pernah mengubah angka yang sudah terlanjur dicairkan.
2. **Modal "Ubah Skema Pool Transaksi":**
   - 3 input persentase: `Pool Gaji (%)`, `Pool Dividen (%)`, `Kas Bisnis (%)` (boleh `0%`, misal `50% / 50% / 0%` atau `45% / 55% / 0%`).
   - Pratinjau langsung nominal Rupiah (`Rp`) untuk ketiga pool berdasarkan `dasar_pembagian` transaksi.
   - Indikator live total persentase (wajib tepat `100%`).
   - Preset cepat 1 klik: `Default Cabang` dan `Tanpa Kas (50/50/0)`.
3. **Proses Simpan (Atomik & Sinkron):**
   - Hitung ulang `alokasiGaji`, `alokasiDividen`, `alokasiKas` dari `dasar_pembagian` (jika `persenKas === 0`, pastikan `alokasiKas = 0`).
   - Update baris `pembagian_hasil` (`persen_gaji`, `persen_dividen`, `persen_kas`, `alokasi_gaji_45`, `alokasi_dividen_50`, `alokasi_kas_5`).
   - Update nominal seluruh baris `pembagian_gaji_detail` mengikuti `persentase` tiap karyawan terhadap `alokasiGaji` baru (dengan penyesuaian pembulatan pada penerima aktif terakhir agar total nominal persis sama dengan pool).
   - Update nominal seluruh baris `pembagian_dividen_detail` per produk mengikuti proporsi subtotal produk terhadap `alokasiDividen` baru dan `persentase_final` tiap pemilik.
   - **Sinkronisasi `mutasi_kas`:**
     - Cek apakah ada baris `mutasi_kas` dengan `pembagian_hasil_id = ph.id`.
     - Jika `alokasiKas === 0`: **hapus** baris `mutasi_kas` tersebut (jika ada).
     - Jika `alokasiKas > 0` dan sudah ada: **update** `nominal = alokasiKas` dan `keterangan = "Alokasi Kas ${persenKas}% dari transaksi ${kode}"`.
     - Jika `alokasiKas > 0` dan belum ada: **insert** baris baru (`jenis: "masuk"`, `tanggal: ph.tanggal_transaksi`, `nominal: alokasiKas`).

### D. Penyesuaian Label Dinamis (Tanpa Teks Hardcode `45/50/5`)
- `/pembagian-hasil`: judul halaman `Pembagian Hasil` (menampilkan rasio aktual di kolom `Pool` tiap baris transaksi, misal `50/50/0` jika berbeda dari `45/50/5`).
- `/pembagian-hasil/[id]` & `LaporanTransaksiDocument` (PDF/JPG): kartu & header menampilkan `Pool Gaji (${persen_gaji}%)`, `Dividen Pemilik (${persen_dividen}%)`, `Kas Bisnis (${persen_kas}%)`.

---

## 4. Urutan Eksekusi

1. Buat migrasi `supabase/migrations/010_skema_pembagian_hasil_dinamis.sql` & perbarui `src/types/database.ts`.
2. Perbarui `generatePembagianHasil` di `src/lib/finance-utils.ts` agar membaca rasio default cabang & menyimpan snapshot.
3. Tambah pengaturan skema cabang di `src/app/(dashboard)/cabang/page.tsx` dan tombol pintas di `src/app/(dashboard)/pembagian-hasil/page.tsx`.
4. Perbarui pratinjau di `src/app/(dashboard)/transaksi/page.tsx` mengikuti rasio cabang.
5. Tambah modal **Ubah Skema Pool** + sinkronisasi otomatis `mutasi_kas` + label dinamis di `src/app/(dashboard)/pembagian-hasil/[id]/page.tsx` dan `src/components/documents/laporan-transaksi-document.tsx`.
6. Verifikasi `npm run lint`, `npx tsc --noEmit`, dan isolated `next build`.

---

## 5. Checklist Verifikasi
- Mengubah default cabang A (misal jadi `40/50/10`) **tidak mengubah** nominal transaksi lama cabang A maupun default cabang B.
- Transaksi baru di cabang A yang diselesaikan otomatis memakai `40/50/10` dan mencatat Kas 10% di `mutasi_kas`.
- Pada transaksi historis yang belum dicairkan, klik **Ubah Skema Pool** → ubah ke `50/50/0` → Kas menjadi `Rp 0`, baris `mutasi_kas` transaksi tersebut terhapus otomatis dari menu **Kas**, dan nominal Gaji & Dividen menyesuaikan otomatis.
- Export PDF & JPG di `/pembagian-hasil/[id]` menampilkan persentase aktual (`50% / 50% / 0%`).
- Transaksi yang sudah memiliki item dibayar tidak bisa diubah skema pool-nya (terkunci aman).
