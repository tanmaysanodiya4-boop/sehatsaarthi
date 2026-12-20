"use client";

/**
 * Reusable browser-only OCR helper using Tesseract.js (EN + Hindi) and pdfjs-dist.
 * Privacy-first: files never leave the user's device.
 * Shared by Bill Checker (/bill-check) and Medical Report Summarizer.
 */

export type OcrLanguage = "eng" | "hin" | "eng+hin";

export interface OcrOptions {
  lang?: OcrLanguage;
  maxPdfPages?: number;
  onProgress?: (percent: number, status: string) => void;
}

export interface OcrResult {
  text: string;
  confidence: number;
  pagesProcessed: number;
  method: "text" | "pdf-text" | "ocr-image" | "ocr-pdf";
}

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB safety limit

async function recognizeBlobWithTesseract(
  source: File | Blob | HTMLCanvasElement,
  lang: OcrLanguage,
  onProgress?: (percent: number, status: string) => void
): Promise<{ text: string; confidence: number }> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(lang, 1, {
    logger: (m) => {
      if (onProgress && typeof m.progress === "number") {
        onProgress(Math.round(m.progress * 100), m.status ?? "recognizing");
      }
    },
  });

  try {
    const result = await worker.recognize(source);
    return {
      text: result.data.text?.trim() ?? "",
      confidence: Math.round(result.data.confidence ?? 0),
    };
  } finally {
    await worker.terminate();
  }
}

async function extractFromPdf(
  file: File,
  lang: OcrLanguage,
  maxPdfPages: number,
  onProgress?: (percent: number, status: string) => void
): Promise<OcrResult> {
  onProgress?.(5, "loading pdf");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const totalPages = Math.min(doc.numPages, maxPdfPages);

  // First try native text extraction (instant for digital hospital PDFs)
  const nativePages: string[] = [];
  for (let p = 1; p <= totalPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (pageText) nativePages.push(pageText);
  }

  const combinedNative = nativePages.join("\n").trim();
  if (combinedNative.length >= 40) {
    onProgress?.(100, "done");
    return {
      text: combinedNative,
      confidence: 98,
      pagesProcessed: totalPages,
      method: "pdf-text",
    };
  }

  // Fallback for scanned PDFs: render pages to canvas and OCR in-browser
  const ocrTexts: string[] = [];
  let confSum = 0;

  for (let p = 1; p <= totalPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    await page.render({ canvasContext: ctx, canvas, viewport }).promise;

    const pageRes = await recognizeBlobWithTesseract(
      canvas,
      lang,
      (pct, status) => {
        const overall = Math.round(((p - 1 + pct / 100) / totalPages) * 100);
        onProgress?.(overall, `page ${p}/${totalPages}: ${status}`);
      }
    );

    if (pageRes.text) {
      ocrTexts.push(pageRes.text);
      confSum += pageRes.confidence;
    }
  }

  return {
    text: ocrTexts.join("\n").trim(),
    confidence:
      ocrTexts.length > 0 ? Math.round(confSum / ocrTexts.length) : 0,
    pagesProcessed: totalPages,
    method: "ocr-pdf",
  };
}

/**
 * Extracts text from an uploaded image, PDF, or text file strictly in-browser.
 */
export async function extractTextFromFile(
  file: File,
  options: OcrOptions = {}
): Promise<OcrResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("File is too large (max 15 MB).");
  }

  const lang = options.lang ?? "eng+hin";
  const maxPdfPages = options.maxPdfPages ?? 3;
  const name = file.name.toLowerCase();

  if (file.type === "text/plain" || name.endsWith(".txt")) {
    options.onProgress?.(100, "done");
    return {
      text: (await file.text()).trim(),
      confidence: 100,
      pagesProcessed: 1,
      method: "text",
    };
  }

  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    return extractFromPdf(file, lang, maxPdfPages, options.onProgress);
  }

  if (
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|bmp|gif)$/i.test(name)
  ) {
    const res = await recognizeBlobWithTesseract(
      file,
      lang,
      options.onProgress
    );
    return {
      text: res.text,
      confidence: res.confidence,
      pagesProcessed: 1,
      method: "ocr-image",
    };
  }

  throw new Error(
    "Unsupported file type. Please upload an image (PNG/JPG/WEBP), PDF, or TXT."
  );
}
