# 07 — Nama Acara sebagai Identitas Utama & Harga Asli (Diskon Default Produk)

**Urutan Eksekusi:** Tahap 7 dari 11 (Prasyarat: `01`–`06` sudah selesai).  
**Sifat Perubahan:** Migrasi database baru (`013_harga_asli_produk_dan_snapshot_item.sql`), validasi wajib `nama_event` di Prospek & Pemesanan, penyeragaman tampilan Nama Acara di semua tabel operasional + Nota, serta penambahan fitur `Harga Asli` (harga coret / double diskon) pada master Produk dan Nota.

---

## 1. Fitur A — Nama Acara Wajib & Jadi Identitas Utama

### A. Validasi Form (Prospek & Pemesanan)
1. **`/prospek` (`src/app/(dashboard)/prospek/page.tsx`):**
   - Ubah validasi Zod `nama_event` menjadi wajib (`z.string().trim().min(1, "Nama acara wajib diisi")`).
   - Tambahkan tanda `*` pada label `Nama Acara *` dengan placeholder informatif (contoh: *"Contoh: Dies Natalis FEB / isi '-' jika belum ada"*).
2. **`/pemesanan` (`src/app/(dashboard)/pemesanan/page.tsx`):**
   - Ubah validasi Zod `nama_event` menjadi wajib (`z.string().trim().min(1, "Nama acara wajib diisi")`) baik pada form **Buat Pemesanan Baru** maupun **Edit Pemesanan** (dari Tahap 3).
   - Tambahkan tanda `*` pada label `Nama Acara *`.
   - Data lama di database yang kebetulan memiliki `nama_event = NULL` tetap aman ditampilkan dengan fallback `nama_event || customer.nama || "-"`, namun saat diedit diwajibkan mengisi `nama_event`.

### B. Penyeragaman Tampilan di Seluruh Tabel Operasional
Ubah urutan hierarki visual pada kolom identitas pemesanan/acara agar **Nama Acara** tampil paling menonjol (bold, baris utama), dan **Nama PIC / Customer** (+ instansi / no WA) tampil sebagai teks sekunder lebih kecil di bawahnya:

1. **`/prospek`** — Baris utama: **Nama Acara**; baris bawah: `PIC: <nama>` • `<kontak>` (dengan tombol WA).
2. **`/pemesanan`** — Kolom `Acara & Penyewa`: baris utama **Nama Acara**; baris bawah: `PIC: <customer.nama>` • `<kontak>`.
3. **`/pembayaran`** — Tabel atas (*Pemesanan Menunggu Pembayaran / Pelunasan*) & Tabel Riwayat Pembayaran: tampilkan **Nama Acara** sebagai judul utama, dengan `PIC: <customer.nama>` di bawahnya.
4. **`/transaksi`** — Kolom utama: **Nama Acara** (bold) + lokasi singkat; baris bawah: `PIC: <customer.nama>`.
5. **`/pembagian-hasil`** & **`/pembagian-hasil/[id]`** — Pada daftar transaksi dan header detail bagi hasil, tampilkan **Nama Acara** sebagai judul utama dan `PIC: <customer.nama>` di bawahnya.
6. **`/kalender`** — Pastikan label event di kalender dan detail modal juga memprioritaskan **Nama Acara** dengan `PIC: <customer.nama>` di bawahnya.

### C. Hierarki Baru pada Tampilan Nota (`src/components/nota/nota-modal.tsx`)
- Bagian kiri atas detail nota (*IDENTITAS ACARA & PENYEWA*):
  - **Judul Utama (besar, bold):** Nama Acara (`pemesanan.nama_event || "-"`)
  - **Baris di bawahnya:** `PIC: <customer.nama>`
  - **Baris berikutnya:** `Telp/WA: <customer.kontak>` (dan instansi jika ada).
- Bagian kanan atas (*DETAIL PERIODE & LOKASI*):
  - Lokasi Acara, Tanggal & Jam Mulai, Tanggal & Jam Selesai, Jaminan.
- Pastikan tampilan tetap rapi untuk **Preview Modal**, **Download PDF**, dan **Download JPG** (tidak terpotong atau meluber jika nama acara panjang).

---

## 2. Fitur B — Harga Asli Produk & Diskon Default (Harga Coret / Double Diskon)

### A. Konsep & Rumus Matematika (100% Akurat & Aman untuk Akuntansi)
Setiap produk di `inner-kt` menyimpan tarif sewa **per unit per hari**:
- `harga_normal_per_hari` (Umum 1 Hari)
- `harga_khusus_per_hari` (Umum ≥ 2 Hari)
- `harga_unsoed_normal_per_hari` (Unsoed 1 Hari)
- `harga_unsoed_khusus_per_hari` (Unsoed ≥ 2 Hari)

Kita tambahkan **1 field opsional** pada tabel `produk`:
- **`harga_asli_per_hari`** (Integer, nullable / `0` = tidak memakai harga coret).

**Cara kerja otomatisnya:**
Misal `harga_asli_per_hari = Rp 10.000`:
- Jika `harga_unsoed_normal_per_hari = Rp 8.000` (1 hari):
  - Diskon default otomatis = `(10.000 - 8.000) / 10.000 × 100%` = **`20%`** (hemat Rp 2.000/unit/hari).
- Jika `harga_unsoed_khusus_per_hari = Rp 7.000` (tarif per hari untuk ≥ 2 hari, misal 2 hari = Rp 14.000 dibanding harga asli 2 hari = Rp 20.000):
  - Diskon default otomatis = `(10.000 - 7.000) / 10.000 × 100%` = **`30%`** (hemat Rp 3.000/unit/hari, total hemat Rp 6.000 untuk 2 hari).
- Jika `harga_asli_per_hari` kosong, `0`, atau `<= harga_satuan_dipakai`:
  - **Tidak ada harga coret / diskon default** (tampil normal seperti biasa).

**Cara kerja Double Diskon (Berjenjang / Compounding):**
1. **Lapis 1 — Diskon Promo Produk (Default):**
   - `subtotal_harga_asli = harga_asli_per_hari × jumlah_unit × durasi_hari` (jika `harga_asli_per_hari > harga_satuan_dipakai`, selain itu sama dengan `harga_satuan_dipakai × jumlah_unit × durasi_hari`).
   - `subtotal_setelah_promo = harga_satuan_dipakai × jumlah_unit × durasi_hari`.
   - `diskon_promo_produk = subtotal_harga_asli - subtotal_setelah_promo`.
2. **Lapis 2 — Diskon Transaksi (Per Item / Global / Sponsor):**
   - Dihitung dari **`subtotal_setelah_promo`** (harga yang sudah didiskon promo produk, misal Rp 8.000).
   - Contoh: Harga asli Rp 10.000 → harga promo Rp 8.000 (diskon 20%) → ditambah diskon transaksi 10% dari Rp 8.000 (= Rp 800) → harga bayar akhir **Rp 7.200**.
   - Jika diskon transaksi = 100% (Sponsor), maka potongan = Rp 8.000 → harga bayar akhir tepat **Rp 0**.
3. **Total Hemat Pelanggan (untuk ditampilkan di Nota):**
   - `total_hemat = total_diskon_promo_produk + total_diskon_transaksi`.
4. **Dampak ke Akuntansi:**
   - `pemesanan.total_biaya`, `pembayaran`, `pembagian_hasil`, `mutasi_kas`, dan `laporan` **tetap menghitung dari nominal bersih yang dibayar** (`subtotal_setelah_promo - diskon_transaksi`). Tidak ada perubahan rumus bagi hasil atau laporan keuangan!

### B. Snapshot Data agar Transaksi Lama Tidak Pernah Berubah
- Tambahkan kolom `harga_asli_per_hari` juga pada tabel `pemesanan_item`.
- Saat membuat pemesanan baru (atau mengedit item pada status `menunggu_dp`), sistem menyalin nilai `produk.harga_asli_per_hari` saat itu ke `pemesanan_item.harga_asli_per_hari`.
- Jika suatu hari pemilik mengubah `harga_asli_per_hari` di master `/produk`, **nota dan transaksi lama tidak ikut berubah**.
- Transaksi lama sebelum migrasi ini akan memiliki `harga_asli_per_hari = NULL`, sehingga nota lama tetap tampil bersih tanpa harga coret.

---

## 3. Perubahan Database — Migrasi `013_harga_asli_produk_dan_snapshot_item.sql`

Buat file baru: `supabase/migrations/013_harga_asli_produk_dan_snapshot_item.sql`

```sql
-- ============================================================================
-- Migrasi 013: Harga Asli Produk (Harga Coret / Diskon Default) & Snapshot Item
-- ============================================================================

ALTER TABLE public.produk
ADD COLUMN IF NOT EXISTS harga_asli_per_hari INTEGER DEFAULT NULL
  CHECK (harga_asli_per_hari IS NULL OR harga_asli_per_hari >= 0);

ALTER TABLE public.pemesanan_item
ADD COLUMN IF NOT EXISTS harga_asli_per_hari INTEGER DEFAULT NULL
  CHECK (harga_asli_per_hari IS NULL OR harga_asli_per_hari >= 0);

COMMENT ON COLUMN public.produk.harga_asli_per_hari IS
'Harga asli/pasaran per unit per hari (opsional) untuk menghitung diskon promo default (harga coret) secara otomatis terhadap tarif berlaku.';

COMMENT ON COLUMN public.pemesanan_item.harga_asli_per_hari IS
'Snapshot harga_asli_per_hari saat pemesanan dibuat agar perubahan master produk tidak mengubah nota/transaksi historis.';
```

> [!IMPORTANT]
> **Panduan Manual User saat Eksekusi:**  
> Setelah file `013_harga_asli_produk_dan_snapshot_item.sql` dibuat, jalankan SQL tersebut di **Supabase SQL Editor** sebelum mengetes fitur Harga Asli di `/produk` dan Nota.

---

## 4. Rencana Perubahan UI & Kode

### A. Master Produk (`src/app/(dashboard)/produk/page.tsx`)
- Di Modal Tambah / Edit Produk, tambahkan box/input **`Harga Asli / Normal Pasaran per Hari (Opsional)`** di atas blok *Tarif Umum* & *Tarif Unsoed*:
  - Keterangan singkat: *"Isi jika ingin menampilkan harga coret & diskon promo otomatis di Nota. Kosongkan atau isi 0 jika tidak memakai harga coret."*
  - **Live Preview Diskon Otomatis:** Di samping masing-masing input tarif (Umum 1 Hari, Umum ≥ 2 Hari, Unsoed 1 Hari, Unsoed ≥ 2 Hari), jika `harga_asli_per_hari > tarif`, tampilkan badge hijau otomatis secara real-time, misal:
    - `Diskon 20% (Hemat Rp 2.000/hr)`
    - `Diskon 30% (Hemat Rp 3.000/hr)`
  - Jika `harga_asli_per_hari > 0` tetapi lebih kecil dari tarif yang diisi, tampilkan info halus bahwa harga coret tidak akan aktif untuk tarif tersebut.
- Di tabel daftar produk (`/produk`), tampilkan harga asli (coret kecil) + persentase diskon jika aktif.
- Pastikan perubahan `harga_asli_per_hari` juga ikut tercatat pada `activity_logs` (`before_data` → `after_data`).

### B. Form Pemesanan (`src/app/(dashboard)/pemesanan/page.tsx`)
- Saat menyusun item pesanan — baik pada form **Buat Pemesanan Baru** maupun modal **Edit Pemesanan (`menunggu_dp`)** dari Tahap 03 — simpan snapshot `harga_asli_per_hari: produk.harga_asli_per_hari ?? null` ke `pemesanan_item`.
- Pada preview ringkasan harga di form pemesanan, tampilkan harga coret kecil jika produk memiliki `harga_asli_per_hari > harga_satuan_dipakai` agar admin langsung melihat total hemat yang akan muncul di Nota.

### C. Tampilan Nota (`src/components/nota/nota-modal.tsx`)
Desain elegan, bersih, dan tidak norak (tanpa visual *slop*):
1. **Header Identitas:** Nama Acara besar & bold di atas, `PIC: <nama>` dan `Telp/WA` di bawahnya.
2. **Tabel Item:**
   - Pada kolom `Harga / Hari`: jika `item.harga_asli_per_hari > item.harga_satuan_dipakai`, tampilkan harga asli dicoret kecil abu-abu (`Rp 10.000`) di atas/sebelah harga berlaku (`Rp 8.000`) + tag kecil rapi `(-20%)`.
   - Jika item juga mendapat diskon transaksi per item, tampilkan keterangan potongan item di bawah nama produk secara rapi.
3. **Box Ringkasan Total (Kanan Bawah):**
   - Jika ada minimal 1 item dengan harga coret (`totalDiskonPromo > 0`):
     - `Harga Normal (Asli)` : `Rp ...`
     - `Diskon Promo` : `- Rp ...` (warna hijau lembut)
   - Jika ada diskon tambahan transaksi (`totalDiskonTransaksi > 0`):
     - `Diskon Tambahan / Sponsor` (sesuai jenis diskon) : `- Rp ...`
   - Garis pemisah tipis
   - **`Total Tagihan`** : `Rp ...` (bold)
   - `Total Terbayar` & `Sisa Tagihan` (seperti sekarang)
   - Jika `totalHemat > 0` (dari promo produk dan/atau diskon transaksi): tampilkan strip ringkas & bersih di bagian bawah box total: **`Total Hemat: Rp ...`** (termasuk persentase total hemat dari harga asli jika relevan).
4. **Kompatibilitas PDF & JPG (`html-to-image` / `jsPDF`):**
   - Pastikan seluruh teks coret (`line-through`), badge diskon, dan layout tetap tajam dan tidak bergeser saat diunduh sebagai **PDF** maupun **JPG**.

### D. File yang Akan Dibuat / Diubah
1. **`supabase/migrations/013_harga_asli_produk_dan_snapshot_item.sql`** (Baru)
2. **`src/types/database.ts`** (Edit — tambah `harga_asli_per_hari?: number | null` di `Produk` dan `PemesananItem`)
3. **`src/lib/pricing.ts`** (atau helper baru jika belum ada — fungsi murni `calcDefaultDiscountPercent(hargaAsli, hargaJual)` & `calcItemSavings(...)`)
4. **`src/app/(dashboard)/produk/page.tsx`** (Edit — input Harga Asli + live preview diskon % + tampilan tabel)
5. **`src/app/(dashboard)/prospek/page.tsx`** (Edit — wajib `nama_event` + tampilan Nama Acara utama)
6. **`src/app/(dashboard)/pemesanan/page.tsx`** (Edit — wajib `nama_event` + snapshot `harga_asli_per_hari` + tampilan Nama Acara utama)
7. **`src/app/(dashboard)/pembayaran/page.tsx`** (Edit — tampilan Nama Acara utama)
8. **`src/app/(dashboard)/transaksi/page.tsx`** (Edit — tampilan Nama Acara utama)
9. **`src/app/(dashboard)/pembagian-hasil/page.tsx`** & **`[id]/page.tsx`** (Edit — tampilan Nama Acara utama)
10. **`src/app/(dashboard)/kalender/page.tsx`** (Edit — pastikan Nama Acara tampil utama + PIC di bawah)
11. **`src/components/nota/nota-modal.tsx`** (Edit — Nama Acara utama + tampilan harga coret, double diskon, dan Total Hemat yang rapi untuk preview, PDF, dan JPG)

---

## 5. Checklist Verifikasi

- [ ] Migrasi `013_harga_asli_produk_dan_snapshot_item.sql` berhasil dijalankan di Supabase.
- [ ] Form `/prospek` dan `/pemesanan` menolak submit jika `Nama Acara` kosong, dan menerima input valid (termasuk `"-"`).
- [ ] Seluruh tabel operasional (`/prospek`, `/pemesanan`, `/pembayaran`, `/transaksi`, `/pembagian-hasil`, `/kalender`) menampilkan **Nama Acara** sebagai judul utama dan **PIC** di bawahnya secara seragam.
- [ ] Di `/produk`, mengisi `Harga Asli = 10.000` dengan tarif `8.000` otomatis menampilkan `Diskon 20%`, dan tarif ≥ 2 hari `7.000/hr` otomatis menampilkan `Diskon 30%`.
- [ ] Saat membuat pemesanan dengan produk ber-harga asli + diskon transaksi tambahan (misal 10%), diskon kedua dihitung dari harga setelah diskon promo produk (`8.000 → 7.200`), dan jika diskon transaksi 100% (sponsor) total akhir tepat `Rp 0`.
- [ ] Mengubah `harga_asli_per_hari` di `/produk` tidak mengubah Nota dari transaksi yang sudah dibuat sebelumnya.
- [ ] Nota menampilkan Nama Acara di posisi utama, harga coret di baris item, rincian Diskon Promo + Diskon Tambahan, dan Total Hemat secara rapi pada Preview, **Download PDF**, dan **Download JPG**.
- [ ] Pembagian hasil, saldo kas, dan laporan keuangan tetap menghitung dari nominal bersih yang dibayar (tidak terpengaruh harga coret).
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus tanpa error, lalu bersihkan `.next-verify` dan `tsconfig.json`.

> [!NOTE]
> **Catatan untuk proyek terpisah `cek-nota-kt`:**  
> Sesuai arahan pengguna, proyek `cek-nota-kt` belum diubah sekarang dan akan disinkronkan nanti setelah tahap ini selesai (cukup membaca kolom `pemesanan_item.harga_asli_per_hari` dan memprioritaskan `nama_event` di komponen nota `cek-nota-kt`).
