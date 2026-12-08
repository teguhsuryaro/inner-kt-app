function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function captureElementJpeg(element: HTMLElement): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const { toJpeg } = await import("html-to-image");
  const width = element.scrollWidth || element.offsetWidth || 760;
  const height = element.scrollHeight || element.offsetHeight || 1000;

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
