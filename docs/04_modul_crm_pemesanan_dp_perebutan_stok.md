# 04 - Modul CRM, Pemesanan, DP & Perebutan Stok (Inner KT)

> **Catatan untuk AI Agent:** Tahap ini adalah inti operasional rental Kanal Tiga. Perhatikan dengan sangat teliti aturan **Ketersediaan Berbasis Tanggal**, **Harga Khusus $\ge 2$ Hari**, **Prioritas DP (Perebutan Stok)**, dan **DP Hangus**.

---

## 1. Tujuan Tahap Ini
Membangun alur lengkap dari calon pelanggan hingga pemesanan terkunci DP:
1. **Prospek (`/prospek`)**
2. **Customer (`/customer`)**
3. **Pemesanan & Ketersediaan Stok (`/pemesanan`)**
4. **Pembayaran DP, Pelunasan & Pembatalan (`/pembayaran`)**

---

## 2. Spesifikasi Detail & Logika Kritis

### A. Modul Prospek (`/prospek`) & Customer (`/customer`)
- **Prospek (`/prospek`):**
  - CRUD calon pelanggan per cabang dengan status: `baru`, `follow_up`, `negosiasi`, `konversi_customer`, `batal`.
  - Tombol aksi **"Konversi Jadi Customer"**: otomatis menyalin data prospek ke tabel `customer`, mengubah status prospek menjadi `konversi_customer`, dan mengarahkan ke pembuatan pemesanan jika diinginkan.
- **Customer (`/customer`):**
  - CRUD data customer dengan riwayat transaksi penyewaan dan total nilai transaksi customer tersebut.

### B. Modul Pemesanan (`/pemesanan`)
1. **Form Buat Pemesanan Baru:**
   - Pilih Cabang, Customer, Tanggal & Jam Mulai, Tanggal & Jam Selesai.
   - **Perhitungan Durasi Otomatis:** Hitung selisih hari (minimal 1 hari, pembulatan ke atas per 24 jam).
   - **Penerapan Harga Khusus Otomatis (Aturan 6):**
     - Jika `durasi_hari === 1` $\rightarrow$ gunakan `harga_normal_per_hari`.
     - Jika `durasi_hari >= 2` $\rightarrow$ gunakan `harga_khusus_per_hari` dan tampilkan badge **"Harga Khusus ($\ge 2$ Hari) Aktif"**.
   - **Pengecekan Ketersediaan Stok Real-time (Aturan 3 & 4):**
     - Panggil RPC `cek_ketersediaan_stok` berdasarkan cabang, produk, dan rentang tanggal mulai–selesai.
     - Pemesanan tetap **diizinkan dibuat** selama stok tersedia (tidak terblokir oleh pemesanan lain yang masih `menunggu_dp`).
     - Status awal pemesanan yang baru dibuat adalah `menunggu_dp` (stok belum terkunci).

2. **Tampilan Daftar Pemesanan & Deteksi Perebutan Stok (Aturan 4 & 5):**
   - Tampilkan tab filter status: `Semua`, `Menunggu DP`, `Sudah DP (Terkunci)`, `Berlangsung`, `Selesai`, `Gagal`, `Batal Customer`.
   - **Peringatan Konflik / Perebutan Stok Otomatis:**
     - Untuk setiap pemesanan berstatus `menunggu_dp`, sistem mengecek apakah sisa stok pada tanggal tersebut masih cukup setelah dikurangi pemesanan lain yang sudah `sudah_dp`.
     - Jika sisa stok **tidak mencukupi** akibat pemesanan lain sudah membayar DP lebih dulu, tampilkan badge merah menyala: **"Stok Tidak Mencukupi (Kalah DP)"** dan tombol aksi **"Tandai Gagal"**.
   - **Modal Tandai Gagal:**
     - Admin memilih alasan gagal (wajib diisi, misal: *"Kalah cepat pembayaran DP dengan pemesanan #KT-xxx, stok tersisa tidak mencukupi"*), lalu status berubah menjadi `gagal`.

### C. Modul Pembayaran DP, Pelunasan & Pembatalan (`/pembayaran` & Detail Pemesanan)
1. **Input Pembayaran DP (`jenis_pembayaran = 'dp'`):**
   - Sebelum menyimpan DP, sistem melakukan validasi ulang `cek_ketersediaan_stok` secara atomik.
   - Jika stok masih cukup:
     - Simpan transaksi pembayaran DP.
     - Ubah status pemesanan menjadi `sudah_dp`, catat `waktu_dp = now()`, dan tambahkan `total_dibayar`.
     - Stok otomatis terkunci untuk rentang tanggal tersebut.
     - Tampilkan notifikasi jika ada pemesanan lain (`menunggu_dp`) di tanggal yang sama yang kini kekurangan stok akibat penguncian DP ini, agar admin bisa langsung menandainya `gagal`.
2. **Input Cicilan / Pelunasan (`cicilan` / `pelunasan`):**
   - Mencatat pembayaran lanjutan hingga `total_dibayar >= total_biaya`.
3. **Mekanisme Pembatalan oleh Customer (`batal_customer` — Aturan 8):**
   - Jika pemesanan berstatus `sudah_dp` dibatalkan oleh customer:
     - Status pemesanan berubah menjadi `batal_customer` (wajib isi alasan pembatalan).
     - Seluruh catatan pembayaran DP pada pemesanan tersebut ditandai `is_hangus = true`.
     - **DP tidak dikembalikan** dan tetap masuk ke dalam laporan keuangan sebagai **Pendapatan DP Hangus**.
     - Stok yang sebelumnya terkunci otomatis terlepas untuk pemesanan lain.

---

## 3. Verifikasi Akhir Tahap 04
- Uji skenario contoh dari spesifikasi (10 unit HT: Customer A pesan 7 unit, Customer B pesan 5 unit; Customer A bayar DP duluan $\rightarrow$ Customer A terkunci, Customer B muncul peringatan stok kurang dan dapat ditandai `gagal`).
- Pastikan `npm run build` sukses tanpa *error*.