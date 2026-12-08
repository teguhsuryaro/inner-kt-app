# 12 - Penguatan Akuntansi Kas, Bensin Transaksi Sponsor Rp 0 & Validasi Kepemilikan (Inner KT)

> **Status:** Perencanaan Matang (Dikerjakan setelah `docs/11`, tanpa migrasi SQL baru)  
> **Ketergantungan:** Berjalan di atas `docs/07`–`docs/10`.  
> **Lingkup:** Menutup 3 potensi celah akuntansi yang ditemukan saat audit sistem keuangan agar pencatatan kas, reimburse bensin sponsor, dan dividen pemilik 100% rapat dan tidak memerlukan input ganda.

---

## 1. Validasi Kepemilikan Aset 100% Sebelum Selesaikan Penyewaan (`/transaksi`)

### Masalah
- Jika produk baru (misal *Earphone HT*) sudah punya stok dan disewakan hingga selesai **sebelum** komposisi pemiliknya diatur di menu **Kepemilikan Aset**, maka `pembagian_dividen_detail` untuk produk tersebut tidak terbentuk sehingga uang dividennya "menggantung" tanpa penerima.

### Solusi
- Saat membuka atau mengonfirmasi dialog **Selesaikan Penyewaan** di `src/app/(dashboard)/transaksi/page.tsx` (untuk transaksi dengan `total_biaya > 0`):
  - Sistem mengecek total persentase pada `public.kepemilikan_aset` untuk setiap `produk_id` di transaksi tersebut.
  - Jika ada produk yang total kepemilikannya `< 100%`, tampilkan peringatan jelas beserta nama produknya dan blokir tombol **Selesaikan & Hitung Bagi Hasil** dengan tombol pintas ke `/kepemilikan-aset` (mencegah data dividen kosong terbentuk).

---

## 2. Sinkronisasi Otomatis `/pengeluaran` → Buku Kas (`/kas`)

### Masalah
- Input pengeluaran operasional mandiri di menu **Pengeluaran** (`src/app/(dashboard)/pengeluaran/page.tsx`) sebelumnya hanya tersimpan di tabel `pengeluaran` tanpa mengurangi saldo di `mutasi_kas` (`/kas`), sehingga Owner harus menginput ulang di menu **Kas** agar saldo akurat.

### Solusi
- Setiap pencatatan pengeluaran mandiri baru di `/pengeluaran` (`pemesanan_id = null`):
  1. Insert ke `public.pengeluaran` (`sudah_dibayar: true`).
  2. **Otomatis insert baris `keluar` ke `public.mutasi_kas`** dengan `cabang_id`, `nominal`, `tanggal`, dan keterangan `[Pengeluaran <Kategori>] <keterangan>` (saldo Kas boleh minus).
- Pengeluaran yang berasal dari transaksi normal (`total_biaya > 0`) saat Finish Transaksi **TIDAK** memotong `mutasi_kas` karena sudah memotong omzet kotor transaksi sebelum bagi hasil.

---

## 3. Dukungan Bensin & Parkir pada Transaksi Full Sponsor (`Rp 0`)

### Aturan Bisnis
- Pada dialog **Selesaikan Penyewaan** (`/transaksi`), **form Bensin & Parkir tetap ditampilkan** meskipun transaksi berstatus Full Sponsor (`total_biaya === 0`).
- Sistem menampilkan penanda jelas:
  - *"Transaksi Full Sponsor (Rp 0): Biaya bensin/parkir yang diisi akan otomatis dibebankan ke **Kas Bisnis** (saldo Kas boleh minus), sementara Gaji & Dividen tetap Rp 0."*
- Saat diselesaikan:
  1. **Bensin** tercatat di `public.pengeluaran` (`pemesanan_id = finishTarget.id`, `penerima_karyawan_id = ...`, `sudah_dibayar = false`) → sehingga tetap muncul di `/pembagian-hasil/[id]` dan *Pendapatan Saya* karyawan sebagai reimburse bensin yang harus dibayar!
  2. **Bensin & Parkir** pada transaksi Rp 0 tersebut **otomatis dicatat sebagai mutasi `keluar` di `public.mutasi_kas`** (didanai dari Kas Bisnis, saldo boleh minus).
  3. Header `pembagian_hasil` tetap dibuat dengan `dasar_pembagian = 0`, `alokasi_gaji_45 = 0`, `alokasi_dividen_50 = 0`, `alokasi_kas_5 = 0`, dan `status_pembayaran = computePembagianStatus([], [], bensinItems)` (jadi `belum_dibayar` bila ada bensin belum direimburse, dan otomatis `lunas` setelah bensin ditandai dibayar!).

---

## 4. Eliminasi Selisih Pembulatan `±Rp 1` pada `generatePembagianHasil` (`src/lib/finance-utils.ts`)

- Saat membuat `pembagian_gaji_detail` dan `pembagian_dividen_detail` di `generatePembagianHasil`:
  - Terapkan pola distribusi sisa pembulatan ke baris penerima aktif terakhir (sama seperti di `updatePembagianHasilPoolSchema`), sehingga `SUM(detail.nominal)` selalu **tepat 100% sama** dengan `alokasi_gaji_45` dan `alokasi_dividen_50` tanpa selisih `Rp 1–2`.

---

## 5. Checklist Verifikasi (Saat Eksekusi Nanti)
- Coba selesaikan transaksi berisi produk yang belum diatur di `/kepemilikan-aset` → muncul peringatan jelas & tidak membiarkan dividen menggantung.
- Catat pengeluaran mandiri di `/pengeluaran` → saldo di `/kas` otomatis berkurang (dan boleh minus).
- Selesaikan transaksi Full Sponsor (`Rp 0`) dengan mengisi Bensin Rp 20.000 untuk karyawan pengantar → Kas berkurang Rp 20.000, status transaksi di Pembagian Hasil *Belum Dibayar* (karena bensin belum direimburse), muncul di *Pendapatan Saya* karyawan, dan berubah jadi *Lunas* begitu bensin ditandai dibayar.
- Total nominal detail Gaji & Dividen pada transaksi berapapun (termasuk angka ganjil) selalu tepat sama dengan pool-nya (`selisih = Rp 0`).
- `npm run lint`, `npx tsc --noEmit`, dan isolated `next build` lolos tanpa error.
