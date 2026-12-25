# 06 — Poles UX Harian & Integrasi Audit Log Menyeluruh

**Urutan Eksekusi:** Tahap 6 dari 11 (Prasyarat: `01`–`05` sudah selesai).  
**Sifat Perubahan:** Peningkatan kenyamanan kerja harian (UX micro-improvements) + melengkapi pencatatan `activity_logs` pada seluruh aksi penting eksisting agar 100% aktivitas penting di website dapat diaudit.

---

## 1. Poles UX Harian (4 Peningkatan)

### A. Tab Terpisah di `/pembagian-hasil` (`Daftar Transaksi` vs `Rekap Pembayaran`)
**Masalah saat ini:** Halaman `/pembagian-hasil` menumpuk 4 KPI cards + 3 tabel rekap besar (Rekap Gaji, Rekap Bensin, Rekap Dividen) di atas Daftar Transaksi, sehingga user harus scroll sangat jauh setiap kali ingin membuka detail pembagian hasil sebuah transaksi.

**Solusi:**
- Pertahankan **4 kartu KPI utama** di bagian paling atas.
- Di bawah KPI cards, buat **2 tab bersih**:
  1. **`Daftar Transaksi` (Default aktif)** — langsung menampilkan tabel daftar transaksi bagi hasil (lengkap dengan toolbar search/filter/pagination dari Tahap 5).
  2. **`Rekap Pembayaran`** — berisi tabel Rekap Gaji Karyawan, Rekap Reimburse Bensin, dan Rekap Dividen Pemilik Modal.
- Untuk akun `karyawan`, pastikan tetap menghormati batasan visibilitas dari `docs/09` (hanya melihat hak/rekap miliknya sendiri).

### B. Tombol `Lihat Bagi Hasil` Langsung ke Detail Transaksi di `/transaksi`
**Masalah saat ini:** Tombol `Lihat Bagi Hasil` pada transaksi berstatus `selesai` di `/transaksi` mengarah ke daftar `/pembagian-hasil` secara umum, bukan langsung ke halaman detail transaksi tersebut.

**Solusi:**
- Pada query `pemesanan` di `src/app/(dashboard)/transaksi/page.tsx`, sertakan relasi `pembagian_hasil(id)`.
- Jika `pembagian_hasil?.[0]?.id` tersedia, arahkan link/tombol langsung ke `/pembagian-hasil/${pembagianHasilId}`.
- Jika karena suatu hal tidak ditemukan, fallback aman ke `/pembagian-hasil`.

### C. Tombol 1-Klik **Salin Kode Nota** (Copy to Clipboard)
**Manfaat:** Memudahkan admin saat mengirim kode nota ke customer (termasuk untuk website `cek-nota-kt` nantinya) atau mencari transaksi di chat WhatsApp.

**Solusi:**
- Buat komponen kecil reusable: `src/components/ui/copy-code-button.tsx`:
  - Menerima `code: string` dan `className?: string`.
  - Klik menyalin teks menggunakan `navigator.clipboard.writeText(code)`.
  - Menampilkan ikon centang hijau (`Check`) selama 1,5 detik sebagai feedback visual tanpa toast yang mengganggu.
- Pasang komponen ini di sebelah Kode Nota pada:
  1. `/pemesanan` (kolom Kode)
  2. `/pembayaran` (tabel atas & riwayat pembayaran)
  3. `/transaksi` (kolom Kode)
  4. `/pembagian-hasil/[id]` (header detail transaksi)
  5. `src/components/nota/nota-modal.tsx` (di sebelah kode nota pada header modal)

### D. Tombol 1-Klik **Chat WhatsApp** (`wa.me/62...`)
**Manfaat:** Admin tidak perlu copy-paste nomor HP manual ke WhatsApp setiap kali konfirmasi jadwal antar/ambil atau follow-up prospek.

**Solusi:**
- Tambahkan helper `formatWhatsAppUrl(phone: string | null | undefined, defaultText?: string): string | null` di `src/lib/utils.ts`:
  - Hapus semua karakter non-digit (`-`, spasi, `+`, tanda kurung).
  - Normalisasi awalan: `08...` → `628...`, `8...` → `628...`, `62...` tetap `62...`.
  - Jika panjang digit tidak valid (< 9 digit), kembalikan `null`.
  - Kembalikan `https://wa.me/${normalized}` (+ `?text=...` jika `defaultText` diberikan).
- Pasang ikon/link kecil `WA` (membuka tab baru `target="_blank" rel="noopener noreferrer"`) di sebelah nomor telepon pada:
  1. `/prospek`
  2. `/pemesanan`
  3. `/kalender` (modal/detail jadwal agar karyawan & owner bisa langsung hubungi penyewa saat antar/ambil).

*(Catatan: Proteksi global mouse wheel pada `Input type="number"` sudah dipasang sejak Tahap 01.)*

---

## 2. Integrasi Audit Log Menyeluruh (Cakupan 100% Aksi Penting)

Tahap 2, 3, dan 4 sudah mencatat aksi-aksi baru (Undo, Batal Selesai, Edit/Hapus Pemesanan, Pembayaran, Pengeluaran, Kas). Pada Tahap 6 ini, kita lengkapi `logActivity(...)` pada **aksi-aksi eksisting** yang belum tercatat dengan tetap memakai tipe seragam `AuditModule` & `AuditAction` dari Tahap 01 agar filter `/riwayat` bekerja 100%:

| Halaman / File | Aksi Eksisting yang Ditambahkan `logActivity` | `module` | `action` |
|---|---|---|---|
| `/pembagian-hasil/[id]` | Tandai Dibayar (Gaji / Bensin / Dividen) | `"pembagian_hasil"` | `"status_change"` |
| `/pembagian-hasil/[id]` | Ubah Komposisi Gaji | `"pembagian_hasil"` | `"composition_change"` |
| `/pembagian-hasil/[id]` | Ubah Komposisi Dividen | `"pembagian_hasil"` | `"composition_change"` |
| `/pembagian-hasil/[id]` | Ubah Skema Pool (Gaji / Dividen / Kas) | `"pembagian_hasil"` | `"composition_change"` |
| `/pembayaran` | Input Pembayaran Baru (DP / Cicilan / Pelunasan) | `"pembayaran"` | `"create"` |
| `/pembayaran` | Kunci Stok Sponsor (Rp 0) | `"pemesanan"` | `"status_change"` |
| `/pembayaran` | Pembatalan Customer (DP Hangus) | `"pemesanan"` | `"status_change"` |
| `/pemesanan` | Buat Pemesanan Baru | `"pemesanan"` | `"create"` |
| `/pemesanan` | Tandai Gagal (sebelum DP) | `"pemesanan"` | `"status_change"` |
| `/transaksi` | Mulai Sewa (`sudah_dp` → `berlangsung`) | `"transaksi"` | `"status_change"` |
| `/transaksi` | Selesaikan Transaksi (`berlangsung` → `selesai`) | `"transaksi"` | `"status_change"` |
| `/produk` | Tambah / Edit Harga & Detail Produk | `"master"` | `"create"` / `"edit"` |
| `/cabang` | Edit Skema Bagi Hasil Default Cabang | `"master"` | `"composition_change"` |

**Aturan Pencatatan:**
- Selalu gunakan `logActivity(...)` secara *non-blocking* terhadap crash UI (helper `logActivity` sudah menangkap error secara aman agar tidak menghentikan alur utama jika koneksi tersendat, sambil tetap mencetak `console.error` untuk debugging).
- Untuk setiap perubahan nilai (misal Edit Harga Produk, Ubah Komposisi, Ubah Skema Pool/Cabang), selalu isi `before_data` dan `after_data` agar tampilan perbandingan *Sebelum vs Sesudah* di `/riwayat` langsung informatif.

---

## 3. Rencana Perubahan File Kode

1. **`src/components/ui/copy-code-button.tsx`** (Baru — tombol salin kode nota 1-klik).
2. **`src/lib/utils.ts`** (Edit — tambah `formatWhatsAppUrl`).
3. **`src/components/nota/nota-modal.tsx`** (Edit — pasang `CopyCodeButton`).
4. **`src/app/(dashboard)/pembagian-hasil/page.tsx`** (Edit — pisahkan 2 tab `Daftar Transaksi` & `Rekap Pembayaran`).
5. **`src/app/(dashboard)/pembagian-hasil/[id]/page.tsx`** (Edit — pasang `CopyCodeButton` + lengkapi `logActivity` dengan `module: "pembagian_hasil"`).
6. **`src/app/(dashboard)/transaksi/page.tsx`** (Edit — direct link `Lihat Bagi Hasil` ke `/pembagian-hasil/[id]`, pasang `CopyCodeButton`, lengkapi `logActivity` dengan `module: "transaksi"`).
7. **`src/app/(dashboard)/pemesanan/page.tsx`** (Edit — pasang `CopyCodeButton`, tombol WA, lengkapi `logActivity` dengan `module: "pemesanan"`).
8. **`src/app/(dashboard)/pembayaran/page.tsx`** (Edit — pasang `CopyCodeButton`, lengkapi `logActivity` dengan `module: "pembayaran"` / `"pemesanan"`).
9. **`src/app/(dashboard)/prospek/page.tsx`** (Edit — pasang tombol WA).
10. **`src/app/(dashboard)/kalender/page.tsx`** (Edit — pasang tombol WA pada detail acara).
11. **`src/app/(dashboard)/produk/page.tsx`** (Edit — lengkapi `logActivity` dengan `module: "master"`).
12. **`src/app/(dashboard)/cabang/page.tsx`** (Edit — lengkapi `logActivity` dengan `module: "master"`).

---

## 4. Checklist Verifikasi Akhir Revisi 01

- [ ] `/pembagian-hasil` langsung menampilkan tab `Daftar Transaksi` di atas tanpa harus scroll melewati 3 tabel rekap; klik tab `Rekap Pembayaran` menampilkan seluruh rekap dengan utuh.
- [ ] Klik `Lihat Bagi Hasil` dari transaksi `selesai` di `/transaksi` langsung membuka `/pembagian-hasil/[id]` yang tepat.
- [ ] Klik tombol salin kode nota di `/pemesanan`, `/pembayaran`, `/transaksi`, `/pembagian-hasil/[id]`, dan `NotaModal` menyalin kode nota dengan benar dan menampilkan ikon centang.
- [ ] Klik tombol WA di `/prospek`, `/pemesanan`, dan `/kalender` membuka `https://wa.me/62...` dengan format nomor yang benar.
- [ ] Scroll mouse wheel di atas input `type="number"` mana pun tidak lagi mengubah angka secara tidak sengaja.
- [ ] Seluruh aksi penting (pemesanan, pembayaran, sponsor, batal, mulai/selesai sewa, bagi hasil, ubah komposisi/skema, pengeluaran, kas, edit harga produk, edit skema cabang) tercatat rapi di `/riwayat` lengkap dengan detail *Sebelum vs Sesudah*.
- [ ] Cek keamanan peran (`karyawan`): menu `Riwayat Aktivitas` tidak muncul, `/riwayat` terblokir, dan seluruh tombol destruktif/edit khusus `owner` tidak terlihat oleh `karyawan`.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus 100% tanpa error TypeScript/ESLint, lalu hapus `.next-verify` dan bersihkan `tsconfig.json`.
