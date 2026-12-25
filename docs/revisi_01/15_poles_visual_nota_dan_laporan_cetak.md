# 15 - Poles Visual Nota Penyewaan & Laporan Cetak (Seragam DNA Kanal Tiga)

> **Tahap:** 15 dari 15 (Revisi 01 — Fase Redesign UI & Vibes)  
> **Migrasi SQL:** Tidak ada  
> **Prasyarat:** Tahap 12–14 sudah selesai.  
> **Aturan Mutlak:** Tidak mengubah data, rumus subtotal/diskon/double-diskon/total hemat, maupun fungsi ekspor PDF/JPG & cetak. Murni penyelarasan estetika dokumen & laporan.

---

## 1. Tujuan

Menyelaraskan tampilan **Nota Penyewaan** (`NotaModal` beserta hasil unduhan PDF/JPG-nya) dan halaman **Laporan** (`/laporan`, termasuk tampilan chart & mode cetak) agar membawa DNA visual yang sama dengan website Kanal Tiga — elegan, bersih, hangat dengan aksen `#F8981C` + `#1F2937`, dan tetap tajam saat dicetak atau dikirim ke pelanggan via WhatsApp.

---

## 2. Detail Perubahan

### A. Poles Visual `NotaModal` (`src/components/modals/nota-modal.tsx`)
1. **Header Dokumen Nota (Berkarakter Kanal Tiga):**
   - Tambahkan **strip aksen tipis di bagian paling atas dokumen** (kombinasi `#1F2937` & `#F8981C`) agar nota langsung punya ciri khas Kanal Tiga begitu dibuka pelanggan.
   - Perhalus garis pemisah header dari hitam kaku (`2px solid #0f172a`) menjadi aksen elegan (`2px solid #1f2937` dengan sentuhan aksen `#f8981c`).
   - Badge status (`LUNAS`, `DP / TERBAYAR SEBAGIAN`, `BELUM BAYAR`) memakai gaya pill pastel lembut yang rapi & mudah dibaca.
2. **Blok Informasi Acara & Periode:**
   - Dibungkus dalam 2 kartu lembut berlatar `#F8FAFC` (`border-radius: 10px`, border tipis `#E2E8F0`) sehingga informasi **Nama Acara (Utama)**, **PIC**, **Lokasi**, dan **Periode Sewa** terasa sangat tertata dan modern.
3. **Tabel Item & Tampilan Double Diskon:**
   - Header tabel item memakai sudut atas membulat lembut dengan latar `#F1F5F9` dan teks `#334155`.
   - Harga coret, badge promo `−XX%`, dan diskon tambahan tampil bersih tanpa terasa sempit.
4. **Blok Ringkasan Finansial & Total Hemat:**
   - Kartu ringkasan di kanan memakai `border-radius: 10px` dengan border halus dan highlight `Total Tagihan` yang tegas.
   - Kotak **"Total Hemat Anda"** memakai pastel mint lembut (`#ECFDF5` / `#065F46`) dengan border tipis `#A7F3D0`.
5. **Kompatibilitas Export PDF & JPG (`html-to-image` / `jspdf`):**
   - Seluruh styling di dalam area cetak `docRef` tetap menggunakan **warna HEX eksplisit** (bukan `oklch` CSS variable) agar `html-to-image` & `jspdf` merender warna 100% akurat tanpa gagal atau pudar di semua browser.
   - Lebar dokumen cetak tetap konsisten (`720px`) agar hasil PDF/JPG tidak berubah proporsi.

### B. Poles Visual & Chart di Halaman Laporan (`src/app/(dashboard)/laporan/page.tsx`)
1. **Penyelarasan DNA Pastel & Tipografi:**
   - Header halaman, filter periode, tombol Ekspor CSV & Cetak, serta kartu ringkasan di 5 tab laporan (*Pendapatan, Pengeluaran, Pembagian Hasil, Modal & Aset, DP & Pembatalan*) diselaraskan dengan DNA kartu pastel lembut.
2. **Penambahan Visualisasi Ringkas di Tab Laporan (Opsional/Terukur):**
   - Jika pada tab Pendapatan/Pengeluaran terdapat ringkasan per kategori, tampilkan mini bar/chart pastel yang bersih (menggunakan data yang sudah dihitung di `pendapatanStats` / `pengeluaranStats`) agar pemilik bisa langsung membaca komposisi laporan sebelum mencetak/ekspor CSV.
   - Pastikan kelas `no-print` tetap rapi sehingga hasil cetak (`window.print()`) bersih, hemat tinta, dan profesional.

---

## 3. Kriteria Selesai (Acceptance Criteria)
- [ ] Pratinjau Nota di `NotaModal` serta hasil unduhan **Download PDF** dan **Download JPG** tampil modern, bersih, berkarakter Kanal Tiga (`#1F2937` + `#F8981C`), dan warna ter-render akurat (HEX eksplisit).
- [ ] Seluruh data nota (Nama Acara utama, PIC, harga coret, double diskon, Total Hemat, riwayat pembayaran) tetap 100% utuh dan identik perhitungannya.
- [ ] Halaman `/laporan` (5 tab + mode cetak + tampilan HP) seragam DNA visualnya dengan seluruh aplikasi.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
