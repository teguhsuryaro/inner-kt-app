# 00 - Indeks & Aturan Eksekusi Revisi 02 (Inner KT)

> **Status:** Perencanaan Matang (Dikerjakan bertahap, satu file per sesi/permintaan)  
> **Tujuan Besar:** Melengkapi operasional lapangan & legalitas Kanal Tiga melalui: (1) perhitungan denda keterlambatan per hari yang terintegrasi penuh ke keuangan, (2) standarisasi Nota A4 ala DomaiNesia dengan halaman Notes & link aktif di PDF + stempel pengunduh, (3) akses download Nota real-time oleh karyawan logistik di `/kalender`, dan (4) Generator Template MoU Sponsor khusus `owner` lengkap dengan riwayat & ekspor PDF A4 profesional.

---

## 1. Urutan Wajib Eksekusi

Eksekusi **WAJIB berurutan dari `01` hingga `04`** karena Tahap `01` menambahkan kolom keterlambatan pada `pemesanan` yang langsung ditampilkan pada Nota A4 di Tahap `02`, dan Nota A4 + stempel pengunduh di Tahap `02` langsung dipakai oleh tombol Nota karyawan di Tahap `03`.

| No | File | Fokus Utama | Migrasi SQL |
|---|---|---|---|
| **01** | [01_denda_keterlambatan_per_hari_dan_sinkronisasi_keuangan.md](./01_denda_keterlambatan_per_hari_dan_sinkronisasi_keuangan.md) | **Denda Keterlambatan per Hari:** Input keterlambatan fix per hari sebelum *Selesaikan Pesanan* di `/transaksi`, opsi lunasi langsung atau tunda, sinkron penuh ke `total_biaya`, `pembayaran`, `pembagian_hasil`, `laporan`, dan *Batalkan Selesai*. | `015_keterlambatan_pemesanan.sql` |
| **02** | [02_redesign_nota_a4_notes_pdf_klik_link_dan_stempel_pengunduh.md](./02_redesign_nota_a4_notes_pdf_klik_link_dan_stempel_pengunduh.md) | **Nota A4 Standar (PDF & JPG) ala DomaiNesia:** Layout A4 presisi, nama file `Kanal Tiga - Nota #KODE`, baris keterlambatan, stempel pengunduh (`Nama (Jabatan/Role)`), PDF 2 halaman (Hal. 2 *Notes* + link biru **bisa diklik**), JPG 1 halaman A4 rapi. | Tidak ada |
| **03** | [03_akses_download_nota_karyawan_di_kalender.md](./03_akses_download_nota_karyawan_di_kalender.md) | **Download Nota di `/kalender` (Semua Role termasuk Karyawan):** Tombol *Nota* real-time di kartu agenda `/kalender`, stempel otomatis nama & jabatan karyawan pengunduh, serta verifikasi RLS read-only agar data keuangan lain tetap terisolasi. | Tidak ada *(verifikasi policy di `015` bila perlu)* |
| **04** | [04_generator_template_mou_sponsor_khusus_owner.md](./04_generator_template_mou_sponsor_khusus_owner.md) | **Generator Template MoU Sponsor (Khusus `owner`):** Menu `/mou`, tabel `mou_dokumen` (simpan riwayat, edit, hapus, download ulang), auto-fill dari Pemesanan Sponsor, form isian user-friendly, & ekspor PDF A4 profesional. | `016_mou_dokumen.sql` |

---

## 2. Prinsip & Aturan Mutlak Keamanan Data

1. **Integritas Akuntansi Keterlambatan:**
   - Denda keterlambatan bersifat **fix per hari** (`jumlah_hari_terlambat × tarif_harian_pesanan`) tanpa mengubah `subtotal` awal item, sehingga riwayat biaya sewa awal vs biaya keterlambatan selalu transparan di Nota, Pembayaran, Bagi Hasil, dan Audit Log.
   - Transaksi dengan keterlambatan yang belum lunas **tidak boleh diselesaikan** sampai pembayaran kekurangannya tercatat (baik langsung di modal Selesai maupun melalui menu `/pembayaran`).
2. **Isolasi Hak Akses (RBAC):**
   - **Karyawan (`karyawan`):** Boleh membuka & mengunduh `NotaModal` real-time dari `/kalender`, namun tetap **tidak bisa** mengakses `/transaksi`, `/pembayaran`, `/laporan`, `/kas`, `/pengeluaran`, `/riwayat`, maupun `/mou`.
   - **Template MoU (`/mou`):** **HANYA untuk role `owner`** (baik di sidebar, proteksi route halaman, maupun RLS policy tabel `public.mou_dokumen`). Role `admin_cabang` dan `karyawan` tidak dapat melihat maupun mengakses `/mou`.
3. **Standar Eksekusi & Verifikasi:**
   - Kerjakan **hanya 1 file** sesuai permintaan pengguna.
   - Setiap ada migrasi SQL (`015`, `016`), **tampilkan skrip SQL secara utuh di chat** agar pengguna dapat menjalankannya di Supabase SQL Editor sebelum lanjut tahap berikutnya.
   - Setiap tahap selesai wajib lolos `npx tsc --noEmit`, `npx eslint`, dan isolated build (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`, lalu hapus `.next-verify` & bersihkan `tsconfig.json`).
