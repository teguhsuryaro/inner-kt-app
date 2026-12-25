# 00 - Indeks & Aturan Eksekusi Revisi 01 (Inner KT)

> **Status:** Perencanaan Matang (Dikerjakan bertahap, satu file per sesi/permintaan)  
> **Tujuan Besar:** Menghilangkan *friction* pemakaian harian (tambah Edit, Hapus, Undo, Pencarian, Filter Bulan, Pagination, dan polesan UX) **sambil menjaga akuntabilitas penuh** melalui sistem **Riwayat Aktivitas (Audit Log)** yang mencatat setiap perubahan penting secara permanen.

---

## 1. Urutan Wajib Eksekusi

Eksekusi **WAJIB berurutan dari `01` hingga `15`**. Tahap `01`–`11` adalah fondasi fungsional & data (sudah selesai), sedangkan Tahap `12`–`15` adalah fase **Redesign UI/Vibes Soft-Pastel Kanal Tiga** (murni visual & kerapihan tanpa merusak logic).

| No | File | Fokus Utama | Migrasi SQL |
|---|---|---|---|
| **01** | [01_sistem_riwayat_aktivitas_audit_log.md](./01_sistem_riwayat_aktivitas_audit_log.md) | **Fondasi:** Tabel `activity_logs` (*append-only*) + `mutasi_kas.pengeluaran_id`, helper `logActivity`, `/riwayat`, proteksi `preventOutsideClose` modal & `onWheel` input angka. | `012_revisi_01_fondasi_audit_dan_tautan_kas.sql` |
| **02** | [02_undo_pembagian_hasil_dan_batal_selesai_transaksi.md](./02_undo_pembagian_hasil_dan_batal_selesai_transaksi.md) | Tombol **Batalkan Dibayar (Undo)** di `/pembagian-hasil/[id]` (sinkron ROI pemilik) & **Batalkan Selesai** di `/transaksi` (bersih termasuk bensin sponsor Rp 0). | Tidak ada |
| **03** | [03_edit_dan_hapus_pemesanan_serta_pembayaran.md](./03_edit_dan_hapus_pemesanan_serta_pembayaran.md) | **Edit & Hapus** Pemesanan (termasuk Edit Diskon saat `menunggu_dp`) + **Edit & Hapus** Pembayaran (otomatis sinkron status DP / `berlangsung`). | Tidak ada |
| **04** | [04_edit_dan_hapus_pengeluaran_serta_kas.md](./04_edit_dan_hapus_pengeluaran_serta_kas.md) | **Edit & Hapus** Pengeluaran Mandiri (sinkron otomatis ke Kas via `pengeluaran_id` dari Tahap 01) & Mutasi Kas Manual. | Tidak ada *(sudah di `012`)* |
| **05** | [05_pencarian_filter_bulan_sorting_dan_pagination.md](./05_pencarian_filter_bulan_sorting_dan_pagination.md) | Search bar, Filter Bulan/Status, Sorting, & Pagination seragam pada 8 halaman operasional & keuangan. | Tidak ada |
| **06** | [06_poles_ux_harian_dan_integrasi_audit_menyeluruh.md](./06_poles_ux_harian_dan_integrasi_audit_menyeluruh.md) | Tab `/pembagian-hasil`, link langsung `[id]` dari `/transaksi`, tombol Copy Kode Nota, pintas WA, & audit log menyeluruh untuk seluruh aksi eksisting. | Tidak ada |
| **07** | [07_nama_acara_utama_dan_harga_asli_diskon_default_produk.md](./07_nama_acara_utama_dan_harga_asli_diskon_default_produk.md) | Wajib `Nama Acara` & tampilan utama seragam + fitur `Harga Asli` produk (harga coret & double diskon di Nota tanpa ganggu akuntansi). | `013_harga_asli_produk_dan_snapshot_item.sql` |
| **08** | [08_redesign_ui_clean_kalender_dan_ux_mobile.md](./08_redesign_ui_clean_kalender_dan_ux_mobile.md) | Perbaikan font (`Plus Jakarta Sans` + `JetBrains Mono`) & UI clean non-slop, revamp `/kalender` (status `selesai` bertanda + mobile friendly), & *Perlu Perhatian* Dashboard. | Tidak ada |
| **09** | [09_responsive_mobile_menyeluruh.md](./09_responsive_mobile_menyeluruh.md) | **Responsive Multi-Device (Zero Data Loss):** Mobile Card View untuk seluruh halaman operasional, keuangan, audit, & master + modal/topbar/nota adaptif HP, Tablet, & Desktop. | Tidak ada |
| **10** | [10_menu_list_konten_todo_sosmed.md](./10_menu_list_konten_todo_sosmed.md) | **Menu `List Konten` (`/konten`):** To-do list konten sosmed global 4 tahap (`Ide` → `Proses` → `Siap Upload` → `Sudah Upload`) untuk `karyawan`, `admin_cabang`, & `owner`. | `014_konten_todo.sql` |
| **11** | [11_kalender_ketersediaan_stok_dan_perbaikan_stok_harian.md](./11_kalender_ketersediaan_stok_dan_perbaikan_stok_harian.md) | **Kalender Ketersediaan Stok & Perbaikan `/stok`:** Tab `Ketersediaan Stok` di `/kalender` (peta sisa unit bulanan + detail acara per tanggal) & pemilih tanggal akurat di `/stok`. | Tidak ada |
| **12** | [12_design_system_pastel_shell_login_dan_ui_global.md](./12_design_system_pastel_shell_login_dan_ui_global.md) | **Design System Soft-Pastel Kanal Tiga:** Palet `#1F2937` + `#F8981C` & pastel semantik, UI global (`Card`, `Button`, `Input`, `Badge`, `Tabs`, `Table`, `Dialog`), Sidebar/Topbar *airy*, & Redesign `/login`. | Tidak ada |
| **13** | [13_redesign_dashboard_chart_kalender_dan_kanban_konten.md](./13_redesign_dashboard_chart_kalender_dan_kanban_konten.md) | **Dashboard, Chart, Kalender, & Kanban Konten:** Tipografi hangat, KPI pastel wash, upgrade chart (*AreaChart* tren + *Donut Chart* alokasi), Kalender beraksen vertikal, & Kanban 4 kolom pastel di `/konten`. | Tidak ada |
| **14** | [14_penyelarasan_halaman_mobile_dan_audit_konfirmasi.md](./14_penyelarasan_halaman_mobile_dan_audit_konfirmasi.md) | **Penyelarasan Semua Halaman, Mobile, & Konfirmasi:** Seragamkan DNA seluruh halaman Operasional/Keuangan/Master, rapikan minor mobile (badge/skala), & audit seluruh pop-up konfirmasi anti-tumpang-tindih. | Tidak ada |
| **15** | [15_poles_visual_nota_dan_laporan_cetak.md](./15_poles_visual_nota_dan_laporan_cetak.md) | **Poles Visual Nota & Laporan Cetak:** Selaraskan estetika `NotaModal` (PDF/JPG) & `/laporan` dengan DNA Kanal Tiga (HEX aman cetak) tanpa mengubah rumus/data. | Tidak ada |

---

## 2. Prinsip & Aturan Mutlak Keamanan Data

1. **Prinsip Akuntabilitas (*Nothing Silent*):**
   - Setiap aksi **Edit**, **Hapus**, **Undo / Batalkan**, **Ubah Komposisi**, dan **Ubah Skema Pool** **WAJIB** meminta **Alasan Perubahan** dari pengguna dan mencatat snapshot `before_data` → `after_data` ke `public.activity_logs`.
   - Tabel `public.activity_logs` bersifat **Append-Only (Immutable)**: tidak ada tombol Edit maupun Hapus di UI, dan policy RLS menolak `UPDATE` & `DELETE` untuk semua role (termasuk `owner`).
2. **Pembatasan Otoritas Ketat (RBAC):**
   - Aksi sensitif/destruktif (**Undo Dibayar**, **Batalkan Selesai**, **Hapus Pemesanan**, **Edit/Hapus Pembayaran**, **Edit/Hapus Pengeluaran & Kas**) **HANYA diizinkan untuk role `owner`**.
   - Role `admin_cabang` hanya diizinkan melakukan Edit operasional terbatas pada cabangnya (misal edit info acara/kontak pemesanan sebelum selesai).
   - Role `karyawan` tetap terisolasi pada 4 menu (`/kalender` termasuk Tab Ketersediaan Stok di Tahap 11, `/konten` mulai Tahap 10, `/pembagian-hasil` *Pendapatan Saya*, dan `/stok`) serta **tidak dapat mengakses `/riwayat` maupun menu keuangan/operasional lainnya**.
3. **Integritas Lintas Tabel (Anti-Data-Yatim):**
   - Tidak boleh ada aksi Edit/Hapus/Undo yang meninggalkan saldo Kas, `total_modal_kembali` pemilik, `total_dibayar` pemesanan, atau ketersediaan stok dalam kondisi tidak sinkron.
4. **Standar Eksekusi & Verifikasi:**
   - Kerjakan **hanya 1 file** sesuai permintaan pengguna.
   - Setiap ada migrasi SQL (`012`, `013`, `014`), **tampilkan skrip SQL secara utuh di chat** agar pengguna dapat menjalankannya di Supabase SQL Editor.
   - Setiap tahap selesai wajib lolos `npm run lint`, `npx tsc --noEmit`, dan isolated build (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`, lalu hapus `.next-verify` & bersihkan `tsconfig.json`).
