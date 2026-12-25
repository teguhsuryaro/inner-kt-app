# 03 - Edit & Hapus Pemesanan serta Edit & Hapus Pembayaran

> **Urutan:** Tahap 3 dari 11 (Bergantung pada Tahap `01` — Fondasi Audit Log)  
> **Migrasi SQL:** Tidak ada  
> **Tujuan:** Memungkinkan perbaikan kesalahan input pada Pemesanan (tanggal/bulan, jam, acara, kontak, item) dan Pembayaran (tanggal bayar, metode, nominal) langsung dari UI tanpa SQL, dengan validasi stok & keuangan yang ketat serta tercatat di Audit Log.

---

## 1. Fitur Edit & Hapus pada `/pemesanan`

### A. Edit Pemesanan (`owner` & `admin_cabang`)
- **Kapan Aktif:** Hanya untuk status `menunggu_dp`, `sudah_dp`, atau `berlangsung`. *(Terkunci untuk `selesai`, `gagal`, dan `batal_customer` — jika `selesai`, Owner harus *Batalkan Selesai* dulu di `/transaksi`.)*
- **Field yang Bisa Diedit:**
  1. **Data Penyewa & Acara (selalu bisa diedit):**
     - Nama Pemesan, Kontak, Instansi, Posisi/PIC (otomatis memperbarui record `customer` terkait juga bila nama/kontak/instansi berubah).
     - Nama Event, Lokasi Event, Jaminan, Catatan.
  2. **Tanggal & Jam Sewa (`tanggal_mulai`, `tanggal_selesai`):**
     - **Validasi Durasi:** `tanggal_selesai` wajib setelah `tanggal_mulai`.
     - **Validasi Stok Atomik:** Khusus jika status `sudah_dp` atau `berlangsung`, wajib memanggil `checkStockAvailability(supabase, cabangId, item.produk_id, newMulaiIso, newSelesaiIso, booking.id)` (`excludePemesananId` dipakai agar stok pesanan ini sendiri tidak dianggap bentrok!).
     - Jika durasi hari berubah → otomatis hitung ulang `subtotal_sebelum_diskon` & `total_biaya` (dan tolak jika `total_biaya` baru `< total_dibayar`!).
  3. **Daftar Item, Qty, & Diskon (Per-Item / Global / Sponsor):**
     - Diizinkan untuk diedit pada status **`menunggu_dp`** (saat belum ada pembayaran masuk & stok belum terkunci), lengkap dengan cek stok, anti-duplikat item, serta pengaturan diskon per-item maupun diskon global/sponsor (termasuk link MoU & catatan diskon bila sponsor).
     - Pada status `sudah_dp` / `berlangsung`, daftar item & diskon ditampilkan *read-only* agar tidak merusak kesepakatan DP (kecuali pembayaran dihapus dulu).
- **Modal Form Aman:** Gunakan `<DialogContent preventOutsideClose>` (dari Tahap 01) agar klik luar tidak menghapus isian edit.
- **Wajib Alasan Perubahan:** Textarea `Alasan Edit` wajib diisi → simpan `before_data` & `after_data` ke `activity_logs` (`module: "pemesanan"`, `action: "edit"`).

### B. Hapus Pemesanan Salah Input (`owner` Only)
- **Pengaman Ketat (Hanya untuk Pesanan Belum Ada Uang Masuk):**
  - Tombol **Hapus** hanya muncul untuk `owner` pada status **`menunggu_dp`** (atau `gagal`) yang memiliki **`total_dibayar === 0`** dan belum memiliki baris `pembayaran` valid.
  - Jika sudah ada pembayaran masuk, tombol Hapus dinonaktifkan dengan tooltip: *"Hapus atau batalkan pembayarannya terlebih dahulu di menu Pembayaran."*
- **Modal Konfirmasi Ketat:**
  - Wajib mengisi **Alasan Penghapusan**.
  - Jika pesanan berasal dari Prospek (`prospek_id IS NOT NULL`), sediakan checkbox *"Kembalikan status Prospek ke Negosiasi agar bisa dibuat pesanan ulang"* (default: dicentang).
- **Eksekusi:**
  1. Hapus `pemesanan_item` terkait → hapus `pemesanan`.
  2. Jika checkbox dicentang & `prospek_id` ada → update `prospek.status_prospek = "negosiasi"`.
  3. Hapus `customer` terkait **hanya jika** tidak dipakai oleh pemesanan lain.
  4. Catat ke `activity_logs` (`module: "pemesanan"`, `action: "delete"`, `beforeData` berisi seluruh info pesanan yang dihapus).

---

## 2. Fitur Edit & Hapus pada `/pembayaran`

### A. Edit Pembayaran (`owner` Only)
- **Kapan Aktif:** Pada tabel **Riwayat Pembayaran**, tombol **Edit** muncul khusus untuk `owner` pada pembayaran yang **`!is_hangus`** dan status pemesanan terkait **bukan `selesai` / `gagal` / `batal_customer`**.
- **Field yang Bisa Diedit:**
  - `tanggal_bayar` (date picker — menyelesaikan masalah salah tanggal/bulan seperti `5 Des → 24 Okt` dalam 2 detik!)
  - `jenis_pembayaran` (`dp` | `cicilan` | `pelunasan`)
  - `metode_pembayaran` (`transfer` | `tunai` | `qris`)
  - `nominal` (Rp)
  - `keterangan`
  - **Wajib `Alasan Perubahan`**
- **Validasi & Sinkronisasi Otomatis:**
  - Hitung total seluruh pembayaran valid lain di pemesanan yang sama (`otherPaid`).
  - Validasi: `nominalBaru > 0` dan `otherPaid + nominalBaru <= pemesanan.total_biaya`.
  - Update baris `pembayaran`.
  - Update `pemesanan.total_dibayar = otherPaid + nominalBaru`.
  - Update `pemesanan.waktu_dp` = `MIN(tanggal_bayar)` dari seluruh pembayaran valid pemesanan tersebut.
  - Catat ke `activity_logs` (`module: "pembayaran"`, `action: "edit"`, `beforeData`, `afterData`, `reason`).

### B. Hapus Pembayaran Salah Input (`owner` Only)
- **Kapan Aktif:** Khusus `owner` pada pembayaran yang status pemesanan terkait **bukan `selesai`**.
- **Modal Konfirmasi + Wajib Alasan:**
  - Menjelaskan dampak secara tegas:
    - Jika setelah dihapus `total_dibayar` menjadi `Rp 0` (untuk pesanan non-sponsor), status pemesanan — baik yang saat ini **`Sudah DP`** maupun **`Berlangsung`** — akan otomatis dikembalikan ke **`Menunggu DP`** dan stok dilepas.
    - Khusus jika status saat ini `berlangsung`, tampilkan banner peringatan merah/amber tebal agar Owner benar-benar sadar status sewa berjalan akan turun kembali ke `Menunggu DP`.
- **Eksekusi & Sinkronisasi:**
  1. Hapus baris `pembayaran`.
  2. Hitung ulang `remainingPaid` dari seluruh pembayaran valid (`!is_hangus`) yang tersisa untuk `pemesanan_id` tersebut.
  3. Update `pemesanan`:
     - `total_dibayar = remainingPaid`
     - Jika `remainingPaid === 0` dan `total_biaya > 0` dan `status` adalah `"sudah_dp"` atau `"berlangsung"`: kembalikan `status = "menunggu_dp"` dan `waktu_dp = NULL`.
     - Jika masih ada pembayaran lain: perbarui `waktu_dp` ke `MIN(tanggal_bayar)` pembayaran valid tersisa.
  4. Catat ke `activity_logs` (`module: "pembayaran"`, `action: "delete"`, `beforeData`, `afterData`, `reason`).

---

## 3. Checklist Verifikasi Tahap 03
- [ ] Edit tanggal/jam pada pemesanan `sudah_dp` memvalidasi stok ulang dengan mengecualikan dirinya sendiri (`excludePemesananId`) dan memperbarui jadwal di `/kalender` otomatis.
- [ ] Hapus pemesanan `menunggu_dp` tanpa pembayaran menghapus item + mengembalikan status prospek bila dicentang, dan tercatat di `/riwayat`.
- [ ] Edit tanggal bayar & nominal di `/pembayaran` langsung memperbarui `total_dibayar`, `waktu_dp`, dan tampilan Nota PDF/JPG.
- [ ] Hapus satu-satunya pembayaran DP pada pesanan `sudah_dp` otomatis mengembalikan status pesanan ke `menunggu_dp` dan `total_dibayar = 0`.
- [ ] Seluruh aksi gagal bila alasan kosong, dan semua aksi berhasil tercatat rapi di `/riwayat`.
- [ ] `npm run lint`, `npx tsc --noEmit`, dan isolated build lolos 100%.
