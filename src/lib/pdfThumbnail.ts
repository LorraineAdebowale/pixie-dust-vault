// Render the first page of a PDF File into a JPEG Blob for use as a thumbnail.
// Uses pdfjs-dist with a Vite-friendly worker import.
import * as pdfjsLib from 'pdfjs-dist';
// @ts-expect-error - Vite ?url import for the worker bundle
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export async function generatePdfThumbnail(
  file: File,
  maxWidth = 600
): Promise<Blob | null> {
  try {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2, maxWidth / baseViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White background — most PDFs are designed for white paper.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
    );
  } catch (e) {
    console.warn('PDF thumbnail generation failed', e);
    return null;
  }
}
