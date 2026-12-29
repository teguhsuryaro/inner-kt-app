# 01 - Denda Keterlambatan per Hari & Sinkronisasi Keuangan

> **Tahap:** 01 dari 04 (Revisi 02)  
> **Migrasi SQL:** `supabase/migrations/015_keterlambatan_pemesanan.sql`  
> **Prasyarat:** Seluruh Revisi 01 (Tahap 01–15) sudah selesai.

---

## 1. Tujuan & Masalah yang Diselesaikan

Saat penyewa terlambat mengembalikan barang (misalnya sewa awal `3 hari`, terlambat `1 hari` sehingga total pemakaian menjadi `4 hari`), sebelumnya tidak ada mekanisme terstruktur di modal **Selesaikan Pesanan** (`/transaksi`) untuk menghitung tambahan biaya keterlambatan secara otomatis, mencatat sisa pembayarannya, dan memasukkannya ke pendapatan & pembagian hasil.

---

## 2. Perubahan Database (`supabase/migrations/015_keterlambatan_pemesanan.sql`)

Menambahkan 3 kolom baru pada tabel `public.pemesanan`:
- `hari_terlambat INTEGER NOT NULL DEFAULT 0 CHECK (hari_terlambat >= 0)`
- `biaya_keterlambatan NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (biaya_keterlambatan >= 0)`
- `catatan_keterlambatan TEXT`

*(Sekaligus memastikan seluruh pesanan lama tetap aman dengan default `0` / `NULL`, dan menambahkan `COMMENT ON COLUMN` yang jelas.)*

### Perbarui TypeScript Interface (`src/types/database.ts`)
Tambahkan `hari_terlambat?: number;`, `biaya_keterlambatan?: number;`, dan `catatan_keterlambatan?: string | null;` pada interface `Pemesanan`.

---

## 3. Rumus & Aturan Perhitungan Keterlambatan (Fix per Hari)

Untuk menjaga keakuratan penuh ke belakang (**Pembayaran, Pembagian Hasil, Dashboard, Laporan, & Nota**):

1. **Tarif Keterlambatan per Hari (Fix Otomatis):**
   - Dihitung dari total tarif harian seluruh item pada pesanan tersebut:
     ```ts
     tarifPerHari = SUM(item.jumlah_unit * item.harga_satuan_dipakai)
     ```
   - Tambahan biaya keterlambatan:
     ```ts
     biayaKeterlambatan = hariTerlambat * tarifPerHari
     ```
   - *Contoh:* Sewa 25 HT (`Rp 8.000/hr`) + 25 Earphone (`Rp 3.000/hr`) selama 3 hari → tarif harian = `Rp 275.000/hr`. Jika telat `1` hari → durasi aktual menjadi `4 hari`, `biaya_keterlambatan = Rp 275.000` (fix otomatis).
   - *Catatan Khusus Diskon/Sponsor:* Jika ada item yang didiskon 100% per-item (`item.subtotal === 0`), tetap perlu diperjelas: apakah denda tetap memakai `harga_satuan_dipakai` atau hanya item berbayar? **Standar adil & anti-ambigu:** denda keterlambatan memakai `harga_satuan_dipakai` setiap unit yang dipinjam karena unit fisik tertahan dan tidak bisa disewakan ke acara lain.
2. **Dampak ke `pemesanan.total_biaya`:**
   - Misalkan `totalBiayaDasar = total_biaya_saat_ini - biaya_keterlambatan_sebelumnya` (agar jika user menyimpan keterlambatan lebih dulu lalu nanti menyelesaikan, tidak terjadi penjumlahan ganda / *double counting*!).
   - `totalBiayaBaru = totalBiayaDasar + biayaKeterlambatanBaru`.
   - `durasiAktual = durasi_hari + hariTerlambat` (kolom `durasi_hari` tetap menyimpan durasi kontrak awal agar di Nota bisa tampil jelas: `3 hari (+1 hari terlambat = 4 hari)`).
3. **Dampak ke Sisa Pembayaran & Pelunasan:**
   - `sisaTagihanBaru = Math.max(0, totalBiayaBaru - total_dibayar)`.
   - Jika `sisaTagihanBaru > 0`, di modal **Selesaikan Pesanan** muncul 2 pilihan jelas:
     - **Opsi A (Langsung Lunasi & Selesaikan):** Centang *"Catat pelunasan keterlambatan sekarang"* → pilih **Metode Pembayaran** (`Transfer` / `Tunai` / `QRIS`) & tanggal bayar → sistem otomatis:
       1. Insert baris baru di `public.pembayaran` (`jenis_pembayaran: "pelunasan"`, `nominal: sisaTagihanBaru`, `keterangan: "Pelunasan denda keterlambatan (+X hari)"`).
       2. Update `public.pemesanan` (`hari_terlambat`, `biaya_keterlambatan`, `catatan_keterlambatan`, `total_biaya: totalBiayaBaru`, `total_dibayar: total_dibayar + sisaTagihanBaru`, `status: "selesai"`).
       3. Panggil `generatePembagianHasilForTransaction` → otomatis memakai `total_biaya` terbaru sehingga **Gaji, Dividen, & Kas** langsung bertambah proporsional!
     - **Opsi B (Simpan Denda Saja, Belum Lunas):** Jika penyewa belum membayar denda saat pengembalian, user dapat klik **"Simpan Keterlambatan (Tunda Selesai)"** → menyimpan `hari_terlambat`, `biaya_keterlambatan`, & `total_biaya: totalBiayaBaru` sementara status tetap `berlangsung`. Penyewa bisa melunasi nanti lewat menu `/pembayaran` (dan Nota real-time langsung menampilkan kekurangan bayar + denda!).

---

## 4. Sinkronisasi ke Modul Lain (Audit ke Belakang)

1. **`src/app/(dashboard)/transaksi/page.tsx`:**
   - Modal **Selesaikan Pesanan** menampilkan:
     - Input angka **`Keterlambatan (Hari)`** (default mengikuti `finishTarget.hari_terlambat ?? 0`, minimal `0`).
     - Input opsional **`Catatan Keterlambatan`** (muncul bila `hari_terlambat > 0`).
     - Kotak ringkasan otomatis: Durasi awal → Durasi aktual (`X + Y hari`), Biaya Keterlambatan (`+ Rp ...`), Total Tagihan Baru, dan Sisa Tagihan.
     - Bagian **Pelunasan Denda Keterlambatan** (metode & tanggal bayar) jika `sisaTagihanBaru > 0`, beserta tombol sekunder *"Simpan Keterlambatan (Belum Lunas)"*.
   - **Pembagian Hasil Preview** di dalam modal Selesai otomatis menghitung ulang berdasarkan `totalBiayaBaru`!
   - **Batalkan Selesai (`handleConfirmCancelFinish`):** Tetap mengembalikan status ke `berlangsung` dan membersihkan `pembagian_hasil` + pengeluaran opsional; data keterlambatan & pembayaran yang sudah sah tercatat tidak dihapus diam-diam (tetap tercatat rapi di `/pembayaran` & audit log).
2. **`src/lib/finance-utils.ts` (`generatePembagianHasilForTransaction`):**
   - Sudah membaca `pemesanan.total_biaya` sebagai `pendapatan_kotor`, dan membagi dividen produk secara proporsional berdasarkan `item.subtotal` — sehingga tambahan pendapatan dari `biaya_keterlambatan` otomatis terdistribusi adil ke Gaji, Dividen per produk, dan Kas!
   - Pastikan query di `generatePembagianHasilForTransaction` tetap bersih dan memvalidasi `total_biaya` terbaru dari DB.
3. **`src/app/(dashboard)/laporan/page.tsx`:**
   - Karena perbaikan `perProduk` di Revisi 01 sudah menskalakan item proporsional terhadap `b.total_biaya`, tambahan `biaya_keterlambatan` pada `total_biaya` otomatis ikut terhitung pada **Total Pendapatan**, **Sewa Selesai**, **Pendapatan per Cabang**, dan **Pendapatan per Produk**!
4. **`src/app/(dashboard)/pembayaran/page.tsx` & `src/app/(dashboard)/pemesanan/page.tsx`:**
   - Tampilkan badge kecil `Telat +X hr` (soft rose/amber pill) bila `hari_terlambat > 0` agar admin langsung tahu ada biaya keterlambatan pada pesanan tersebut.
5. **Audit Log (`logActivity`):**
   - Catat `hari_terlambat` dan `biaya_keterlambatan` di `afterData` saat menyelesaikan transaksi atau menyimpan keterlambatan.

---

## 5. Kriteria Selesai (Acceptance Criteria)
- [ ] Migrasi SQL `015_keterlambatan_pemesanan.sql` siap & ditampilkan utuh di chat.
- [ ] Modal *Selesaikan Pesanan* di `/transaksi` dapat menerima keterlambatan `X` hari, menghitung denda fix otomatis tanpa double counting, mendukung pelunasan langsung atau tunda selesai, dan memicu Pembagian Hasil dengan total terbaru.
- [ ] Dashboard, Laporan, Pembagian Hasil, dan Pembayaran konsisten 100% dengan total baru.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
