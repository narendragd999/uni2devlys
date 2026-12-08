import mammoth from "mammoth/mammoth.browser.min.js";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { reflowPdfLines } from "./parser.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Reconstruct PDF lines using both Y and X coordinates so two-column rows
 * (e.g. क्रमांक on left and दिनांक on right) and table cells are preserved.
 */
function extractPdfPageLines(items) {
  const rows = [];
  let currentRow = [];
  let lastY = null;

  for (const item of items) {
    if (!item.str) continue;
    const x = item.transform ? item.transform[4] : 0;
    const y = item.transform ? Math.round(item.transform[5]) : null;
    const w = item.width || 0;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentRow.length) rows.push(currentRow);
      currentRow = [];
    }
    currentRow.push({ str: item.str, x, w });
    if (y !== null) lastY = y;
  }
  if (currentRow.length) rows.push(currentRow);

  const pageLines = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let lineStr = "";
    let prevEnd = null;
    let wideGapCount = 0;

    for (const seg of row) {
      if (prevEnd !== null) {
        const gap = seg.x - prevEnd;
        if (gap > 36) {
          wideGapCount++;
          lineStr += " | ";
        } else if (gap > 2) {
          lineStr += " ";
        }
      }
      lineStr += seg.str;
      prevEnd = seg.x + seg.w;
    }

    const trimmed = lineStr.trim();
    if (!trimmed) continue;
    if (wideGapCount >= 2 && !trimmed.startsWith("|")) {
      pageLines.push(`| ${trimmed} |`);
    } else if (wideGapCount === 1 && !trimmed.includes("दिनांक") && !trimmed.includes("fnukad")) {
      pageLines.push(`| ${trimmed} |`);
    } else {
      pageLines.push(trimmed.replace(/\s+\|\s+/g, "    "));
    }
  }
  return pageLines;
}

/**
 * Import a local .docx, .pdf, .html, .htm, .doc, .txt, or .md file offline.
 * Returns { type: "html" | "markdown", content: string }.
 */
export async function importDocumentFile(file) {
  const name = file.name.toLowerCase();

  if (name.endsWith(".docx")) {
    const buf = await file.arrayBuffer();
    const res = await mammoth.convertToHtml({ arrayBuffer: buf });
    return { type: "html", content: res.value };
  }

  if (name.endsWith(".pdf")) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageLines = extractPdfPageLines(tc.items);
      const pageText = reflowPdfLines(pageLines.filter(Boolean).join("\n"));
      if (pageText.trim()) pages.push(pageText);
    }
    const combined = pages.join("\n\n").trim();
    if (!combined) {
      throw new Error(
        "This PDF is a scanned or image-only PDF (no selectable text layer).\n\n" +
        "Quickest way to copy text with Google Lens (Chrome):\n" +
        "1. Open your PDF inside Google Chrome.\n" +
        "2. Right-click on the page and choose 'Search with Google Lens' (or from Chrome's top-right menu).\n" +
        "3. Drag a box over the text you want.\n" +
        "4. Click 'Copy text' in the side panel and paste (Ctrl+V) it here.\n\n" +
        "(Alternative: Open the PDF in MS Word or Google Docs to convert it, then copy & paste.)"
      );
    }
    return { type: "markdown", content: combined };
  }

  if (name.endsWith(".html") || name.endsWith(".htm") || name.endsWith(".doc")) {
    const txt = await file.text();
    if (txt.includes("<html") || txt.includes("<p") || txt.includes("<div")) {
      const doc = new DOMParser().parseFromString(txt, "text/html");
      return { type: "html", content: doc.body ? doc.body.innerHTML : txt };
    }
    return { type: "markdown", content: txt };
  }

  return { type: "markdown", content: await file.text() };
}
