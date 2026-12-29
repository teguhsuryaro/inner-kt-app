# 02 - Redesign Nota A4 (PDF & JPG), Halaman 2 Notes dengan Link Aktif, & Stempel Pengunduh

> **Tahap:** 02 dari 04 (Revisi 02)  
> **Migrasi SQL:** Tidak ada  
> **Prasyarat:** Tahap 01 sudah selesai (kolom `hari_terlambat` & `biaya_keterlambatan` sudah ada di `pemesanan`).

---

## 1. Tujuan & Adopsi dari Referensi DomaiNesia

Menjadikan **Nota Penyewaan Kanal Tiga** (`src/components/modals/nota-modal.tsx` & `src/lib/document-export.ts`) setara invoice korporat profesional (mengadopsi kejelasan & struktur [DomaiNesia - Invoice #2441616.pdf](../../DomaiNesia%20-%20Invoice%20%232441616.pdf)):
1. **Ukuran A4 Presisi** (`210 × 297 mm` / rasio `794 × 1123 px` @2x) baik pada **Download PDF** maupun **Download JPG**.
2. **Penamaan File Profesional ala DomaiNesia:**
   - `Kanal Tiga - Nota #KT-20261205-7045.pdf`
   - `Kanal Tiga - Nota #KT-20261205-7045.jpg`
3. **PDF 2 Halaman A4 dengan Link Biru yang BISA DIKLIK:**
   - **Halaman 1 (A4):** Dokumen Nota lengkap (Header brand Kanal Tiga, Status `LUNAS / DP / BELUM BAYAR`, Info Acara & Penyewa, Periode Sewa termasuk keterangan keterlambatan bila ada, Tabel Item + Harga Coret + Promo + Baris **Biaya Keterlambatan (+X Hari)** bila ada, Riwayat Pembayaran Valid, Ringkasan Biaya + *Total Hemat Anda*, serta **Stempel Pengunduh**).
   - **Halaman 2 (A4):** **Notes / Syarat & Ketentuan Penyewaan** (denda keterlambatan, kerusakan, kehilangan, tanggung jawab penyewa, & poin terakhir mengarah ke **Link Kebijakan & Privasi** berwarna biru bergaris bawah yang **100% dapat diklik di PDF viewer**!).
4. **JPG 1 Halaman A4 Rapi:**
   - Sesuai keputusan pengguna, tombol **Download JPG** mengekspor **Halaman 1 A4 tunggal** yang utuh dan rapi (dengan catatan singkat 1–2 baris + alamat URL kebijakan di footer bawah), sehingga ringkas dan tajam saat langsung dikirim lewat WhatsApp.
5. **Stempel Pengunduh Otomatis:**
   - Di bagian footer bawah Nota tercetak:  
     `Diunduh oleh: [Nama Lengkap] ([Jabatan / Role]) • [dd MMM yyyy, HH:mm WIB]`
   - Contoh: `Diunduh oleh: Teguh Surya Romadon (Logistik) • 28 Des 2026, 16:40 WIB`.

---

## 2. Konfigurasi Terpusat (`src/lib/constants.ts`)

Tambahkan konstanta yang mudah kamu ubah sendiri kapan saja tanpa mengutak-atik layout:
```ts
export const NOTA_POLICY_URL = "https://kanaltiga.id/kebijakan-dan-ketentuan";
export const NOTA_TERMS_NOTES: string[] = [
  "Keterlambatan pengembalian unit dikenakan denda sesuai tarif sewa harian yang berlaku (dihitung per hari keterlambatan).",
  "Kerusakan unit akibat kelalaian penggunaan penyewa menjadi tanggung jawab penyewa sesuai estimasi biaya perbaikan/penggantian suku cadang.",
  "Kehilangan unit atau kelengkapan (baterai, antena, charger, earphone, dsb.) wajib diganti sesuai nilai aset unit yang berlaku.",
  "Penyewa wajib memeriksa kelengkapan dan fungsi seluruh unit pada saat serah terima barang.",
  "Pembatalan pesanan setelah DP dibayarkan menyebabkan uang DP hangus dan tidak dapat dikembalikan.",
];
```
*(Poin terakhir pada Halaman 2 otomatis menampilkan kalimat: `"Untuk syarat, ketentuan, dan kebijakan privasi lengkap silakan kunjungi: [NOTA_POLICY_URL]"` dengan warna biru `#2563eb` bergaris bawah.)*

---

## 3. Arsitektur Teknis Export (`src/lib/document-export.ts`)

1. **Perbaiki `sanitizeFilename`:**
   - Izinkan karakter aman Windows/macOS: huruf, angka, spasi, `-`, `_`, `.`, dan `#` (hanya buang karakter ilegal `\ / : * ? " < > |`), sehingga nama file benar-benar tampil rapi: `Kanal Tiga - Nota #KT-20261205-7045.pdf`.
2. **Fungsi Baru `downloadNotaA4Pdf` & `downloadNotaA4Jpg`:**
   - **JPG (`downloadNotaA4Jpg`):** Mengambil elemen Halaman 1 A4 (`width: 794px, min-height: 1123px`, `pixelRatio: 2`) → menghasilkan gambar JPG A4 tajam `1588 × 2246 px`.
   - **PDF (`downloadNotaA4Pdf`):**
     - **Halaman 1:** Render elemen Halaman 1 A4 full-bleed / margin rapi ke `jsPDF` (`format: "a4"`).
     - **Halaman 2 (Vektor Native `jsPDF` — Teks Tajam & Link 100% Bisa Diklik!):**
       - Memanggil `pdf.addPage()` dan menggambar Halaman 2 *Notes / Syarat & Ketentuan* menggunakan teks vektor `jsPDF` (`helvetica` bersih, header kecil `KANAL TIGA — SYARAT & KETENTUAN PENYEWAAN`, nomor nota, daftar poin bernomor 1–6, dan pada poin terakhir memakai `pdf.setTextColor(37, 99, 235)` + **`pdf.textWithLink(NOTA_POLICY_URL, x, y, { url: NOTA_POLICY_URL })`** + garis bawah biru!).
       - *Keuntungan besar:* Teks Halaman 2 super tajam di zoom berapa pun, ukuran file PDF tetap sangat ringan, dan **link biru 100% aktif & bisa diklik** di Adobe Reader, Chrome, Safari, maupun PDF viewer HP!
   - Fungsi lama `downloadElementAsPdf` & `downloadElementAsJpg` tetap dipertahankan agar tidak mengganggu ekspor laporan di `/pembagian-hasil/[id]`.

---

## 4. Layout Baru `NotaModal` (`src/components/modals/nota-modal.tsx`)

1. **Dimensi A4 Proporsional (`794px` lebar, `minHeight: 1123px`, flex column dengan footer menempel rapi di bawah):**
   - Header Kanal Tiga (strip brand `#1F2937` + `#F8981C`, logo, cabang, alamat, kontak, judul `NOTA PENYEWAAN`, kode `#KT-...`, badge status & tanggal pelunasan bila lunas).
   - 2 kartu info sejajar: *Identitas Acara & Penyewa* + *Detail Lokasi & Periode Sewa* (jika `hari_terlambat > 0`, tampilkan keterangan `+X hari terlambat (Total Y hari)`).
   - Tabel Item & Peralatan:
     - Semua item sewa (harga asli coret + badge promo `−XX%` + diskon item bila ada).
     - Jika `hari_terlambat > 0 && biaya_keterlambatan > 0`, tampilkan **baris khusus berwarna amber lembut** di bawah item: `Biaya Keterlambatan Pengembalian (+X hari)` lengkap dengan rincian tarif/hari & subtotal denda!
   - Grid 2 kolom bawah: *Riwayat Pembayaran Valid* (termasuk pelunasan keterlambatan) + *Ringkasan Biaya* (Subtotal, Diskon Promo, Diskon Tambahan, Biaya Keterlambatan bila ada, Total Tagihan, Total Terbayar, Sisa Tagihan, & kotak *Total Hemat Anda*).
   - Footer A4 bawah (`marginTop: "auto"`):
     - Baris catatan singkat + tautan teks `Ketentuan lengkap: [NOTA_POLICY_URL]` (berwarna biru).
     - Baris **Stempel Pengunduh**: `Diunduh oleh: [Nama] ([Jabatan/Role]) • [Tanggal Jam WIB]`.
2. **Pengambilan Nama & Jabatan Pengunduh:**
   - Ambil dari `useBranch().userProfile` (`nama_lengkap` + `role`).
   - Jika `role === "karyawan"`, ambil pula `jabatan` dari tabel `karyawan` (`profile_id = userProfile.id`, misal `"Logistik"` atau `"Operasional"`) sehingga stempel benar-benar tampil seperti **`Teguh Surya Romadon (Logistik)`**; bila tidak ada jabatan khusus, fallback ke label role (`Owner` / `Admin Cabang` / `Karyawan`).
3. **Pratinjau di Modal:**
   - Tetap nyaman dilihat di desktop & HP (dengan petunjuk geser horizontal di mobile + tab/toggle opsional untuk melihat pratinjau *Hal. 1 Nota* dan *Hal. 2 Notes* sebelum unduh PDF!).

---

## 5. Kriteria Selesai (Acceptance Criteria)
- [ ] Nama file unduhan mengikuti format `Kanal Tiga - Nota #KT-....pdf` / `.jpg`.
- [ ] Ukuran dokumen PDF & JPG presisi A4 (`210 × 297 mm`), layout rapi, dan menampilkan baris keterlambatan bila ada.
- [ ] PDF terdiri dari 2 halaman (Hal. 1 Nota, Hal. 2 Notes/Syarat & Ketentuan dengan link biru **bisa diklik**).
- [ ] JPG menghasilkan 1 halaman A4 tunggal yang rapi & utuh.
- [ ] Stempel `Diunduh oleh: [Nama] ([Jabatan/Role]) • [Waktu WIB]` tampil otomatis pada nota.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
