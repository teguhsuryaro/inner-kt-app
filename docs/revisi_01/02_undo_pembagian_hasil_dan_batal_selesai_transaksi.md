# 02 - Undo Pembayaran Pembagian Hasil & Batal Selesai Transaksi

> **Urutan:** Tahap 2 dari 11 (Bergantung pada Tahap `01` — Fondasi Audit Log & Tautan Kas)  
> **Migrasi SQL:** Tidak ada  
> **Tujuan:** Memberikan tombol **Batalkan Dibayar (Undo)** di `/pembagian-hasil/[id]` dan **Batalkan Selesai** di `/transaksi` khusus **Owner**, lengkap dengan penjagaan integritas ROI pemilik, buku Kas, dan pencatatan wajib ke `activity_logs`.

---

## 1. Fitur "Batalkan Dibayar (Undo)" di `/pembagian-hasil/[id]`

### Aturan Bisnis & Pengaman
- **Otoritas:** Hanya tampil untuk role **`owner`** (`userProfile?.role === USER_ROLES.OWNER`).
- **Tersedia pada 3 jenis item yang berstatus `sudah_dibayar = true`:**
  1. **Gaji Karyawan (`pembagian_gaji_detail`)**
  2. **Reimburse Bensin (`pengeluaran` kategori `bensin` tertaut `pemesanan_id`)**
  3. **Dividen Pemilik (`pembagian_dividen_detail`)**
- **Modal Konfirmasi + Wajib Alasan:**
  - Ketika Owner klik tombol kecil **`Batalkan`** di samping badge *Dibayar*, muncul modal konfirmasi yang menampilkan nama penerima, nominal, dan **Textarea Alasan Pembatalan (wajib diisi)**.
- **Logika Integritas Saat Konfirmasi:**
  1. **Jika Gaji:**
     - `UPDATE pembagian_gaji_detail SET sudah_dibayar = false, tanggal_bayar = NULL WHERE id = detail.id`.
  2. **Jika Bensin:**
     - `UPDATE pengeluaran SET sudah_dibayar = false, tanggal_bayar = NULL WHERE id = detail.id`.
  3. **Jika Dividen:**
     - `UPDATE pembagian_dividen_detail SET sudah_dibayar = false, tanggal_bayar = NULL WHERE id = detail.id`.
     - **WAJIB Sinkron ROI Pemilik:** Ambil `total_modal_kembali` terbaru dari `public.pemilik` (query fresh dari DB, jangan hanya pakai state lama!) lalu:
       `UPDATE pemilik SET total_modal_kembali = Math.max(0, currentKembali - nominal) WHERE id = detail.pemilik_id`.
  4. **Hitung Ulang Status Header:**
     - Panggil `computePembagianStatus(nextGaji, nextDividen, nextBensin)` → update `pembagian_hasil.status_pembayaran`.
     - *(Otomatis membuka kembali kunci tombol **Ubah Komposisi** / **Ubah Skema Pool** bila seluruh item terkait kembali belum dibayar!)*
  5. **Catat Audit Log:**
     - Panggil `logActivity(...)` dengan `module: "pembagian_hasil"`, `action: "undo"`, `entityId: data.id`, `entityLabel: kodePemesanan`, `reason`, `beforeData: { tipe, penerima, nominal, sudah_dibayar: true, tanggal_bayar }`, `afterData: { sudah_dibayar: false }`.

---

## 2. Fitur "Batalkan Selesai" di `/transaksi`

### Kapan Dibutuhkan?
Ketika transaksi sudah terlanjur diklik *Selesaikan Penyewaan*, tetapi ternyata ada kesalahan (misal lupa memberi diskon item, salah tanggal selesai, atau salah input biaya bensin/parkir).

### Aturan Bisnis & Pengaman Ketat
- **Otoritas:** Hanya tampil untuk role **`owner`** pada baris transaksi berstatus `selesai`.
- **Pengecekan Pengaman Sebelum Membuka / Menjalankan Pembatalan:**
  - Query `pembagian_hasil` beserta `pembagian_gaji_detail`, `pembagian_dividen_detail`, dan `pengeluaran` (`kategori = 'bensin'`, `pemesanan_id = row.id`).
  - **BLOKIR** apabila ada **satu pun** item Gaji, Bensin, atau Dividen yang sudah berstatus `sudah_dibayar = true` (dengan nominal > 0)!
  - Tampilkan peringatan jelas: *"Transaksi ini sudah memiliki pencairan Gaji/Bensin/Dividen yang ditandai Dibayar. Batalkan dulu status dibayar di halaman Detail Pembagian Hasil sebelum membatalkan status Selesai."* + tombol pintas langsung ke `/pembagian-hasil/${ph.id}`.
- **Opsi Bersih untuk Bensin/Parkir Tertaut:**
  - Di dalam modal konfirmasi **Batalkan Selesai**, tampilkan:
    - **Textarea Alasan Pembatalan (wajib diisi)**.
    - **Checkbox opsional:** *"Sekalian hapus catatan bensin & parkir yang tertaut ke transaksi ini"* (default: **dicentang** agar kalau tadi salah input bensin/parkir, langsung bersih dan bisa diinput ulang saat Selesaikan kembali; jika ada mutasi kas sponsor keluar yang terkait, ikut dibersihkan!).
- **Urutan Eksekusi Aman:**
  1. Hapus `mutasi_kas` dengan `pembagian_hasil_id = ph.id`.
  2. Hapus `pembagian_gaji_detail` & `pembagian_dividen_detail` dengan `pembagian_hasil_id = ph.id`.
  3. Hapus `pembagian_hasil` dengan `id = ph.id`.
  4. Jika checkbox hapus bensin/parkir dicentang:
     - Hapus `alokasi_bensin_produk` untuk pengeluaran tertaut `pemesanan_id = row.id`.
     - Hapus `pengeluaran` dengan `pemesanan_id = row.id` *(berkat kolom `mutasi_kas.pengeluaran_id ON DELETE CASCADE` yang sudah dipasang di Tahap 01, baris `mutasi_kas` keluar dari bensin sponsor Rp 0 otomatis ikut terhapus bersih!)*.
  5. Update `pemesanan` → `status = "berlangsung"`.
  6. Catat ke `activity_logs` (`module: "transaksi"`, `action: "undo"`, `beforeData` berisi ringkasan pembagian hasil lama, `afterData: { status: "berlangsung" }`, `reason`).

---

## 3. Checklist Verifikasi Tahap 02
- [ ] Undo Gaji pada `/pembagian-hasil/[id]` mengembalikan status ke *Belum Dibayar*, memperbarui status header, membuka tombol *Ubah Komposisi Gaji*, dan tercatat di `/riwayat`.
- [ ] Undo Dividen mengurangi `pemilik.total_modal_kembali` secara akurat (bisa dicek di `/pemilik` & Dashboard ROI) dan tercatat di `/riwayat`.
- [ ] Undo Bensin mengembalikan status reimburse bensin ke *Belum Dibayar* dan tercatat di `/riwayat`.
- [ ] Tombol *Batalkan Selesai* di `/transaksi` menolak pembatalan bila masih ada item dibayar, dan berhasil mengembalikan ke `berlangsung` (serta menghapus mutasi kas & bagi hasil lama) bila semua belum dibayar.
- [ ] Role `admin_cabang` dan `karyawan` tidak melihat tombol Undo maupun Batalkan Selesai.
- [ ] `npm run lint`, `npx tsc --noEmit`, dan isolated build lolos 100%.
