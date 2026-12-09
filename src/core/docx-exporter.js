import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType
} from "docx";
import { isLikelyDevlysText } from "./devlys-converter.js";
import { getParagraphFormatting, isDuplicateTopRefBlock, parseInlineMarkdown, parseRichHtml, splitRefDateLineRuns, stripLeadingSpacesFromRuns } from "./parser.js";

function parsePtSize(customSize, fallbackPt) {
  if (!customSize) return fallbackPt;
  const n = parseFloat(String(customSize));
  return Number.isFinite(n) && n > 0 ? n : fallbackPt;
}

function makeTextRuns(runs, hFont, eFont, hSize, eSize, forceBold = false) {
  return runs.map(r => {
    if (r.isBreak) return new TextRun({ break: 1 });
    if (r.isImage && r.src && r.src.startsWith("data:image/")) {
      return new ImageRun({
        data: dataUrlToUint8Array(r.src),
        transformation: { width: r.width || 130, height: r.height || 55 },
        type: r.src.startsWith("data:image/jpeg") ? "jpg" : "png"
      });
    }
    const f = r.customFont || (r.isHindi ? hFont : eFont);
    const pt = parsePtSize(r.customSize, r.isHindi ? hSize : eSize);
    return new TextRun({
      text: r.text,
      font: { ascii: f, hAnsi: f, cs: f, eastAsia: f },
      size: Math.round(pt * 2),
      bold: forceBold || Boolean(r.bold),
      italics: Boolean(r.italic),
      underline: r.underline ? {} : undefined,
      color: r.color ? r.color.replace("#", "") : undefined,
      shading: r.bgColor ? { type: ShadingType.CLEAR, fill: r.bgColor.replace("#", "") } : undefined
    });
  });
}

function mapAlignment(align) {
  if (align === "center") return AlignmentType.CENTER;
  if (align === "justify") return AlignmentType.JUSTIFIED;
  if (align === "right") return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function dataUrlToUint8Array(dataUrl) {
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function getImageDimensions(dataUrl, targetWidthPx) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > 0 ? img.height / img.width : 0.4;
      resolve({ width: targetWidthPx, height: Math.max(20, Math.round(targetWidthPx * ratio)) });
    };
    img.onerror = () => resolve({ width: targetWidthPx, height: Math.round(targetWidthPx * 0.4) });
    img.src = dataUrl;
  });
}

const NONE_EDGE = { style: BorderStyle.NONE, size: 0, color: "auto" };

const NO_BORDER = {
  top: NONE_EDGE,
  bottom: NONE_EDGE,
  left: NONE_EDGE,
  right: NONE_EDGE
};

const NO_TABLE_BORDERS = {
  ...NO_BORDER,
  insideHorizontal: NONE_EDGE,
  insideVertical: NONE_EDGE
};

export async function generateDocxBlob({
  blocks,
  hFont,
  eFont,
  hSize,
  eSize,
  hdrHtml = "",
  ftrHtml = "",
  kramankText = "",
  dinankText = "",
  logoDataUrl = "",
  logoWidth = 140,
  refOpts = {},
  marginsMm = { top: 15, bottom: 20, left: 18, right: 18 }
}) {
  const children = [];
  const lineSpacingVal = Math.round((parseFloat(refOpts.lineSpacing) || 1.15) * 240);
  const contentWidthDxa = Math.max(
    4000,
    Math.round((210 - (marginsMm.left ?? 18) - (marginsMm.right ?? 18)) * 56.6929)
  );

  // Ref / Date row
  if ((kramankText && kramankText.trim()) || (dinankText && dinankText.trim())) {
    const rBold = Boolean(refOpts.bold);
    const rSize = refOpts.size || hSize;
    const leftRuns = kramankText.trim()
      ? makeTextRuns(parseInlineMarkdown(kramankText.trim(), rBold, isLikelyDevlysText(kramankText)), hFont, eFont, rSize, Math.max(9, rSize - 2))
      : [new TextRun("")];
    const rightRuns = dinankText.trim()
      ? makeTextRuns(parseInlineMarkdown(dinankText.trim(), rBold, isLikelyDevlysText(dinankText)), hFont, eFont, rSize, Math.max(9, rSize - 2))
      : [new TextRun("")];
    const bottomBorder = refOpts.line
      ? { style: BorderStyle.SINGLE, size: 6, color: "334155" }
      : NONE_EDGE;
    const halfDxa = Math.floor(contentWidthDxa / 2);
    const refCellMargins = { top: 0, bottom: refOpts.line ? 60 : 0, left: 0, right: 0 };

    children.push(
      new Table({
        width: { size: contentWidthDxa, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [halfDxa, contentWidthDxa - halfDxa],
        borders: { ...NO_TABLE_BORDERS, bottom: bottomBorder },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: { ...NO_BORDER, bottom: bottomBorder },
                margins: refCellMargins,
                width: { size: halfDxa, type: WidthType.DXA },
                children: [new Paragraph({ alignment: AlignmentType.LEFT, children: leftRuns })]
              }),
              new TableCell({
                borders: { ...NO_BORDER, bottom: bottomBorder },
                margins: refCellMargins,
                width: { size: contentWidthDxa - halfDxa, type: WidthType.DXA },
                children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: rightRuns })]
              })
            ]
          })
        ]
      }),
      new Paragraph({ spacing: { after: 120 }, children: [] })
    );
  }

  let listInstanceCounter = 0;
  const numberingConfigs = [];

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];

    if (blk.kind === "hr") {
      children.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "64748b" } },
          spacing: { before: 120, after: 120 },
          children: []
        })
      );
      continue;
    }

    if (blk.kind === "ol_item" || blk.kind === "ul_item") {
      const isOl = blk.kind === "ol_item";
      const prevPlain = i > 0 && blocks[i - 1]?.lines
        ? blocks[i - 1].lines.map(l => l.map(r => (r.isBreak ? "" : r.text)).join("")).join(" ").trim()
        : "";
      const isAfterRef = /^(?:संदर्भ\s*[:\-–]?|lanHkZ\s*[:\-–]?)/i.test(prevPlain);
      const listLeftTwips = isAfterRef ? 1080 : 720;
      const refName = `list-${++listInstanceCounter}`;
      if (isOl) {
        numberingConfigs.push({
          reference: refName,
          levels: [{
            level: 0,
            format: LevelFormat.DECIMAL,
            text: "%1.",
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: listLeftTwips, hanging: 360 } } }
          }]
        });
      }
      while (i < blocks.length && blocks[i].kind === blk.kind) {
        const lineChildren = [];
        blocks[i].lines.forEach((l, lIdx) => {
          if (lIdx > 0) lineChildren.push(new TextRun({ break: 1 }));
          lineChildren.push(...makeTextRuns(l, hFont, eFont, hSize, eSize));
        });
        children.push(
          new Paragraph({
            numbering: isOl ? { reference: refName, level: 0 } : undefined,
            bullet: !isOl ? { level: 0 } : undefined,
            spacing: { after: 0, line: lineSpacingVal },
            children: lineChildren
          })
        );
        i++;
      }
      i--;
      continue;
    }

    if (blk.kind === "table") {
      if (i === 0 && isDuplicateTopRefBlock(blk, kramankText, dinankText)) continue;
      const rows = blk.tableRows.map((row, rIdx) => {
        const isHdr = blk.hasHeader && rIdx === 0;
        return new TableRow({
          tableHeader: isHdr,
          cantSplit: true,
          children: row.map(cell =>
            new TableCell({
              verticalAlign: VerticalAlign.TOP,
              shading: isHdr ? { type: ShadingType.CLEAR, fill: "f1f5f9" } : undefined,
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: cell.length
                    ? makeTextRuns(cell, hFont, eFont, hSize, eSize, isHdr)
                    : [new TextRun("")]
                })
              ]
            })
          )
        });
      });
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows
        }),
        new Paragraph({ spacing: { after: 120 }, children: [] })
      );
      continue;
    }

    if (i < 3) {
      if (i === 0 && isDuplicateTopRefBlock(blk, kramankText, dinankText)) continue;
      const splitRef = splitRefDateLineRuns(blk);
      if (splitRef) {
        const leftColDxa = Math.round(contentWidthDxa * 0.58);
        const rightColDxa = contentWidthDxa - leftColDxa;
        children.push(
          new Table({
            width: { size: contentWidthDxa, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [leftColDxa, rightColDxa],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    borders: NO_BORDER,
                    margins: { top: 0, bottom: 80, left: 0, right: 0 },
                    width: { size: leftColDxa, type: WidthType.DXA },
                    children: [new Paragraph({ alignment: AlignmentType.LEFT, children: makeTextRuns(splitRef.leftRuns, hFont, eFont, hSize, eSize) })]
                  }),
                  new TableCell({
                    borders: NO_BORDER,
                    margins: { top: 0, bottom: 80, left: 0, right: 0 },
                    width: { size: rightColDxa, type: WidthType.DXA },
                    children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: makeTextRuns(splitRef.rightRuns, hFont, eFont, hSize, eSize) })]
                  })
                ]
              })
            ]
          })
        );
        continue;
      }
    }

    if (blk.isBlank) {
      children.push(
        new Paragraph({
          spacing: { before: 0, after: 0, line: lineSpacingVal },
          children: []
        })
      );
      continue;
    }

    const fmt = getParagraphFormatting(blk, i > 0 ? blocks[i - 1] : null);
    const linesForDocx = fmt.stripLeadingNbsp > 0
      ? blk.lines.map((l, idx) => (idx === 0 ? stripLeadingSpacesFromRuns(l, fmt.stripLeadingNbsp) : l))
      : blk.lines;
    const pRuns = [];
    linesForDocx.forEach((l, lIdx) => {
      if (lIdx > 0) pRuns.push(new TextRun({ break: 1 }));
      pRuns.push(...makeTextRuns(l, hFont, eFont, hSize, eSize, blk.kind === "heading"));
    });
    let pIndent;
    if (fmt.align === "right") {
      pIndent = { left: 4680 };
    } else if (fmt.indentPt > 0 || fmt.firstLinePt > 0) {
      pIndent = {
        ...(fmt.indentPt > 0 ? { left: Math.round(fmt.indentPt * 20) } : {}),
        ...(fmt.firstLinePt > 0 ? { firstLine: Math.round(fmt.firstLinePt * 20) } : {})
      };
    }
    children.push(
      new Paragraph({
        alignment: mapAlignment(fmt.align),
        indent: pIndent,
        spacing: {
          before: Math.round(fmt.beforePt * 20),
          after: Math.round(fmt.afterPt * 20),
          line: fmt.lineHeight ? Math.round(fmt.lineHeight * 240) : lineSpacingVal
        },
        children: pRuns
      })
    );
  }

  // Native Word Header
  const flattenBlockLines = (blk) => {
    if (blk.lines) return blk.lines;
    if (blk.kind === "table" && blk.tableRows) return blk.tableRows.map(row => row.flat());
    return [];
  };
  const headerChildren = [];
  const hdrLineEnabled = refOpts.hdrLine !== false;
  const hdrLineVal = Math.round((parseFloat(refOpts.hdrLineHeight) || 1.25) * 240);
  const hdrBtm = hdrLineEnabled ? { style: BorderStyle.SINGLE, size: 12, color: "000000" } : NONE_EDGE;
  const hdrTmp = new DOMParser().parseFromString(hdrHtml || "", "text/html");
  const hasHdrText = ((hdrTmp.body && hdrTmp.body.textContent) || "").trim().length > 0;
  if (hasHdrText || logoDataUrl) {
    const hdrParagraphs = [];
    if (hasHdrText) {
      const hdrBlocks = parseRichHtml(hdrHtml, "auto");
      const anyBold = hdrBlocks.some(b => flattenBlockLines(b).some(l => l.some(r => r.bold)));
      hdrBlocks.forEach(b => {
        const runs = [];
        flattenBlockLines(b).forEach((l, idx) => {
          if (idx > 0) runs.push(new TextRun({ break: 1 }));
          runs.push(...makeTextRuns(l, hFont, eFont, hSize, eSize, !anyBold));
        });
        hdrParagraphs.push(new Paragraph({
          alignment: mapAlignment(b.align || "center"),
          spacing: { line: hdrLineVal, after: 40 },
          children: runs
        }));
      });
    }
    if (logoDataUrl) {
      const dims = await getImageDimensions(logoDataUrl, logoWidth);
      const imgType = /^data:image\/jpe?g/i.test(logoDataUrl) ? "jpg" : "png";
      const imgRun = new ImageRun({
        data: dataUrlToUint8Array(logoDataUrl),
        transformation: { width: dims.width, height: dims.height },
        type: imgType
      });
      const logoColDxa = Math.min(
        Math.round(contentWidthDxa * 0.45),
        Math.max(1400, Math.round((dims.width + 14) * 15))
      );
      const textColDxa = contentWidthDxa - logoColDxa;
      headerChildren.push(
        new Table({
          width: { size: contentWidthDxa, type: WidthType.DXA },
          layout: TableLayoutType.FIXED,
          columnWidths: [logoColDxa, textColDxa],
          borders: { ...NO_TABLE_BORDERS, bottom: hdrBtm },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: { ...NO_BORDER, bottom: hdrBtm },
                  margins: { top: 0, bottom: hdrLineEnabled ? 80 : 0, left: 0, right: 120 },
                  verticalAlign: VerticalAlign.CENTER,
                  width: { size: logoColDxa, type: WidthType.DXA },
                  children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: [imgRun] })]
                }),
                new TableCell({
                  borders: { ...NO_BORDER, bottom: hdrBtm },
                  margins: { top: 0, bottom: hdrLineEnabled ? 80 : 0, left: 0, right: 0 },
                  verticalAlign: VerticalAlign.CENTER,
                  width: { size: textColDxa, type: WidthType.DXA },
                  children: hdrParagraphs.length ? hdrParagraphs : [new Paragraph({ children: [] })]
                })
              ]
            })
          ]
        })
      );
    } else {
      const last = hdrParagraphs[hdrParagraphs.length - 1];
      if (last) {
        headerChildren.push(...hdrParagraphs.slice(0, -1));
        headerChildren.push(
          new Table({
            width: { size: contentWidthDxa, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [contentWidthDxa],
            borders: { ...NO_TABLE_BORDERS, bottom: hdrBtm },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    borders: { ...NO_BORDER, bottom: hdrBtm },
                    margins: { top: 0, bottom: hdrLineEnabled ? 80 : 0, left: 0, right: 0 },
                    width: { size: contentWidthDxa, type: WidthType.DXA },
                    children: [last]
                  })
                ]
              })
            ]
          })
        );
      }
    }
    // Word 2010 requires <w:hdr> to end with a <w:p> after any <w:tbl>
    headerChildren.push(new Paragraph({ spacing: { before: 0, after: 0, line: 240 }, children: [] }));
  }

  // Native Word Footer
  const footerChildren = [];
  const ftrLineEnabled = refOpts.ftrLine !== false;
  const ftrLineVal = Math.round((parseFloat(refOpts.ftrLineHeight) || 1.25) * 240);
  const ftrTmp = new DOMParser().parseFromString(ftrHtml || "", "text/html");
  const hasFtrText = ((ftrTmp.body && ftrTmp.body.textContent) || "").trim().length > 0;
  if (hasFtrText) {
    const ftrBlocks = parseRichHtml(ftrHtml, "auto");
    ftrBlocks.forEach((b, bIdx) => {
      const runs = [];
      flattenBlockLines(b).forEach((l, idx) => {
        if (idx > 0) runs.push(new TextRun({ break: 1 }));
        runs.push(...makeTextRuns(l, hFont, eFont, Math.max(10, hSize - 2), Math.max(9, eSize - 2)));
      });
      footerChildren.push(new Paragraph({
        alignment: mapAlignment(b.align || "center"),
        border: bIdx === 0 && ftrLineEnabled ? { top: { style: BorderStyle.SINGLE, size: 6, color: "64748b" } } : undefined,
        spacing: { line: ftrLineVal, before: bIdx === 0 ? 80 : 0, after: 40 },
        children: runs
      }));
    });
  }

  const mmToTwip = (mm) => Math.round((Number(mm) || 15) * 56.6929);
  const mTop = headerChildren.length ? Math.max(mmToTwip(marginsMm.top), 2100) : mmToTwip(marginsMm.top);
  const mBot = footerChildren.length ? Math.max(mmToTwip(marginsMm.bottom), 1250) : mmToTwip(marginsMm.bottom);

  const doc = new Document({
    numbering: { config: numberingConfigs },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 in twips
            margin: {
              top: mTop,
              bottom: mBot,
              left: mmToTwip(marginsMm.left),
              right: mmToTwip(marginsMm.right),
              header: 450,
              footer: 450
            }
          }
        },
        headers: headerChildren.length ? { default: new Header({ children: headerChildren }) } : undefined,
        footers: footerChildren.length ? { default: new Footer({ children: footerChildren }) } : undefined,
        children: children.length ? children : [new Paragraph({ children: [] })]
      }
    ]
  });

  return Packer.toBlob(doc);
}
