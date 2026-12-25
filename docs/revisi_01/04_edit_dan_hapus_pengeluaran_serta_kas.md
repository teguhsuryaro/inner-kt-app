# 04 — Edit & Hapus Pengeluaran Mandiri serta Mutasi Kas Manual

**Urutan Eksekusi:** Tahap 4 dari 11 (Prasyarat: Tahap `01` sudah selesai — kolom `mutasi_kas.pengeluaran_id` sudah terpasang di migrasi `012`).  
**Sifat Perubahan:** Penambahan aksi Edit & Hapus khusus `owner` di `/pengeluaran` dan `/kas` dengan sinkronisasi otomatis lintas tabel & pencatatan ke `activity_logs`. Tidak ada migrasi database baru di tahap ini.

---

## 1. Latar Belakang & Masalah yang Diselesaikan

Saat ini:
1. Pengeluaran mandiri (`/pengeluaran`, dengan `pemesanan_id IS NULL`) otomatis membuat baris `keluar` di `mutasi_kas`, tetapi **belum memiliki kolom foreign key `pengeluaran_id` di tabel `mutasi_kas`**. Akibatnya, jika pengeluaran mandiri diedit atau dihapus, baris kas pasangannya tidak bisa dilacak secara akurat dan berisiko membuat saldo Kas tidak sinkron (*desync*).
2. Tidak ada tombol **Edit** atau **Hapus** untuk pengeluaran mandiri maupun mutasi kas manual (misal salah ketik nominal, salah tanggal, salah kategori, atau salah keterangan).
3. Pengeluaran yang berasal dari transaksi (bensin/parkir yang ditautkan ke `pemesanan_id`) dan mutasi kas otomatis (yang berasal dari `pembagian_hasil_id` atau `pengeluaran_id`) **tidak boleh** diedit atau dihapus langsung dari `/pengeluaran` atau `/kas` agar akuntansi tetap sinkron dengan transaksi asalnya.

---

## 2. Aturan Bisnis & Integritas Lintas Tabel

### A. Pengeluaran (`/pengeluaran`)
1. **Hanya `owner`** yang dapat melihat dan menjalankan tombol **Edit** dan **Hapus**.
2. **Pengeluaran Mandiri (`pemesanan_id IS NULL`) — Boleh Edit & Hapus:**
   - **Edit:**
     - Field yang boleh diubah: `tanggal`, `kategori`, `nominal`, `deskripsi` / `keterangan`, serta detail terkait (misal cabang/alokasi bensin jika kategori `bensin` sesuai struktur existing di `/pengeluaran`).
     - Wajib mengisi **Alasan Perubahan** (minimal 5 karakter).
     - Saat disimpan:
       1. Update baris di tabel `pengeluaran`.
       2. Cari baris pasangan di `mutasi_kas` berdasarkan `pengeluaran_id = pengeluaran.id`:
          - Jika ditemukan: update `nominal`, `tanggal`, dan `keterangan` (tetap ikuti format keterangan standar sistem).
          - Jika data lama belum punya `pengeluaran_id` (sebelum migrasi `013`), tampilkan peringatan lembut atau cari pasangan terdekat dengan konfirmasi, jangan diam-diam membiarkan Kas tidak sinkron.
       3. Jika ada baris anak di `alokasi_bensin_produk` (bila fitur pengeluaran bensin mandiri menulis ke tabel tersebut), perbarui atau sinkronkan nominalnya sesuai logika existing.
       4. Catat ke `activity_logs` dengan `module: "pengeluaran"`, `action: "edit"`, `beforeData`, `afterData`, dan `reason`.
   - **Hapus:**
     - Wajib membuka modal konfirmasi + mengisi **Alasan Penghapusan** (minimal 5 karakter).
     - Saat dikonfirmasi:
       1. Hapus baris di `pengeluaran`.
       2. Karena `mutasi_kas.pengeluaran_id` memiliki `ON DELETE CASCADE` (sudah dipasang di migrasi `012` Tahap 01), baris mutasi kas pasangannya otomatis ikut terhapus (saldo kas langsung kembali akurat).
       3. Jika data lama (`mutasi_kas.pengeluaran_id IS NULL`), tampilkan catatan di modal konfirmasi bahwa mutasi kas lama (sebelum migrasi 012) perlu dicek/dihapus manual di halaman `/kas` jika ada.
       4. Catat ke `activity_logs` dengan `module: "pengeluaran"`, `action: "delete"`, `beforeData` (snapshot penuh sebelum hapus), `afterData: null`, dan `reason`.
3. **Pengeluaran Terkait Transaksi (`pemesanan_id IS NOT NULL`) — Terkunci (Read-Only):**
   - Tidak ada tombol Edit/Hapus di `/pengeluaran`.
   - Tampilkan badge kecil `Dari Transaksi` + tooltip: *"Dikelola melalui halaman Transaksi / Pembagian Hasil agar tetap sinkron."*

### B. Mutasi Kas (`/kas`)
1. **Hanya `owner`** yang dapat melihat dan menjalankan tombol **Edit** dan **Hapus**.
2. **Mutasi Kas Manual (`pembagian_hasil_id IS NULL AND pengeluaran_id IS NULL`) — Boleh Edit & Hapus:**
   - **Edit:**
     - Field yang boleh diubah: `jenis` (`masuk` / `keluar`), `nominal` (> 0), `tanggal`, `keterangan`, `cabang_id` (sesuai aturan existing).
     - Wajib mengisi **Alasan Perubahan** (minimal 5 karakter).
     - Setelah update, saldo kas pada kartu ringkasan otomatis dihitung ulang dari database.
     - Catat ke `activity_logs` dengan `module: "kas"`, `action: "edit"`, `beforeData`, `afterData`, dan `reason`.
   - **Hapus:**
     - Wajib konfirmasi + mengisi **Alasan Penghapusan** (minimal 5 karakter).
     - Hapus baris dari `mutasi_kas`, lalu refresh saldo kas.
     - Catat ke `activity_logs` dengan `module: "kas"`, `action: "delete"`, `beforeData`, `afterData: null`, dan `reason`.
3. **Mutasi Kas Otomatis (`pembagian_hasil_id IS NOT NULL` atau `pengeluaran_id IS NOT NULL`) — Terkunci (Read-Only):**
   - Tidak ada tombol Edit/Hapus di `/kas`.
   - Tampilkan badge sumber:
     - `Auto: Bagi Hasil` jika `pembagian_hasil_id IS NOT NULL` (arahkan ke halaman Pembagian Hasil / Transaksi).
     - `Auto: Pengeluaran` jika `pengeluaran_id IS NOT NULL` (arahkan ke halaman Pengeluaran).

---

## 3. Catatan Ketergantungan Database

Kolom `mutasi_kas.pengeluaran_id` (`ON DELETE CASCADE`) dan pengisian `pengeluaran_id` saat insert dari `/pengeluaran` maupun `/transaksi` sudah disiapkan pada **Tahap 01** (`012_revisi_01_fondasi_audit_dan_tautan_kas.sql`). Jadi di Tahap 04 ini fokus penuh pada UI & logika Edit/Hapus.

---

## 4. Rencana Perubahan File Kode

1. **`src/app/(dashboard)/pengeluaran/page.tsx`** (Edit)
   - Tambahkan `logActivity(...)` untuk aksi `module: "pengeluaran"`, `action: "create"` saat menambah pengeluaran mandiri.
   - Tambahkan tombol **Edit** dan **Hapus** (khusus `isOwner && !item.pemesanan_id`) di kolom Aksi.
   - Tambahkan badge `Dari Transaksi` untuk baris yang `pemesanan_id !== null`.
   - Buat Modal Edit Pengeluaran (`preventOutsideClose`, pre-filled + input wajib `Alasan Perubahan`) dan Modal Konfirmasi Hapus Pengeluaran (input wajib `Alasan Penghapusan` + info sinkronisasi kas).
2. **`src/app/(dashboard)/kas/page.tsx`** (Edit)
   - Pastikan query `mutasi_kas` mengambil kolom `pembagian_hasil_id` dan `pengeluaran_id`.
   - Tambahkan tombol **Edit** dan **Hapus** (khusus `isOwner && !item.pembagian_hasil_id && !item.pengeluaran_id`).
   - Tambahkan badge `Auto: Bagi Hasil` / `Auto: Pengeluaran` pada baris otomatis.
   - Buat Modal Edit Mutasi Kas Manual (`preventOutsideClose`, pre-filled + input wajib `Alasan Perubahan`) dan Modal Konfirmasi Hapus Mutasi Kas Manual (input wajib `Alasan Penghapusan`).
   - Tambahkan `logActivity(...)` untuk aksi `module: "kas"` (`"create"`, `"edit"`, `"delete"`).

---

## 5. Checklist Verifikasi

- [ ] Menambah pengeluaran mandiri baru otomatis mengisi `mutasi_kas.pengeluaran_id` dan tercatat di `/riwayat`.
- [ ] Mengedit nominal/tanggal/deskripsi pengeluaran mandiri otomatis memperbarui baris pasangan di `/kas` dan saldo kas langsung berubah akurat.
- [ ] Menghapus pengeluaran mandiri otomatis menghapus baris pasangan di `/kas` (cascade) dan saldo kas kembali seperti semula.
- [ ] Pengeluaran dengan `pemesanan_id IS NOT NULL` tampil sebagai read-only (`Dari Transaksi`) tanpa tombol Edit/Hapus.
- [ ] Mutasi kas manual bisa diedit & dihapus oleh `owner`, sedangkan mutasi kas otomatis (`Auto: Bagi Hasil` / `Auto: Pengeluaran`) terkunci read-only.
- [ ] Semua aksi Edit & Hapus wajib mengisi alasan dan tercatat lengkap di `/riwayat` dengan `before_data` & `after_data`.
- [ ] Login sebagai `karyawan`: halaman `/pengeluaran` dan `/kas` tetap terblokir oleh `KaryawanRouteGuard`.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus tanpa error TypeScript/ESLint, lalu bersihkan `.next-verify` dan `tsconfig.json`.
