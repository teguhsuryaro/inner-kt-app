import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import type {
  BentukInvestasiAset,
  MekanismePenyelesaianAset,
  SuratKepemilikanAset,
} from "@/types/database";
import { formatRupiah } from "@/lib/formatters";

export interface SuratKepemilikanPdfPayload
  extends Omit<
    SuratKepemilikanAset,
    "id" | "created_by" | "created_at" | "updated_at" | "pemilik_id" | "cabang_id"
  > {
  cabang_nama?: string | null;
  cabang_telepon?: string | null;
}

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];

export const BENTUK_INVESTASI_LABEL: Record<BentukInvestasiAset, string> = {
  uang: "Dana / Uang Tunai",
  barang: "Unit Barang / Aset Fisik",
  kombinasi: "Kombinasi (Dana & Unit Barang)",
};

export const MEKANISME_PENYELESAIAN_LABEL: Record<
  MekanismePenyelesaianAset,
  string
> = {
  pengembalian_unit: "Pengembalian Unit Fisik Aset",
  buyback_nilai_wajar: "Pencairan Dana (Buyback Nilai Wajar)",
  pengembalian_dana_khusus: "Pencairan Dana / Kesepakatan Khusus",
  pengalihan_pihak_lain: "Pengalihan Kepemilikan ke Pihak Lain",
};

export function generateNomorSuratKepemilikan(
  sequenceNumber: number,
  date = new Date()
): string {
  const seq = String(Math.max(1, sequenceNumber)).padStart(3, "0");
  const roman = ROMAN_MONTHS[date.getMonth()] ?? "I";
  const year = date.getFullYear();
  return `${seq}/SKA-KT/${roman}/${year}`;
}

function sanitizePdfFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim();
}

function formatDateIndo(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const parsed = parseISO(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return format(parsed, "dd MMMM yyyy", { locale: idLocale });
}

function formatDayAndDateIndo(dateStr: string): {
  hari: string;
  tanggal: string;
} {
  if (!dateStr) return { hari: "-", tanggal: "-" };
  const parsed = parseISO(dateStr);
  if (Number.isNaN(parsed.getTime())) return { hari: "-", tanggal: dateStr };
  return {
    hari: format(parsed, "EEEE", { locale: idLocale }),
    tanggal: format(parsed, "dd MMMM yyyy", { locale: idLocale }),
  };
}

async function loadLogoPngDataUrl(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 180;
        canvas.height = 180;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = "/logo.svg";
  });
}

function parseBulletLines(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^[\s•\-*]+/, "")
        .replace(/^\d+[.)]\s*/, "")
        .trim()
    )
    .filter(Boolean);
}

/**
 * Menghasilkan & mengunduh dokumen PDF A4 resmi "Surat Keterangan Kepemilikan Aset & Kerja Sama Investasi"
 * menggunakan font Times New Roman (jsPDF native vector) dengan layout anti-tumpang-tindih.
 */
export async function downloadSuratKepemilikanPdf(
  doc: SuratKepemilikanPdfPayload
): Promise<void> {
  const [{ jsPDF }, logoDataUrl] = await Promise.all([
    import("jspdf"),
    loadLogoPngDataUrl(),
  ]);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth(); // 210 mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // 297 mm
  const marginX = 25;
  const contentWidth = pageWidth - marginX * 2; // 160 mm
  const bottomLimit = pageHeight - 24;
  const PT_TO_MM = 0.352778;

  let y = 20;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      pdf.addPage();
      y = 22;
    }
  };

  const writeParagraph = (
    text: string,
    opts?: {
      indent?: number;
      bold?: boolean;
      italic?: boolean;
      fontSize?: number;
      lineHeightFactor?: number;
      justify?: boolean;
      color?: [number, number, number];
      gapAfter?: number;
    }
  ) => {
    const fontSize = opts?.fontSize ?? 11;
    const indent = opts?.indent ?? 0;
    const lhf = opts?.lineHeightFactor ?? 1.45;
    const lineH = fontSize * PT_TO_MM * lhf;
    const maxW = contentWidth - indent;
    const fontStyle =
      opts?.bold && opts?.italic
        ? "bolditalic"
        : opts?.bold
          ? "bold"
          : opts?.italic
            ? "italic"
            : "normal";
    const [r, g, b] = opts?.color ?? [17, 24, 39];

    pdf.setFont("times", fontStyle);
    pdf.setFontSize(fontSize);
    const lines = pdf.splitTextToSize(text, maxW) as string[];
    const totalH = lines.length * lineH;
    ensureSpace(totalH + (opts?.gapAfter ?? 3.5));

    pdf.setFont("times", fontStyle);
    pdf.setFontSize(fontSize);
    pdf.setTextColor(r, g, b);

    if (opts?.justify && lines.length > 1) {
      pdf.text(text, marginX + indent, y, {
        maxWidth: maxW,
        align: "justify",
        lineHeightFactor: lhf,
      });
    } else {
      lines.forEach((line, idx) => {
        pdf.text(line, marginX + indent, y + idx * lineH);
      });
    }

    y += totalH + (opts?.gapAfter ?? 3.5);
  };

  const writeNumberedPoint = (num: string, text: string, baseIndent = 0) => {
    const fontSize = 11;
    const lhf = 1.45;
    const lineH = fontSize * PT_TO_MM * lhf;
    const numWidth = 7.5;
    const maxW = contentWidth - baseIndent - numWidth;

    pdf.setFont("times", "normal");
    pdf.setFontSize(fontSize);
    const lines = pdf.splitTextToSize(text, maxW) as string[];
    const totalH = lines.length * lineH;

    ensureSpace(totalH + 2.5);

    pdf.setFont("times", "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(17, 24, 39);
    pdf.text(num, marginX + baseIndent, y);

    if (lines.length > 1) {
      pdf.text(text, marginX + baseIndent + numWidth, y, {
        maxWidth: maxW,
        align: "justify",
        lineHeightFactor: lhf,
      });
    } else {
      pdf.text(lines[0] ?? "", marginX + baseIndent + numWidth, y);
    }

    y += totalH + 2.4;
  };

  const writePasalHeader = (pasalTitle: string, subtitle: string) => {
    ensureSpace(24);
    y += 3;
    pdf.setFont("times", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(15, 23, 42);
    pdf.text(pasalTitle.toUpperCase(), pageWidth / 2, y, { align: "center" });
    y += 5;
    pdf.text(subtitle.toUpperCase(), pageWidth / 2, y, { align: "center" });
    y += 6.5;
  };

  const writeKeyValueRow = (label: string, value: string, indent = 6) => {
    const fontSize = 11;
    const lhf = 1.4;
    const lineH = fontSize * PT_TO_MM * lhf;
    const labelW = 48;
    const colonX = marginX + indent + labelW;
    const valX = colonX + 4;
    const valW = contentWidth - indent - labelW - 4;

    pdf.setFont("times", "normal");
    pdf.setFontSize(fontSize);
    const valLines = pdf.splitTextToSize(value || "-", valW) as string[];
    const rowH = Math.max(1, valLines.length) * lineH;

    ensureSpace(rowH + 1.5);

    pdf.setFont("times", "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(31, 41, 55);
    pdf.text(label, marginX + indent, y);
    pdf.text(":", colonX, y);
    pdf.setTextColor(15, 23, 42);
    valLines.forEach((line, idx) => {
      pdf.text(line, valX, y + idx * lineH);
    });

    y += rowH + 1.2;
  };

  // =========================================================================
  // 1. KOP SURAT RESMI KANAL TIGA (Tinggi Dinamis Anti Tumpang Tindih)
  // =========================================================================
  const kopTop = 15;
  let textStartX = marginX;
  let kopTextW = contentWidth;

  if (logoDataUrl) {
    pdf.addImage(logoDataUrl, "PNG", marginX, kopTop, 15, 15);
    textStartX = marginX + 19;
    kopTextW = contentWidth - 19;
  }

  let kopY = kopTop + 5;
  pdf.setFont("times", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(15, 23, 42);
  pdf.text("KANAL TIGA", textStartX, kopY);

  kopY += 5;
  pdf.setFont("times", "italic");
  pdf.setFontSize(10);
  pdf.setTextColor(55, 65, 81);
  pdf.text(
    "Penyewaan Peralatan Komunikasi & Operasional Acara",
    textStartX,
    kopY
  );

  const kopSubInfo = [
    doc.pihak_pertama_alamat || doc.cabang_nama || "",
    doc.cabang_telepon ? `Telp/WA: ${doc.cabang_telepon}` : "",
  ]
    .filter(Boolean)
    .join("  |  ");

  if (kopSubInfo) {
    kopY += 4.5;
    pdf.setFont("times", "normal");
    pdf.setFontSize(9.2);
    pdf.setTextColor(75, 85, 99);
    const subLines = pdf.splitTextToSize(kopSubInfo, kopTextW) as string[];
    subLines.forEach((line, idx) => {
      pdf.text(line, textStartX, kopY + idx * 4.1);
    });
    kopY += (subLines.length - 1) * 4.1;
  }

  const kopBottomY = Math.max(kopTop + 16, kopY + 3);
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.8);
  pdf.line(marginX, kopBottomY, pageWidth - marginX, kopBottomY);
  pdf.setLineWidth(0.25);
  pdf.line(marginX, kopBottomY + 1.3, pageWidth - marginX, kopBottomY + 1.3);

  y = kopBottomY + 11;

  // =========================================================================
  // 2. JUDUL SURAT & NOMOR SURAT
  // =========================================================================
  pdf.setFont("times", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(15, 23, 42);
  pdf.text("SURAT KETERANGAN KEPEMILIKAN ASET", pageWidth / 2, y, {
    align: "center",
  });
  y += 5.5;

  pdf.setFont("times", "bold");
  pdf.setFontSize(11);
  pdf.text("DAN PERJANJIAN KERJA SAMA INVESTASI", pageWidth / 2, y, {
    align: "center",
  });
  y += 5.5;

  pdf.setFont("times", "normal");
  pdf.setFontSize(10.5);
  pdf.setTextColor(55, 65, 81);
  pdf.text(`Nomor: ${doc.nomor_surat}`, pageWidth / 2, y, { align: "center" });
  y += 9;

  // =========================================================================
  // 3. PEMBUKAAN & IDENTITAS PARA PIHAK
  // =========================================================================
  const { hari, tanggal } = formatDayAndDateIndo(doc.tanggal_surat);
  writeParagraph(
    `Pada hari ini, ${hari}, tanggal ${tanggal}, bertempat di ${doc.kota_surat || "Purwokerto"}, yang bertanda tangan di bawah ini:`,
    { justify: true, gapAfter: 4 }
  );

  // PIHAK PERTAMA (Pengelola)
  writeParagraph("I.  PIHAK PERTAMA (PENGELOLA)", { bold: true, gapAfter: 2 });
  writeKeyValueRow("Nama", doc.pihak_pertama_nama);
  writeKeyValueRow("Jabatan", doc.pihak_pertama_jabatan || "Owner Kanal Tiga");
  writeKeyValueRow("Unit Usaha", "Kanal Tiga");
  if (doc.pihak_pertama_alamat) {
    writeKeyValueRow("Alamat", doc.pihak_pertama_alamat);
  }
  writeParagraph(
    "Bertindak untuk dan atas nama manajemen Kanal Tiga sebagai pengelola operasional aset, selanjutnya disebut sebagai PIHAK PERTAMA.",
    { indent: 6, justify: true, gapAfter: 4.5 }
  );

  // PIHAK KEDUA (Pemilik Aset / Investor)
  writeParagraph("II. PIHAK KEDUA (PEMILIK ASET / INVESTOR)", {
    bold: true,
    gapAfter: 2,
  });
  writeKeyValueRow("Nama Lengkap", doc.pihak_kedua_nama);
  if (doc.pihak_kedua_nik) {
    writeKeyValueRow("NIK / No. KTP", doc.pihak_kedua_nik);
  }
  if (doc.pihak_kedua_kontak) {
    writeKeyValueRow("No. Telepon / WA", doc.pihak_kedua_kontak);
  }
  if (doc.pihak_kedua_alamat) {
    writeKeyValueRow("Alamat", doc.pihak_kedua_alamat);
  }
  if (doc.pihak_kedua_rekening) {
    writeKeyValueRow("Rekening Bagi Hasil", doc.pihak_kedua_rekening);
  }
  writeParagraph(
    "Bertindak atas nama diri sendiri selaku pemilik modal/aset, selanjutnya disebut sebagai PIHAK KEDUA.",
    { indent: 6, justify: true, gapAfter: 4.5 }
  );

  writeParagraph(
    'PIHAK PERTAMA dan PIHAK KEDUA (selanjutnya secara bersama-sama disebut sebagai "Para Pihak") dengan ini menerangkan dan menyepakati kepemilikan aset serta pengelolaan kerja sama investasi dengan ketentuan sebagai berikut:',
    { justify: true, gapAfter: 4 }
  );

  // =========================================================================
  // 4. PASAL-PASAL PERJANJIAN
  // =========================================================================

  // PASAL 1 — BENTUK INVESTASI, CABANG, & PORSI KEPEMILIKAN
  writePasalHeader(
    "Pasal 1",
    "Bentuk Investasi, Penempatan Cabang, & Porsi Kepemilikan"
  );
  writeParagraph(
    "PIHAK KEDUA menempatkan penyertaan modal/aset pada operasional Kanal Tiga dengan rincian sebagai berikut:",
    { justify: true, gapAfter: 3 }
  );

  writeKeyValueRow(
    "Cabang Penempatan",
    doc.cabang_nama || "Operasional Kanal Tiga"
  );
  writeKeyValueRow(
    "Bentuk Investasi",
    BENTUK_INVESTASI_LABEL[doc.bentuk_investasi] || doc.bentuk_investasi
  );

  if (
    (doc.bentuk_investasi === "uang" || doc.bentuk_investasi === "kombinasi") &&
    Number(doc.nominal_uang || 0) > 0
  ) {
    writeKeyValueRow("Nominal Dana", formatRupiah(Number(doc.nominal_uang)));
  }
  if (
    (doc.bentuk_investasi === "barang" ||
      doc.bentuk_investasi === "kombinasi") &&
    doc.rincian_barang
  ) {
    writeKeyValueRow("Rincian Unit Barang", doc.rincian_barang);
  }
  if (
    (doc.bentuk_investasi === "barang" ||
      doc.bentuk_investasi === "kombinasi") &&
    Number(doc.estimasi_nilai_barang || 0) > 0
  ) {
    writeKeyValueRow(
      "Estimasi Nilai Aset",
      formatRupiah(Number(doc.estimasi_nilai_barang))
    );
  }
  writeKeyValueRow("Porsi Kepemilikan", doc.rincian_porsi_text);
  y += 2;

  writeParagraph(
    "Atas kepemilikan tersebut, PIHAK KEDUA berhak memperoleh pembagian hasil (dividen) secara proporsional sesuai persentase kepemilikan di atas dari alokasi 50% (lima puluh persen) pendapatan bersih penyewaan produk terkait setelah dikurangi biaya operasional yang berlaku di Kanal Tiga.",
    { justify: true, gapAfter: 3 }
  );

  // PASAL 2 — JANGKA WAKTU KERJA SAMA
  writePasalHeader("Pasal 2", "Jangka Waktu Kerja Sama");
  const konfirmasiHari = Math.max(7, Number(doc.batas_konfirmasi_hari || 30));

  if (doc.jenis_jangka_waktu === "berjangka") {
    writeNumberedPoint(
      "1.",
      `Kerja sama kepemilikan aset ini berlaku untuk jangka waktu tertentu terhitung sejak tanggal ${formatDateIndo(doc.tanggal_mulai)} sampai dengan tanggal ${formatDateIndo(doc.tanggal_berakhir)}.`
    );
    writeNumberedPoint(
      "2.",
      "Selama jangka waktu sebagaimana dimaksud pada ayat (1) belum berakhir, PIHAK KEDUA tidak dapat menarik dana maupun unit aset secara sepihak, kecuali melalui mekanisme pengalihan kepemilikan kepada pihak lain atas persetujuan tertulis PIHAK PERTAMA."
    );
    writeNumberedPoint(
      "3.",
      `Paling lambat ${konfirmasiHari} (${konfirmasiHari === 30 ? "tiga puluh" : konfirmasiHari === 14 ? "empat belas" : String(konfirmasiHari)}) hari kalender sebelum tanggal berakhirnya jangka waktu, PIHAK KEDUA wajib memberikan konfirmasi tertulis kepada PIHAK PERTAMA mengenai keputusan untuk memperpanjang atau mengakhiri kerja sama.`
    );
    writeNumberedPoint(
      "4.",
      "Apabila hingga tanggal berakhir tidak terdapat pemberitahuan pengakhiran, maka kerja sama dapat dilanjutkan berdasarkan kesepakatan bersama Para Pihak."
    );
  } else {
    writeNumberedPoint(
      "1.",
      `Kerja sama kepemilikan aset ini dimulai sejak tanggal ${formatDateIndo(doc.tanggal_mulai)} dan berlaku secara fleksibel tanpa batasan jangka waktu tertentu (tidak berjangka).`
    );
    writeNumberedPoint(
      "2.",
      `PIHAK KEDUA tidak diperkenankan menarik unit aset maupun mencairkan dana secara mendadak. Pengajuan pengakhiran kerja sama, pengambilan aset, atau pencairan dana wajib disampaikan secara tertulis kepada PIHAK PERTAMA paling lambat ${konfirmasiHari} hari kalender (minimal 1 bulan) sebelum tanggal pelaksanaan yang diharapkan.`
    );
    writeNumberedPoint(
      "3.",
      "Apabila PIHAK KEDUA menghendaki pencairan yang lebih cepat dari batas waktu pemberitahuan tersebut, maka PIHAK KEDUA dapat mengalihkan (memindahtangankan) porsi kepemilikannya kepada pihak/investor lain atas persetujuan tertulis PIHAK PERTAMA."
    );
  }

  // PASAL 3 — MEKANISME PENYELESAIAN SAAT BERAKHIR & PENGALIHAN
  writePasalHeader(
    "Pasal 3",
    "Mekanisme Penyelesaian Akhir & Pengalihan Kepemilikan"
  );

  const mekanismeTextMap: Record<MekanismePenyelesaianAset, string> = {
    pengembalian_unit:
      "Apabila kerja sama berakhir sesuai ketentuan Pasal 2, penyelesaian dilakukan melalui pengembalian unit fisik aset kepada PIHAK KEDUA sesuai kondisi pemakaian wajar pada saat berakhirnya kerja sama.",
    buyback_nilai_wajar:
      "Apabila kerja sama berakhir sesuai ketentuan Pasal 2, penyelesaian dilakukan melalui pembelian kembali (buyback) porsi kepemilikan PIHAK KEDUA oleh PIHAK PERTAMA berdasarkan nilai taksiran wajar aset yang disepakati bersama pada saat berakhirnya kerja sama.",
    pengembalian_dana_khusus:
      "Apabila kerja sama berakhir sesuai ketentuan Pasal 2, penyelesaian dilakukan melalui pengembalian dana sesuai skema kesepakatan khusus antara Para Pihak.",
    pengalihan_pihak_lain:
      "Apabila kerja sama berakhir sesuai ketentuan Pasal 2, penyelesaian dilakukan melalui pengalihan (oper kepemilikan) porsi aset PIHAK KEDUA kepada pihak atau investor pengganti atas persetujuan tertulis PIHAK PERTAMA.",
  };

  writeNumberedPoint(
    "1.",
    mekanismeTextMap[doc.mekanisme_penyelesaian] ||
      mekanismeTextMap.pengembalian_unit
  );

  let p3Idx = 2;
  if (doc.keterangan_penyelesaian?.trim()) {
    writeNumberedPoint(
      `${p3Idx}.`,
      `Ketentuan penyelesaian khusus yang disepakati: ${doc.keterangan_penyelesaian.trim()}`
    );
    p3Idx += 1;
  }

  writeNumberedPoint(
    `${p3Idx}.`,
    "Setiap pengalihan kepemilikan kepada pihak lain wajib diketahui dan disetujui secara tertulis oleh PIHAK PERTAMA, diikuti dengan pembaruan pencatatan komposisi kepemilikan serta penerbitan Surat Keterangan Kepemilikan Aset baru atas nama pemilik pengganti."
  );
  writeNumberedPoint(
    `${p3Idx + 1}.`,
    "Pelaksanaan pengembalian unit maupun penyelesaian akhir tidak diperkenankan mengganggu jadwal pemesanan penyewa yang telah terkunci uang muka (DP) sebelumnya; apabila unit sedang terikat jadwal sewa berjalan, serah terima penyelesaian dilaksanakan segera setelah jadwal sewa tersebut selesai."
  );

  // PASAL 4 — PENGELOLAAN, PERAWATAN, & RISIKO ASET
  writePasalHeader("Pasal 4", "Pengelolaan, Perawatan, & Risiko Aset");
  writeNumberedPoint(
    "1.",
    "PIHAK PERTAMA bertanggung jawab atas pengelolaan operasional penyewaan, pemasaran, perawatan rutin, serta pencatatan keuangan dan pembagian hasil secara transparan."
  );
  writeNumberedPoint(
    "2.",
    "Kerusakan atau kehilangan unit yang disebabkan oleh kelalaian pihak penyewa menjadi tanggung jawab pihak penyewa sesuai aturan sewa Kanal Tiga, dan dana ganti rugi yang diterima akan digunakan untuk perbaikan atau penggantian unit aset terkait."
  );
  writeNumberedPoint(
    "3.",
    "Apabila di kemudian hari terjadi penambahan modal, penambahan unit, atau perubahan persentase kepemilikan, maka Para Pihak akan menerbitkan surat kepemilikan pembaruan yang menggantikan surat sebelumnya."
  );

  // PASAL 5 — KETENTUAN TAMBAHAN & PENYELESAIAN PERSELISIHAN
  const extraLines = parseBulletLines(doc.ketentuan_tambahan);
  writePasalHeader("Pasal 5", "Ketentuan Tambahan & Penyelesaian Perselisihan");
  let p5Idx = 1;
  extraLines.forEach((line) => {
    writeNumberedPoint(`${p5Idx}.`, line);
    p5Idx += 1;
  });
  writeNumberedPoint(
    `${p5Idx}.`,
    "Hal-hal lain yang belum diatur dalam surat perjanjian ini akan dibicarakan dan ditetapkan kemudian secara musyawarah mufakat oleh Para Pihak."
  );
  writeNumberedPoint(
    `${p5Idx + 1}.`,
    "Apabila di kemudian hari timbul perselisihan dalam pelaksanaan perjanjian ini, Para Pihak sepakat untuk menyelesaikannya terlebih dahulu secara kekeluargaan dan musyawarah mufakat."
  );

  // PASAL 6 — PENUTUP
  writePasalHeader("Pasal 6", "Penutup");
  writeParagraph(
    "Demikian Surat Keterangan Kepemilikan Aset dan Perjanjian Kerja Sama Investasi ini dibuat dengan penuh kesadaran dan itikad baik tanpa adanya paksaan dari pihak mana pun, serta berlaku sejak tanggal ditandatangani oleh Para Pihak dengan masing-masing pihak memperoleh salinan dokumen cetak maupun elektronik yang memiliki kekuatan hukum yang sama.",
    { justify: true, gapAfter: 8 }
  );

  // =========================================================================
  // 5. BLOK TANDA TANGAN (Utuh di Satu Halaman & Ruang Materai 26mm)
  // =========================================================================
  const leftColCenter = marginX + contentWidth * 0.24;
  const rightColCenter = marginX + contentWidth * 0.76;
  const colMaxW = contentWidth * 0.44;

  pdf.setFont("times", "normal");
  pdf.setFontSize(10);
  const p1JabLines = pdf.splitTextToSize(
    doc.pihak_pertama_jabatan || "Owner Kanal Tiga",
    colMaxW
  ) as string[];
  const extraJabH = Math.max(1, p1JabLines.length) * 4.6;
  ensureSpace(62 + extraJabH);

  y += 2;
  pdf.setFont("times", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(17, 24, 39);
  pdf.text(
    `${doc.kota_surat || "Purwokerto"}, ${tanggal}`,
    pageWidth - marginX,
    y,
    { align: "right" }
  );
  y += 10;

  pdf.setFont("times", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);
  pdf.text("PIHAK PERTAMA", leftColCenter, y, { align: "center" });
  pdf.text("PIHAK KEDUA", rightColCenter, y, { align: "center" });
  y += 5;

  pdf.setFont("times", "normal");
  pdf.setFontSize(10.5);
  pdf.setTextColor(55, 65, 81);
  pdf.text("Pengelola - Kanal Tiga", leftColCenter, y, { align: "center" });
  pdf.text("Pemilik Aset / Investor", rightColCenter, y, { align: "center" });

  // Ruang tanda tangan & materai Rp 10.000
  y += 26;

  pdf.setFont("times", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);

  const p1Name = doc.pihak_pertama_nama || "........................";
  const p2Name = doc.pihak_kedua_nama || "........................";

  pdf.text(p1Name, leftColCenter, y, { align: "center" });
  const p1W = Math.min(colMaxW, Math.max(38, pdf.getTextWidth(p1Name) + 6));
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.35);
  pdf.line(leftColCenter - p1W / 2, y + 1.3, leftColCenter + p1W / 2, y + 1.3);

  pdf.text(p2Name, rightColCenter, y, { align: "center" });
  const p2W = Math.min(colMaxW, Math.max(38, pdf.getTextWidth(p2Name) + 6));
  pdf.line(
    rightColCenter - p2W / 2,
    y + 1.3,
    rightColCenter + p2W / 2,
    y + 1.3
  );

  y += 5.5;
  pdf.setFont("times", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(55, 65, 81);
  p1JabLines.forEach((line, idx) => {
    pdf.text(line, leftColCenter, y + idx * 4.6, { align: "center" });
  });
  pdf.text("Pemilik Aset", rightColCenter, y, { align: "center" });

  // =========================================================================
  // 6. FOOTER NOMOR HALAMAN
  // =========================================================================
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    const footerY = pageHeight - 13;
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.25);
    pdf.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4);

    pdf.setFont("times", "italic");
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Kanal Tiga - Surat Kepemilikan ${doc.nomor_surat}`, marginX, footerY);
    pdf.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, footerY, {
      align: "right",
    });
  }

  const rawFile = `Kanal Tiga - Surat Kepemilikan ${doc.pihak_kedua_nama} - ${doc.nomor_surat}`;
  const cleanFile = sanitizePdfFilename(rawFile);
  pdf.save(cleanFile.endsWith(".pdf") ? cleanFile : `${cleanFile}.pdf`);
}
