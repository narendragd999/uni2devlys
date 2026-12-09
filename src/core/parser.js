import {
  cleanUnicodeText,
  convertDevanagariRun,
  convertDevlysToUnicode,
  isLikelyDevlysText,
  splitDevlysPdfRuns,
  splitHindiEnglishRuns
} from "./devlys-converter.js";

const INLINE_MD_RE = /(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`|<u>[^<\n]+?<\/u>|\[eng\][^\]\n]+?\[\/eng\])/gi;
const SIG_START_RE = /^(?:Hkonh;k?(?=$|[\s,])|Yours\s+(?:faithfully|sincerely)\b|Sincerely\b|¼|\([^)]{2,40}\)$|,ukfyLV\s+de\s+çksxzkej|एनालिस्ट\s+कम\s+प्रोग्रामर|çHkkjh\s+vf\/kdkjh|प्रभारी\s+अधिकारी|v\/kksgLrk\{kjdrkZ|अधोहस्ताक्षरकर्ता)/i;
const SIG_STOP_RE = /^(?:izfrfyfi|layXu|uksV|Copy\s+to|Encl\.?)(?=$|[\s:])/i;
const CENTER_TITLE_RE = /^(?:dk;kZy;\s+vkns'k|dk;kZy;\s+i=|dk;kZy;\s+Kkiu|dk;kZy;\s+ifji=)\s*$/i;

export function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/  /g, "&nbsp;&nbsp;");
}

export function parseInlineMarkdown(line, baseBold = false, devlysMode = false, forceAllDevlys = false) {
  const runs = [];
  let pos = 0;
  INLINE_MD_RE.lastIndex = 0;
  let m;
  while ((m = INLINE_MD_RE.exec(line)) !== null) {
    if (m.index > pos) runs.push(...splitHindiEnglishRuns(line.slice(pos, m.index), baseBold, false, false, devlysMode, forceAllDevlys));
    const tok = m[1];
    if (tok.startsWith("**") && tok.endsWith("**")) runs.push(...splitHindiEnglishRuns(tok.slice(2, -2), true, false, false, devlysMode, forceAllDevlys));
    else if (tok.startsWith("*") && tok.endsWith("*")) runs.push(...splitHindiEnglishRuns(tok.slice(1, -1), baseBold, true, false, devlysMode, forceAllDevlys));
    else if (tok.startsWith("`") && tok.endsWith("`")) runs.push(...splitHindiEnglishRuns(tok.slice(1, -1), baseBold, false, false, devlysMode, forceAllDevlys));
    else if (tok.startsWith("<u>") && tok.endsWith("</u>")) runs.push(...splitHindiEnglishRuns(tok.slice(3, -4), baseBold, false, true, devlysMode, forceAllDevlys));
    else if (tok.toLowerCase().startsWith("[eng]") && tok.toLowerCase().endsWith("[/eng]")) runs.push({ text: tok.slice(5, -6), isHindi: false, bold: baseBold, italic: false, underline: false });
    pos = m.index + tok.length;
  }
  if (pos < line.length) runs.push(...splitHindiEnglishRuns(line.slice(pos), baseBold, false, false, devlysMode, forceAllDevlys));
  return runs;
}

const DIGITAL_SIG_PLACEHOLDER_RE = /^[(\[;]*\s*(?:डिजिटल\s*हस्ताक्षर|fMftVy\s*gLrk\{kj|Digital\s*Signature(?:\s*Space)?|e-?Sign(?:\s*Space)?)\s*(?:द्ध|[)\]।;])*$/i;

export function applySignatureAlignment(blocks, { autoJustify = true, autoSig = true } = {}) {
  const cleaned = blocks.filter(blk => {
    if ((blk.kind === "paragraph" || blk.kind === "heading") && blk.lines && blk.lines.length) {
      const fullText = blk.lines.map(l => l.map(r => r.text).join("")).join(" ").trim();
      if (DIGITAL_SIG_PLACEHOLDER_RE.test(fullText)) return false;
    }
    return true;
  });
  let seenCopyTo = false;
  for (let i = 0; i < cleaned.length; i++) {
    const blk = cleaned[i];
    if ((blk.kind === "paragraph" || blk.kind === "heading") && blk.lines && blk.lines.length) {
      const firstLine = blk.lines[0].map(r => r.text).join("").trim();
      const fullText = blk.lines.map(l => l.map(r => r.text).join("")).join(" ").trim();
      if (/^(?:प्रतिलिपि|izfrfyfi)/i.test(firstLine)) seenCopyTo = true;
      const isTrailingCopySig = seenCopyTo && i >= cleaned.length - 3 && blk.lines.length >= 2 && blk.lines.length <= 5 && blk.lines.every(l => l.map(r => r.text).join("").trim().length <= 65) && !/[।.]$/.test(fullText);
      if (CENTER_TITLE_RE.test(fullText)) {
        blk.align = "center";
        blk.lines.forEach(l => l.forEach(r => { r.bold = true; r.underline = true; }));
      } else if (autoSig && (SIG_START_RE.test(firstLine) || isTrailingCopySig)) {
        if (!blk.align) blk.align = "right";
        if (blk.lines.length < 2) {
          for (let j = i + 1; j < cleaned.length && j <= i + 3; j++) {
            const nxt = cleaned[j];
            if (nxt.isBlank) continue;
            if ((nxt.kind !== "paragraph" && nxt.kind !== "heading") || !nxt.lines || !nxt.lines.length) break;
            const hasImg = nxt.lines.some(l => l.some(r => r.isImage));
            if (nxt.align && nxt.align !== "right") break;
            const nxtFirst = nxt.lines[0].map(r => r.text).join("").trim();
            if (!hasImg && (SIG_STOP_RE.test(nxtFirst) || nxtFirst.length > 60)) break;
            nxt.align = "right";
            if (!hasImg && nxt.lines.length >= 2) break;
          }
        }
      } else if (autoJustify && fullText.length >= 120 && !blk.align) {
        blk.align = "justify";
      }
    }
  }
  return cleaned;
}

export function parseMarkdownOrPlain(text, forcedMode = "auto", alignOpts = {}) {
  const forceAllDevlys = forcedMode === "devlys";
  const devlysMode = forceAllDevlys
    ? true
    : (forcedMode === "english" ? false : isLikelyDevlysText(text));
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks = [];
  let paraLines = [];
  const flushPara = () => {
    if (paraLines.length) { blocks.push({ kind: "paragraph", lines: paraLines }); paraLines = []; }
  };
  const olRe = /^\s*\d+\.\s+(.*)$/;
  const ulRe = /^\s*[-*•]\s+(.*)$/;
  const headRe = /^\s*(#{1,6})\s+(.*)$/;
  const tblRowRe = /^\s*\|.*\|\s*$/;
  const tblSepRe = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].replace(/\s+$/, "");
    if (!s) { flushPara(); continue; }
    if (tblRowRe.test(s)) {
      flushPara();
      const rawRows = [];
      while (i < lines.length && tblRowRe.test(lines[i].replace(/\s+$/, ""))) {
        rawRows.push(lines[i].replace(/\s+$/, ""));
        i++;
      }
      i--;
      const hasHeader = rawRows.length >= 2 && tblSepRe.test(rawRows[1]);
      const tableRows = [];
      rawRows.forEach((r, idx) => {
        if ((hasHeader && idx === 1) || tblSepRe.test(r)) return;
        const cells = r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
        tableRows.push(cells.map(c => parseInlineMarkdown(c, hasHeader && idx === 0, devlysMode, forceAllDevlys)));
      });
      if (tableRows.length) blocks.push({ kind: "table", tableRows, hasHeader });
      continue;
    }
    let forcedAlign = null;
    let lineBody = s;
    if (/^---+$/.test(s)) {
      flushPara();
      blocks.push({ kind: "hr" });
      continue;
    }
    const alignMatch = /^\[(left|center|right|justify)\]([\s\S]*?)\[\/\1\]$/i.exec(s);
    if (alignMatch) {
      forcedAlign = alignMatch[1].toLowerCase();
      lineBody = alignMatch[2].trim();
    }
    if (forcedAlign) {
      flushPara();
      blocks.push({ kind: "paragraph", lines: [parseInlineMarkdown(lineBody, false, devlysMode, forceAllDevlys)], align: forcedAlign });
      continue;
    }
    let m;
    if ((m = headRe.exec(s))) { flushPara(); blocks.push({ kind: "heading", lines: [parseInlineMarkdown(m[2], true, devlysMode, forceAllDevlys)] }); continue; }
    if ((m = olRe.exec(s))) { flushPara(); blocks.push({ kind: "ol_item", lines: [parseInlineMarkdown(m[1], false, devlysMode, forceAllDevlys)] }); continue; }
    if ((m = ulRe.exec(s))) { flushPara(); blocks.push({ kind: "ul_item", lines: [parseInlineMarkdown(m[1], false, devlysMode, forceAllDevlys)] }); continue; }
    paraLines.push(parseInlineMarkdown(s, false, devlysMode, forceAllDevlys));
  }
  flushPara();
  return applySignatureAlignment(blocks, alignOpts);
}

export function parseRichHtml(htmlStr, forcedMode = "auto", alignOpts = {}) {
  const unicodeOutput = Boolean(alignOpts.unicodeOutput);
  const doc = new DOMParser().parseFromString(htmlStr, "text/html");
  const plainAll = (doc.body ? doc.body.textContent : "") || "";
  const autoDevlys = forcedMode === "auto" && isLikelyDevlysText(plainAll);
  const forceAllDevlys = false;
  const blocks = [];
  let curBlock = null;
  let curLine = [];
  const flushLine = () => { if (curBlock) { curBlock.lines.push(curLine); curLine = []; } };
  const flushBlock = () => {
    if (curBlock) {
      if (curLine.length || !curBlock.lines.length) { curBlock.lines.push(curLine); curLine = []; }
      const hasContent = curBlock.lines.some(l => l.some(r => r.isImage || r.text.trim()));
      if (hasContent) {
        blocks.push(curBlock);
      } else if (curBlock.isExplicitBlank) {
        blocks.push({ kind: "paragraph", lines: [[]], isBlank: true });
      }
      curBlock = null;
    }
  };

  function normalizeHexColor(val) {
    if (!val) return null;
    const s = String(val).trim().toLowerCase();
    if (!s || s === "transparent" || s === "inherit" || s === "initial" || s === "rgba(0, 0, 0, 0)") return null;
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    const m3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
    if (m3) return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`;
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
    if (rgb) {
      const hex = (n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, "0");
      return `#${hex(rgb[1])}${hex(rgb[2])}${hex(rgb[3])}`;
    }
    return null;
  }

  function makeRuns(txt, b, it, u, cFont, cSize, cColor = null, cBg = null) {
    const applyColors = (runs) => {
      if (cColor || cBg) {
        runs.forEach(r => {
          if (cColor) r.color = cColor;
          if (cBg) r.bgColor = cBg;
        });
      }
      return runs;
    };

    if (unicodeOutput) {
      const fl = (cFont || "").toLowerCase();
      const isDevFont = fl.includes("devlys") || fl.includes("kruti");
      const cleaned = cleanUnicodeText(txt);
      if (/[\u0900-\u097F]/.test(cleaned)) {
        // Mixed Unicode Hindi + possible inline DevLys tokens / English
        const runs = [];
        const re = /([\u0900-\u097F\u200c\u200d]+(?:[ \t]+[\u0900-\u097F\u200c\u200d]+)*)/g;
        const pushNonDevanagari = (seg) => {
          if (!seg) return;
          const devRuns = splitDevlysPdfRuns(seg, b, it, u, false);
          devRuns.forEach(dr => {
            if (dr.isHindi) {
              runs.push({ ...dr, text: convertDevlysToUnicode(dr.text), customFont: "Nirmala UI", customSize: cSize });
            } else {
              runs.push({ ...dr, customFont: cFont, customSize: cSize });
            }
          });
        };
        let pos = 0;
        let m;
        while ((m = re.exec(cleaned)) !== null) {
          pushNonDevanagari(cleaned.slice(pos, m.index));
          runs.push({ text: m[1], isHindi: true, bold: b, italic: it, underline: u, customFont: "Nirmala UI", customSize: cSize });
          pos = m.index + m[0].length;
        }
        pushNonDevanagari(cleaned.slice(pos));
        return applyColors(runs);
      }
      if (isDevFont || autoDevlys) {
        const runs = splitDevlysPdfRuns(txt, b, it, u, false);
        return applyColors(runs.map(r => (r.isHindi
          ? { ...r, text: convertDevlysToUnicode(r.text), customFont: "Nirmala UI", customSize: cSize }
          : { ...r, customFont: cFont, customSize: cSize })));
      }
      return applyColors([{ text: cleaned, isHindi: false, bold: b, italic: it, underline: u, customFont: cFont, customSize: cSize }]);
    }

    if (cFont) {
      const fl = cFont.toLowerCase();
      if (fl.includes("devlys") || fl.includes("kruti")) {
        return applyColors([{ text: convertDevanagariRun(txt).replace(/[\u2018\u2019]/g, "'"), isHindi: true, bold: b, italic: it, underline: u, customFont: cFont, customSize: cSize }]);
      }
      if (fl.includes("times") || fl.includes("arial") || fl.includes("calibri") || fl.includes("cambria") || fl.includes("segoe")) {
        return applyColors([{ text: txt, isHindi: false, bold: b, italic: it, underline: u, customFont: cFont, customSize: cSize }]);
      }
    }
    const runs = splitHindiEnglishRuns(txt, b, it, u, autoDevlys, forceAllDevlys);
    if (cSize) runs.forEach(r => { r.customSize = cSize; });
    return applyColors(runs);
  }

  function getNodeAlign(el) {
    if (el.style && el.style.marginLeft && /%$/.test(el.style.marginLeft) && parseFloat(el.style.marginLeft) >= 40) {
      return "right";
    }
    const a = (el.getAttribute && el.getAttribute("data-align")) || (el.style && el.style.textAlign) || el.getAttribute("align") || "";
    const al = a.toLowerCase();
    return ["left", "center", "right", "justify"].includes(al) ? al : null;
  }

  const stripInvisibles = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFFC]/g, "").replace(/[\r\n\t]+/g, " ");

  function walk(node, b, it, u, cFont, cSize, listType, cColor = null, cBg = null) {
    if (node.nodeType === 3) {
      const txt = stripInvisibles(node.nodeValue);
      if (!txt.trim() && !txt.includes("\u00a0") && !curLine.length) return;
      if (!curBlock) curBlock = { kind: "paragraph", lines: [] };
      curLine.push(...makeRuns(txt, b, it, u, cFont, cSize, cColor, cBg));
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (["style", "script", "head", "meta", "title"].includes(tag)) return;
    if (tag === "hr") { flushBlock(); blocks.push({ kind: "hr" }); return; }
    if (tag === "br") { if (!curBlock) curBlock = { kind: "paragraph", lines: [] }; flushLine(); return; }
    if (tag === "img") {
      const src = node.getAttribute("src") || "";
      if (src.startsWith("data:image/")) {
        if (!curBlock) curBlock = { kind: "paragraph", lines: [] };
        const w = parseInt(node.getAttribute("width"), 10) || parseInt(node.style?.width, 10) || 130;
        const h = parseInt(node.getAttribute("height"), 10) || parseInt(node.style?.height, 10) || Math.round(w * 0.42);
        curLine.push({ text: "", isHindi: false, isImage: true, src, width: w, height: h });
      }
      return;
    }
    const nb = b || tag === "b" || tag === "strong" || /^h[1-6]$/.test(tag) || (node.style && (node.style.fontWeight === "bold" || parseInt(node.style.fontWeight, 10) >= 600));
    const ni = it || tag === "i" || tag === "em" || (node.style && node.style.fontStyle === "italic");
    const nu = u || tag === "u" || (node.style && (node.style.textDecoration || "").includes("underline"));
    let nf = cFont;
    if (node.style && node.style.fontFamily) nf = node.style.fontFamily.replace(/['"]/g, "").split(",")[0].trim();
    else if (tag === "font" && node.getAttribute("face")) nf = node.getAttribute("face");
    let ns = cSize;
    if (node.style && node.style.fontSize) ns = node.style.fontSize;
    else if (tag === "font" && node.getAttribute("size")) {
      const szMap = { "1": "8pt", "2": "10pt", "3": "12pt", "4": "14pt", "5": "18pt", "6": "24pt", "7": "36pt" };
      ns = szMap[node.getAttribute("size")] || ns;
    }
    let nc = cColor;
    if (node.style && node.style.color) nc = normalizeHexColor(node.style.color) || nc;
    else if (tag === "font" && node.getAttribute("color")) nc = normalizeHexColor(node.getAttribute("color")) || nc;
    let nbg = cBg;
    if (node.style && node.style.backgroundColor) nbg = normalizeHexColor(node.style.backgroundColor) || nbg;

    if (tag === "ol" || tag === "ul") { flushBlock(); node.childNodes.forEach(c => walk(c, nb, ni, nu, nf, ns, tag, nc, nbg)); flushBlock(); return; }
    if (tag === "li") { flushBlock(); curBlock = { kind: listType === "ol" ? "ol_item" : "ul_item", lines: [] }; node.childNodes.forEach(c => walk(c, nb, ni, nu, nf, ns, listType, nc, nbg)); flushBlock(); return; }
    if (/^h[1-6]$/.test(tag)) { flushBlock(); curBlock = { kind: "heading", lines: [], align: getNodeAlign(node) }; node.childNodes.forEach(c => walk(c, true, ni, nu, nf, ns, listType, nc, nbg)); flushBlock(); return; }
    if (tag === "table") {
      flushBlock();
      const tableRows = [];
      let hasHeader = false;
      node.querySelectorAll("tr").forEach((tr) => {
        const row = [];
        tr.querySelectorAll("th, td").forEach((cell) => {
          const isTh = cell.tagName.toLowerCase() === "th";
          if (isTh) hasHeader = true;
          const cellRuns = [];
          function walkCell(cn, cb, ci, cu, cf, cs, cc, cbg) {
            if (cn.nodeType === 3) {
              const t = stripInvisibles(cn.nodeValue);
              if (t) cellRuns.push(...makeRuns(t, cb, ci, cu, cf, cs, cc, cbg));
              return;
            }
            if (cn.nodeType !== 1) return;
            const ct = cn.tagName.toLowerCase();
            if (ct === "br") {
              cellRuns.push({ text: "", isHindi: false, isBreak: true });
              return;
            }
            const isBlock = ct === "p" || ct === "div" || /^h[1-6]$/.test(ct);
            if (isBlock && cellRuns.length && !cellRuns[cellRuns.length - 1].isBreak) {
              cellRuns.push({ text: "", isHindi: false, isBreak: true });
            }
            const nb2 = cb || ct === "b" || ct === "strong" || /^h[1-6]$/.test(ct) || (cn.style && (cn.style.fontWeight === "bold" || parseInt(cn.style.fontWeight, 10) >= 600));
            const ni2 = ci || ct === "i" || ct === "em" || (cn.style && cn.style.fontStyle === "italic");
            const nu2 = cu || ct === "u" || (cn.style && (cn.style.textDecoration || "").includes("underline"));
            let cf2 = cf;
            if (cn.style && cn.style.fontFamily) cf2 = cn.style.fontFamily.replace(/['"]/g, "").split(",")[0].trim();
            else if (ct === "font" && cn.getAttribute("face")) cf2 = cn.getAttribute("face");
            let cs2 = cs;
            if (cn.style && cn.style.fontSize) cs2 = cn.style.fontSize;
            else if (ct === "font" && cn.getAttribute("size")) {
              const szMap = { "1": "8pt", "2": "10pt", "3": "12pt", "4": "14pt", "5": "18pt", "6": "24pt", "7": "36pt" };
              cs2 = szMap[cn.getAttribute("size")] || cs2;
            }
            let cc2 = cc;
            if (cn.style && cn.style.color) cc2 = normalizeHexColor(cn.style.color) || cc2;
            else if (ct === "font" && cn.getAttribute("color")) cc2 = normalizeHexColor(cn.getAttribute("color")) || cc2;
            let cbg2 = cbg;
            if (cn.style && cn.style.backgroundColor) cbg2 = normalizeHexColor(cn.style.backgroundColor) || cbg2;
            cn.childNodes.forEach(ccNode => walkCell(ccNode, nb2, ni2, nu2, cf2, cs2, cc2, cbg2));
            if (isBlock && cellRuns.length && !cellRuns[cellRuns.length - 1].isBreak) {
              cellRuns.push({ text: "", isHindi: false, isBreak: true });
            }
          }
          walkCell(cell, isTh, false, false, nf, ns, nc, nbg);
          while (cellRuns.length && cellRuns[cellRuns.length - 1].isBreak) cellRuns.pop();
          row.push(cellRuns);
        });
        if (row.length) tableRows.push(row);
      });
      if (tableRows.length) blocks.push({ kind: "table", tableRows, hasHeader });
      return;
    }
    const parseCssPt = (val) => {
      if (val === undefined || val === null || val === "") return null;
      const m = /^([\d.]+)\s*(pt|px|in|mm|cm)?$/i.exec(String(val).trim());
      if (!m) return null;
      const num = parseFloat(m[1]);
      if (!Number.isFinite(num) || num < 0) return null;
      const unit = (m[2] || "px").toLowerCase();
      if (unit === "pt") return Math.round(num);
      if (unit === "in") return Math.round(num * 72);
      if (unit === "cm") return Math.round(num * 28.35);
      if (unit === "mm") return Math.round(num * 2.835);
      return Math.round(num * 0.75);
    };
    const parseCssLineHeight = (val) => {
      if (!val) return null;
      const s = String(val).trim().toLowerCase();
      if (s === "normal" || s === "inherit" || s === "initial") return null;
      if (/^[\d.]+$/.test(s)) {
        const n = parseFloat(s);
        return Number.isFinite(n) && n >= 0.8 && n <= 3.5 ? n : null;
      }
      if (s.endsWith("%")) {
        const n = parseFloat(s) / 100;
        return Number.isFinite(n) && n >= 0.8 && n <= 3.5 ? Number(n.toFixed(2)) : null;
      }
      return null;
    };
    if (tag === "blockquote") {
      flushBlock();
      curBlock = { kind: "paragraph", lines: [], align: getNodeAlign(node), customIndentPt: 36 };
      node.childNodes.forEach(c => walk(c, nb, ni, nu, nf, ns, listType, nc, nbg));
      flushBlock();
      return;
    }
    if (tag === "p" || tag === "div" || tag === "tr") {
      flushBlock();
      const isExplicitBlank =
        (tag === "p" || tag === "div") &&
        !(node.textContent || "").trim() &&
        !node.querySelector("img, table, hr, p, div, ul, ol, h1, h2, h3, h4, h5, h6") &&
        Boolean(node.querySelector("br") || (node.innerHTML || "").includes("&nbsp;") || node.childNodes.length === 0);
      const ml = parseCssPt(node.style && node.style.marginLeft) || 0;
      const pl = parseCssPt(node.style && node.style.paddingLeft) || 0;
      const customIndentPt = Math.max(ml, pl);
      const customFirstLinePt = parseCssPt(node.style && node.style.textIndent) || 0;
      const customBeforePt = parseCssPt(node.style && node.style.marginTop);
      const customAfterPt = parseCssPt(node.style && node.style.marginBottom);
      const customLineHeight = parseCssLineHeight(node.style && node.style.lineHeight);
      curBlock = {
        kind: "paragraph",
        lines: [],
        align: getNodeAlign(node),
        isExplicitBlank,
        customIndentPt,
        customFirstLinePt,
        customBeforePt,
        customAfterPt,
        customLineHeight
      };
      node.childNodes.forEach(c => walk(c, nb, ni, nu, nf, ns, listType, nc, nbg));
      flushBlock();
      return;
    }
    node.childNodes.forEach(c => walk(c, nb, ni, nu, nf, ns, listType, nc, nbg));
  }
  walk(doc.body, false, false, false, null, null, null, null, null);
  flushBlock();
  while (blocks.length && blocks[blocks.length - 1].isBlank) blocks.pop();
  const compactBlocks = blocks.filter((blk, idx) => {
    if (!blk.isBlank) return true;
    const prev = idx > 0 ? blocks[idx - 1] : null;
    const next = idx + 1 < blocks.length ? blocks[idx + 1] : null;
    if (prev && next && (next.kind === "ol_item" || next.kind === "ul_item") && prev.lines) {
      const prevTxt = prev.lines.map(l => l.map(r => r.text).join("")).join(" ").trim();
      if (/^(?:संदर्भ\s*[:\-–]?|lanHkZ\s*[:\-–]?|प्रतिलिपि|izfrfyfi)/i.test(prevTxt)) {
        return false;
      }
    }
    return true;
  });
  return applySignatureAlignment(compactBlocks, alignOpts);
}

export function renderRunHtml(r, hFont, eFont, hSize, eSize) {
  if (r.isBreak) return "<br/>";
  if (r.isImage && r.src) {
    return `<img src="${r.src}" width="${r.width || 130}" height="${r.height || 55}" style="display:inline-block;max-width:100%;height:auto;vertical-align:middle;" />`;
  }
  const f = r.customFont || (r.isHindi ? hFont : eFont);
  const sz = r.customSize || `${r.isHindi ? hSize : eSize}pt`;
  let st = `font-family:'${f}';mso-ascii-font-family:'${f}';mso-hansi-font-family:'${f}';mso-bidi-font-family:'${f}';font-size:${sz};`;
  if (r.bold) st += "font-weight:bold;";
  if (r.italic) st += "font-style:italic;";
  if (r.underline) st += "text-decoration:underline;";
  if (r.color) st += `color:${r.color};`;
  if (r.bgColor) st += `background-color:${r.bgColor};`;
  return `<span style="${st}">${escHtml(r.text)}</span>`;
}

export function buildHeaderFooterParts(hFont, eFont, hSize, eSize, hdrHtmlIn = "", ftrHtmlIn = "", logoDataUrl = "", logoWidth = 140, hfOpts = {}) {
  const hdrLineHeight = parseFloat(hfOpts.hdrLineHeight) || 1.25;
  const ftrLineHeight = parseFloat(hfOpts.ftrLineHeight) || 1.25;
  const hdrLineCss = hfOpts.hdrLine !== false
    ? "border-bottom:1.5pt solid #000000;mso-border-bottom-alt:solid #000000 1.5pt;padding-bottom:6pt;"
    : "border-bottom:none;";
  const ftrLineCss = hfOpts.ftrLine !== false
    ? "border-top:1pt solid #64748b;mso-border-top-alt:solid #64748b 1pt;padding-top:5pt;"
    : "border-top:none;";
  const flattenBlockLines = (blk) => {
    if (blk.lines) return blk.lines;
    if (blk.kind === "table" && blk.tableRows) {
      return blk.tableRows.map(row => row.flat());
    }
    return [];
  };

  let headerHtml = "";
  const hdrTmp = new DOMParser().parseFromString(hdrHtmlIn || "", "text/html");
  const hasHdrText = ((hdrTmp.body && hdrTmp.body.textContent) || "").trim().length > 0;
  if (hasHdrText || logoDataUrl) {
    let hdrTextHtml = "";
    if (hasHdrText) {
      const hdrBlocks = parseRichHtml(hdrHtmlIn, "auto");
      const anyBold = hdrBlocks.some(b => flattenBlockLines(b).some(l => l.some(r => r.bold)));
      hdrTextHtml = hdrBlocks.map(b => {
        const al = b.align || "center";
        const lineHtml = flattenBlockLines(b).map(l => l.map(r => {
          const rr = anyBold ? r : { ...r, bold: true };
          return renderRunHtml(rr, hFont, eFont, hSize, eSize);
        }).join("")).join("<br/>");
        return `<div style="text-align:${al};margin:0;line-height:${hdrLineHeight};">${lineHtml}</div>`;
      }).join("");
    }
    if (logoDataUrl) {
      headerHtml =
        `<table style="width:100%;table-layout:fixed;border-collapse:collapse;border:none;margin-bottom:8pt;"><tr>` +
        `<td style="border-top:none;border-left:none;border-right:none;${hdrLineCss}padding:0 10pt ${hfOpts.hdrLine !== false ? "6pt" : "0"} 0;vertical-align:middle;width:${logoWidth + 10}px;">` +
        `<img src="${logoDataUrl}" width="${logoWidth}" style="display:block;max-width:${logoWidth}px;height:auto;" /></td>` +
        `<td style="border-top:none;border-left:none;border-right:none;${hdrLineCss}padding:0 0 ${hfOpts.hdrLine !== false ? "6pt" : "0"} 0;vertical-align:middle;text-align:center;">${hdrTextHtml}</td></tr></table>`;
    } else {
      headerHtml =
        `<div style="text-align:center;${hdrLineCss}margin-bottom:8pt;">${hdrTextHtml}</div>`;
    }
  }
  let footerHtml = "";
  const ftrTmp = new DOMParser().parseFromString(ftrHtmlIn || "", "text/html");
  const hasFtrText = ((ftrTmp.body && ftrTmp.body.textContent) || "").trim().length > 0;
  if (hasFtrText) {
    const ftrBlocks = parseRichHtml(ftrHtmlIn, "auto");
    const ftrTextHtml = ftrBlocks.map(b => {
      const al = b.align || "center";
      const lineHtml = flattenBlockLines(b).map(l => l.map(r => renderRunHtml(r, hFont, eFont, Math.max(10, hSize - 2), Math.max(9, eSize - 2))).join("")).join("<br/>");
      return `<div style="text-align:${al};margin:0;line-height:${ftrLineHeight};">${lineHtml}</div>`;
    }).join("");
    footerHtml =
      `<div class="print-footer" style="text-align:center;${ftrLineCss}margin-top:14pt;color:#334155;">${ftrTextHtml}</div>`;
  }
  return { headerHtml, footerHtml };
}

export function splitRefDateLineRuns(blk) {
  if (!blk || blk.kind !== "paragraph" || !blk.lines || blk.lines.length !== 1) return null;
  const line = blk.lines[0];
  if (!line || !line.length) return null;
  const fullText = line.map(r => (r.isBreak ? "" : r.text)).join("");
  const sepMatch = fullText.match(/^(.*?)(\t+|\s{3,}|\u00a0{3,})([^\t]+)$/);
  if (!sepMatch) return null;
  const leftText = sepMatch[1].trim();
  const rightText = sepMatch[3].trim();
  if (!leftText || !rightText) return null;
  const isLeftRef = /^(?:File\s*:|Ref\b|No\.|F\.\d|क्रमांक|पत्र\s*क्रमांक|Øekad)/i.test(leftText);
  const isRightDate = /(?:Date\s*:|दिनांक|fnukad|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b)/i.test(rightText);
  if (!isLeftRef || !isRightDate) return null;

  const splitStart = sepMatch[1].length;
  const splitEnd = splitStart + sepMatch[2].length;
  const leftRuns = [];
  const rightRuns = [];
  let pos = 0;

  for (const r of line) {
    if (r.isBreak) continue;
    const t = r.text || "";
    const rStart = pos;
    const rEnd = pos + t.length;
    pos = rEnd;

    if (rEnd <= splitStart) {
      leftRuns.push(r);
    } else if (rStart >= splitEnd) {
      rightRuns.push(r);
    } else {
      if (rStart < splitStart) {
        const lt = t.slice(0, splitStart - rStart);
        if (lt) leftRuns.push({ ...r, text: lt });
      }
      if (rEnd > splitEnd) {
        const rt = t.slice(splitEnd - rStart);
        if (rt) rightRuns.push({ ...r, text: rt });
      }
    }
  }

  while (leftRuns.length && !leftRuns[leftRuns.length - 1].text.trim()) leftRuns.pop();
  if (leftRuns.length) {
    leftRuns[leftRuns.length - 1] = {
      ...leftRuns[leftRuns.length - 1],
      text: leftRuns[leftRuns.length - 1].text.replace(/\s+$/, "")
    };
  }
  while (rightRuns.length && !rightRuns[0].text.trim()) rightRuns.shift();
  if (rightRuns.length) {
    rightRuns[0] = {
      ...rightRuns[0],
      text: rightRuns[0].text.replace(/^\s+/, "")
    };
  }
  if (!leftRuns.length || !rightRuns.length) return null;
  return { leftRuns, rightRuns };
}

export function getParagraphFormatting(blk, prevBlk = null) {
  const plain = (blk.lines || [])
    .map(l => l.map(r => (r.isBreak ? "" : r.text)).join(""))
    .join(" ")
    .trim();
  const isSubject = /^(?:विषय\s*[:\-–]|fo"k;\s*[:\-–])/i.test(plain);
  const isRef = /^(?:संदर्भ\s*[:\-–]?|lanHkZ\s*[:\-–]?)/i.test(plain);
  const isSalutation = /^(?:महोदय|egksn;|महोदया|egksn;k|मान्यवर|ekU;oj)[,।:]?$/i.test(plain);
  const isCopyTo = /^(?:प्रतिलिपि|izfrfyfi)/i.test(plain);
  const isOpeningPara = /^(?:उपरोक्त\s+विषयान्तर्गत|उपर्युक्त\s+विषयान्तर्गत|विषयान्तर्गत|mijks(?:Dr|ä)\s+fo"k;kUrxZr|mi;qZDr\s+fo"k;kUrxZr|fo"k;kUrxZr)/i.test(plain);

  let align = blk.align || "";
  if (!align && blk.kind === "paragraph" && !isSubject && !isRef && !isSalutation && !isCopyTo) {
    if (plain.length >= 90 && !/^(?:File\s*:|क्रमांक|Øekad|राजस्थान\s+सरकार|कार्यालय)/i.test(plain)) {
      align = "justify";
    }
  }

  let beforePt = 0;
  let afterPt = 0;
  let indentPt = blk.customIndentPt || 0;
  let firstLinePt = blk.customFirstLinePt || 0;
  let stripLeadingNbsp = 0;

  // Snap leading Tab/space runs (>= 4 chars of \u00a0 or space, even alternating or split across runs)
  // to exact 36pt (0.5in) tab stops so every indented line aligns identically.
  if (!indentPt && !blk.align && blk.lines && blk.lines.length && blk.lines[0].length) {
    let leadLen = 0;
    for (const r of blk.lines[0]) {
      if (r.isBreak || r.isImage) break;
      const t = r.text || "";
      const m = /^([\u00a0 ]+)/.exec(t);
      if (m) {
        leadLen += m[1].length;
        if (m[1].length < t.length) break;
      } else {
        break;
      }
    }
    if (leadLen >= 4) {
      stripLeadingNbsp = leadLen;
      const tabStops = Math.max(1, Math.round(leadLen / 6));
      indentPt = tabStops * 36;
    }
  }
  if (blk.kind === "heading") {
    beforePt = 4;
    afterPt = 3;
  } else if (blk.align === "right") {
    beforePt = (!prevBlk || prevBlk.align !== "right") ? 24 : 0;
    afterPt = 0;
  } else if (isSubject) {
    beforePt = 4;
    afterPt = 2;
    indentPt = 36;
  } else if (isRef) {
    beforePt = 4;
    afterPt = 0;
    indentPt = 36;
  } else if (isSalutation) {
    beforePt = 4;
    afterPt = 2;
  } else if (isCopyTo) {
    beforePt = 6;
    afterPt = 0;
  } else if (plain.length >= 60 && !/^(?:File\s*:|क्रमांक|Øekad|राजस्थान\s+सरकार|कार्यालय)/i.test(plain)) {
    afterPt = 6;
  }
  if (isOpeningPara && !firstLinePt && (!blk.align || blk.align === "justify")) {
    firstLinePt = 36;
  }

  if (blk.customBeforePt !== null && blk.customBeforePt !== undefined) beforePt = blk.customBeforePt;
  if (blk.customAfterPt !== null && blk.customAfterPt !== undefined) afterPt = blk.customAfterPt;

  return {
    align,
    beforePt,
    afterPt,
    indentPt,
    firstLinePt,
    stripLeadingNbsp,
    lineHeight: blk.customLineHeight || null
  };
}

export function isDuplicateTopRefBlock(blk, kramankText = "", dinankText = "") {
  const k = (kramankText || "").trim();
  const d = (dinankText || "").trim();
  const hasRealRef = (k && !/^क्रमांक\s*[:\-]?\s*_*$/i.test(k)) || (d && !/^दिनांक\s*[:\-]?\s*_*$/i.test(d));
  if (!hasRealRef) return false;
  if (blk && blk.kind === "table" && blk.tableRows && blk.tableRows.length === 1 && blk.tableRows[0].length === 2) {
    const c0 = blk.tableRows[0][0].map(r => r.text).join("").trim();
    const c1 = blk.tableRows[0][1].map(r => r.text).join("").trim();
    if (/^(?:File\s*:|Ref\b|No\.|F\.\d|क्रमांक|Øekad)/i.test(c0) && /(?:Date\s*:|दिनांक|fnukad)/i.test(c1)) {
      return true;
    }
  }
  return Boolean(splitRefDateLineRuns(blk));
}

export function stripLeadingSpacesFromRuns(runs, count) {
  if (!count || !runs || !runs.length) return runs;
  let rem = count;
  const out = [];
  for (const r of runs) {
    if (rem > 0 && !r.isBreak && !r.isImage) {
      const t = r.text || "";
      if (t.length <= rem) {
        rem -= t.length;
        continue;
      }
      out.push({ ...r, text: t.slice(rem) });
      rem = 0;
    } else {
      out.push(r);
    }
  }
  return out;
}

export function blocksToWordHtml(blocks, hFont, eFont, hSize, eSize, hdrText = "", ftrText = "", kramankText = "", dinankText = "", logoDataUrl = "", logoWidth = 140, includeHeaderFooter = true, refOpts = {}) {
  const parts = [];
  const { headerHtml, footerHtml } = buildHeaderFooterParts(hFont, eFont, hSize, eSize, hdrText, ftrText, logoDataUrl, logoWidth, refOpts);
  if (includeHeaderFooter && headerHtml) {
    parts.push(headerHtml);
  }
  if ((kramankText && kramankText.trim()) || (dinankText && dinankText.trim())) {
    const rBold = Boolean(refOpts.bold);
    const rSize = refOpts.size || hSize;
    const rLineCss = refOpts.line
      ? "border-bottom:1pt solid #334155;mso-border-bottom-alt:solid #334155 1pt;padding-bottom:5pt;"
      : "border-bottom:none;";
    const renderRefSide = (raw) => {
      const t = raw.trim();
      if (!t) return "&nbsp;";
      if (refOpts.unicodeOutput) {
        const cleaned = isLikelyDevlysText(t) ? convertDevlysToUnicode(t) : cleanUnicodeText(t);
        return renderRunHtml({ text: cleaned, isHindi: true, bold: rBold, italic: false, underline: false, customFont: "Nirmala UI" }, "Nirmala UI", eFont, rSize, Math.max(9, rSize - 2));
      }
      return parseInlineMarkdown(t, rBold, isLikelyDevlysText(t)).map(r => renderRunHtml(r, hFont, eFont, rSize, Math.max(9, rSize - 2))).join("");
    };
    const leftHtml = renderRefSide(kramankText || "");
    const rightHtml = renderRefSide(dinankText || "");
    parts.push(
      `<table style="width:100%;table-layout:fixed;border-collapse:collapse;border:none;margin-bottom:8pt;"><tr>` +
      `<td style="width:50%;border-top:none;border-left:none;border-right:none;${rLineCss}padding:0;text-align:left;">${leftHtml}</td>` +
      `<td style="width:50%;border-top:none;border-left:none;border-right:none;${rLineCss}padding:0;text-align:right;">${rightHtml}</td></tr></table>`
    );
  }
  const markerStyle = `font-family:'${eFont}';mso-ascii-font-family:'${eFont}';mso-hansi-font-family:'${eFont}';mso-bidi-font-family:'${eFont}';font-size:${eSize}pt;`;
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    if (blk.kind === "ol_item" || blk.kind === "ul_item") {
      const prevPlain = i > 0 && blocks[i - 1]?.lines
        ? blocks[i - 1].lines.map(l => l.map(r => (r.isBreak ? "" : r.text)).join("")).join(" ").trim()
        : "";
      const isAfterRef = /^(?:संदर्भ\s*[:\-–]?|lanHkZ\s*[:\-–]?)/i.test(prevPlain);
      const tag = blk.kind === "ol_item" ? "ol" : "ul";
      const items = [];
      while (i < blocks.length && blocks[i].kind === blk.kind) {
        const inner = blocks[i].lines.map(l => l.map(r => renderRunHtml(r, hFont, eFont, hSize, eSize)).join("")).join("<br/>");
        items.push(`<li style="${markerStyle}margin-bottom:0pt;">${inner}</li>`);
        i++;
      }
      i--;
      const listIndentCss = isAfterRef ? "margin-left:36pt;padding-left:18pt;" : "";
      parts.push(`<${tag} style="${markerStyle}margin-top:0pt;margin-bottom:2pt;${listIndentCss}">${items.join("")}</${tag}>`);
      continue;
    }
    if (blk.kind === "hr") {
      parts.push(`<hr style="border:none;border-top:1pt solid #64748b;margin:8pt 0;" />`);
      continue;
    }
    if (blk.kind === "table") {
      if (i === 0 && isDuplicateTopRefBlock(blk, kramankText, dinankText)) continue;
      const rows = blk.tableRows.map((row, rIdx) => {
        const cTag = (blk.hasHeader && rIdx === 0) ? "th" : "td";
        const bg = cTag === "th" ? "background-color:#f1f5f9;" : "";
        const cells = row.map(cell => `<${cTag} style="border:1px solid #475569;padding:4pt 6pt;text-align:left;vertical-align:top;${bg}">${cell.map(r => renderRunHtml(r, hFont, eFont, hSize, eSize)).join("") || "&nbsp;"}</${cTag}>`).join("");
        return `<tr>${cells}</tr>`;
      }).join("");
      parts.push(`<table style="border-collapse:collapse;width:100%;margin-top:6pt;margin-bottom:8pt;">${rows}</table>`);
      continue;
    }
    if (i < 3) {
      if (i === 0 && isDuplicateTopRefBlock(blk, kramankText, dinankText)) continue;
      const splitRef = splitRefDateLineRuns(blk);
      if (splitRef) {
        const leftHtml = splitRef.leftRuns.map(r => renderRunHtml(r, hFont, eFont, hSize, eSize)).join("");
        const rightHtml = splitRef.rightRuns.map(r => renderRunHtml(r, hFont, eFont, hSize, eSize)).join("");
        parts.push(
          `<table style="width:100%;table-layout:fixed;border-collapse:collapse;border:none;margin-bottom:6pt;"><tr>` +
          `<td style="width:58%;border:none;padding:0;text-align:left;vertical-align:top;">${leftHtml}</td>` +
          `<td style="width:42%;border:none;padding:0;text-align:right;vertical-align:top;">${rightHtml}</td></tr></table>`
        );
        continue;
      }
    }
    if (blk.isBlank) {
      const lineSp = (refOpts && refOpts.lineSpacing) ? refOpts.lineSpacing : "1.15";
      parts.push(`<p style="margin-top:0pt;margin-bottom:0pt;line-height:${lineSp};">&nbsp;</p>`);
      continue;
    }
    const fmt = getParagraphFormatting(blk, i > 0 ? blocks[i - 1] : null);
    let linesForRender = fmt.stripLeadingNbsp > 0
      ? blk.lines.map((l, idx) => (idx === 0 ? stripLeadingSpacesFromRuns(l, fmt.stripLeadingNbsp) : l))
      : blk.lines;
    if (fmt.align === "right" || fmt.align === "center") {
      linesForRender = linesForRender.map(l => {
        if (!l.length) return l;
        const copy = l.map(r => ({ ...r }));
        if (copy[0] && !copy[0].isImage && !copy[0].isBreak) copy[0].text = (copy[0].text || "").replace(/^[\u00a0\s]+/, "");
        const last = copy[copy.length - 1];
        if (last && !last.isImage && !last.isBreak) last.text = (last.text || "").replace(/[\u00a0\s]+$/, "");
        return copy;
      });
    }
    const renderedLines = linesForRender.map(l => l.map(r => renderRunHtml(r, hFont, eFont, hSize, eSize)).join(""));
    const inner = renderedLines.map((ln, idx) => (ln || (idx === renderedLines.length - 1 ? "&nbsp;" : ""))).join("<br/>") || "&nbsp;";
    const indentCss = `${fmt.indentPt > 0 ? `margin-left:${fmt.indentPt}pt;` : ""}${fmt.firstLinePt > 0 ? `text-indent:${fmt.firstLinePt}pt;` : ""}`;
    const alignCss = fmt.align === "right"
      ? "margin-left:52%;text-align:center;"
      : (fmt.align ? `text-align:${fmt.align};` : "");
    const lineSp = fmt.lineHeight || ((refOpts && refOpts.lineSpacing) ? refOpts.lineSpacing : "1.15");
    parts.push(blk.kind === "heading"
      ? `<p style="margin-top:${fmt.beforePt}pt;margin-bottom:${fmt.afterPt}pt;font-weight:bold;${indentCss}${alignCss}">${inner}</p>`
      : `<p style="margin-top:${fmt.beforePt}pt;margin-bottom:${fmt.afterPt}pt;line-height:${lineSp};${indentCss}${alignCss}">${inner}</p>`);
  }
  if (includeHeaderFooter && footerHtml) {
    parts.push(footerHtml);
  }
  return parts.join("");
}

export function blocksToPlain(blocks) {
  const out = [];
  let ol = 1;
  for (const blk of blocks) {
    if (blk.kind === "hr") {
      out.push("---");
      continue;
    }
    if (blk.kind === "table") {
      ol = 1;
      blk.tableRows.forEach(r => out.push(r.map(c => c.map(x => x.text).join("")).join(" | ")));
      out.push("");
      continue;
    }
    const pfx = blk.kind === "ol_item" ? `${ol++}. ` : (blk.kind === "ul_item" ? "• " : (ol = 1, ""));
    blk.lines.forEach((l, idx) => out.push((idx === 0 ? pfx : "") + l.map(x => x.text).join("")));
    out.push("");
  }
  return out.join("\n").trim();
}

export function markdownToEditorHtml(mdText) {
  const lines = (mdText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const fmtInline = (s) => escHtml(s)
    .replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>")
    .replace(/\*([^*\n]+?)\*/g, "<i>$1</i>")
    .replace(/`([^`\n]+?)`/g, "$1");

  while (i < lines.length) {
    const ln = lines[i].trimEnd();
    if (!ln.trim()) { i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(ln)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(lines[i].trim());
        i++;
      }
      const hasHdr = rows.length >= 2 && /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(rows[1]);
      let tbl = "<table>";
      rows.forEach((r, idx) => {
        if ((hasHdr && idx === 1) || /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(r)) return;
        const tag = (hasHdr && idx === 0) ? "th" : "td";
        const cells = r.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => `<${tag}>${fmtInline(c.trim()) || "&nbsp;"}</${tag}>`).join("");
        tbl += `<tr>${cells}</tr>`;
      });
      tbl += "</table>";
      out.push(tbl);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(ln)) {
      let ol = "<ol>";
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        ol += `<li>${fmtInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`;
        i++;
      }
      out.push(ol + "</ol>");
      continue;
    }
    if (/^\s*[-*•]\s+/.test(ln)) {
      let ul = "<ul>";
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        ul += `<li>${fmtInline(lines[i].replace(/^\s*[-*•]\s+/, ""))}</li>`;
        i++;
      }
      out.push(ul + "</ul>");
      continue;
    }
    if (/^\s*---+\s*$/.test(ln)) { out.push("<hr/>"); i++; continue; }
    const paraLines = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(?:\d+\.|[-*•])\s+/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])) {
      paraLines.push(fmtInline(lines[i].trim()));
      i++;
    }
    const firstPlain = paraLines[0] ? paraLines[0].replace(/<[^>]+>/g, "").trim() : "";
    const isSigPara = /^(?:भवदीय|प्रार्थी|विनीत|आवेदक|\([^)]{2,40}\)$|अधोहस्ताक्षरकर्ता|एनालिस्ट\s+कम\s+प्रोग्रामर)/i.test(firstPlain);
    out.push(isSigPara
      ? `<p data-align="right" style="margin-left:52%;text-align:center;">${paraLines.join("<br/>")}</p>`
      : `<p>${paraLines.join("<br/>")}</p>`);
  }
  return out.join("");
}

export function reflowPdfLines(rawText) {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n").map(l => l.trim());
  const out = [];
  let cur = [];
  const listRe = /^(?:\d+[.\-]|[•●▪])\s+/;
  const headRe = /^(?:dk;kZy;\s+vkns'k|dk;kZy;\s+i=|izfrfyfi\s*%|कार्यालय\s+आदेश|कार्यालय\s+पत्र|प्रतिलिपि\s*:)$/i;
  const sigRe = /^(?:¼|\([^(]{2,40}\)$)/;
  const flush = () => { if (cur.length) { out.push(cur.join(" ")); cur = []; } };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln) { flush(); continue; }
    if (headRe.test(ln)) { flush(); out.push(`**${ln}**`); continue; }
    if (listRe.test(ln)) {
      flush();
      const item = [ln];
      while (i + 1 < lines.length && lines[i + 1] && !listRe.test(lines[i + 1]) && !headRe.test(lines[i + 1])) {
        if (/^(?:jktLFkku\s+ljdkj|E-Mail|RajKaj)/i.test(lines[i + 1])) break;
        item.push(lines[++i]);
      }
      out.push(item.join(" "));
      continue;
    }
    if (sigRe.test(ln)) {
      flush();
      const sig = [ln];
      while (i + 1 < lines.length && lines[i + 1] && !headRe.test(lines[i + 1]) && !listRe.test(lines[i + 1]) && sig.length < 5) {
        sig.push(lines[++i]);
      }
      out.push(sig.join("\n"));
      continue;
    }
    cur.push(ln);
    if (/[।A.?%:]$/.test(ln)) flush();
  }
  flush();
  return out.join("\n\n");
}

const DEVANAGARI_CONSONANTS = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h",
  "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f"
};
const DEVANAGARI_VOWELS = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo",
  "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au"
};
const DEVANAGARI_MATRAS = {
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo",
  "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au"
};
const SMART_DOC_KEYWORDS = [
  [/कार्यालय\s*ज्ञापन/i, "Office_Memo"],
  [/कार्यालय\s*आदेश/i, "Office_Order"],
  [/कारण\s*बताओ/i, "Show_Cause"],
  [/स्पष्टीकरण/i, "Clarification"],
  [/स्थाईकरण|वेतन\s*निर्धारण/i, "Pay_Fixation"],
  [/कार्यग्रहण/i, "Joining_Report"],
  [/कार्यमुक्त/i, "Relieving_Order"],
  [/अवकाश/i, "Leave_Application"],
  [/प्रार्थना\s*पत्र|आवेदन/i, "Application"],
  [/परिपत्र/i, "Circular"],
  [/अधिसूचना/i, "Notification"],
  [/निविदा/i, "Tender_Notice"],
  [/बैठक|कार्यवृत्त/i, "Meeting_Minutes"],
  [/भुगतान|बिल/i, "Payment_Bill"],
  [/स्थानांतरण|पदस्थापन/i, "Transfer_Order"],
  [/प्रमाण\s*पत्र/i, "Certificate"],
  [/शिकायत/i, "Complaint"],
  [/अनुशंसा/i, "Recommendation"]
];

function transliterateDevanagariWord(word) {
  let out = "";
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] || "";
    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
    } else if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      if (next === "्") {
        i++;
      } else if (DEVANAGARI_MATRAS[next]) {
        out += DEVANAGARI_MATRAS[next];
        i++;
      } else if (next && (DEVANAGARI_CONSONANTS[next] || next === "ं" || next === "ः" || next === "ँ")) {
        out += "a";
      }
    } else if (ch === "ं" || ch === "ँ") {
      out += "n";
    } else if (ch === "ः") {
      out += "h";
    } else if (/[A-Za-z0-9]/.test(ch)) {
      out += ch;
    }
  }
  return out;
}

function toShortEnglishSlug(raw) {
  const cleaned = (raw || "")
    .replace(/\{\{[^}]*\}\}/g, " ")
    .replace(/के\s*(?:संबंध|सम्बंध|क्रम)\s*में|के\s*लिए|हेतु|बाबत|विषयक/gi, " ")
    .replace(/[।.,;:!?'"`~@#$%^&*()[\]{}<>\\/|+=\-_]+/g, " ")
    .trim();
  if (!cleaned) return "";

  const words = cleaned.split(/\s+/).filter(Boolean).map(w => {
    const roman = /[\u0900-\u097F]/.test(w) ? transliterateDevanagariWord(w) : w.replace(/[^A-Za-z0-9]/g, "");
    if (!roman) return "";
    if (/^[A-Z0-9]{2,4}$/.test(roman)) return roman;
    return roman.charAt(0).toUpperCase() + roman.slice(1).toLowerCase();
  }).filter(w => w.length > 0);

  if (!words.length) return "";
  const picked = [];
  let len = 0;
  for (const w of words) {
    if (picked.length >= 3) break;
    if (picked.length > 0 && len + 1 + w.length > 24) break;
    picked.push(w);
    len += (picked.length > 1 ? 1 : 0) + w.length;
  }
  return picked.join("_").slice(0, 24).replace(/_+$/g, "");
}

function extractLatestIsoDate(str) {
  const re = /(\d{2})[./-](\d{2})[./-](\d{4})/g;
  let best = "";
  let m;
  while ((m = re.exec(str || "")) !== null) {
    const iso = `${m[3]}-${m[2]}-${m[1]}`;
    if (iso > best) best = iso;
  }
  return best;
}

function getStandardDateTag(text, preferredDate = "") {
  const prefIso = extractLatestIsoDate(preferredDate);
  if (prefIso) return prefIso;
  const labeledMatches = [...(text || "").matchAll(/(?:दिनांक|Date|fnukad)\s*[:：\-]*\s*(\d{2})[./-](\d{2})[./-](\d{4})/gi)];
  if (labeledMatches.length) {
    const latestLabeled = labeledMatches.map(m => `${m[3]}-${m[2]}-${m[1]}`).sort().pop();
    if (latestLabeled) return latestLabeled;
  }
  const anyLatest = extractLatestIsoDate(text);
  if (anyLatest) return anyLatest;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function suggestFilename(rawText, ext = ".doc", preferredDate = "") {
  const text = (rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const dateTag = getStandardDateTag(text, preferredDate);
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  if (!lines.length) return `Uni2DevLys_Doc_${dateTag}${ext}`;

  const normalizedLines = lines.slice(0, 12).map(ln => {
    let clean = ln.replace(/[*_`#|]+/g, " ").trim();
    if (isLikelyDevlysText(clean)) clean = convertDevlysToUnicode(clean);
    return clean;
  });

  let slug = "";
  for (const clean of normalizedLines) {
    const m = /^(?:विषय|Subject)\s*[:：\-]+\s*(.+)$/i.exec(clean);
    if (m) {
      for (const [re, label] of SMART_DOC_KEYWORDS) {
        if (re.test(m[1])) { slug = label; break; }
      }
      if (!slug) slug = toShortEnglishSlug(m[1]);
      if (slug) break;
    }
  }

  if (!slug) {
    const headBlock = normalizedLines.slice(0, 6).join(" ");
    for (const [re, label] of SMART_DOC_KEYWORDS) {
      if (re.test(headBlock)) { slug = label; break; }
    }
  }

  if (!slug) {
    for (const clean of normalizedLines) {
      if (!/^[-_=.\s{}]+$/.test(clean)) {
        slug = toShortEnglishSlug(clean);
        if (slug) break;
      }
    }
  }

  if (!slug) slug = "Uni2DevLys_Doc";
  return `${slug}_${dateTag}${ext}`;
}
