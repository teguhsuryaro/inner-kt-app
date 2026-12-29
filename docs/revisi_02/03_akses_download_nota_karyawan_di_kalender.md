# 03 - Akses Download Nota Real-Time untuk Karyawan di Kalender

> **Tahap:** 03 dari 04 (Revisi 02)  
> **Migrasi SQL:** Tidak ada *(verifikasi RLS policy `SELECT` yang sudah ada; jika perlu penambahan policy aman akan dicatat jelas)*  
> **Prasyarat:** Tahap 02 sudah selesai (`NotaModal` A4 + stempel pengunduh otomatis sudah siap).

---

## 1. Tujuan

Memudahkan tim logistik (`karyawan`) saat berada di lapangan ketika pelanggan meminta nota secara langsung, **tanpa membuka akses ke menu Keuangan/Transaksi/Pembayaran**:
- Cukup buka menu **Jadwal & Kalender** (`/kalender`), pilih acara pada tanggal terkait, lalu klik tombol **Nota** untuk melihat dan mengunduh Nota real-time (otomatis mengikuti status Lunas / DP / Belum Bayar + denda keterlambatan terbaru, serta tercetak stempel nama & jabatan karyawan yang mengunduh).

---

## 2. Ruang Lingkup Perubahan

### A. Integrasi `NotaModal` di `/kalender` (`src/app/(dashboard)/kalender/page.tsx`)
1. Import `NotaModal` dan ikon `FileText` dari `lucide-react`.
2. Tambahkan state `notaPemesananId: string | null` di `KalenderPageContent`.
3. Pada **setiap kartu agenda** di Panel Detail Tanggal Terpilih (untuk **semua role**: `owner`, `admin_cabang`, dan `karyawan`, baik agenda aktif maupun yang sudah selesai):
   - Tambahkan tombol ringkas **`Nota`** (ikon `FileText`, gaya outline bersih) di baris aksi bawah kartu agenda.
   - Saat diklik → `setNotaPemesananId(b.id)` → membuka `NotaModal` yang mengambil data real-time terbaru dari Supabase.
4. Render `<NotaModal pemesananId={notaPemesananId} open={Boolean(notaPemesananId)} onOpenChange={(open) => !open && setNotaPemesananId(null)} />`.

### B. Verifikasi RLS & Isolasi Keamanan untuk Role `karyawan`
1. Pastikan role `karyawan` dapat membaca (`SELECT`) data yang dibutuhkan `NotaModal`:
   - `pemesanan`, `pemesanan_item`, `pembayaran`, `customer`, `cabang`, `produk`, dan `karyawan` (untuk mengambil jabatan pengunduh).
2. Pastikan role `karyawan` **tetap TIDAK bisa**:
   - Mengubah/menghapus pembayaran, pemesanan, kas, pengeluaran, atau membuka halaman di luar whitelist `KaryawanRouteGuard` (`/kalender`, `/konten`, `/pembagian-hasil`, `/stok`).
3. Audit Log (Opsional/Ringan):
   - Mencatat atau menampilkan toast konfirmasi saat nota diunduh, sementara stempel fisik *"Diunduh oleh: [Nama] ([Jabatan])"* selalu tercetak permanen di dokumen hasil unduhan.

---

## 3. Kriteria Selesai (Acceptance Criteria)
- [ ] Akun `karyawan` dapat mengklik tombol **Nota** di `/kalender` dan melihat pratinjau Nota real-time (termasuk status Lunas/DP/Belum Bayar & riwayat pembayaran).
- [ ] Akun `karyawan` dapat mengunduh Nota PDF (A4 2 halaman) maupun JPG (A4 1 halaman) dengan stempel otomatis `Nama (Jabatan)` miliknya.
- [ ] Tidak ada kebocoran menu atau hak akses lain bagi `karyawan`.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
