# 11 - Pengaturan Harga Produk Fleksibel & Standarisasi Tambah Item Pemesanan (Inner KT)

> **Status:** Perencanaan Matang (Siap dieksekusi saat diminta)  
> **Ketergantungan:** Migrasi SQL ringan `011_diskon_per_item.sql` (1 kolom `diskon_item` pada `pemesanan_item`, 0% destruktif).  
> **Lingkup:**
> 1. Pengaturan harga produk yang fleksibel di `/produk` (toggle tarif ≥ 2 hari & toggle tarif Mahasiswa Unsoed).
> 2. Standarisasi logika `+ Tambah Item` di `/pemesanan` (otomatis pilih produk berbeda & cegah produk duplikat).
> 3. Diskon fleksibel: mode **Total Pesanan (Global)** atau **Per Item**, dengan input 2-arah (`% ↔ Rp`) yang adil terhadap dividen per produk.

---

## 1. Pengaturan Harga Produk Fleksibel (`/produk` & `rental-utils.ts`)

### Tujuan
- Tidak memaksa semua produk memiliki 4 harga (`Umum 1 Hari`, `Umum ≥ 2 Hari`, `Unsoed 1 Hari`, `Unsoed ≥ 2 Hari`).
- Admin/Owner dapat memilih:
  - Hanya memakai **Harga Tetap** (berlaku sama untuk 1 hari maupun ≥ 2 hari).
  - Menonaktifkan **Tarif Khusus Mahasiswa Unsoed** (otomatis mengikuti Tarif Umum).
  - Mengubah kembali pengaturan ini kapan pun di masa depan (dari harga tetap → ada tarif ≥ 2 hari, atau dari hanya umum → tambah tarif Unsoed) **tanpa memengaruhi transaksi yang sudah terjadi** (karena `pemesanan_item` menyimpan snapshot `harga_satuan_dipakai`).

### Desain UI di Form Tambah / Edit Produk (`src/app/(dashboard)/produk/page.tsx`)
1. **Toggle 1 — `Aktifkan Tarif Khusus (≥ 2 Hari)`:**
   - **OFF (Harga Tetap):** Hanya tampil 1 input `Harga Sewa / Hari (Rp)`. Saat disimpan, `harga_khusus_per_hari` diisi sama dengan `harga_normal_per_hari`.
   - **ON:** Tampil 2 input: `Harga Normal (1 Hari)` dan `Harga Khusus (≥ 2 Hari)`.
2. **Toggle 2 — `Aktifkan Tarif Khusus Mahasiswa Unsoed`:**
   - **OFF:** Bagian input Unsoed disembunyikan. Saat disimpan, `harga_unsoed_normal_per_hari = 0` dan `harga_unsoed_khusus_per_hari = 0`.
   - **ON:** Bagian input Unsoed tampil:
     - Jika Toggle ≥ 2 Hari **OFF** → tampil 1 input `Harga Unsoed / Hari (Rp)` (disimpan ke `normal` & `khusus`).
     - Jika Toggle ≥ 2 Hari **ON** → tampil 2 input `Unsoed (1 Hari)` dan `Unsoed (≥ 2 Hari)`.
3. **Deteksi Otomatis Saat Edit Produk Lama:**
   - Toggle ≥ 2 Hari otomatis **ON** bila `harga_khusus_per_hari !== harga_normal_per_hari` (atau `unsoed_khusus !== unsoed_normal` ketika Unsoed aktif).
   - Toggle Unsoed otomatis **ON** bila `harga_unsoed_normal_per_hari > 0 || harga_unsoed_khusus_per_hari > 0`.
4. **Perbaikan Tampilan Modal & Tabel `/produk`:**
   - Tambahkan `max-h-[90vh] overflow-y-auto` pada `DialogContent` agar tombol **Batal / Simpan** tidak terpotong di layar pendek.
   - Tabel daftar produk menampilkan format ringkas:
     - Jika harga tetap: `Rp 3.000 / hari (Tetap)`
     - Jika Unsoed nonaktif: `Ikut Tarif Umum`

### Penyempurnaan `getUnitPriceForDuration` (`src/lib/rental-utils.ts`)
- Jika `harga_khusus_per_hari <= 0`, otomatis fallback ke `harga_normal_per_hari`.
- `isHargaKhusus` bernilai `true` hanya apabila durasi ≥ 2 hari **dan** harga yang dipakai berbeda (lebih khusus) dari tarif 1 harinya.

---

## 2. Standarisasi Logika `+ Tambah Item` di Pemesanan (`src/app/(dashboard)/pemesanan/page.tsx`)

### Masalah Saat Ini
- Klik **+ Tambah Item** selalu menambahkan produk pertama (`produkList[0]`) meski produk tersebut sudah ada di baris sebelumnya.
- User masih bisa memilih produk yang sama pada 2 baris berbeda, sehingga validasi stok per baris berisiko terlewati (misal 40 + 30 > 50) dan berpotensi menimbulkan baris item/dividen ganda.

### Perbaikan Standar
1. **Auto-Pick Produk Belum Dipilih:** Saat klik **+ Tambah Item**, sistem otomatis memilih produk pertama dari `produkList` yang `id`-nya belum ada di `draftItems`.
2. **Disable Produk Duplikat di Dropdown:** Pada setiap baris item, produk yang sudah dipilih di baris lain tidak dapat dipilih ulang (dinonaktifkan di dropdown).
3. **Disable Tombol `+ Tambah Item` Bila Semua Produk Sudah Masuk:** Jika `draftItems.length >= produkList.length`, tombol `+ Tambah Item` otomatis `disabled` agar tidak membuat baris duplikat.
4. **Validasi Submit:** Tambah pengecekan pengaman anti-duplikat `produk_id` sebelum insert `pemesanan_item`.

---

## 3. Diskon Fleksibel: Mode Global atau Per Item + Input 2-Arah (`% ↔ Rp`)

### Perubahan Database (`supabase/migrations/011_diskon_per_item.sql`)
```sql
BEGIN;

ALTER TABLE public.pemesanan_item
  ADD COLUMN IF NOT EXISTS diskon_item NUMERIC(14, 2) NOT NULL DEFAULT 0;

COMMIT;
```

### Aturan Bisnis & UI (di `/pemesanan` & `DiskonModal`)
1. **Pilihan Cakupan Diskon (2 Mode):**
   - **Total Pesanan (Global):** 1 potongan untuk seluruh pesanan (membagi potongan proporsional ke semua item, seperti perilaku lama).
   - **Per Item:** Daftar setiap produk yang disewa tampil dengan input diskon masing-masing (boleh `0` untuk item yang tidak didiskon). Total `nominal_diskon` pesanan otomatis = jumlah semua `diskon_item`.
2. **Input 2-Arah (`% ↔ Rp`) di Kedua Mode:**
   - Ubah `%` otomatis menghitung `Rp`; ubah `Rp` otomatis menghitung `%`.
   - Tombol pintas `Gratis (Rp 0)` tetap tersedia.
3. **Dampak Adil ke Dividen Pemilik & Nota:**
   - Saat mode **Per Item**, `pemesanan_item.subtotal` menyimpan subtotal bersih setelah `diskon_item` (`harga * qty * durasi - diskon_item`), sehingga `generatePembagianHasil` otomatis memotong dividen **hanya pada produk yang didiskon** (produk lain tetap utuh 100%).
   - Transaksi lama (`diskon_item = 0`) tetap dihitung secara proporsional global tanpa perubahan apa pun.
   - Di **Nota PDF/JPG** (`nota-modal.tsx`), item yang memiliki `diskon_item > 0` menampilkan keterangan potongan itemnya secara jelas.
   - Aturan *Sponsor* (wajib Link MoU + Catatan) dan *Lainnya* (wajib Catatan) tetap berlaku.

---

## 4. Checklist Verifikasi (Saat Eksekusi Nanti)
- Produk baru dengan Harga Tetap (Umum saja) bisa dibuat dengan 1 input harga; saat dipesan 1 hari maupun 3 hari (oleh Umum maupun Unsoed), harga tetap konsisten.
- Edit produk tersebut di kemudian hari untuk menyalakan tarif ≥ 2 hari dan/atau tarif Unsoed berjalan mulus tanpa mengubah nominal transaksi lama.
- Di modal Buat Pemesanan, klik **+ Tambah Item** langsung memilih produk berikutnya yang belum dipilih dan mencegah produk ganda.
- Diskon Per Item (misal Earphone 100% gratis, HT 0% diskon) menghasilkan dividen penuh untuk pemilik HT dan Rp 0 untuk pemilik Earphone, serta tampil rapi di Nota PDF/JPG.
- `npm run lint`, `npx tsc --noEmit`, dan isolated `next build` lolos tanpa error.
