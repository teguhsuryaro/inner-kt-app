import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import type { MouDokumen } from "@/types/database";
import { formatRupiah } from "@/lib/formatters";

export interface MouPdfPayload
  extends Omit<
    MouDokumen,
    | "id"
    | "created_by"
    | "created_at"
    | "updated_at"
    | "pemesanan_id"
    | "cabang_id"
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

export function generateNomorMou(
  sequenceNumber: number,
  date = new Date()
): string {
  const seq = String(Math.max(1, sequenceNumber)).padStart(3, "0");
  const roman = ROMAN_MONTHS[date.getMonth()] ?? "I";
  const year = date.getFullYear();
  return `${seq}/MoU-KT/${roman}/${year}`;
}

function sanitizeMouFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim();
}

function formatDateIndo(dateStr: string, pattern = "dd MMMM yyyy"): string {
  if (!dateStr) return "-";
  const parsed = parseISO(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return format(parsed, pattern, { locale: idLocale });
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

function parseBulletLines(raw: string): string[] {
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
 * Menghasilkan & mengunduh dokumen PDF A4 MoU Sponsor resmi menggunakan font Times New Roman
 * (jsPDF native "times" vector font) dengan margin surat standar dan kalkulasi posisi dinamis
 * agar bebas tumpang tindih di seluruh halaman.
 */
export async function downloadMouPdf(mou: MouPdfPayload): Promise<void> {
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
  const marginX = 25; // Margin surat resmi kiri-kanan 2.5 cm
  const contentWidth = pageWidth - marginX * 2; // 160 mm
  const bottomLimit = pageHeight - 24;
  const PT_TO_MM = 0.352778;

  let y = 20;

  const startNewPage = () => {
    pdf.addPage();
    y = 22;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      startNewPage();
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
    pdf.setTextColor(r, g, b);

    const lines = pdf.splitTextToSize(text, maxW) as string[];
    const totalH = lines.length * lineH;
    ensureSpace(totalH + (opts?.gapAfter ?? 3.5));

    // Set ulang font setelah kemungkinan pindah halaman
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
    // Pastikan judul pasal tidak yatim di bawah halaman (minimal muat judul + 2 baris isi)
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
    const labelW = 48; // Cukup lebar untuk semua label tanpa menabrak ':'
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
    mou.pihak_pertama_alamat || mou.cabang_nama || "",
    mou.cabang_telepon ? `Telp/WA: ${mou.cabang_telepon}` : "",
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

  // Garis ganda kop surat diletakkan dinamis di bawah logo maupun teks kop
  const kopBottomY = Math.max(kopTop + 16, kopY + 3);
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.8);
  pdf.line(marginX, kopBottomY, pageWidth - marginX, kopBottomY);
  pdf.setLineWidth(0.25);
  pdf.line(marginX, kopBottomY + 1.3, pageWidth - marginX, kopBottomY + 1.3);

  y = kopBottomY + 11;

  // =========================================================================
  // 2. JUDUL SURAT & NOMOR MOU
  // =========================================================================
  pdf.setFont("times", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(15, 23, 42);
  pdf.text("SURAT PERJANJIAN KERJA SAMA", pageWidth / 2, y, {
    align: "center",
  });
  y += 5.5;

  pdf.setFont("times", "bold");
  pdf.setFontSize(11);
  pdf.text("(MEMORANDUM OF UNDERSTANDING)", pageWidth / 2, y, {
    align: "center",
  });
  y += 5.5;

  pdf.setFont("times", "normal");
  pdf.setFontSize(10.5);
  pdf.setTextColor(55, 65, 81);
  pdf.text(`Nomor: ${mou.nomor_mou}`, pageWidth / 2, y, { align: "center" });
  y += 9;

  // =========================================================================
  // 3. PEMBUKAAN & IDENTITAS PARA PIHAK
  // =========================================================================
  const { hari, tanggal } = formatDayAndDateIndo(mou.tanggal_mou);
  writeParagraph(
    `Pada hari ini, ${hari}, tanggal ${tanggal}, bertempat di ${mou.kota_mou || "Purwokerto"}, yang bertanda tangan di bawah ini:`,
    { justify: true, gapAfter: 4 }
  );

  // PIHAK PERTAMA
  writeParagraph("I.  PIHAK PERTAMA", { bold: true, gapAfter: 2 });
  writeKeyValueRow("Nama", mou.pihak_pertama_nama);
  writeKeyValueRow("Jabatan", mou.pihak_pertama_jabatan || "Owner Kanal Tiga");
  writeKeyValueRow("Instansi", "Kanal Tiga");
  if (mou.pihak_pertama_alamat) {
    writeKeyValueRow("Alamat", mou.pihak_pertama_alamat);
  }
  writeParagraph(
    "Bertindak untuk dan atas nama Kanal Tiga, selanjutnya dalam perjanjian ini disebut sebagai PIHAK PERTAMA.",
    { indent: 6, justify: true, gapAfter: 4.5 }
  );

  // PIHAK KEDUA
  writeParagraph("II. PIHAK KEDUA", { bold: true, gapAfter: 2 });
  writeKeyValueRow("Nama", mou.pihak_kedua_nama);
  writeKeyValueRow("Jabatan", mou.pihak_kedua_jabatan);
  writeKeyValueRow("Instansi / Organisasi", mou.pihak_kedua_instansi);
  if (mou.pihak_kedua_kontak) {
    writeKeyValueRow("No. Telepon / WA", mou.pihak_kedua_kontak);
  }
  if (mou.pihak_kedua_alamat) {
    writeKeyValueRow("Alamat", mou.pihak_kedua_alamat);
  }
  writeParagraph(
    `Bertindak untuk dan atas nama panitia penyelenggara kegiatan "${mou.nama_acara}", selanjutnya dalam perjanjian ini disebut sebagai PIHAK KEDUA.`,
    { indent: 6, justify: true, gapAfter: 4.5 }
  );

  writeParagraph(
    `PIHAK PERTAMA dan PIHAK KEDUA (selanjutnya secara bersama-sama disebut sebagai "Para Pihak") sepakat untuk mengadakan kerja sama sponsorship dan penyediaan peralatan dalam rangka mendukung kegiatan "${mou.nama_acara}" dengan syarat dan ketentuan sebagai berikut:`,
    { justify: true, gapAfter: 4 }
  );

  // =========================================================================
  // 4. PASAL-PASAL PERJANJIAN
  // =========================================================================

  // PASAL 1
  writePasalHeader("Pasal 1", "Ruang Lingkup Kerja Sama");
  writeParagraph(
    "PIHAK PERTAMA bersedia mendukung kegiatan yang diselenggarakan oleh PIHAK KEDUA melalui penyediaan peralatan komunikasi dengan rincian sebagai berikut:",
    { justify: true, gapAfter: 3 }
  );
  writeKeyValueRow("Nama Kegiatan", mou.nama_acara);
  if (mou.lokasi_acara) {
    writeKeyValueRow("Lokasi Kegiatan", mou.lokasi_acara);
  }
  writeKeyValueRow(
    "Periode Penggunaan",
    `${formatDateIndo(mou.tanggal_mulai)} s.d. ${formatDateIndo(mou.tanggal_selesai)}`
  );
  writeKeyValueRow("Rincian Peralatan", mou.daftar_unit_text);

  const nilaiNormal = Math.max(0, Number(mou.nilai_kontraprestasi || 0));
  const nominalBayar = Math.max(0, Number(mou.nominal_dibayar || 0));
  const nilaiSubsidi = Math.max(0, nilaiNormal - nominalBayar);

  if (nilaiNormal > 0) {
    writeKeyValueRow("Nilai Sewa Normal", formatRupiah(nilaiNormal));
    if (nominalBayar === 0) {
      writeKeyValueRow(
        "Skema Sponsorship",
        `Full Sponsor / Bebas Biaya Sewa (Subsidi 100% senilai ${formatRupiah(nilaiNormal)})`
      );
    } else {
      writeKeyValueRow("Nilai Subsidi Sponsor", formatRupiah(nilaiSubsidi));
      writeKeyValueRow("Biaya Dibayar Panitia", formatRupiah(nominalBayar));
    }
  } else if (nominalBayar > 0) {
    writeKeyValueRow("Biaya Kesepakatan", formatRupiah(nominalBayar));
  }
  y += 2;

  // PASAL 2
  writePasalHeader("Pasal 2", "Hak dan Kewajiban Pihak Pertama");
  writeNumberedPoint(
    "1.",
    "PIHAK PERTAMA berkewajiban menyediakan peralatan sebagaimana tercantum pada Pasal 1 dalam kondisi baik, lengkap, dan siap pakai sesuai jadwal serah terima yang disepakati."
  );
  writeNumberedPoint(
    "2.",
    "PIHAK PERTAMA berhak menerima seluruh bentuk kontraprestasi, publikasi, dan benefit sponsorship dari PIHAK KEDUA sebagaimana diatur dalam Pasal 3 perjanjian ini."
  );
  writeNumberedPoint(
    "3.",
    "PIHAK PERTAMA berhak melakukan pemeriksaan kelengkapan dan kondisi seluruh peralatan bersama PIHAK KEDUA pada saat serah terima maupun pengembalian."
  );

  // PASAL 3
  writePasalHeader("Pasal 3", "Hak dan Kewajiban Pihak Kedua");
  writeNumberedPoint(
    "1.",
    "PIHAK KEDUA berhak menggunakan seluruh peralatan yang disediakan oleh PIHAK PERTAMA selama periode kegiatan berlangsung sesuai peruntukannya."
  );

  const benefitLines = parseBulletLines(mou.benefit_sponsor);
  if (benefitLines.length > 0) {
    writeNumberedPoint(
      "2.",
      "Sebagai bentuk kontraprestasi sponsorship, PIHAK KEDUA berkewajiban memenuhi seluruh publikasi dan benefit kepada PIHAK PERTAMA berupa:"
    );
    benefitLines.forEach((bLine, idx) => {
      const letter = `${String.fromCharCode(97 + (idx % 26))}.`;
      writeNumberedPoint(letter, bLine, 7.5);
    });
  } else {
    writeNumberedPoint(
      "2.",
      "PIHAK KEDUA berkewajiban memberikan kontraprestasi dan publikasi sponsorship kepada PIHAK PERTAMA sesuai kesepakatan Para Pihak."
    );
  }

  writeNumberedPoint(
    "3.",
    "PIHAK KEDUA berkewajiban menjaga keamanan, kebersihan, serta kelengkapan seluruh peralatan selama masa peminjaman dan mengembalikannya tepat waktu sesuai periode yang disepakati."
  );
  if (nominalBayar > 0) {
    writeNumberedPoint(
      "4.",
      `PIHAK KEDUA berkewajiban melunasi biaya kesepakatan sebesar ${formatRupiah(nominalBayar)} sesuai jadwal pembayaran yang disepakati bersama PIHAK PERTAMA.`
    );
  }

  // PASAL 4
  writePasalHeader("Pasal 4", "Keterlambatan, Kerusakan, dan Kehilangan");
  writeNumberedPoint(
    "1.",
    "Keterlambatan pengembalian peralatan melebihi batas waktu yang disepakati tanpa persetujuan tertulis dari PIHAK PERTAMA akan dikenakan biaya keterlambatan sesuai tarif sewa harian yang berlaku di Kanal Tiga (dihitung per hari keterlambatan)."
  );
  writeNumberedPoint(
    "2.",
    "Segala bentuk kerusakan peralatan atau kelengkapan akibat kelalaian penggunaan selama masa peminjaman menjadi tanggung jawab penuh PIHAK KEDUA sesuai estimasi biaya perbaikan atau penggantian suku cadang."
  );
  writeNumberedPoint(
    "3.",
    "Apabila terjadi kehilangan unit maupun kelengkapan (baterai, antena, charger, earphone, dan aksesori lainnya), PIHAK KEDUA wajib mengganti sesuai nilai aset unit yang berlaku di Kanal Tiga."
  );

  // PASAL 5
  const extraLines = mou.ketentuan_tambahan
    ? parseBulletLines(mou.ketentuan_tambahan)
    : [];
  writePasalHeader("Pasal 5", "Ketentuan Tambahan & Penyelesaian Perselisihan");
  let p5Idx = 1;
  extraLines.forEach((line) => {
    writeNumberedPoint(`${p5Idx}.`, line);
    p5Idx += 1;
  });
  writeNumberedPoint(
    `${p5Idx}.`,
    "Hal-hal lain yang belum diatur dalam perjanjian ini akan dibicarakan dan disepakati secara musyawarah mufakat oleh Para Pihak."
  );
  writeNumberedPoint(
    `${p5Idx + 1}.`,
    "Apabila di kemudian hari timbul perselisihan dalam pelaksanaan perjanjian ini, Para Pihak sepakat untuk menyelesaikannya terlebih dahulu secara kekeluargaan dan musyawarah mufakat."
  );

  // PASAL 6
  writePasalHeader("Pasal 6", "Penutup");
  writeParagraph(
    "Demikian Surat Perjanjian Kerja Sama (MoU) ini dibuat dengan penuh kesadaran dan itikad baik tanpa adanya paksaan dari pihak mana pun, serta berlaku sejak tanggal ditandatangani oleh Para Pihak dengan masing-masing pihak memperoleh salinan dokumen cetak maupun elektronik yang memiliki kekuatan hukum yang sama.",
    { justify: true, gapAfter: 8 }
  );

  // =========================================================================
  // 5. BLOK TANDA TANGAN (Utuh di Satu Halaman & Anti Tumpang Tindih)
  // =========================================================================
  const leftColCenter = marginX + contentWidth * 0.24;
  const rightColCenter = marginX + contentWidth * 0.76;
  const colMaxW = contentWidth * 0.44;

  pdf.setFont("times", "normal");
  pdf.setFontSize(10.5);
  const instansiLines = pdf.splitTextToSize(
    mou.pihak_kedua_instansi || "Panitia Penyelenggara",
    colMaxW
  ) as string[];
  const p1JabLines = pdf.splitTextToSize(
    mou.pihak_pertama_jabatan || "Owner Kanal Tiga",
    colMaxW
  ) as string[];
  const p2JabLines = pdf.splitTextToSize(
    mou.pihak_kedua_jabatan || "Perwakilan Panitia",
    colMaxW
  ) as string[];

  const extraInstansiH = Math.max(0, instansiLines.length - 1) * 4.8;
  const extraJabH = Math.max(p1JabLines.length, p2JabLines.length) * 4.6;
  ensureSpace(60 + extraInstansiH + extraJabH);

  y += 2;
  pdf.setFont("times", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(17, 24, 39);
  pdf.text(
    `${mou.kota_mou || "Purwokerto"}, ${tanggal}`,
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
  pdf.text("Kanal Tiga", leftColCenter, y, { align: "center" });
  instansiLines.forEach((line, idx) => {
    pdf.text(line, rightColCenter, y + idx * 4.8, { align: "center" });
  });

  // Ruang tanda tangan lega (menyesuaikan tinggi nama instansi)
  y += 26 + extraInstansiH;

  // Nama terang + garis bawah
  pdf.setFont("times", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);

  const p1Name = mou.pihak_pertama_nama || "........................";
  const p2Name = mou.pihak_kedua_nama || "........................";

  pdf.text(p1Name, leftColCenter, y, { align: "center" });
  const p1Width = Math.min(colMaxW, Math.max(38, pdf.getTextWidth(p1Name) + 6));
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.35);
  pdf.line(
    leftColCenter - p1Width / 2,
    y + 1.3,
    leftColCenter + p1Width / 2,
    y + 1.3
  );

  pdf.text(p2Name, rightColCenter, y, { align: "center" });
  const p2Width = Math.min(colMaxW, Math.max(38, pdf.getTextWidth(p2Name) + 6));
  pdf.line(
    rightColCenter - p2Width / 2,
    y + 1.3,
    rightColCenter + p2Width / 2,
    y + 1.3
  );

  y += 5.5;
  pdf.setFont("times", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(55, 65, 81);
  p1JabLines.forEach((line, idx) => {
    pdf.text(line, leftColCenter, y + idx * 4.6, { align: "center" });
  });
  p2JabLines.forEach((line, idx) => {
    pdf.text(line, rightColCenter, y + idx * 4.6, { align: "center" });
  });

  // =========================================================================
  // 6. FOOTER NOMOR HALAMAN DI SETIAP HALAMAN (Times New Roman)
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
    pdf.text(`Kanal Tiga - MoU ${mou.nomor_mou}`, marginX, footerY);
    pdf.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, footerY, {
      align: "right",
    });
  }

  const rawFile = `Kanal Tiga - MoU ${mou.nama_acara} - ${mou.nomor_mou}`;
  const cleanFile = sanitizeMouFilename(rawFile);
  pdf.save(cleanFile.endsWith(".pdf") ? cleanFile : `${cleanFile}.pdf`);
}
