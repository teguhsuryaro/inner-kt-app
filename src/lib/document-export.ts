function sanitizeFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function captureElementJpeg(
  element: HTMLElement,
  options?: { minHeight?: number; fixedWidth?: number }
): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const { toJpeg } = await import("html-to-image");
  const width =
    options?.fixedWidth || element.scrollWidth || element.offsetWidth || 794;
  const rawHeight = element.scrollHeight || element.offsetHeight || 1123;
  const height = options?.minHeight
    ? Math.max(options.minHeight, rawHeight)
    : rawHeight;

  const dataUrl = await toJpeg(element, {
    quality: 0.96,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    width,
    height,
    style: {
      margin: "0",
      transform: "none",
    },
  });

  return { dataUrl, width, height };
}

/**
 * Mengunduh elemen HTML sebagai file gambar JPG beresolusi tinggi.
 * Library html-to-image dimuat secara dinamis (lazy-load) hanya saat dibutuhkan.
 */
export async function downloadElementAsJpg(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const { dataUrl } = await captureElementJpeg(element);
  const link = document.createElement("a");
  const cleanName = sanitizeFilename(filename);
  link.download = cleanName.endsWith(".jpg") ? cleanName : `${cleanName}.jpg`;
  link.href = dataUrl;
  link.click();
}

/**
 * Mengunduh elemen HTML sebagai file PDF A4 portrait yang rapi (mendukung 1 atau multi-halaman).
 * Library jspdf & html-to-image dimuat secara dinamis (lazy-load) agar First Load JS ringan.
 */
export async function downloadElementAsPdf(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const [{ dataUrl, width, height }, { jsPDF }] = await Promise.all([
    captureElementJpeg(element),
    import("jspdf"),
  ]);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const printableWidth = pageWidth - margin * 2;
  const printableHeight = pageHeight - margin * 2;

  const imgHeightMm = (height * printableWidth) / width;

  if (imgHeightMm <= printableHeight) {
    pdf.addImage(
      dataUrl,
      "JPEG",
      margin,
      margin,
      printableWidth,
      imgHeightMm,
      undefined,
      "FAST"
    );
  } else {
    let heightLeft = imgHeightMm;
    let position = margin;

    pdf.addImage(
      dataUrl,
      "JPEG",
      margin,
      position,
      printableWidth,
      imgHeightMm,
      undefined,
      "FAST"
    );
    heightLeft -= printableHeight;

    while (heightLeft > 0) {
      position = margin - (imgHeightMm - heightLeft);
      pdf.addPage();
      pdf.addImage(
        dataUrl,
        "JPEG",
        margin,
        position,
        printableWidth,
        imgHeightMm,
        undefined,
        "FAST"
      );
      heightLeft -= printableHeight;
    }
  }

  const cleanName = sanitizeFilename(filename);
  pdf.save(cleanName.endsWith(".pdf") ? cleanName : `${cleanName}.pdf`);
}

export interface NotaPdfNotesOptions {
  kodePemesanan: string;
  namaEvent?: string | null;
  cabangNama?: string | null;
  cabangKontak?: string | null;
  notes: string[];
  policyUrl: string;
  downloaderStamp?: string;
}

/**
 * Mengunduh Nota A4 tunggal sebagai gambar JPG tajam (rasio A4 794x1123 @2x = 1588x2246 px).
 */
export async function downloadNotaA4Jpg(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const { dataUrl } = await captureElementJpeg(element, {
    fixedWidth: 794,
    minHeight: 1123,
  });
  const link = document.createElement("a");
  const cleanName = sanitizeFilename(filename);
  link.download = cleanName.endsWith(".jpg") ? cleanName : `${cleanName}.jpg`;
  link.href = dataUrl;
  link.click();
}

/**
 * Mengunduh Nota A4 2 halaman sebagai file PDF:
 * - Halaman 1: Nota Penyewaan A4 (full-bleed A4 dari elemen HTML).
 * - Halaman 2: Notes / Syarat & Ketentuan dalam teks vektor jsPDF dengan link biru aktif (dapat diklik).
 */
export async function downloadNotaA4Pdf(
  element: HTMLElement,
  filename: string,
  options: NotaPdfNotesOptions
): Promise<void> {
  const [{ dataUrl, width, height }, { jsPDF }] = await Promise.all([
    captureElementJpeg(element, { fixedWidth: 794, minHeight: 1123 }),
    import("jspdf"),
  ]);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth(); // 210 mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // 297 mm

  // Halaman 1: Nota A4
  const imgHeightMm = (height * pageWidth) / width;

  if (imgHeightMm <= pageHeight + 1) {
    pdf.addImage(
      dataUrl,
      "JPEG",
      0,
      0,
      pageWidth,
      Math.min(imgHeightMm, pageHeight),
      undefined,
      "FAST"
    );
  } else if (imgHeightMm <= pageHeight * 1.18) {
    // Jika hanya sedikit melebihi tinggi A4, fit proporsional di 1 halaman A4
    const scale = pageHeight / imgHeightMm;
    const renderW = pageWidth * scale;
    const offsetX = (pageWidth - renderW) / 2;
    pdf.addImage(
      dataUrl,
      "JPEG",
      offsetX,
      0,
      renderW,
      pageHeight,
      undefined,
      "FAST"
    );
  } else {
    // Jika item sangat panjang, pecah rapi ke halaman lanjutan
    let heightLeft = imgHeightMm;
    let position = 0;

    pdf.addImage(
      dataUrl,
      "JPEG",
      0,
      position,
      pageWidth,
      imgHeightMm,
      undefined,
      "FAST"
    );
    heightLeft -= pageHeight;

    while (heightLeft > 1) {
      position = -(imgHeightMm - heightLeft);
      pdf.addPage();
      pdf.addImage(
        dataUrl,
        "JPEG",
        0,
        position,
        pageWidth,
        imgHeightMm,
        undefined,
        "FAST"
      );
      heightLeft -= pageHeight;
    }
  }

  // Halaman 2 (atau halaman terakhir): Notes / Syarat & Ketentuan (Vektor Native jsPDF)
  pdf.addPage();
  const totalPages = pdf.getNumberOfPages();

  // Brand Accent Bar Tipis & Tenang (#1E293B 80% + #D97706 20%)
  pdf.setFillColor(30, 41, 59);
  pdf.rect(0, 0, pageWidth * 0.8, 1.8, "F");
  pdf.setFillColor(217, 119, 6);
  pdf.rect(pageWidth * 0.8, 0, pageWidth * 0.2, 1.8, "F");

  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  let y = 18;

  // Header Halaman Notes
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(15, 23, 42);
  pdf.text("KANAL TIGA", marginX, y);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`NOTA #${options.kodePemesanan}`, pageWidth - marginX, y, {
    align: "right",
  });

  y += 5.5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    options.cabangNama
      ? `${options.cabangNama} — Syarat & Ketentuan Penyewaan`
      : "Syarat & Ketentuan Penyewaan",
    marginX,
    y
  );

  if (options.namaEvent) {
    const truncatedEvent =
      options.namaEvent.length > 48
        ? `${options.namaEvent.slice(0, 45)}...`
        : options.namaEvent;
    pdf.text(truncatedEvent, pageWidth - marginX, y, { align: "right" });
  }

  y += 5;
  pdf.setDrawColor(226, 232, 240);
  pdf.setLineWidth(0.4);
  pdf.line(marginX, y, pageWidth - marginX, y);

  // Judul Bagian Notes
  y += 12;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.setTextColor(31, 41, 55);
  pdf.text("Notes / Syarat & Ketentuan", marginX, y);

  y += 6.5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    "Mohon perhatikan ketentuan penyewaan peralatan Kanal Tiga berikut ini:",
    marginX,
    y
  );

  y += 10;

  // Daftar Poin Bernomor
  const numberColWidth = 8;
  const textColWidth = contentWidth - numberColWidth;

  options.notes.forEach((note, idx) => {
    const numLabel = `${idx + 1}.`;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(31, 41, 55);
    pdf.text(numLabel, marginX, y);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(51, 65, 85);
    const wrapped = pdf.splitTextToSize(note, textColWidth) as string[];
    pdf.text(wrapped, marginX + numberColWidth, y, { lineHeightFactor: 1.45 });

    y += wrapped.length * 5.2 + 4.5;
  });

  // Poin Terakhir: Link Kebijakan & Privasi (Biru & 100% Bisa Diklik)
  const lastNum = `${options.notes.length + 1}.`;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(31, 41, 55);
  pdf.text(lastNum, marginX, y);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(51, 65, 85);
  const introLinkText =
    "Untuk membaca syarat, ketentuan, dan kebijakan privasi lengkap silakan kunjungi halaman berikut:";
  const wrappedIntro = pdf.splitTextToSize(
    introLinkText,
    textColWidth
  ) as string[];
  pdf.text(wrappedIntro, marginX + numberColWidth, y, {
    lineHeightFactor: 1.45,
  });
  y += wrappedIntro.length * 5.2 + 1.5;

  // Render clickable blue underlined URL (tenang & resmi)
  const linkX = marginX + numberColWidth;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(29, 78, 216);
  pdf.textWithLink(options.policyUrl, linkX, y, { url: options.policyUrl });
  const linkWidth = pdf.getTextWidth(options.policyUrl);
  pdf.setDrawColor(29, 78, 216);
  pdf.setLineWidth(0.28);
  pdf.line(linkX, y + 1.1, linkX + linkWidth, y + 1.1);

  y += 14;

  // Kotak Info Kontak Cabang
  if (options.cabangKontak || options.cabangNama) {
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(marginX, y, contentWidth, 20, 2.5, 2.5, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(31, 41, 55);
    pdf.text("Butuh Bantuan atau Perpanjangan Sewa?", marginX + 5, y + 7.5);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    const contactLine = options.cabangKontak
      ? `Hubungi ${options.cabangNama || "Kanal Tiga"} melalui Telp/WA: ${options.cabangKontak}`
      : `Hubungi admin ${options.cabangNama || "Kanal Tiga"} sebelum batas waktu pengembalian berakhir.`;
    pdf.text(contactLine, marginX + 5, y + 14);
  }

  // Footer Halaman 2
  const footerY = pageHeight - 16;
  pdf.setDrawColor(226, 232, 240);
  pdf.setLineWidth(0.35);
  pdf.line(marginX, footerY - 5, pageWidth - marginX, footerY - 5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    options.downloaderStamp || "Dokumen resmi dicetak dari sistem Kanal Tiga",
    marginX,
    footerY
  );
  pdf.text(`Halaman ${totalPages} dari ${totalPages}`, pageWidth - marginX, footerY, {
    align: "right",
  });

  const cleanName = sanitizeFilename(filename);
  pdf.save(cleanName.endsWith(".pdf") ? cleanName : `${cleanName}.pdf`);
}
