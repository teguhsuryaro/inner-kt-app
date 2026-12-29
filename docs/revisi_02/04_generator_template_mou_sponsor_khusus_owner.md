# 04 - Generator Template MoU Sponsor Profesional (Khusus Owner + Simpan Riwayat)

> **Tahap:** 04 dari 04 (Revisi 02)  
> **Migrasi SQL:** `supabase/migrations/016_mou_dokumen.sql`  
> **Hak Akses:** **KHUSUS ROLE `owner` SAJA** (UI, Route Guard, dan Database RLS).

---

## 1. Tujuan

Ketika menangani pesanan **Sponsor / Media Partner**, sering kali pihak panitia belum menyiapkan draft MoU atau tidak sempat membuatnya. Fitur ini menyediakan **Generator MoU Sponsor Kanal Tiga** khusus untuk `owner` agar dapat:
1. Mengisi hanya bagian-bagian yang dinamis lewat form yang ramah pengguna (atau **auto-fill 1 klik** dari data Pemesanan Sponsor yang sudah ada!).
2. **Menyimpan riwayat MoU** di database agar suatu saat bisa dilihat, diedit, dihapus, atau diunduh ulang.
3. Mengunduh **dokumen PDF A4 resmi & profesional** yang siap ditandatangani (pasal-pasal tetap sudah tertata rapi dengan bahasa hukum yang jelas).

---

## 2. Skema Database & RLS (`supabase/migrations/016_mou_dokumen.sql`)

Tabel baru `public.mou_dokumen`:
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | ID dokumen MoU |
| `nomor_mou` | `TEXT NOT NULL UNIQUE` | Nomor surat otomatis (misal `001/MoU-KT/XII/2026`, bisa diedit) |
| `pemesanan_id` | `UUID REFERENCES public.pemesanan(id) ON DELETE SET NULL` | Tautan opsional ke pemesanan terkait |
| `cabang_id` | `UUID REFERENCES public.cabang(id) ON DELETE SET NULL` | Cabang terkait |
| `tanggal_mou` | `DATE NOT NULL` | Tanggal penandatanganan MoU |
| `kota_mou` | `TEXT NOT NULL DEFAULT 'Purwokerto'` | Kota penandatanganan |
| `pihak_pertama_nama` | `TEXT NOT NULL` | Nama perwakilan Kanal Tiga |
| `pihak_pertama_jabatan` | `TEXT NOT NULL DEFAULT 'Owner Kanal Tiga'` | Jabatan Pihak Pertama |
| `pihak_pertama_alamat` | `TEXT` | Alamat operasional Kanal Tiga |
| `pihak_kedua_nama` | `TEXT NOT NULL` | Nama perwakilan panitia/sponsor |
| `pihak_kedua_jabatan` | `TEXT NOT NULL` | Jabatan (misal Ketua Pelaksana / Koordinator Perlengkapan) |
| `pihak_kedua_instansi` | `TEXT NOT NULL` | Nama organisasi / himpunan / instansi |
| `pihak_kedua_kontak` | `TEXT` | No. HP / WhatsApp Pihak Kedua |
| `pihak_kedua_alamat` | `TEXT` | Alamat / sekretariat Pihak Kedua |
| `nama_acara` | `TEXT NOT NULL` | Nama acara / kegiatan |
| `lokasi_acara` | `TEXT` | Lokasi acara |
| `tanggal_mulai` | `DATE NOT NULL` | Tanggal mulai sewa/acara |
| `tanggal_selesai` | `DATE NOT NULL` | Tanggal selesai sewa/acara |
| `daftar_unit_text` | `TEXT NOT NULL` | Ringkasan unit yang dipinjamkan (misal `25 unit HT Baofeng BF-888s, 25 unit Earphone HT`) |
| `nilai_kontraprestasi` | `NUMERIC(15,2) NOT NULL DEFAULT 0` | Nilai total sewa / subsidi sponsor |
| `nominal_dibayar` | `NUMERIC(15,2) NOT NULL DEFAULT 0` | Nominal yang dibayar panitia (`0` jika full sponsor) |
| `benefit_sponsor` | `TEXT NOT NULL` | Daftar kewajiban/feedback panitia (pemasangan logo di pamflet/banner, tag & kolaborasi IG, ad-libs MC, dsb.) |
| `ketentuan_tambahan` | `TEXT` | Pasal/catatan khusus opsional bila ada kesepakatan tambahan |
| `created_by` | `UUID REFERENCES public.profiles(id) ON DELETE SET NULL` | Pembuat |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Waktu dibuat |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Waktu diperbarui |

### Kebijakan Keamanan (RLS Strictly Owner-Only)
- `ENABLE ROW LEVEL SECURITY` pada `public.mou_dokumen`.
- Policy `SELECT`, `INSERT`, `UPDATE`, `DELETE` **hanya mengizinkan** `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'owner')`.
- Di UI (`app-sidebar.tsx` + halaman `/mou/page.tsx`): menu **Template MoU** memakai `allowedRoles: [USER_ROLES.OWNER]`, dan halaman `/mou` langsung memblokir/mengalihkan non-owner.

---

## 3. Alur & Fitur Halaman `/mou` (`src/app/(dashboard)/mou/page.tsx`)

1. **Daftar Riwayat MoU (Desktop Table + Mobile Card View):**
   - Dilengkapi `TableToolbar` (pencarian nomor MoU, nama acara, instansi, nama perwakilan + filter bulan) dan `TablePagination`.
   - Aksi per baris: **Download PDF**, **Pratinjau**, **Edit**, dan **Hapus** (memakai `ConfirmDialog` + tercatat di **Riwayat Aktivitas**).
2. **Form Buat / Edit MoU (User-Friendly & Terstruktur):**
   - **Tombol / Dropdown Auto-Fill dari Pemesanan:** Pilih salah satu pemesanan (diutamakan yang berjenis `sponsor` / `media_partner`, tapi boleh pilih pesanan mana saja) → otomatis mengisi `nama_acara`, `lokasi_acara`, `tanggal_mulai`, `tanggal_selesai`, `pihak_kedua_nama`, `pihak_kedua_instansi`, `pihak_kedua_jabatan`, `pihak_kedua_kontak`, `daftar_unit_text`, `nilai_kontraprestasi`, dan `nominal_dibayar`!
   - **Bagian 1 — Info Surat:** Nomor MoU (auto-generate `XXX/MoU-KT/BULAN-ROMAWI/TAHUN`, bisa diedit), Kota & Tanggal MoU.
   - **Bagian 2 — Pihak Pertama (Kanal Tiga):** Terisi default dari profil Owner & cabang terkait (bisa disesuaikan).
   - **Bagian 3 — Pihak Kedua (Panitia / Instansi):** Nama, Jabatan, Organisasi/Instansi, Kontak, Alamat.
   - **Bagian 4 — Detail Acara, Unit, & Kontraprestasi:** Acara, Lokasi, Periode, Daftar Unit, Nilai Normal vs Nominal Dibayar.
   - **Bagian 5 — Kewajiban / Benefit Sponsor (Feedback Panitia):** Tersedia **checkbox template cepat** (misal: *Pemasangan logo Kanal Tiga di poster/banner/backdrop*, *Tag & mention Instagram @kanaltiga*, *Ad-libs MC selama acara*, *Dokumentasi pemakaian HT untuk konten sosmed*) yang langsung mengisi textarea dan masih bebas diedit!
   - **Bagian 6 — Ketentuan Tambahan (Opsional).**

---

## 4. Struktur Dokumen PDF MoU A4 Profesional (`src/lib/mou-pdf.ts`)

Menggunakan **`jsPDF` teks vektor murni A4** (hasilnya super tajam seperti dokumen legal asli dari Microsoft Word/Google Docs, otomatis *auto-paginate* rapi ke 2 halaman jika panjang, tidak pernah terpotong di tengah baris, dan ukuran file sangat kecil!):
- **Kop Surat Resmi Kanal Tiga** (Logo Kanal Tiga + Nama + Alamat & Kontak + garis ganda tegas `#1F2937` & `#F8981C`).
- **Judul Dokumen:**  
  `SURAT PERJANJIAN KERJA SAMA (MEMORANDUM OF UNDERSTANDING)`  
  `Nomor: 001/MoU-KT/XII/2026`
- **Pembukaan & Identitas Para Pihak** (Pihak Pertama & Pihak Kedua dalam tata letak rata rapi).
- **Pasal-Pasal Standar Profesional:**
  - **Pasal 1 — Ruang Lingkup Kerja Sama** (acara, tanggal, lokasi, daftar unit, nilai kontraprestasi/subsidi).
  - **Pasal 2 — Hak dan Kewajiban Pihak Pertama (Kanal Tiga)** (menyediakan unit layak pakai, serah terima tepat waktu, hak publikasi sesuai kesepakatan).
  - **Pasal 3 — Hak dan Kewajiban Pihak Kedua (Panitia / Penyewa)** (seluruh poin benefit/feedback sponsor yang diisi, menjaga unit, mengembalikan tepat waktu).
  - **Pasal 4 — Keterlambatan, Kerusakan, dan Kehilangan Unit** (denda keterlambatan harian, tanggung jawab perbaikan/penggantian kerusakan & kehilangan).
  - **Pasal 5 — Ketentuan Tambahan & Penyelesaian Perselisihan** (musyawarah mufakat + ketentuan tambahan bila diisi).
  - **Pasal 6 — Penutup.**
- **Blok Tanda Tangan:** Kota & Tanggal, 2 kolom sejajar **PIHAK PERTAMA (Kanal Tiga)** & **PIHAK KEDUA (Instansi)** lengkap dengan ruang tanda tangan & nama terang + jabatan.
- **Nama File Unduhan:** `Kanal Tiga - MoU [Nama Acara] - [Nomor MoU].pdf`.

---

## 5. Kriteria Selesai (Acceptance Criteria)
- [ ] Migrasi SQL `016_mou_dokumen.sql` dengan RLS khusus `owner` siap & ditampilkan utuh di chat.
- [ ] Menu **Template MoU** (`/mou`) hanya tampil dan dapat diakses oleh `owner`.
- [ ] Owner dapat membuat MoU baru (manual atau auto-fill dari Pemesanan), menyimpan ke riwayat, mengedit, menghapus (dengan konfirmasi & audit log), dan mengunduh ulang PDF A4 kapan saja.
- [ ] Hasil PDF MoU A4 rapi, profesional, auto-paginate bersih, dan siap dicetak/ditandatangani.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
