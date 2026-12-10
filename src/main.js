import "./styles/main.css";
import {
  setCustomWordOverrides,
  isLikelyDevlysText,
  convertDevlysToUnicode
} from "./core/devlys-converter.js";
import {
  escHtml,
  parseMarkdownOrPlain,
  parseRichHtml,
  buildHeaderFooterParts,
  blocksToWordHtml,
  blocksToPlain,
  markdownToEditorHtml,
  suggestFilename
} from "./core/parser.js";
import { DUMMY_SAMPLE, LETTER_TEMPLATES, SNIPPETS } from "./core/templates.js";
import { generateDocxBlob } from "./core/docx-exporter.js";
import {
  initStorageAndMigrate,
  listProfiles,
  getActiveProfileId,
  setActiveProfileId,
  getProfile,
  saveProfile,
  deleteProfile,
  listDrafts,
  saveDraft,
  deleteDraft,
  getActiveDoc,
  saveActiveDoc,
  listCustomTemplates,
  saveCustomTemplate,
  deleteCustomTemplate,
  exportAllData,
  importAllData,
  getAiSettings,
  saveAiSettings,
  getAiTraining,
  saveAiTraining,
  getSavedSignature,
  saveSignatureData
} from "./core/storage.js";
import { AI_PROVIDERS, DEFAULT_AI_OFFICE_RULES, fetchAvailableModels, generateLetterWithAI } from "./core/ai-writer.js";

// ---- DOM Elements ----
const inputEl = document.getElementById("inputEditor");
const previewEl = document.getElementById("preview");
const modeBadge = document.getElementById("modeBadge");
const statusEl = document.getElementById("status");
const autosaveBadge = document.getElementById("autosaveBadge");
const fontWarnPill = document.getElementById("fontWarnPill");

const chkTemplateEl = document.getElementById("chkTemplate");
const hdrInputEl = document.getElementById("hdrInput");
const ftrInputEl = document.getElementById("ftrInput");
const chkHdrLineEl = document.getElementById("chkHdrLine");
const chkFtrLineEl = document.getElementById("chkFtrLine");
const kramankInputEl = document.getElementById("kramankInput");
const dinankInputEl = document.getElementById("dinankInput");
const chkRefRowEl = document.getElementById("chkRefRow");
const chkRefBoldEl = document.getElementById("chkRefBold");
const chkRefLineEl = document.getElementById("chkRefLine");
const refSizeEl = document.getElementById("refSizeInput");
const chkAutoJustifyEl = document.getElementById("chkAutoJustify");
const chkAutoSigEl = document.getElementById("chkAutoSig");
const overridesInputEl = document.getElementById("overridesInput");
const overridesListEl = document.getElementById("overridesList");
const lineSpacingEl = document.getElementById("lineSpacingSelect");
const wordCountEl = document.getElementById("wordCountBadge");

const logoInputEl = document.getElementById("logoInput");
const logoWidthEl = document.getElementById("logoWidth");
const logoPreviewEl = document.getElementById("logoPreview");
const tplModalEl = document.getElementById("tplModal");
const profileSelectEl = document.getElementById("profileSelect");
const draftsSelectEl = document.getElementById("draftsSelect");
const fileInputEl = document.getElementById("fileInput");
const batchInputEl = document.getElementById("batchInput");

const findBarEl = document.getElementById("findBar");
const findInputEl = document.getElementById("findInput");
const replaceInputEl = document.getElementById("replaceInput");
const tableCtxGroupEl = document.getElementById("tableCtxGroup");
const btnFillPlaceholders = document.getElementById("btnFillPlaceholders");
const placeholderModalEl = document.getElementById("placeholderModal");
const placeholderFieldsEl = document.getElementById("placeholderFields");
const helpModalEl = document.getElementById("helpModal");
const aiModalEl = document.getElementById("aiModal");
const sigModalEl = document.getElementById("sigModal");

const modeBtns = document.querySelectorAll(".mode-btn");
const editorSizeEl = document.getElementById("editorSizeInput");
const previewZoomEl = document.getElementById("previewZoomSelect");

let currentBlocks = [];
let headerLogoDataUrl = "";
let currentTypingMode = "auto";
let activeHfEditor = hdrInputEl;
let activeProfileId = "default";
let activeDraftId = null;
let autoSaveTimer = null;

// ---- Helpers ----
const marginTopEl = document.getElementById("marginTopInput");
const marginBottomEl = document.getElementById("marginBottomInput");
const marginLeftEl = document.getElementById("marginLeftInput");
const marginRightEl = document.getElementById("marginRightInput");

function getPageMarginsMm() {
  return {
    top: Math.max(5, Math.min(50, parseInt(marginTopEl?.value, 10) || 15)),
    bottom: Math.max(5, Math.min(50, parseInt(marginBottomEl?.value, 10) || 20)),
    left: Math.max(5, Math.min(50, parseInt(marginLeftEl?.value, 10) || 18)),
    right: Math.max(5, Math.min(50, parseInt(marginRightEl?.value, 10) || 18))
  };
}

function applyPageMargins() {
  const m = getPageMarginsMm();
  previewEl.style.padding = `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`;
  let st = document.getElementById("dynamicPageMarginStyle");
  if (!st) {
    st = document.createElement("style");
    st.id = "dynamicPageMarginStyle";
    document.head.appendChild(st);
  }
  st.textContent = `@media print { @page { size: A4; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; } }`;
}

function getOpts() {
  return [
    document.getElementById("hindiFont").value,
    document.getElementById("engFont").value,
    parseInt(document.getElementById("hindiSize").value, 10) || 14,
    parseInt(document.getElementById("engSize").value, 10) || 12
  ];
}

function getAlignOpts() {
  return {
    autoJustify: chkAutoJustifyEl ? chkAutoJustifyEl.checked : true,
    autoSig: chkAutoSigEl ? chkAutoSigEl.checked : true
  };
}

function getHeaderFooter() {
  const refOpts = {
    bold: chkRefBoldEl.checked,
    line: chkRefLineEl.checked,
    size: parseInt(refSizeEl.value, 10) || 14,
    lineSpacing: lineSpacingEl.value || "1.15",
    hdrLine: chkHdrLineEl ? chkHdrLineEl.checked : true,
    ftrLine: chkFtrLineEl ? chkFtrLineEl.checked : true,
    hdrLineHeight: hdrInputEl.dataset.lineHeight || "1.25",
    ftrLineHeight: ftrInputEl.dataset.lineHeight || "1.25"
  };
  if (!chkTemplateEl.checked) {
    return [
      "",
      "",
      chkRefRowEl.checked ? kramankInputEl.value : "",
      chkRefRowEl.checked ? dinankInputEl.value : "",
      "",
      140,
      refOpts
    ];
  }
  return [
    hdrInputEl.innerHTML,
    ftrInputEl.innerHTML,
    chkRefRowEl.checked ? kramankInputEl.value : "",
    chkRefRowEl.checked ? dinankInputEl.value : "",
    headerLogoDataUrl,
    parseInt(logoWidthEl.value, 10) || 140,
    refOpts
  ];
}

// ---- Font Detection (Phase 1) ----
function checkLocalFontInstalled(fontName) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const sample = "dk;kZy; vkns'k 123";
  ctx.font = "24px monospace";
  const baseW = ctx.measureText(sample).width;
  ctx.font = `24px '${fontName}', monospace`;
  return Math.abs(ctx.measureText(sample).width - baseW) > 0.5;
}

function refreshFontWarning() {
  const hFont = document.getElementById("hindiFont").value;
  const installed = checkLocalFontInstalled(hFont);
  fontWarnPill.style.display = installed ? "none" : "inline-block";
  fontWarnPill.textContent = `⚠ ${hFont} not installed`;
}

fontWarnPill.addEventListener("click", () => {
  const hFont = document.getElementById("hindiFont").value;
  alert(
    `'${hFont}' was not detected on this device.\n\n` +
    `• Copy/Export for MS Word still embeds the exact '${hFont}' font tags.\n` +
    `• To see Hindi glyphs in the browser preview (instead of DevLys ASCII), install ${hFont}.ttf on your OS.`
  );
});

// ---- Overrides Interactive UI (Phase 4) ----
function renderOverridesList() {
  overridesListEl.innerHTML = "";
  const lines = (overridesInputEl.value || "").split(/\r?\n/).filter(Boolean);
  lines.forEach((ln, idx) => {
    const eq = ln.indexOf("=");
    const hw = eq > 0 ? ln.slice(0, eq).trim() : ln.trim();
    const dw = eq > 0 ? ln.slice(eq + 1).trim() : "";
    const row = document.createElement("div");
    row.className = "override-row";
    row.innerHTML =
      `<input type="text" placeholder="Hindi Word" value="${hw.replace(/"/g, "&quot;")}" data-role="hw" />` +
      `<input type="text" placeholder="DevLys Text" value="${dw.replace(/"/g, "&quot;")}" data-role="dw" />` +
      `<button type="button" style="padding:3px 7px;font-size:11px;">✕</button>`;
    const sync = () => {
      const rows = [...overridesListEl.querySelectorAll(".override-row")];
      overridesInputEl.value = rows
        .map(r => {
          const a = r.querySelector('[data-role="hw"]').value.trim();
          const b = r.querySelector('[data-role="dw"]').value.trim();
          return a && b ? `${a}=${b}` : "";
        })
        .filter(Boolean)
        .join("\n");
      saveTemplateAndRecompute(false);
    };
    row.querySelector('[data-role="hw"]').addEventListener("input", sync);
    row.querySelector('[data-role="dw"]').addEventListener("input", sync);
    row.querySelector("button").addEventListener("click", () => {
      const next = lines.filter((_, i) => i !== idx);
      overridesInputEl.value = next.join("\n");
      renderOverridesList();
      saveTemplateAndRecompute(false);
    });
    overridesListEl.appendChild(row);
  });
}

document.getElementById("btnAddOverride").addEventListener("click", () => {
  const row = document.createElement("div");
  row.className = "override-row";
  row.innerHTML =
    `<input type="text" placeholder="Hindi Word (e.g. सलूम्बर)" data-role="hw" />` +
    `<input type="text" placeholder="DevLys (e.g. lywEcj)" data-role="dw" />` +
    `<button type="button" style="padding:3px 7px;font-size:11px;">✕</button>`;
  const sync = () => {
    const rows = [...overridesListEl.querySelectorAll(".override-row")];
    overridesInputEl.value = rows
      .map(r => {
        const a = r.querySelector('[data-role="hw"]').value.trim();
        const b = r.querySelector('[data-role="dw"]').value.trim();
        return a && b ? `${a}=${b}` : "";
      })
      .filter(Boolean)
      .join("\n");
    saveTemplateAndRecompute(false);
  };
  row.querySelector('[data-role="hw"]').addEventListener("input", sync);
  row.querySelector('[data-role="dw"]').addEventListener("input", sync);
  row.querySelector("button").addEventListener("click", () => {
    row.remove();
    sync();
  });
  overridesListEl.appendChild(row);
});

function rebuildCustomOverrides() {
  const map = {};
  (overridesInputEl.value || "").split(/\r?\n/).forEach(ln => {
    const idx = ln.indexOf("=");
    if (idx > 0) {
      const k = ln.slice(0, idx).trim();
      const v = ln.slice(idx + 1).trim();
      if (k && v) map[k] = v;
    }
  });
  setCustomWordOverrides(map);
}

// ---- Logo & Profile UI ----
function updateLogoPreview() {
  if (headerLogoDataUrl) {
    logoPreviewEl.src = headerLogoDataUrl;
    logoPreviewEl.style.display = "inline-block";
  } else {
    logoPreviewEl.style.display = "none";
    logoPreviewEl.removeAttribute("src");
  }
}

function applyProfileToUi(prof) {
  if (!prof) return;
  chkTemplateEl.checked = Boolean(prof.enabled);
  if (prof.headerHtml) hdrInputEl.innerHTML = prof.headerHtml;
  else if (prof.header) hdrInputEl.innerHTML = markdownToEditorHtml(prof.header.replace(/\s+\|\s+|\|\|/g, "\n"));
  else hdrInputEl.innerHTML = "";

  if (prof.footerHtml) ftrInputEl.innerHTML = prof.footerHtml;
  else if (prof.footer) ftrInputEl.innerHTML = markdownToEditorHtml(prof.footer.replace(/\s+\|\s+|\|\|/g, "\n"));
  else ftrInputEl.innerHTML = "";

  const hdrLh = prof.hdrLineHeight || "1.25";
  const ftrLh = prof.ftrLineHeight || "1.25";
  hdrInputEl.dataset.lineHeight = hdrLh;
  ftrInputEl.dataset.lineHeight = ftrLh;
  hdrInputEl.style.lineHeight = hdrLh;
  ftrInputEl.style.lineHeight = ftrLh;
  const hdrLhSel = document.querySelector('#hdrFmtBar select[data-role="lh"]');
  const ftrLhSel = document.querySelector('#ftrFmtBar select[data-role="lh"]');
  if (hdrLhSel) hdrLhSel.value = hdrLh;
  if (ftrLhSel) ftrLhSel.value = ftrLh;
  if (chkHdrLineEl) chkHdrLineEl.checked = typeof prof.hdrLine === "boolean" ? prof.hdrLine : true;
  if (chkFtrLineEl) chkFtrLineEl.checked = typeof prof.ftrLine === "boolean" ? prof.ftrLine : true;

  kramankInputEl.value = typeof prof.kramank === "string" ? prof.kramank : "क्रमांक : ____________";
  dinankInputEl.value = typeof prof.dinank === "string" ? prof.dinank : "दिनांक : ____________";
  chkRefRowEl.checked = typeof prof.refRow === "boolean" ? prof.refRow : true;
  if (typeof syncQuickRefInputs === "function") syncQuickRefInputs();
  chkRefBoldEl.checked = Boolean(prof.refBold);
  chkRefLineEl.checked = Boolean(prof.refLine);
  refSizeEl.value = prof.refSize || 14;
  chkAutoJustifyEl.checked = typeof prof.autoJustify === "boolean" ? prof.autoJustify : true;
  chkAutoSigEl.checked = typeof prof.autoSig === "boolean" ? prof.autoSig : true;
  overridesInputEl.value = typeof prof.overrides === "string" ? prof.overrides : "";
  lineSpacingEl.value = prof.lineSpacing || "1.15";
  headerLogoDataUrl = prof.logoDataUrl || "";
  logoWidthEl.value = prof.logoWidth || 140;
  if (prof.hindiFont) document.getElementById("hindiFont").value = prof.hindiFont;
  if (prof.engFont) document.getElementById("engFont").value = prof.engFont;
  if (prof.hindiSize) document.getElementById("hindiSize").value = prof.hindiSize;
  if (prof.engSize) document.getElementById("engSize").value = prof.engSize;
  if (prof.marginsMm) {
    if (marginTopEl) marginTopEl.value = prof.marginsMm.top ?? 15;
    if (marginBottomEl) marginBottomEl.value = prof.marginsMm.bottom ?? 20;
    if (marginLeftEl) marginLeftEl.value = prof.marginsMm.left ?? 18;
    if (marginRightEl) marginRightEl.value = prof.marginsMm.right ?? 18;
  }

  applyPageMargins();
  updateLogoPreview();
  renderOverridesList();
  rebuildCustomOverrides();
  refreshFontWarning();
}

function collectProfileFromUi(name = "Default Office") {
  const [hFont, eFont, hSize, eSize] = getOpts();
  return {
    id: activeProfileId,
    name,
    enabled: chkTemplateEl.checked,
    headerHtml: hdrInputEl.innerHTML,
    footerHtml: ftrInputEl.innerHTML,
    header: hdrInputEl.innerText || "",
    footer: ftrInputEl.innerText || "",
    hdrLineHeight: hdrInputEl.dataset.lineHeight || "1.25",
    ftrLineHeight: ftrInputEl.dataset.lineHeight || "1.25",
    hdrLine: chkHdrLineEl ? chkHdrLineEl.checked : true,
    ftrLine: chkFtrLineEl ? chkFtrLineEl.checked : true,
    kramank: kramankInputEl.value,
    dinank: dinankInputEl.value,
    refRow: chkRefRowEl.checked,
    refBold: chkRefBoldEl.checked,
    refLine: chkRefLineEl.checked,
    refSize: parseInt(refSizeEl.value, 10) || 14,
    autoJustify: chkAutoJustifyEl.checked,
    autoSig: chkAutoSigEl.checked,
    overrides: overridesInputEl.value,
    lineSpacing: lineSpacingEl.value,
    logoDataUrl: headerLogoDataUrl,
    logoWidth: parseInt(logoWidthEl.value, 10) || 140,
    hindiFont: hFont,
    engFont: eFont,
    hindiSize: hSize,
    engSize: eSize,
    marginsMm: getPageMarginsMm()
  };
}

async function refreshProfilesDropdown() {
  const profiles = await listProfiles();
  profileSelectEl.innerHTML = "";
  profiles.forEach(p => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name || p.id;
    if (p.id === activeProfileId) opt.selected = true;
    profileSelectEl.appendChild(opt);
  });
}

async function refreshDraftsDropdown() {
  const drafts = await listDrafts();
  draftsSelectEl.innerHTML = `<option value="">Saved Drafts (${drafts.length})</option>`;
  drafts.forEach(d => {
    const opt = document.createElement("option");
    opt.value = d.id;
    opt.textContent = `${d.title} (${d.time})`;
    draftsSelectEl.appendChild(opt);
  });
}

async function saveTemplateAndRecompute(showMsg = false) {
  rebuildCustomOverrides();
  const existing = await getProfile(activeProfileId);
  const profileObj = collectProfileFromUi((existing && existing.name) || "Default Office");
  await saveProfile(profileObj);
  if (showMsg) statusEl.textContent = `Saved profile "${profileObj.name}" locally in IndexedDB.`;
  recompute();
}

// ---- Core Recompute & Auto-Save ----
function updatePlaceholdersButton() {
  const txt = inputEl.innerText || "";
  const hasPlaceholders = /\{\{[^}]+\}\}/.test(txt);
  btnFillPlaceholders.style.display = hasPlaceholders ? "inline-block" : "none";
}

function scheduleAutoSave() {
  if (autosaveBadge) autosaveBadge.textContent = "Saving...";
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(async () => {
    await saveActiveDoc({
      html: inputEl.innerHTML,
      draftId: activeDraftId,
      updatedAt: Date.now()
    });
    if (autosaveBadge) autosaveBadge.textContent = "Auto-saved locally";
  }, 450);
}

function recompute(skipSave = false) {
  const typingMode = currentTypingMode;
  const plainTxt = inputEl.innerText || "";
  const words = plainTxt.trim() ? plainTxt.trim().split(/\s+/).length : 0;
  const chars = plainTxt.replace(/\s+/g, "").length;
  if (wordCountEl) wordCountEl.textContent = `Words: ${words} | Chars: ${chars}`;

  const isDev = typingMode === "devlys" || (typingMode === "auto" && isLikelyDevlysText(plainTxt));
  modeBadge.textContent = typingMode === "devlys"
    ? "Mode: DevLys Typing"
    : (typingMode === "phonetic"
      ? "Mode: Phonetic Hindi"
      : (typingMode === "english"
        ? "Mode: English Typing"
        : (isDev ? "Mode: DevLys Detected" : "Mode: WYSIWYG")));

  currentBlocks = parseRichHtml(inputEl.innerHTML, typingMode, getAlignOpts());
  const [hFont, eFont, hSize, eSize] = getOpts();
  const [hdr, ftr, krm, dnk, logo, logoW, refOpts] = getHeaderFooter();
  if (inputEl && refOpts && refOpts.lineSpacing) {
    inputEl.style.lineHeight = refOpts.lineSpacing;
  }
  const prevTitle = document.getElementById("previewHeaderTitle");
  if (prevTitle) prevTitle.textContent = `2. A4 Live Preview (${hFont} ${hSize}pt + ${eFont} ${eSize}pt)`;
  const fontsBtn = document.getElementById("btnFontsMenu");
  if (fontsBtn) {
    const eShort = eFont === "Times New Roman" ? "TNR" : eFont;
    fontsBtn.textContent = `🔤 ${hFont} ${hSize}pt · ${eShort} ${eSize}pt ▾`;
  }
  previewEl.innerHTML = blocksToWordHtml(currentBlocks, hFont, eFont, hSize, eSize, hdr, ftr, krm, dnk, logo, logoW, true, refOpts);

  updatePageFitIndicator();
  updatePlaceholdersButton();
  if (!skipSave) scheduleAutoSave();
}

const pageFitBadgeEl = document.getElementById("pageFitBadge");
const btnFitOnePageEl = document.getElementById("btnFitOnePage");

function updatePageFitIndicator() {
  if (!previewEl || !pageFitBadgeEl) return;
  const h = previewEl.scrollHeight || 0;
  const singlePagePx = 1135;
  if (h <= singlePagePx) {
    pageFitBadgeEl.textContent = "📄 1 Page";
    pageFitBadgeEl.className = "page-fit-badge ok";
    if (btnFitOnePageEl) btnFitOnePageEl.style.display = "none";
  } else {
    const estPages = Math.max(2, Math.ceil(h / 1122));
    pageFitBadgeEl.textContent = `⚠️ ${estPages} Pages`;
    pageFitBadgeEl.className = "page-fit-badge warn";
    if (btnFitOnePageEl) btnFitOnePageEl.style.display = "inline-block";
  }
}

if (btnFitOnePageEl) {
  btnFitOnePageEl.addEventListener("click", () => {
    const lsSteps = ["1.5", "1.35", "1.15", "1.05", "1.0"];
    const hSizeEl = document.getElementById("hindiSize");
    const eSizeEl = document.getElementById("engSize");
    let safety = 0;
    while (previewEl.scrollHeight > 1135 && safety++ < 8) {
      const curLs = lineSpacingEl.value || "1.15";
      const lsIdx = lsSteps.indexOf(curLs);
      if (lsIdx >= 0 && lsIdx < lsSteps.length - 1) {
        lineSpacingEl.value = lsSteps[lsIdx + 1];
      } else {
        const hs = parseFloat(hSizeEl.value) || 14;
        const es = parseFloat(eSizeEl.value) || 12;
        if (hs > 11) {
          hSizeEl.value = String(hs - 1);
          eSizeEl.value = String(Math.max(9.5, es - 0.5));
        } else {
          break;
        }
      }
      recompute(true);
    }
    saveTemplateAndRecompute(false);
    setStatus(previewEl.scrollHeight <= 1135 ? "Adjusted spacing/font to fit cleanly on 1 A4 page." : "Tightened spacing to minimum compact fit.");
  });
}

function setEditorFromMarkdown(mdText) {
  inputEl.innerHTML = markdownToEditorHtml(mdText);
  recompute();
}

// ---- Preview Zoom (Phase 3) ----
previewZoomEl.addEventListener("change", () => {
  const z = parseFloat(previewZoomEl.value) || 1;
  previewEl.style.transform = `scale(${z})`;
});

// ---- Smart Dropdown Menus ----
const menuPairs = [
  ["btnRefMenu", "refMenu"],
  ["btnFontsMenu", "fontsMenu"],
  ["btnExportMenu", "exportMenu"],
  ["btnToolsMenu", "toolsMenu"]
];

function closeAllDropdowns(exceptId = null) {
  menuPairs.forEach(([, menuId]) => {
    if (menuId !== exceptId) {
      const m = document.getElementById(menuId);
      if (m) {
        m.classList.remove("open");
        if (menuId === "refMenu") m.style.display = "none";
      }
    }
  });
}

menuPairs.forEach(([btnId, menuId]) => {
  const btn = document.getElementById(btnId);
  const menu = document.getElementById(menuId);
  if (!btn || !menu) return;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = menu.classList.contains("open");
    closeAllDropdowns();
    if (!isOpen) {
      menu.classList.add("open");
      if (menuId === "refMenu") menu.style.display = "block";
    }
  });
  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target.closest("button") && menuId !== "fontsMenu" && menuId !== "refMenu") {
      menu.classList.remove("open");
    }
  });
});

document.addEventListener("click", () => closeAllDropdowns());

document.querySelectorAll(".font-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.getElementById("hindiFont").value = btn.dataset.hf;
    document.getElementById("hindiSize").value = btn.dataset.hs;
    document.getElementById("engFont").value = btn.dataset.ef;
    document.getElementById("engSize").value = btn.dataset.es;
    refreshFontWarning();
    saveTemplateAndRecompute(false);
    closeAllDropdowns();
  });
});

// ---- Pane Full Screen Toggle ----
const mainEl = document.querySelector("main");
const btnFsEditor = document.getElementById("btnFsEditor");
const btnFsPreview = document.getElementById("btnFsPreview");

function setFocusPane(mode) {
  mainEl.classList.remove("focus-editor", "focus-preview");
  btnFsEditor.classList.remove("active");
  btnFsPreview.classList.remove("active");
  btnFsEditor.textContent = "⛶";
  btnFsPreview.textContent = "⛶";
  if (mode === "editor") {
    mainEl.classList.add("focus-editor");
    btnFsEditor.classList.add("active");
    btnFsEditor.textContent = "⤢ Split";
    inputEl.focus();
  } else if (mode === "preview") {
    mainEl.classList.add("focus-preview");
    btnFsPreview.classList.add("active");
    btnFsPreview.textContent = "⤢ Split";
  }
}

btnFsEditor.addEventListener("click", () => {
  setFocusPane(mainEl.classList.contains("focus-editor") ? "split" : "editor");
});

btnFsPreview.addEventListener("click", () => {
  setFocusPane(mainEl.classList.contains("focus-preview") ? "split" : "preview");
});

// ---- Modal Close on Escape / Backdrop (Phase 1) ----
function closeAllModals() {
  tplModalEl.style.display = "none";
  placeholderModalEl.style.display = "none";
  helpModalEl.style.display = "none";
  if (aiModalEl) aiModalEl.style.display = "none";
  if (sigModalEl) sigModalEl.style.display = "none";
  closeAllDropdowns();
}

document.getElementById("btnHelp").addEventListener("click", () => {
  closeAllDropdowns();
  helpModalEl.style.display = "flex";
});
document.getElementById("btnCloseHelp").addEventListener("click", () => {
  helpModalEl.style.display = "none";
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeAllModals();
    setFocusPane("split");
  }
});
[tplModalEl, placeholderModalEl, helpModalEl, aiModalEl, sigModalEl].filter(Boolean).forEach(m => {
  m.addEventListener("click", (e) => {
    if (e.target === m) closeAllModals();
  });
});

// ---- Profile Switcher Events ----
profileSelectEl.addEventListener("change", async (e) => {
  activeProfileId = e.target.value;
  await setActiveProfileId(activeProfileId);
  const prof = await getProfile(activeProfileId);
  applyProfileToUi(prof);
  recompute();
});

document.getElementById("btnNewProfile").addEventListener("click", async () => {
  const name = prompt("Enter new Letterpad profile name (e.g. Block Office):");
  if (!name || !name.trim()) return;
  const newId = `prof_${Date.now()}`;
  activeProfileId = newId;
  const prof = collectProfileFromUi(name.trim());
  await saveProfile(prof);
  await setActiveProfileId(newId);
  await refreshProfilesDropdown();
  statusEl.textContent = `Created profile "${name.trim()}".`;
});

document.getElementById("btnRenameProfile").addEventListener("click", async () => {
  const existing = await getProfile(activeProfileId);
  const newName = prompt("Rename Letterpad profile:", (existing && existing.name) || "");
  if (!newName || !newName.trim()) return;
  await saveProfile({ ...(existing || collectProfileFromUi()), id: activeProfileId, name: newName.trim() });
  await refreshProfilesDropdown();
  statusEl.textContent = `Renamed profile to "${newName.trim()}".`;
});

document.getElementById("btnDeleteProfile").addEventListener("click", async () => {
  const profiles = await listProfiles();
  if (profiles.length <= 1) {
    alert("Cannot delete the last remaining profile.");
    return;
  }
  await deleteProfile(activeProfileId);
  const remaining = await listProfiles();
  activeProfileId = remaining[0].id;
  await setActiveProfileId(activeProfileId);
  applyProfileToUi(remaining[0]);
  await refreshProfilesDropdown();
  recompute();
});

// ---- Header / Footer Modal Formatting ----
[hdrInputEl, ftrInputEl].forEach(ed => {
  ed.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) document.execCommand("outdent", false, null);
      else document.execCommand("insertText", false, "\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0");
      saveTemplateAndRecompute(false);
    }
  });
});
function applyStyleToHfSelection(targetEl, prop, val) {
  targetEl.focus();
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) {
    const sp = document.createElement("span");
    sp.style[prop] = val;
    try {
      sp.appendChild(range.extractContents());
      range.insertNode(sp);
      range.selectNodeContents(sp);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
    saveTemplateAndRecompute(false);
    return;
  }
  let node = range.startContainer;
  while (node && node !== targetEl && node.parentNode !== targetEl) {
    node = node.parentNode;
  }
  if (node && node !== targetEl && node.nodeType === 1) {
    node.style[prop] = val;
  } else if (targetEl.textContent.trim()) {
    const sp = document.createElement("span");
    sp.style[prop] = val;
    while (targetEl.firstChild) sp.appendChild(targetEl.firstChild);
    targetEl.appendChild(sp);
  }
  saveTemplateAndRecompute(false);
}

function setupHfToolbar(barEl, targetEl) {
  if (!barEl || !targetEl) return;
  const sizeOpts = ["8pt", "9pt", "10pt", "11pt", "12pt", "14pt", "16pt", "18pt", "20pt", "22pt", "24pt"]
    .map(s => `<option value="${s}">${s.replace("pt", " pt")}</option>`).join("");
  const lhOpts = ["1.0", "1.15", "1.25", "1.35", "1.5", "1.8", "2.0"]
    .map(l => `<option value="${l}"${l === "1.25" ? " selected" : ""}>LH: ${l}</option>`).join("");
  barEl.innerHTML =
    `<div class="ribbon-group" title="History">` +
      `<button type="button" class="hf-fmt-btn" data-cmd="undo" title="Undo (Ctrl+Z)">↩</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="redo" title="Redo (Ctrl+Y)">↪</button>` +
    `</div>` +
    `<div class="ribbon-group" title="Font Style">` +
      `<select data-role="font" title="Font Family" style="font-size:12px;padding:2px 4px;max-width:110px;">` +
        `<option value="">Font...</option>` +
        `<option value="DevLys 010">DevLys 010</option>` +
        `<option value="Kruti Dev 010">Kruti Dev 010</option>` +
        `<option value="Times New Roman">Times New Roman</option>` +
        `<option value="Calibri">Calibri</option>` +
        `<option value="Arial">Arial</option>` +
        `<option value="Segoe UI">Segoe UI</option>` +
      `</select>` +
      `<select data-role="size" title="Font Size" style="font-size:12px;padding:2px 4px;"><option value="">Size...</option>${sizeOpts}</select>` +
      `<select data-role="lh" title="Line Height" style="font-size:12px;padding:2px 4px;">${lhOpts}</select>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button>` +
      `<input type="color" data-role="color" value="#000000" title="Text Color" style="width:24px;height:24px;padding:1px;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;background:#fff;" />` +
      `<input type="color" data-role="bgcolor" value="#fef08a" title="Highlight / Background Color" style="width:24px;height:24px;padding:1px;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;background:#fff;" />` +
      `<button type="button" class="hf-fmt-btn" data-cmd="removeFormat" title="Clear Formatting">Tx</button>` +
    `</div>` +
    `<div class="ribbon-group" title="Alignment">` +
      `<button type="button" class="hf-fmt-btn" data-cmd="justifyLeft" title="Align Left">⫦</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="justifyCenter" title="Align Center">⫩</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="justifyRight" title="Align Right">⫧</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="justifyFull" title="Justify">☰</button>` +
    `</div>` +
    `<div class="ribbon-group" title="Lists & Insert">` +
      `<button type="button" class="hf-fmt-btn" data-cmd="insertOrderedList" title="Numbered List">1.</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="insertUnorderedList" title="Bullet List">•</button>` +
      `<button type="button" data-role="table" title="Insert Table">⊞ Table</button>` +
      `<button type="button" class="hf-fmt-btn" data-cmd="insertHorizontalRule" title="Insert Divider Line">―</button>` +
    `</div>`;

  barEl.querySelectorAll(".hf-fmt-btn").forEach(b => {
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      targetEl.focus();
      document.execCommand(b.dataset.cmd, false, null);
      saveTemplateAndRecompute(false);
    });
  });
  const tblBtn = barEl.querySelector('button[data-role="table"]');
  tblBtn.addEventListener("mousedown", (e) => e.preventDefault());
  tblBtn.addEventListener("click", () => {
    targetEl.focus();
    document.execCommand("insertHTML", false, "<table><tr><td>&nbsp;</td><td>&nbsp;</td></tr></table>");
    saveTemplateAndRecompute(false);
  });
  barEl.querySelector('select[data-role="font"]').addEventListener("change", (e) => {
    if (e.target.value) applyStyleToHfSelection(targetEl, "fontFamily", `'${e.target.value}'`);
    e.target.value = "";
  });
  barEl.querySelector('select[data-role="size"]').addEventListener("change", (e) => {
    if (e.target.value) applyStyleToHfSelection(targetEl, "fontSize", e.target.value);
    e.target.value = "";
  });
  barEl.querySelector('select[data-role="lh"]').addEventListener("change", (e) => {
    const lh = e.target.value || "1.25";
    targetEl.dataset.lineHeight = lh;
    targetEl.style.lineHeight = lh;
    saveTemplateAndRecompute(false);
  });
  barEl.querySelector('input[data-role="color"]').addEventListener("input", (e) => {
    targetEl.focus();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("foreColor", false, e.target.value);
    saveTemplateAndRecompute(false);
  });
  barEl.querySelector('input[data-role="bgcolor"]').addEventListener("input", (e) => {
    targetEl.focus();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("hiliteColor", false, e.target.value);
    saveTemplateAndRecompute(false);
  });
}

setupHfToolbar(document.getElementById("hdrFmtBar"), hdrInputEl);
setupHfToolbar(document.getElementById("ftrFmtBar"), ftrInputEl);

// ---- Logo & Letterpad Settings ----
logoInputEl.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxW = 400;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      headerLogoDataUrl = canvas.toDataURL("image/png");
      updateLogoPreview();
      saveTemplateAndRecompute(false);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
});
logoWidthEl.addEventListener("change", () => saveTemplateAndRecompute(false));
document.getElementById("btnRemoveLogo").addEventListener("click", () => {
  headerLogoDataUrl = "";
  logoInputEl.value = "";
  updateLogoPreview();
  saveTemplateAndRecompute(false);
});

chkTemplateEl.addEventListener("change", () => saveTemplateAndRecompute(false));
hdrInputEl.addEventListener("input", () => saveTemplateAndRecompute(false));
ftrInputEl.addEventListener("input", () => saveTemplateAndRecompute(false));
kramankInputEl.addEventListener("input", () => saveTemplateAndRecompute(false));
dinankInputEl.addEventListener("input", () => saveTemplateAndRecompute(false));
if (chkHdrLineEl) chkHdrLineEl.addEventListener("change", () => saveTemplateAndRecompute(false));
if (chkFtrLineEl) chkFtrLineEl.addEventListener("change", () => saveTemplateAndRecompute(false));
chkRefRowEl.addEventListener("change", () => saveTemplateAndRecompute(false));
chkRefBoldEl.addEventListener("change", () => saveTemplateAndRecompute(false));
chkRefLineEl.addEventListener("change", () => saveTemplateAndRecompute(false));
refSizeEl.addEventListener("change", () => saveTemplateAndRecompute(false));
chkAutoJustifyEl.addEventListener("change", () => saveTemplateAndRecompute(false));
chkAutoSigEl.addEventListener("change", () => saveTemplateAndRecompute(false));
lineSpacingEl.addEventListener("change", () => saveTemplateAndRecompute(false));

document.getElementById("btnOpenTpl").addEventListener("click", () => { tplModalEl.style.display = "flex"; });
document.getElementById("btnCloseTpl").addEventListener("click", () => { tplModalEl.style.display = "none"; });

const quickKramankEl = document.getElementById("quickKramankInput");
const quickDinankEl = document.getElementById("quickDinankInput");
const quickChkRefRowEl = document.getElementById("quickChkRefRow");
const filePresetSelectEl = document.getElementById("filePresetSelect");
const FILE_PRESETS_KEY = "uni2devlys_file_presets_v1";
const DEFAULT_FILE_PRESETS = [
  "क्रमांक : ____________",
  "File : F.( )/Dept/2026/",
  "क्रमांक : प.1( )/कार्यालय/2026/"
];

function updateRefMenuLabel() {
  const btn = document.getElementById("btnRefMenu");
  if (!btn) return;
  const k = (kramankInputEl.value || "").trim();
  const isDefault = !k || /^क्रमांक\s*[:\-]?\s*_*$/i.test(k);
  if (!chkRefRowEl.checked || isDefault) {
    btn.textContent = "📋 File / Ref No. ▾";
    return;
  }
  const tail = k.length > 16 ? `...${k.slice(-12)}` : k;
  btn.textContent = `📋 ${tail} ▾`;
}

function syncQuickRefInputs() {
  if (quickKramankEl) quickKramankEl.value = kramankInputEl.value;
  if (quickDinankEl) quickDinankEl.value = dinankInputEl.value;
  if (quickChkRefRowEl) quickChkRefRowEl.checked = chkRefRowEl.checked;
  updateRefMenuLabel();
}

function loadFilePresets() {
  try {
    const raw = localStorage.getItem(FILE_PRESETS_KEY);
    const arr = raw ? JSON.parse(raw) : DEFAULT_FILE_PRESETS;
    return Array.isArray(arr) && arr.length ? arr : [...DEFAULT_FILE_PRESETS];
  } catch {
    return [...DEFAULT_FILE_PRESETS];
  }
}

function renderFilePresets() {
  if (!filePresetSelectEl) return;
  const presets = loadFilePresets();
  filePresetSelectEl.innerHTML = '<option value="">-- Choose saved File No. --</option>';
  presets.forEach(p => {
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    filePresetSelectEl.appendChild(opt);
  });
}
renderFilePresets();
syncQuickRefInputs();

function incrementKramankValue() {
  const val = kramankInputEl.value;
  const m = /(\d+)(\D*)$/.exec(val);
  if (m) {
    const nextNum = String(parseInt(m[1], 10) + 1).padStart(m[1].length, "0");
    kramankInputEl.value = val.slice(0, m.index) + nextNum + m[2];
  } else {
    kramankInputEl.value = `${val.replace(/_+$/, "").trim()} 01`;
  }
  syncQuickRefInputs();
  saveTemplateAndRecompute(false);
}

function setTodayDinankValue() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  dinankInputEl.value = `दिनांक : ${dd}.${mm}.${yyyy}`;
  syncQuickRefInputs();
  saveTemplateAndRecompute(false);
}

document.getElementById("btnIncKramank").addEventListener("click", incrementKramankValue);
document.getElementById("btnTodayDate").addEventListener("click", setTodayDinankValue);

if (quickKramankEl) {
  quickKramankEl.addEventListener("input", () => {
    kramankInputEl.value = quickKramankEl.value;
    saveTemplateAndRecompute(false);
  });
}
if (quickDinankEl) {
  quickDinankEl.addEventListener("input", () => {
    dinankInputEl.value = quickDinankEl.value;
    saveTemplateAndRecompute(false);
  });
}
if (quickChkRefRowEl) {
  quickChkRefRowEl.addEventListener("change", () => {
    chkRefRowEl.checked = quickChkRefRowEl.checked;
    saveTemplateAndRecompute(false);
  });
}
kramankInputEl.addEventListener("input", syncQuickRefInputs);
dinankInputEl.addEventListener("input", syncQuickRefInputs);
chkRefRowEl.addEventListener("change", syncQuickRefInputs);

document.getElementById("btnQuickIncKramank")?.addEventListener("click", incrementKramankValue);
document.getElementById("btnQuickTodayDate")?.addEventListener("click", setTodayDinankValue);
document.getElementById("btnQuickSignedDate")?.addEventListener("click", () => {
  dinankInputEl.value = "Salumber Date: Signed Date";
  syncQuickRefInputs();
  saveTemplateAndRecompute(false);
});
filePresetSelectEl?.addEventListener("change", () => {
  if (!filePresetSelectEl.value) return;
  kramankInputEl.value = filePresetSelectEl.value;
  chkRefRowEl.checked = true;
  syncQuickRefInputs();
  saveTemplateAndRecompute(false);
});
document.getElementById("btnSaveFilePreset")?.addEventListener("click", () => {
  const val = (quickKramankEl?.value || kramankInputEl.value || "").trim();
  if (!val) return;
  const presets = loadFilePresets();
  if (!presets.includes(val)) {
    presets.unshift(val);
    localStorage.setItem(FILE_PRESETS_KEY, JSON.stringify(presets.slice(0, 25)));
    renderFilePresets();
  }
  if (filePresetSelectEl) filePresetSelectEl.value = val;
  setStatus("Saved File No. preset.");
});
document.getElementById("btnDelFilePreset")?.addEventListener("click", () => {
  const sel = filePresetSelectEl?.value;
  if (!sel) return;
  const presets = loadFilePresets().filter(p => p !== sel);
  localStorage.setItem(FILE_PRESETS_KEY, JSON.stringify(presets));
  renderFilePresets();
  setStatus("Deleted File No. preset.");
});

document.getElementById("btnExportTpl").addEventListener("click", async () => {
  await saveTemplateAndRecompute(false);
  const prof = await getProfile(activeProfileId);
  const blob = new Blob([JSON.stringify(prof || {}, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "letterpad_profile.json";
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = "Exported letterpad_profile.json.";
});

const tplFileEl = document.getElementById("tplFileInput");
document.getElementById("btnImportTpl").addEventListener("click", () => tplFileEl.click());
tplFileEl.addEventListener("change", async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    applyProfileToUi({ ...obj, enabled: obj.enabled !== false });
    await saveTemplateAndRecompute(true);
  } catch (err) {
    alert("Invalid profile JSON: " + err.message);
  } finally {
    tplFileEl.value = "";
  }
});

document.getElementById("btnResetTpl").addEventListener("click", async () => {
  applyProfileToUi({
    enabled: chkTemplateEl.checked,
    kramank: "क्रमांक : ____________",
    dinank: "दिनांक : ____________",
    refRow: true,
    autoJustify: true,
    autoSig: true,
    logoWidth: 140
  });
  await saveTemplateAndRecompute(true);
});

document.getElementById("btnSaveTpl").addEventListener("click", async () => {
  chkTemplateEl.checked = true;
  await saveTemplateAndRecompute(true);
  tplModalEl.style.display = "none";
});

// ---- Smart Placeholders Modal (Phase 4) ----
btnFillPlaceholders.addEventListener("click", () => {
  const txt = inputEl.innerText || "";
  const matches = [...txt.matchAll(/\{\{([^}]+)\}\}/g)].map(m => m[1].trim());
  const unique = [...new Set(matches)];
  if (!unique.length) return;

  placeholderFieldsEl.innerHTML = "";
  unique.forEach(key => {
    const lbl = document.createElement("label");
    lbl.style.fontSize = "13px";
    lbl.style.fontWeight = "600";
    lbl.innerHTML = `${key.replace(/_/g, " ")}:<input type="text" data-ph="${key.replace(/"/g, "&quot;")}" placeholder="Enter ${key}..." style="width:100%;margin-top:3px;" />`;
    placeholderFieldsEl.appendChild(lbl);
  });
  placeholderModalEl.style.display = "flex";
  const firstInput = placeholderFieldsEl.querySelector("input");
  if (firstInput) firstInput.focus();
});

document.getElementById("btnClosePlaceholders").addEventListener("click", () => {
  placeholderModalEl.style.display = "none";
});

document.getElementById("btnApplyPlaceholders").addEventListener("click", () => {
  const inputs = [...placeholderFieldsEl.querySelectorAll("input[data-ph]")];
  let html = inputEl.innerHTML;
  inputs.forEach(inp => {
    const val = inp.value.trim();
    if (!val) return;
    const token = `{{${inp.dataset.ph}}}`;
    html = html.split(token).join(val);
  });
  inputEl.innerHTML = html;
  placeholderModalEl.style.display = "none";
  recompute();
  statusEl.textContent = "Applied template placeholders.";
});

// ---- Table Context Controls (Phase 4) ----
function getActiveTableCell() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const el = sel.getRangeAt(0).startContainer;
  const node = el.nodeType === 1 ? el : el.parentElement;
  return node ? node.closest("td, th") : null;
}

function updateTableContextVisibility() {
  const cell = getActiveTableCell();
  tableCtxGroupEl.style.display = cell ? "inline-flex" : "none";
}

document.addEventListener("selectionchange", () => {
  if (document.activeElement === inputEl) updateTableContextVisibility();
});

document.getElementById("tblAddRow").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) return;
  const tr = cell.closest("tr");
  const newRow = tr.cloneNode(true);
  newRow.querySelectorAll("td, th").forEach(c => { c.innerHTML = "&nbsp;"; });
  tr.after(newRow);
  recompute();
});

document.getElementById("tblDelRow").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) return;
  const tr = cell.closest("tr");
  const tbl = tr.closest("table");
  if (tbl.querySelectorAll("tr").length > 1) tr.remove();
  else tbl.remove();
  recompute();
});

document.getElementById("tblAddCol").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) return;
  const colIdx = cell.cellIndex;
  const tbl = cell.closest("table");
  tbl.querySelectorAll("tr").forEach((tr, rIdx) => {
    const newCell = document.createElement(rIdx === 0 && tr.querySelector("th") ? "th" : "td");
    newCell.innerHTML = "&nbsp;";
    const ref = tr.cells[colIdx];
    if (ref) ref.after(newCell);
    else tr.appendChild(newCell);
  });
  recompute();
});

document.getElementById("tblDelCol").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) return;
  const colIdx = cell.cellIndex;
  const tbl = cell.closest("table");
  if (tbl.rows[0] && tbl.rows[0].cells.length <= 1) {
    tbl.remove();
  } else {
    tbl.querySelectorAll("tr").forEach(tr => {
      if (tr.cells[colIdx]) tr.deleteCell(colIdx);
    });
  }
  recompute();
});

document.getElementById("tblMergeLeft").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell || !cell.previousElementSibling) return;
  const prev = cell.previousElementSibling;
  const curText = cell.innerHTML.replace(/^(&nbsp;|\s)+|(&nbsp;|\s)+$/g, "");
  if (curText) prev.innerHTML = `${prev.innerHTML.replace(/(&nbsp;|\s)+$/g, "")} ${curText}`.trim();
  cell.innerHTML = "&nbsp;";
  recompute();
});

document.getElementById("tblSplitCell").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell || !cell.nextElementSibling) return;
  const txt = (cell.innerText || "").trim();
  const parts = txt.split(/\s+/);
  if (parts.length < 2) return;
  cell.textContent = parts[0];
  const nxt = cell.nextElementSibling;
  const nxtTxt = (nxt.innerText || "").trim();
  nxt.textContent = nxtTxt ? `${parts.slice(1).join(" ")} ${nxtTxt}` : parts.slice(1).join(" ");
  recompute();
});

tableCtxGroupEl.querySelectorAll("button").forEach(btn => {
  btn.addEventListener("mousedown", (e) => e.preventDefault());
});

document.getElementById("tblSwapLeft").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) { statusEl.textContent = "Click inside a table cell first."; return; }
  if (cell.cellIndex < 1) { statusEl.textContent = "Place cursor in column 2 or later to swap left."; return; }
  const colIdx = cell.cellIndex;
  const tbl = cell.closest("table");
  tbl.querySelectorAll("tr").forEach(tr => {
    const cur = tr.cells[colIdx];
    const prev = tr.cells[colIdx - 1];
    if (cur && prev) {
      const tmp = prev.innerHTML;
      prev.innerHTML = cur.innerHTML;
      cur.innerHTML = tmp;
    }
  });
  recompute();
  statusEl.textContent = `Swapped column ${colIdx + 1} with column ${colIdx}.`;
});

document.getElementById("tblSwapCellLeft").addEventListener("click", () => {
  const sel = window.getSelection();
  const cell = getActiveTableCell();
  if (!cell) { statusEl.textContent = "Click inside a table cell first."; return; }
  if (cell.cellIndex < 1) { statusEl.textContent = "Place cursor in column 2 or later to swap left."; return; }
  const colIdx = cell.cellIndex;
  const tbl = cell.closest("table");
  const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;

  let swappedCount = 0;
  if (range && !range.collapsed) {
    tbl.querySelectorAll("tr").forEach(tr => {
      const cur = tr.cells[colIdx];
      const prev = tr.cells[colIdx - 1];
      if (cur && prev && (range.intersectsNode(cur) || range.intersectsNode(prev))) {
        const tmp = prev.innerHTML;
        prev.innerHTML = cur.innerHTML;
        cur.innerHTML = tmp;
        swappedCount++;
      }
    });
  }
  if (!swappedCount) {
    const prev = cell.previousElementSibling;
    if (prev) {
      const tmp = prev.innerHTML;
      prev.innerHTML = cell.innerHTML;
      cell.innerHTML = tmp;
      swappedCount = 1;
    }
  }
  recompute();
  statusEl.textContent = `Swapped ${swappedCount} cell(s) with left cell.`;
});

document.getElementById("tblAddColNums").addEventListener("click", () => {
  const cell = getActiveTableCell();
  if (!cell) return;
  const tbl = cell.closest("table");
  const firstRow = tbl.rows[0];
  if (!firstRow) return;
  const colCount = firstRow.cells.length;
  const numRow = document.createElement("tr");
  for (let c = 1; c <= colCount; c++) {
    const td = document.createElement("td");
    td.style.textAlign = "center";
    td.innerHTML = `<b>${c}</b>`;
    numRow.appendChild(td);
  }
  firstRow.after(numRow);
  recompute();
});

// ---- Main Editor Events ----
inputEl.addEventListener("paste", (e) => {
  const html = e.clipboardData.getData("text/html");
  const plain = e.clipboardData.getData("text/plain");
  if (currentTypingMode !== "auto") {
    currentTypingMode = "auto";
    modeBtns.forEach(b => b.classList.toggle("btn-mode-active", b.dataset.mode === "auto"));
  }
  if (!html && plain) {
    const tsvLines = plain.replace(/\r\n/g, "\n").split("\n").filter(l => l.trim());
    if (tsvLines.length >= 2 && tsvLines.every(l => l.includes("\t"))) {
      e.preventDefault();
      const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const rowsHtml = tsvLines.map((ln, idx) => {
        const tag = idx === 0 ? "th" : "td";
        return `<tr>${ln.split("\t").map(c => `<${tag}>${esc(c.trim()) || "&nbsp;"}</${tag}>`).join("")}</tr>`;
      }).join("");
      execFmt("insertHTML", `<table>${rowsHtml}</table><p><br/></p>`);
      return;
    }
    if (plain.includes("**") || /^\s*\d+\.\s+/m.test(plain) || /^\s*\|.*\|\s*$/m.test(plain)) {
      e.preventDefault();
      setEditorFromMarkdown(plain);
      return;
    }
  }
  setTimeout(recompute, 0);
});
inputEl.addEventListener("input", () => recompute());

["hindiFont", "engFont"].forEach(id => {
  document.getElementById(id).addEventListener("change", () => {
    if (id === "hindiFont") refreshFontWarning();
    saveTemplateAndRecompute(false);
  });
});

["hindiSize", "engSize"].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener("input", () => recompute());
  el.addEventListener("change", () => saveTemplateAndRecompute(false));
});

[marginTopEl, marginBottomEl, marginLeftEl, marginRightEl].forEach(el => {
  if (!el) return;
  el.addEventListener("input", () => applyPageMargins());
  el.addEventListener("change", () => {
    applyPageMargins();
    saveTemplateAndRecompute(false);
  });
});

document.getElementById("btnSample").addEventListener("click", () => {
  activeDraftId = null;
  setEditorFromMarkdown(DUMMY_SAMPLE);
  statusEl.textContent = "Loaded dummy sample.";
});

document.getElementById("btnClear").addEventListener("click", () => {
  activeDraftId = null;
  inputEl.innerHTML = "";
  recompute();
  statusEl.textContent = "Cleared.";
});

// ---- Full Backup & Restore (Transfer Across Computers) ----
const backupFileEl = document.getElementById("backupFileInput");
document.getElementById("btnExportAll").addEventListener("click", async () => {
  const payload = await exportAllData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `uni2devlys_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = "Exported full backup (profiles + custom templates + drafts).";
});

document.getElementById("btnImportAll").addEventListener("click", () => backupFileEl.click());
backupFileEl.addEventListener("change", async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const payload = JSON.parse(await f.text());
    await importAllData(payload);
    activeProfileId = await getActiveProfileId();
    const prof = await getProfile(activeProfileId);
    applyProfileToUi(prof);
    await refreshProfilesDropdown();
    await refreshTemplatesDropdown();
    await refreshDraftsDropdown();
    recompute();
    statusEl.textContent = "Restored full backup (profiles + custom templates + drafts).";
  } catch (err) {
    alert("Invalid backup file: " + err.message);
  } finally {
    backupFileEl.value = "";
  }
});

// ---- Lazy-Loaded File Importer (Phase 1) ----
document.getElementById("btnImport").addEventListener("click", () => fileInputEl.click());
fileInputEl.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  statusEl.textContent = `Loading importer & reading ${file.name}...`;
  try {
    const { importDocumentFile } = await import("./core/importers.js");
    const result = await importDocumentFile(file);
    activeDraftId = null;
    if (result.type === "html") {
      inputEl.innerHTML = result.content;
      recompute();
    } else {
      setEditorFromMarkdown(result.content);
    }
    statusEl.textContent = `Imported ${file.name} locally (offline-ready).`;
  } catch (err) {
    statusEl.textContent = `Import error: ${err.message}`;
    alert(`Could not import ${file.name}:\n${err.message}`);
  } finally {
    fileInputEl.value = "";
  }
});

// ---- Batch File Conversion to ZIP (Phase 4) ----
document.getElementById("btnBatchConvert").addEventListener("click", () => batchInputEl.click());
batchInputEl.addEventListener("change", async (e) => {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  statusEl.textContent = `Batch converting ${files.length} file(s)...`;
  try {
    const [{ default: JSZip }, { importDocumentFile }] = await Promise.all([
      import("jszip"),
      import("./core/importers.js")
    ]);
    const zip = new JSZip();
    const [hFont, eFont, hSize, eSize] = getOpts();
    const [hdr, ftr, krm, dnk, logo, logoW, refOpts] = getHeaderFooter();

    for (const f of files) {
      const res = await importDocumentFile(f);
      const blocks = res.type === "html"
        ? parseRichHtml(res.content, "auto", getAlignOpts())
        : parseMarkdownOrPlain(res.content, "auto", getAlignOpts());
      const blob = await generateDocxBlob({
        blocks,
        hFont,
        eFont,
        hSize,
        eSize,
        hdrHtml: hdr,
        ftrHtml: ftr,
        kramankText: krm,
        dinankText: dnk,
        logoDataUrl: logo,
        logoWidth: logoW,
        refOpts,
        marginsMm: getPageMarginsMm()
      });
      const outName = f.name.replace(/\.[^.]+$/, "") + "_DevLys.docx";
      zip.file(outName, blob);
    }

    const zipBlob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DevLys_Batch_${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    statusEl.textContent = `Batch converted ${files.length} file(s) into ZIP.`;
  } catch (err) {
    statusEl.textContent = `Batch error: ${err.message}`;
    alert(`Batch conversion error:\n${err.message}`);
  } finally {
    batchInputEl.value = "";
  }
});

// ---- Export / Copy / Download .docx & .doc / Print ----
document.getElementById("btnCopyRaw").addEventListener("click", async () => {
  const plain = blocksToPlain(currentBlocks);
  await navigator.clipboard.writeText(plain);
  statusEl.textContent = "Copied raw DevLys text.";
});

document.getElementById("btnCopyWord").addEventListener("click", async () => {
  window.__captureIncrementalAiLearning?.();
  const btn = document.getElementById("btnCopyWord");
  const [hFont, eFont, hSize, eSize] = getOpts();
  const [hdr, ftr, krm, dnk, logo, logoW, refOpts] = getHeaderFooter();
  if (inputEl && refOpts && refOpts.lineSpacing) {
    inputEl.style.lineHeight = refOpts.lineSpacing;
  }
  const bodyHtml = blocksToWordHtml(currentBlocks, hFont, eFont, hSize, eSize, hdr, ftr, krm, dnk, logo, logoW, false, refOpts);
  const fullHtml =
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">` +
    `<head><meta charset="utf-8"></head><body><!--StartFragment-->${bodyHtml}<!--EndFragment--></body></html>`;
  const plain = blocksToPlain(currentBlocks);
  let copied = false;

  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([fullHtml], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" })
        })
      ]);
      copied = true;
    }
  } catch (_) {}

  if (!copied) {
    const tmp = document.createElement("div");
    tmp.contentEditable = "true";
    tmp.style.position = "fixed";
    tmp.style.left = "-9999px";
    tmp.style.top = "0";
    tmp.innerHTML = bodyHtml;
    document.body.appendChild(tmp);
    tmp.focus();
    const range = document.createRange();
    range.selectNodeContents(tmp);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    copied = document.execCommand("copy");
    sel.removeAllRanges();
    document.body.removeChild(tmp);
  }

  if (copied) {
    statusEl.textContent = `Copied for MS Word! (${hFont} ${hSize}pt + ${eFont} ${eSize}pt). Press Ctrl+V in MS Word.`;
    const orig = btn.textContent;
    btn.textContent = "✓ Copied!";
    setTimeout(() => { btn.textContent = orig; }, 1600);
  } else {
    statusEl.textContent = "Clipboard blocked by browser. Please use 'Download .docx'.";
  }
});

document.getElementById("btnDownloadDocx").addEventListener("click", async () => {
  window.__captureIncrementalAiLearning?.();
  statusEl.textContent = "Generating native .docx...";
  try {
    const [hFont, eFont, hSize, eSize] = getOpts();
    const [hdr, ftr, krm, dnk, logo, logoW, refOpts] = getHeaderFooter();
    const blob = await generateDocxBlob({
      blocks: currentBlocks,
      hFont,
      eFont,
      hSize,
      eSize,
      hdrHtml: hdr,
      ftrHtml: ftr,
      kramankText: krm,
      dinankText: dnk,
      logoDataUrl: logo,
      logoWidth: logoW,
      refOpts,
      marginsMm: getPageMarginsMm()
    });
    const filename = suggestFilename(inputEl.innerText || "", ".docx", chkRefRowEl.checked ? dinankInputEl.value : "");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    statusEl.textContent = `Downloaded ${filename} (native .docx).`;
  } catch (err) {
    statusEl.textContent = `DOCX export error: ${err.message}`;
    alert(`Could not generate .docx:\n${err.message}`);
  }
});

document.getElementById("btnDownloadDoc").addEventListener("click", () => {
  window.__captureIncrementalAiLearning?.();
  const [hFont, eFont, hSize, eSize] = getOpts();
  const [hdr, ftr, krm, dnk, logo, logoW, refOpts] = getHeaderFooter();
  if (inputEl && refOpts && refOpts.lineSpacing) {
    inputEl.style.lineHeight = refOpts.lineSpacing;
  }
  let fullHtml = blocksToWordHtml(currentBlocks, hFont, eFont, hSize, eSize, hdr, ftr, krm, dnk, logo, logoW, true, refOpts);
  const m = getPageMarginsMm();

  const logoCid = "uni2devlys-logo";
  const hasLogo = Boolean(logo && logo.includes(","));
  if (hasLogo) {
    fullHtml = fullHtml.split(logo).join(`cid:${logoCid}`);
  }

  const docHtml =
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">` +
    `<head><meta charset="utf-8"><title>Converted Document</title>` +
    `<style>@page Section1 { size: 210mm 297mm; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; } div.Section1 { page: Section1; }</style>` +
    `</head><body><div class="Section1">${fullHtml}</div></body></html>`;

  const filename = suggestFilename(inputEl.innerText || "", ".doc", chkRefRowEl.checked ? dinankInputEl.value : "");
  let blob;
  if (hasLogo) {
    const boundary = "----=_NextPart_Uni2DevLys_001";
    const mimeMatch = /^data:([^;]+);base64,/.exec(logo);
    const imgMime = mimeMatch ? mimeMatch[1] : "image/png";
    const imgB64 = logo.split(",")[1] || "";
    const mhtml =
      `MIME-Version: 1.0\r\n` +
      `Content-Type: multipart/related; boundary="${boundary}"\r\n\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: text/html; charset="utf-8"\r\n` +
      `Content-Transfer-Encoding: 8bit\r\n\r\n` +
      `${docHtml}\r\n\r\n` +
      `--${boundary}\r\n` +
      `Content-ID: <${logoCid}>\r\n` +
      `Content-Transfer-Encoding: base64\r\n` +
      `Content-Type: ${imgMime}\r\n\r\n` +
      `${imgB64}\r\n\r\n` +
      `--${boundary}--\r\n`;
    blob = new Blob([mhtml], { type: "application/msword" });
  } else {
    blob = new Blob(["\ufeff", docHtml], { type: "application/msword" });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = `Downloaded ${filename}.`;
});

// ---- Templates & Snippets (Built-in + Custom IndexedDB) ----
const templateSelectEl = document.getElementById("templateSelect");

async function refreshTemplatesDropdown() {
  const customs = await listCustomTemplates();
  templateSelectEl.innerHTML = `<option value="">+ Letter Template...</option>`;

  const builtInGroup = document.createElement("optgroup");
  builtInGroup.label = "Built-in Templates";
  [
    ["office_order", "कार्यालय आदेश (Office Order)"],
    ["official_letter", "विभागीय पत्र (Official Letter)"],
    ["circular", "परिपत्र / निर्देश (Circular)"],
    ["meeting_notice", "बैठक सूचना (Meeting Notice)"],
    ["memo", "ज्ञापन / स्पष्टीकरण (Memo)"]
  ].forEach(([val, lbl]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = lbl;
    builtInGroup.appendChild(opt);
  });
  templateSelectEl.appendChild(builtInGroup);

  if (customs.length) {
    const customGroup = document.createElement("optgroup");
    customGroup.label = "My Custom Templates";
    customs.forEach(t => {
      const opt = document.createElement("option");
      opt.value = `custom:${t.id}`;
      opt.textContent = `★ ${t.name}`;
      customGroup.appendChild(opt);
    });
    templateSelectEl.appendChild(customGroup);
  }

  const manageGroup = document.createElement("optgroup");
  manageGroup.label = "Manage Templates";
  [
    ["__save_custom__", "+ Save Current as Template..."],
    ...(customs.length ? [["__rename_custom__", "✎ Rename Custom Template..."], ["__delete_custom__", "🗑 Delete Custom Template..."]] : [])
  ].forEach(([val, lbl]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = lbl;
    manageGroup.appendChild(opt);
  });
  templateSelectEl.appendChild(manageGroup);
}

templateSelectEl.addEventListener("change", async (e) => {
  const key = e.target.value;
  e.target.value = "";
  if (!key) return;

  if (key === "__save_custom__") {
    const html = inputEl.innerHTML;
    if (!inputEl.innerText.trim()) {
      alert("Write or paste some content first before saving as a template.");
      return;
    }
    const name = prompt("Enter custom template name:");
    if (!name || !name.trim()) return;
    await saveCustomTemplate({ id: `tpl_${Date.now()}`, name: name.trim(), html });
    await refreshTemplatesDropdown();
    statusEl.textContent = `Saved custom template "${name.trim()}" in IndexedDB.`;
    return;
  }

  if (key === "__rename_custom__") {
    const customs = await listCustomTemplates();
    const choice = prompt("Enter the exact name (or number 1-" + customs.length + ") of template to rename:\n" + customs.map((c, i) => `${i + 1}. ${c.name}`).join("\n"));
    if (!choice) return;
    const idx = parseInt(choice, 10) - 1;
    const target = (!isNaN(idx) && customs[idx]) ? customs[idx] : customs.find(c => c.name.toLowerCase() === choice.trim().toLowerCase());
    if (!target) { alert("Template not found."); return; }
    const newName = prompt("New template name:", target.name);
    if (!newName || !newName.trim()) return;
    await saveCustomTemplate({ ...target, name: newName.trim() });
    await refreshTemplatesDropdown();
    statusEl.textContent = `Renamed template to "${newName.trim()}".`;
    return;
  }

  if (key === "__delete_custom__") {
    const customs = await listCustomTemplates();
    const choice = prompt("Enter the exact name (or number 1-" + customs.length + ") of template to delete:\n" + customs.map((c, i) => `${i + 1}. ${c.name}`).join("\n"));
    if (!choice) return;
    const idx = parseInt(choice, 10) - 1;
    const target = (!isNaN(idx) && customs[idx]) ? customs[idx] : customs.find(c => c.name.toLowerCase() === choice.trim().toLowerCase());
    if (!target) { alert("Template not found."); return; }
    if (!confirm(`Delete custom template "${target.name}"?`)) return;
    await deleteCustomTemplate(target.id);
    await refreshTemplatesDropdown();
    statusEl.textContent = `Deleted custom template "${target.name}".`;
    return;
  }

  if (key.startsWith("custom:")) {
    const id = key.slice(7);
    const customs = await listCustomTemplates();
    const found = customs.find(c => c.id === id);
    if (found) {
      activeDraftId = null;
      inputEl.innerHTML = found.html;
      recompute();
      statusEl.textContent = `Loaded custom template: ${found.name}`;
    }
    return;
  }

  if (LETTER_TEMPLATES[key]) {
    activeDraftId = null;
    setEditorFromMarkdown(LETTER_TEMPLATES[key]);
    statusEl.textContent = `Loaded built-in template.`;
  }
});

// ---- Undo / Redo ----
document.getElementById("fmtUndo").addEventListener("click", () => { inputEl.focus(); document.execCommand("undo"); recompute(); });
document.getElementById("fmtRedo").addEventListener("click", () => { inputEl.focus(); document.execCommand("redo"); recompute(); });

// ---- Find & Replace ----
function toggleFindBar(show) {
  findBarEl.style.display = show ? "flex" : "none";
  if (show) findInputEl.focus();
}
document.getElementById("fmtFind").addEventListener("click", () => toggleFindBar(findBarEl.style.display === "none"));
document.getElementById("btnCleanBlankLines")?.addEventListener("click", () => {
  let removed = 0;
  [...inputEl.children].forEach(el => {
    const tag = el.tagName;
    if ((tag === "P" || tag === "DIV") && !el.querySelector("img,table") && !el.textContent.replace(/\u00a0/g, "").trim()) {
      el.remove();
      removed++;
    }
  });
  // Also collapse consecutive <br> inside blocks
  inputEl.innerHTML = inputEl.innerHTML.replace(/(<br\s*\/?>\s*){2,}/gi, "<br>");
  recompute();
  setStatus(removed ? `Cleaned ${removed} empty blank line(s).` : "Cleaned extra spacing.");
});
document.getElementById("btnCloseFind").addEventListener("click", () => toggleFindBar(false));
document.getElementById("btnReplaceOne").addEventListener("click", () => {
  const q = findInputEl.value;
  if (!q) return;
  if (window.find(q, false, false, true)) {
    document.execCommand("insertText", false, replaceInputEl.value);
    recompute();
  }
});
document.getElementById("btnReplaceAll").addEventListener("click", () => {
  const q = findInputEl.value;
  if (!q) return;
  inputEl.focus();
  let count = 0;
  while (window.find(q, false, false, true)) {
    document.execCommand("insertText", false, replaceInputEl.value);
    count++;
    if (count > 500) break;
  }
  recompute();
  statusEl.textContent = `Replaced ${count} occurrence(s).`;
});

// ---- WYSIWYG Formatting Toolbar ----
function execFmt(cmd, val = null) {
  inputEl.focus();
  document.execCommand(cmd, false, val);
  recompute();
}

function applyStyleToSelection(styleProp, styleVal) {
  inputEl.focus();
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (range.collapsed) {
    const sp = document.createElement("span");
    sp.style[styleProp] = styleVal;
    sp.appendChild(document.createTextNode("\u200B"));
    range.insertNode(sp);
    range.setStart(sp.firstChild, 1);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  } else {
    const sp = document.createElement("span");
    sp.style[styleProp] = styleVal;
    try {
      sp.appendChild(range.extractContents());
      range.insertNode(sp);
      range.selectNodeContents(sp);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
  }
  recompute();
}

document.getElementById("selFontSelect").addEventListener("change", (e) => {
  if (e.target.value) applyStyleToSelection("fontFamily", `'${e.target.value}'`);
  e.target.value = "";
});
document.getElementById("selSizeSelect").addEventListener("change", (e) => {
  if (e.target.value) applyStyleToSelection("fontSize", e.target.value);
  e.target.value = "";
});

function getSelectedEditorBlocks() {
  const sel = window.getSelection();
  const blocks = [...inputEl.children].filter(el => el.tagName === "P" || el.tagName === "DIV");
  if (!sel || !sel.rangeCount || !inputEl.contains(sel.anchorNode)) {
    return blocks;
  }
  const range = sel.getRangeAt(0);
  const picked = blocks.filter(el => {
    try { return range.intersectsNode(el); } catch { return false; }
  });
  if (picked.length) return picked;
  let cur = sel.anchorNode && sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
  while (cur && cur.parentElement !== inputEl) cur = cur.parentElement;
  return cur && cur.parentElement === inputEl ? [cur] : blocks;
}

function applyBlockStyle(fn) {
  const targets = getSelectedEditorBlocks();
  if (!targets.length) {
    // Wrap loose text in <p> if editor has bare text nodes
    const html = inputEl.innerHTML.trim();
    if (html) {
      inputEl.innerHTML = `<p>${html}</p>`;
    }
  }
  getSelectedEditorBlocks().forEach(fn);
  recompute();
}

document.getElementById("fmtLineHeight")?.addEventListener("change", (e) => {
  const val = e.target.value;
  if (!val) return;
  applyBlockStyle(el => { el.style.lineHeight = val; });
  e.target.value = "";
});

document.getElementById("fmtParaSpace")?.addEventListener("change", (e) => {
  const val = e.target.value;
  if (!val) return;
  applyBlockStyle(el => { el.style.marginBottom = val; });
  e.target.value = "";
});

document.getElementById("fmtIndent")?.addEventListener("click", () => {
  applyBlockStyle(el => {
    const cur = parseFloat(el.style.marginLeft) || 0;
    el.style.marginLeft = `${Math.min(180, cur + 18)}pt`;
  });
});

document.getElementById("fmtOutdent")?.addEventListener("click", () => {
  applyBlockStyle(el => {
    const cur = parseFloat(el.style.marginLeft) || 0;
    el.style.marginLeft = cur > 18 ? `${cur - 18}pt` : "";
  });
});
document.getElementById("fmtBold").addEventListener("click", () => execFmt("bold"));
document.getElementById("fmtItalic").addEventListener("click", () => execFmt("italic"));
document.getElementById("fmtUnderline").addEventListener("click", () => execFmt("underline"));
document.getElementById("fmtForeColor")?.addEventListener("input", (e) => execFmt("foreColor", e.target.value));
document.getElementById("fmtBackColor")?.addEventListener("input", (e) => execFmt("hiliteColor", e.target.value));
document.getElementById("fmtClearFmt").addEventListener("click", () => execFmt("removeFormat"));
document.getElementById("fmtOl").addEventListener("click", () => execFmt("insertOrderedList"));
document.getElementById("fmtUl").addEventListener("click", () => execFmt("insertUnorderedList"));
document.getElementById("fmtTable").addEventListener("click", () => {
  execFmt("insertHTML", "<table><tr><th>क्र.सं.</th><th>विवरण</th><th>टिप्पणी</th></tr><tr><td>1.</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>2.</td><td>&nbsp;</td><td>&nbsp;</td></tr></table><p><br/></p>");
});
document.getElementById("fmtLinesToTable").addEventListener("click", () => {
  const sel = window.getSelection();
  const selectedText = sel ? sel.toString() : "";
  const rawLines = selectedText.replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
  // Expand pure space-separated number lines (e.g. "1 2" from Google Lens OCR) into separate cells
  let lines = [];
  rawLines.forEach(ln => {
    if (/^\d+(?:\s+\d+)+$/.test(ln)) lines.push(...ln.split(/\s+/));
    else lines.push(ln);
  });
  if (lines.length < 2) {
    alert("Select the pasted table lines first (e.g. from Google Lens), then click ⊞→Table.");
    return;
  }
  const colsStr = prompt(`How many columns should this table have? (${lines.length} items selected)`, String(Math.min(7, lines.length)));
  const cols = parseInt(colsStr, 10);
  if (!cols || cols < 1) return;

  // Detect scattered column serial numbers (1..cols) from Google Lens OCR after the header row
  const headers = lines.slice(0, cols);
  let bodyItems = lines.slice(cols);
  const standaloneNums = new Set(
    bodyItems.filter(it => /^\d+$/.test(it) && parseInt(it, 10) >= 1 && parseInt(it, 10) <= cols)
  );
  let insertColNumRow = false;
  if (cols >= 3 && standaloneNums.size >= Math.min(3, cols - 1)) {
    if (confirm(`Detected scattered column numbers (1..${cols}) from OCR.\nOrganize them into a clean 1..${cols} row below the headers?`)) {
      insertColNumRow = true;
      const seenColNums = new Set();
      const cleanedBody = [];
      for (const it of bodyItems) {
        if (/^\d+$/.test(it)) {
          const num = parseInt(it, 10);
          if (num >= 1 && num <= cols && !seenColNums.has(num)) {
            seenColNums.add(num);
            continue;
          }
        }
        const mLead = /^(\d+)\s+(\S.*)$/.exec(it);
        if (mLead) {
          cleanedBody.push(mLead[1], mLead[2]);
          continue;
        }
        cleanedBody.push(it);
      }
      bodyItems = cleanedBody;
    }
  }

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let rowsHtml = `<tr>${headers.map(h => `<th>${esc(h) || "&nbsp;"}</th>`).join("")}</tr>`;
  if (insertColNumRow) {
    rowsHtml += `<tr>${Array.from({ length: cols }, (_, idx) => `<td style="text-align:center;"><b>${idx + 1}</b></td>`).join("")}</tr>`;
  }
  for (let i = 0; i < bodyItems.length; i += cols) {
    let cells = "";
    for (let c = 0; c < cols; c++) {
      cells += `<td>${esc(bodyItems[i + c] || "") || "&nbsp;"}</td>`;
    }
    rowsHtml += `<tr>${cells}</tr>`;
  }
  execFmt("insertHTML", `<table>${rowsHtml}</table><p><br/></p>`);
  statusEl.textContent = `Converted lines into a ${cols}-column table.`;
});
document.getElementById("fmtHr").addEventListener("click", () => execFmt("insertHorizontalRule"));
document.getElementById("fmtAlignLeft").addEventListener("click", () => execFmt("justifyLeft"));
document.getElementById("fmtAlignCenter").addEventListener("click", () => execFmt("justifyCenter"));
document.getElementById("fmtAlignRight").addEventListener("click", () => execFmt("justifyRight"));
document.getElementById("fmtAlignJustify").addEventListener("click", () => execFmt("justifyFull"));

document.getElementById("snippetSelect").addEventListener("change", (e) => {
  const key = e.target.value;
  if (key && SNIPPETS[key] !== undefined) {
    let val = SNIPPETS[key];
    if (key === "danda" && currentTypingMode === "devlys") val = "A";
    execFmt("insertHTML", val);
  }
  e.target.value = "";
});

// ---- Typing Modes & Keyboard Shortcuts ----
function applyEditorFontSize() {
  const edSize = parseInt(editorSizeEl.value, 10) || 14;
  inputEl.style.fontSize = `${edSize}px`;
}
applyEditorFontSize();
editorSizeEl.addEventListener("input", () => applyEditorFontSize());
editorSizeEl.addEventListener("change", () => applyEditorFontSize());

function isCursorInFont(fontSubstr) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return false;
  let node = sel.getRangeAt(0).startContainer;
  while (node && node !== inputEl) {
    if (node.nodeType === 1 && node.style && node.style.fontFamily) {
      return node.style.fontFamily.toLowerCase().includes(fontSubstr);
    }
    node = node.parentNode;
  }
  return false;
}

function setTypingMode(mode) {
  currentTypingMode = mode;
  modeBtns.forEach(b => b.classList.toggle("btn-mode-active", b.dataset.mode === mode));
  const [hFont, eFont] = getOpts();
  if (mode === "devlys") {
    applyStyleToSelection("fontFamily", `'${hFont}'`);
    statusEl.textContent = `DevLys Typing ON (${hFont}): only new text you type at cursor uses ${hFont}.`;
  } else if (mode === "english") {
    applyStyleToSelection("fontFamily", `'${eFont}'`);
    statusEl.textContent = `English Typing ON (${eFont}): only new text you type at cursor uses ${eFont}.`;
  } else {
    if (isCursorInFont("devlys") || isCursorInFont("kruti") || isCursorInFont("times") || isCursorInFont("calibri") || isCursorInFont("arial")) {
      applyStyleToSelection("fontFamily", '"Segoe UI", sans-serif');
    }
    statusEl.textContent = "Auto Mode: converts Unicode Hindi -> DevLys 010, keeps English -> Times New Roman.";
  }
  recompute(true);
}

modeBtns.forEach(btn => btn.addEventListener("click", () => {
  setTypingMode(btn.dataset.mode);
  inputEl.focus();
}));

function getLastNonSpaceCharBeforeCaret() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return "";
  const range = sel.getRangeAt(0);
  const startNode = range.startContainer;
  const el = startNode.nodeType === 1 ? startNode : startNode.parentElement;
  const block = el ? el.closest("p, li, td, th, h1, h2, h3, h4, h5, h6, div") : inputEl;
  const root = block && inputEl.contains(block) ? block : inputEl;

  const preRange = document.createRange();
  preRange.selectNodeContents(root);
  preRange.setEnd(range.startContainer, range.startOffset);
  const txt = preRange.toString().replace(/\u200B/g, "");
  const m = /([\u0900-\u097FA-Za-z])[\d\s.,:/\-()]*$/.exec(txt);
  return m ? m[1] : "";
}

function insertTextWithFont(text, fontFamily) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  range.deleteContents();
  const sp = document.createElement("span");
  sp.style.fontFamily = `'${fontFamily}'`;

  // Preserve bold/italic/underline/size from cursor's current element or immediately preceding sibling
  const curEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const prevEl = curEl === inputEl ? null : (curEl?.previousElementSibling || curEl);
  const refEl = (curEl && curEl !== inputEl && inputEl.contains(curEl)) ? curEl : prevEl;
  if (refEl && refEl !== inputEl) {
    const cs = window.getComputedStyle(refEl);
    if (parseInt(cs.fontWeight, 10) >= 600 || cs.fontWeight === "bold") sp.style.fontWeight = "bold";
    if (cs.fontStyle === "italic") sp.style.fontStyle = "italic";
    if ((cs.textDecorationLine || "").includes("underline")) sp.style.textDecoration = "underline";
  }

  const tn = document.createTextNode(text);
  sp.appendChild(tn);
  range.insertNode(sp);
  range.setStart(tn, tn.length);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  recompute();
  return true;
}

inputEl.addEventListener("beforeinput", (e) => {
  if (e.inputType === "insertText" && e.data) {
    const [hFont, eFont] = getOpts();
    if (currentTypingMode === "devlys" && !isCursorInFont("devlys") && !isCursorInFont("kruti")) {
      e.preventDefault();
      insertTextWithFont(e.data, hFont);
    } else if (currentTypingMode === "english" && !isCursorInFont("times") && !isCursorInFont("arial") && !isCursorInFont("calibri")) {
      e.preventDefault();
      insertTextWithFont(e.data, eFont);
    } else if (currentTypingMode === "auto" && !/[\u0900-\u097F]/.test(e.data)) {
      if (!isCursorInFont("devlys") && !isCursorInFont("kruti") && !isCursorInFont("times") && !isCursorInFont("arial") && !isCursorInFont("calibri")) {
        const prevCh = getLastNonSpaceCharBeforeCaret();
        if (/[\u0900-\u097F]/.test(prevCh)) {
          e.preventDefault();
          insertTextWithFont(e.data, hFont);
        } else if (/[A-Za-z]/.test(prevCh)) {
          e.preventDefault();
          insertTextWithFont(e.data, eFont);
        }
      }
    }
  }
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    const sel = window.getSelection();
    const inList = sel && sel.rangeCount && sel.getRangeAt(0).startContainer.parentElement?.closest("li");
    if (e.shiftKey) document.execCommand("outdent", false, null);
    else if (inList) document.execCommand("indent", false, null);
    else document.execCommand("insertText", false, "\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0");
    recompute();
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === "b") { e.preventDefault(); execFmt("bold"); return; }
    if (k === "i") { e.preventDefault(); execFmt("italic"); return; }
    if (k === "u") { e.preventDefault(); execFmt("underline"); return; }
    if (k === "l") { e.preventDefault(); execFmt("justifyLeft"); return; }
    if (k === "e" && e.shiftKey) {
      e.preventDefault();
      setTypingMode(currentTypingMode === "english" ? "auto" : "english");
      return;
    }
    if (k === "e") { e.preventDefault(); execFmt("justifyCenter"); return; }
    if (k === "r") { e.preventDefault(); execFmt("justifyRight"); return; }
    if (k === "j") { e.preventDefault(); execFmt("justifyFull"); return; }
    if (k === "h") { e.preventDefault(); toggleFindBar(true); return; }
    if (k === "s") { e.preventDefault(); document.getElementById("btnSaveDraft").click(); return; }
    if (k === "z" && !e.shiftKey) { e.preventDefault(); document.execCommand("undo"); recompute(); return; }
    if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); document.execCommand("redo"); recompute(); return; }
    if (k === "d") {
      e.preventDefault();
      const order = ["auto", "devlys", "english"];
      const next = order[(order.indexOf(currentTypingMode) + 1) % order.length];
      setTypingMode(next);
      return;
    }
  }
});

// ---- Saved Drafts (Smart Update / Create in IndexedDB) ----
document.getElementById("btnSaveDraft").addEventListener("click", async () => {
  const txt = (inputEl.innerText || "").trim();
  if (!txt) return;
  const title = suggestFilename(txt, "").replace(/_\d{4}-\d{2}-\d{2}$/, "").replace(/_/g, " ").slice(0, 34) || "Untitled Draft";
  if (!activeDraftId) activeDraftId = `draft_${Date.now()}`;
  await saveDraft({
    id: activeDraftId,
    title,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    updatedAt: Date.now(),
    html: inputEl.innerHTML,
    content: txt
  });
  await refreshDraftsDropdown();
  statusEl.textContent = `Saved draft "${title}" in IndexedDB.`;
});

draftsSelectEl.addEventListener("change", async (e) => {
  const id = e.target.value;
  const drafts = await listDrafts();
  const found = drafts.find(d => d.id === id);
  if (found) {
    activeDraftId = found.id;
    if (found.html) {
      inputEl.innerHTML = found.html;
      recompute();
    } else {
      setEditorFromMarkdown(found.content || "");
    }
    statusEl.textContent = `Loaded draft: ${found.title}`;
  }
  e.target.value = "";
});

document.getElementById("btnRenameDraft").addEventListener("click", async () => {
  const drafts = await listDrafts();
  const found = activeDraftId ? drafts.find(d => d.id === activeDraftId) : null;
  if (!found) {
    alert("Load or save a draft first to rename it.");
    return;
  }
  const newTitle = prompt("Rename draft:", found.title);
  if (!newTitle || !newTitle.trim()) return;
  await saveDraft({ ...found, title: newTitle.trim(), updatedAt: Date.now() });
  await refreshDraftsDropdown();
  statusEl.textContent = `Renamed draft to "${newTitle.trim()}".`;
});

document.getElementById("btnDeleteDraft").addEventListener("click", async () => {
  const drafts = await listDrafts();
  const found = activeDraftId ? drafts.find(d => d.id === activeDraftId) : null;
  if (!found) {
    alert("Load or save a draft first to delete it.");
    return;
  }
  if (!confirm(`Delete saved draft "${found.title}"?`)) return;
  await deleteDraft(found.id);
  activeDraftId = null;
  await refreshDraftsDropdown();
  statusEl.textContent = `Deleted draft "${found.title}".`;
});

// ---- Print / Save as PDF ----
document.getElementById("btnPrintPdf").addEventListener("click", () => {
  window.print();
});

// ---- Bootstrap IndexedDB & Active Document ----
async function bootstrap() {
  await initStorageAndMigrate();
  activeProfileId = await getActiveProfileId();
  const prof = await getProfile(activeProfileId);
  applyProfileToUi(prof);
  await refreshProfilesDropdown();
  await refreshTemplatesDropdown();
  await refreshDraftsDropdown();

  const activeDoc = await getActiveDoc();
  if (activeDoc && activeDoc.html && activeDoc.html.trim()) {
    activeDraftId = activeDoc.draftId || null;
    inputEl.innerHTML = activeDoc.html;
    recompute(true);
    statusEl.textContent = "Restored your last auto-saved document locally.";
  } else {
    setEditorFromMarkdown(DUMMY_SAMPLE);
  }
  refreshFontWarning();
  initAiAssistant();
  initSignaturePad();
  initAdSense();
}

/**
 * Wires the local-first AI Letter Assistant modal (Gemini & NVIDIA NIM)
 * with reference file (.pdf/.docx/.txt/.md) and screenshot upload/paste support.
 */
function initAiAssistant() {
  const btnOpen = document.getElementById("btnAiDraft");
  if (!btnOpen || !aiModalEl) return;

  const providerEl = document.getElementById("aiProviderSelect");
  const modelEl = document.getElementById("aiModelSelect");
  const modelFilterEl = document.getElementById("aiModelFilter");
  const btnRefreshModels = document.getElementById("btnAiRefreshModels");
  const customUrlWrapEl = document.getElementById("aiCustomUrlWrap");
  const customUrlEl = document.getElementById("aiCustomUrlInput");
  const apiKeyEl = document.getElementById("aiApiKeyInput");
  const rememberEl = document.getElementById("chkAiRememberKey");
  const docTypeEl = document.getElementById("aiDocTypeSelect");
  const letterpadSelEl = document.getElementById("aiLetterpadSelect");
  const placeholdersEl = document.getElementById("chkAiPlaceholders");
  const promptEl = document.getElementById("aiPromptInput");
  const outputEl = document.getElementById("aiOutputText");
  const statusAiEl = document.getElementById("aiStatusText");

  const refFileEl = document.getElementById("aiRefFileInput");
  const btnAttachRef = document.getElementById("btnAiAttachRef");
  const btnClearRef = document.getElementById("btnAiClearRef");
  const refListEl = document.getElementById("aiRefList");
  const dropZoneEl = document.getElementById("aiDropZone");
  const chkDigitalSigEl = document.getElementById("chkAiDigitalSigSpace");
  const chkCopySealEl = document.getElementById("chkAiCopySeal");
  const customRulesEl = document.getElementById("aiCustomRulesInput");
  const sampleLetterEl = document.getElementById("aiSampleLetterInput");
  const btnLoadDefaultRules = document.getElementById("btnAiLoadDefaultRules");
  const btnSaveRules = document.getElementById("btnAiSaveRules");
  const rulesSavedMsgEl = document.getElementById("aiRulesSavedMsg");
  const trainBadgeEl = document.getElementById("aiTrainBadge");
  const trainUseEl = document.getElementById("chkAiUseTraining");
  const trainRulesEl = document.getElementById("aiTrainRulesInput");
  const trainSamplesListEl = document.getElementById("aiTrainSamplesList");
  const trainFileEl = document.getElementById("aiTrainFileInput");

  let aiAttachments = [];
  let cachedProviderModels = {};
  let aiTrainingData = { enabled: true, styleRules: "", samples: [] };

  function renderTrainingSamples() {
    if (!trainSamplesListEl || !trainBadgeEl) return;
    const count = aiTrainingData.samples.length;
    trainBadgeEl.textContent = `(${count} sample${count === 1 ? "" : "s"})`;
    trainSamplesListEl.innerHTML = "";
    if (!count) {
      trainSamplesListEl.innerHTML = `<div style="color:#64748b;font-size:11.5px;">No sample letters saved yet. Add from editor or upload a .docx/.pdf/.txt sample so AI matches your office style.</div>`;
      return;
    }
    aiTrainingData.samples.forEach((s, idx) => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:4px 8px;font-size:12px;";
      const info = document.createElement("span");
      info.textContent = `${s.title} [${s.docType || "general"}] — ${(s.text || "").length} chars`;
      const del = document.createElement("button");
      del.type = "button";
      del.textContent = "🗑";
      del.title = "Remove sample";
      del.style.cssText = "padding:2px 6px;color:#dc2626;font-size:11px;";
      del.addEventListener("click", async () => {
        aiTrainingData.samples.splice(idx, 1);
        await saveAiTraining(aiTrainingData);
        renderTrainingSamples();
      });
      row.append(info, del);
      trainSamplesListEl.appendChild(row);
    });
  }

  async function persistTraining() {
    aiTrainingData.enabled = trainUseEl ? trainUseEl.checked : true;
    aiTrainingData.styleRules = trainRulesEl ? trainRulesEl.value : "";
    await saveAiTraining(aiTrainingData);
  }

  function loadAiTrainingRules() {
    try {
      const saved = JSON.parse(localStorage.getItem("uni2devlys_ai_rules_v1") || "null");
      if (saved) {
        customRulesEl.value = typeof saved.customRules === "string" ? saved.customRules : DEFAULT_AI_OFFICE_RULES;
        sampleLetterEl.value = saved.sampleLetter || "";
        chkDigitalSigEl.checked = saved.includeDigitalSigSpace !== false;
        chkCopySealEl.checked = saved.includeCopyToSeal !== false;
        return;
      }
    } catch (_) {}
    customRulesEl.value = DEFAULT_AI_OFFICE_RULES;
    sampleLetterEl.value = "";
    chkDigitalSigEl.checked = true;
    chkCopySealEl.checked = true;
  }

  function saveAiTrainingRules(showToast = false) {
    try {
      localStorage.setItem("uni2devlys_ai_rules_v1", JSON.stringify({
        customRules: customRulesEl.value,
        sampleLetter: sampleLetterEl.value,
        includeDigitalSigSpace: chkDigitalSigEl.checked,
        includeCopyToSeal: chkCopySealEl.checked
      }));
      if (showToast) {
        statusAiEl.textContent = "✓ AI training rules & sample letter saved locally.";
        if (rulesSavedMsgEl) {
          rulesSavedMsgEl.textContent = "✓ Saved locally!";
          setTimeout(() => { rulesSavedMsgEl.textContent = ""; }, 2500);
        }
        if (btnSaveRules) {
          const orig = btnSaveRules.textContent;
          btnSaveRules.textContent = "✓ Saved!";
          setTimeout(() => { btnSaveRules.textContent = orig; }, 1600);
        }
      }
    } catch (err) {
      if (rulesSavedMsgEl) rulesSavedMsgEl.textContent = `✗ Save failed: ${err.message}`;
      statusAiEl.textContent = `✗ Could not save training rules: ${err.message}`;
    }
  }
  loadAiTrainingRules();
  if (btnLoadDefaultRules) {
    btnLoadDefaultRules.addEventListener("click", () => {
      customRulesEl.value = DEFAULT_AI_OFFICE_RULES;
      chkDigitalSigEl.checked = true;
      chkCopySealEl.checked = true;
      saveAiTrainingRules(true);
    });
  }
  if (btnSaveRules) {
    btnSaveRules.addEventListener("click", () => saveAiTrainingRules(true));
  }
  [customRulesEl, sampleLetterEl].forEach(el => {
    if (el) el.addEventListener("input", () => saveAiTrainingRules(false));
  });
  [chkDigitalSigEl, chkCopySealEl].forEach(el => {
    if (el) el.addEventListener("change", () => saveAiTrainingRules(false));
  });

  // ---- Per-Type Sample Library & Incremental Learning ----
  const SAMPLES_STORAGE_KEY = "uni2devlys_ai_samples_v1";
  const sampleCountBadgeEl = document.getElementById("aiSampleCountBadge");
  const learnedSamplesListEl = document.getElementById("aiLearnedSamplesList");
  const sampleFileInEl = document.getElementById("aiTrainSampleFileInput");
  const chkIncrementalLearnEl = document.getElementById("chkAiIncrementalLearn");
  const DOC_TYPE_LABELS = {
    auto: "Auto",
    official_letter: "विभागीय पत्र",
    office_order: "कार्यालय आदेश",
    memo: "ज्ञापन",
    notesheet: "नोटशीट",
    circular: "परिपत्र",
    meeting_notice: "बैठक सूचना",
    application: "प्रार्थना पत्र",
    reminder: "अनुस्मारक",
    inspection_report: "निरीक्षण रिपोर्ट",
    reply_reference: "Reply",
    polish: "Polished",
    translate_hi: "Translated"
  };

  function loadLearnedSamples() {
    try {
      const arr = JSON.parse(localStorage.getItem(SAMPLES_STORAGE_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveLearnedSamples(arr) {
    localStorage.setItem(SAMPLES_STORAGE_KEY, JSON.stringify((arr || []).slice(0, 18)));
  }

  function normalizeSampleUnicode(raw) {
    const t = (raw || "").trim();
    if (!t) return "";
    return isLikelyDevlysText(t) ? convertDevlysToUnicode(t) : t;
  }

  function renderLearnedSamples() {
    const samples = loadLearnedSamples();
    if (sampleCountBadgeEl) {
      sampleCountBadgeEl.textContent = `(${samples.length} saved)`;
    }
    if (!learnedSamplesListEl) return;
    learnedSamplesListEl.innerHTML = "";
    if (!samples.length) {
      learnedSamplesListEl.innerHTML = `<div style="font-size:11.5px;color:#64748b;">No per-type samples yet. Save from Editor, upload a .docx/.pdf, or let Incremental Learning capture your final edits.</div>`;
      return;
    }
    samples.forEach((s, idx) => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:4px 8px;font-size:11.5px;";
      const left = document.createElement("span");
      left.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
      const tag = DOC_TYPE_LABELS[s.docType] || s.docType || "Letter";
      left.innerHTML = `<strong style="color:#1d4ed8;">[${tag}]</strong> ${escHtml(s.title || "Sample")} <span style="color:#64748b;">(${(s.text || "").length} chars${s.auto ? " · auto-learned" : ""})</span>`;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.textContent = "✕";
      rm.style.cssText = "padding:1px 5px;font-size:11px;color:#dc2626;border:none;background:transparent;cursor:pointer;";
      rm.addEventListener("click", () => {
        const next = loadLearnedSamples().filter((_, i) => i !== idx);
        saveLearnedSamples(next);
        renderLearnedSamples();
      });
      row.append(left, rm);
      learnedSamplesListEl.appendChild(row);
    });
  }

  function addLearnedSample({ docType, title, text, auto = false }) {
    const clean = normalizeSampleUnicode(text);
    if (!clean || clean.length < 40) return false;
    const samples = loadLearnedSamples();
    const dt = docType || "official_letter";
    const entry = {
      id: `smp_${Date.now()}`,
      docType: dt,
      title: (title || clean.split(/\r?\n/)[0] || "Sample").slice(0, 42),
      text: clean.slice(0, 4000),
      auto,
      updatedAt: Date.now()
    };
    const filtered = auto
      ? samples.filter(s => !(s.auto && s.docType === dt))
      : samples.filter(s => !(s.docType === dt && s.title === entry.title));
    saveLearnedSamples([entry, ...filtered]);
    renderLearnedSamples();
    return true;
  }

  renderLearnedSamples();

  document.getElementById("btnAiTrainSaveEditor")?.addEventListener("click", () => {
    const txt = (inputEl.innerText || "").trim();
    if (txt.length < 40) {
      statusAiEl.textContent = "Editor is too short to save as a sample.";
      return;
    }
    const dt = docTypeEl.value === "auto" ? "official_letter" : docTypeEl.value;
    addLearnedSample({ docType: dt, title: suggestFilename(txt, ""), text: txt, auto: false });
    statusAiEl.textContent = `✓ Saved current editor as [${DOC_TYPE_LABELS[dt] || dt}] sample.`;
  });

  document.getElementById("btnAiTrainUploadFile")?.addEventListener("click", () => sampleFileInEl?.click());
  sampleFileInEl?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    let added = 0;
    const dt = docTypeEl.value === "auto" ? "official_letter" : docTypeEl.value;
    for (const f of files) {
      try {
        const { importDocumentFile } = await import("./core/importers.js");
        const res = await importDocumentFile(f);
        let txt = res.content || "";
        if (res.type === "html") {
          const tmp = new DOMParser().parseFromString(txt, "text/html");
          txt = tmp.body ? (tmp.body.innerText || tmp.body.textContent || "") : "";
        }
        if (addLearnedSample({ docType: dt, title: f.name, text: txt, auto: false })) added++;
      } catch (err) {
        statusAiEl.textContent = `✗ Could not import ${f.name}: ${err.message}`;
      }
    }
    if (added) statusAiEl.textContent = `✓ Added ${added} sample(s) for [${DOC_TYPE_LABELS[dt] || dt}].`;
    sampleFileInEl.value = "";
  });

  window.__captureIncrementalAiLearning = () => {
    if (!chkIncrementalLearnEl || !chkIncrementalLearnEl.checked) return;
    const last = window.__lastAiDraft;
    if (!last || !last.text) return;
    const finalTxt = (inputEl.innerText || "").trim();
    if (finalTxt.length < 60) return;
    const normFinal = normalizeSampleUnicode(finalTxt);
    if (normFinal === normalizeSampleUnicode(last.text)) return;
    const dt = last.docType === "auto" ? "official_letter" : (last.docType || "official_letter");
    if (addLearnedSample({ docType: dt, title: `Learned: ${suggestFilename(normFinal, "")}`, text: normFinal, auto: true })) {
      window.__lastAiDraft = null;
    }
  };

  function renderModelOptions(models, selectedModel = "") {
    const q = (modelFilterEl ? modelFilterEl.value : "").trim().toLowerCase();
    const filtered = q
      ? models.filter(m => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q))
      : models;
    modelEl.innerHTML = "";
    filtered.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.label;
      modelEl.appendChild(opt);
    });
    if (selectedModel && filtered.some(m => m.id === selectedModel)) {
      modelEl.value = selectedModel;
    }
  }

  function populateModels(provider, selectedModel = "") {
    const cfg = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
    const list = cachedProviderModels[provider] || cfg.models;
    renderModelOptions(list, selectedModel);
    customUrlWrapEl.style.display = provider === "openai_compat" ? "block" : "none";
  }

  async function loadLiveModels(provider, selectedModel = "") {
    if (provider === "gemini" && !apiKeyEl.value.trim()) return;
    try {
      const live = await fetchAvailableModels(provider, apiKeyEl.value, customUrlEl.value);
      if (live && live.length) {
        const cfg = AI_PROVIDERS[provider] || AI_PROVIDERS.nvidia;
        const featuredIds = new Set(cfg.models.map(m => m.id));
        const merged = [
          ...cfg.models,
          ...live.filter(m => !featuredIds.has(m.id))
        ];
        cachedProviderModels[provider] = merged;
        if (providerEl.value === provider) {
          renderModelOptions(merged, selectedModel || modelEl.value);
          statusAiEl.textContent = `Loaded ${merged.length} ${cfg.label} models.`;
        }
      }
    } catch (err) {
      if (providerEl.value === provider) {
        statusAiEl.textContent = `Could not refresh models: ${err.message}`;
      }
    }
  }

  async function persistSettings() {
    await saveAiSettings({
      provider: providerEl.value,
      model: modelEl.value,
      apiKey: apiKeyEl.value,
      customBaseUrl: customUrlEl.value,
      rememberKey: rememberEl.checked
    });
  }

  function renderAttachments() {
    if (!refListEl) return;
    refListEl.innerHTML = "";
    if (!aiAttachments.length) {
      refListEl.style.display = "none";
      btnClearRef.style.display = "none";
      return;
    }
    refListEl.style.display = "flex";
    btnClearRef.style.display = "inline-block";
    aiAttachments.forEach((att, idx) => {
      const chip = document.createElement("div");
      chip.style.cssText = "display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;font-size:12px;max-width:260px;";
      if (att.kind === "image" && att.dataUrl) {
        const img = document.createElement("img");
        img.src = att.dataUrl;
        img.style.cssText = "max-height:36px;max-width:56px;border-radius:4px;border:1px solid #e2e8f0;";
        chip.appendChild(img);
      }
      const lbl = document.createElement("span");
      lbl.textContent = att.label;
      lbl.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:#0f172a;";
      lbl.title = att.name;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.textContent = "✕";
      rm.style.cssText = "padding:1px 5px;font-size:11px;color:#dc2626;border:none;background:transparent;cursor:pointer;";
      rm.addEventListener("click", () => {
        aiAttachments.splice(idx, 1);
        renderAttachments();
      });
      chip.appendChild(lbl);
      chip.appendChild(rm);
      refListEl.appendChild(chip);
    });
  }

  function clearReference() {
    aiAttachments = [];
    refFileEl.value = "";
    renderAttachments();
  }

  function attachImageBlob(fileOrBlob, name = `screenshot-${aiAttachments.length + 1}.png`) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const mimeType = "image/jpeg";
          const dataUrl = canvas.toDataURL(mimeType, 0.88);
          const base64 = dataUrl.split(",")[1] || "";
          aiAttachments.push({
            kind: "image",
            name,
            label: `${name} (${canvas.width}×${canvas.height})`,
            mimeType,
            base64,
            dataUrl
          });
          renderAttachments();
          statusAiEl.textContent = `Attached ${aiAttachments.length} file(s)/screenshot(s) for AI reference.`;
          resolve();
        };
        img.onerror = () => resolve();
        img.src = reader.result;
      };
      reader.readAsDataURL(fileOrBlob);
    });
  }

  async function handleReferenceFile(file) {
    if (!file) return;
    if (file.type && file.type.startsWith("image/")) {
      await attachImageBlob(file, file.name);
      return;
    }
    statusAiEl.textContent = `Reading ${file.name}...`;
    try {
      const { importDocumentFile } = await import("./core/importers.js");
      const res = await importDocumentFile(file);
      let extracted = res.content || "";
      if (res.type === "html") {
        const tmp = new DOMParser().parseFromString(extracted, "text/html");
        extracted = tmp.body ? (tmp.body.innerText || tmp.body.textContent || "") : "";
      }
      const clean = extracted.trim();
      aiAttachments.push({
        kind: "doc",
        name: file.name,
        label: `${file.name} (${clean.length} chars)`,
        text: clean
      });
      renderAttachments();
      statusAiEl.textContent = `Attached ${aiAttachments.length} file(s)/screenshot(s) for AI reference.`;
    } catch (err) {
      statusAiEl.textContent = `Could not read ${file.name}: ${err.message}`;
    }
  }

  async function handleMultipleReferenceFiles(fileList) {
    for (const f of Array.from(fileList || [])) {
      await handleReferenceFile(f);
    }
  }

  getAiTraining().then(tr => {
    aiTrainingData = tr || { enabled: true, styleRules: "", samples: [] };
    if (trainUseEl) trainUseEl.checked = aiTrainingData.enabled !== false;
    if (trainRulesEl) trainRulesEl.value = aiTrainingData.styleRules || "";
    renderTrainingSamples();
  });

  if (trainUseEl) trainUseEl.addEventListener("change", persistTraining);
  if (trainRulesEl) trainRulesEl.addEventListener("change", persistTraining);

  document.getElementById("btnAiTrainFromEditor")?.addEventListener("click", async () => {
    const txt = (inputEl.innerText || "").trim();
    if (!txt) {
      statusAiEl.textContent = "Editor is empty. Type or load a letter first to save as a training sample.";
      return;
    }
    const title = prompt("Name this training sample (e.g. Official Clarification Format):", `Sample ${aiTrainingData.samples.length + 1}`);
    if (!title) return;
    aiTrainingData.samples.push({
      id: `sample_${Date.now()}`,
      title: title.trim(),
      docType: docTypeEl.value || "official_letter",
      text: txt.slice(0, 6000)
    });
    await persistTraining();
    renderTrainingSamples();
    statusAiEl.textContent = `✓ Saved training sample "${title.trim()}".`;
  });

  document.getElementById("btnAiTrainUpload")?.addEventListener("click", () => trainFileEl?.click());
  trainFileEl?.addEventListener("change", async (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      try {
        const { importDocumentFile } = await import("./core/importers.js");
        const res = await importDocumentFile(f);
        let extracted = res.content || "";
        if (res.type === "html") {
          const tmp = new DOMParser().parseFromString(extracted, "text/html");
          extracted = tmp.body ? (tmp.body.innerText || tmp.body.textContent || "") : "";
        }
        const cleanTxt = extracted.trim();
        if (!cleanTxt) continue;
        aiTrainingData.samples.push({
          id: `sample_${Date.now()}_${added}`,
          title: f.name,
          docType: docTypeEl.value || "official_letter",
          text: cleanTxt.slice(0, 6000)
        });
        added++;
      } catch (err) {
        statusAiEl.textContent = `✗ Could not load ${f.name}: ${err.message}`;
      }
    }
    if (added) {
      await persistTraining();
      renderTrainingSamples();
      statusAiEl.textContent = `✓ Added ${added} file(s) to AI training samples.`;
    }
    if (trainFileEl) trainFileEl.value = "";
  });

  getAiSettings().then(saved => {
    providerEl.value = saved.provider || "gemini";
    populateModels(providerEl.value, saved.model);
    apiKeyEl.value = saved.apiKey || "";
    customUrlEl.value = saved.customBaseUrl || "";
    rememberEl.checked = typeof saved.rememberKey === "boolean" ? saved.rememberKey : true;
    if (providerEl.value === "nvidia") loadLiveModels("nvidia", saved.model);
  });

  providerEl.addEventListener("change", () => {
    if (modelFilterEl) modelFilterEl.value = "";
    populateModels(providerEl.value);
    persistSettings();
    if (providerEl.value === "nvidia" && !cachedProviderModels.nvidia) {
      loadLiveModels("nvidia");
    }
  });
  if (modelFilterEl) {
    modelFilterEl.addEventListener("input", () => {
      populateModels(providerEl.value, modelEl.value);
    });
  }
  if (btnRefreshModels) {
    btnRefreshModels.addEventListener("click", () => {
      statusAiEl.textContent = "Fetching all available models...";
      loadLiveModels(providerEl.value, modelEl.value);
    });
  }
  modelEl.addEventListener("change", persistSettings);
  rememberEl.addEventListener("change", persistSettings);
  customUrlEl.addEventListener("change", persistSettings);
  apiKeyEl.addEventListener("change", persistSettings);

  btnOpen.addEventListener("click", () => {
    closeAllDropdowns();
    const selText = (window.getSelection ? window.getSelection().toString() : "").trim();
    if (selText && selText.length >= 15) {
      docTypeEl.value = "polish";
      if (!promptEl.value.trim()) {
        promptEl.value = `Improve and format this selected text cleanly:\n\n${selText}`;
      }
    }
    aiModalEl.style.display = "flex";
  });

  document.querySelectorAll(".ai-chip-btn").forEach(chip => {
    chip.addEventListener("click", () => {
      if (chip.dataset.doctype) docTypeEl.value = chip.dataset.doctype;
      if (chip.dataset.prompt) promptEl.value = chip.dataset.prompt;
      promptEl.focus();
    });
  });
  document.getElementById("btnCloseAi").addEventListener("click", () => {
    if (aiVoiceCtrl) aiVoiceCtrl.stop();
    aiModalEl.style.display = "none";
  });

  // ---- Voice Dictation (Web Speech API) ----
  function attachVoiceDictation({ btn, langGetter, onFinal, onStatus, idleLabel }) {
    if (!btn) return null;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      btn.addEventListener("click", () => {
        onStatus("Voice input requires Chrome or Edge browser.");
      });
      return null;
    }
    let rec = null;
    let listening = false;
    const stop = () => {
      if (!listening) return;
      listening = false;
      try { rec && rec.stop(); } catch (_) {}
      btn.classList.remove("voice-listening");
      btn.textContent = idleLabel;
    };
    btn.addEventListener("click", async () => {
      if (listening) {
        stop();
        onStatus("Voice input stopped.");
        return;
      }
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach(t => t.stop());
        }
        rec = new SpeechRec();
        rec.lang = langGetter ? langGetter() : "hi-IN";
        rec.continuous = true;
        rec.interimResults = true;
        listening = true;
        btn.classList.add("voice-listening");
        btn.textContent = "🔴 Listening...";
        onStatus(`Listening (${rec.lang})... speak now.`);
        rec.onresult = (ev) => {
          let interim = "";
          let finals = "";
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const tr = ev.results[i][0]?.transcript || "";
            if (ev.results[i].isFinal) finals += tr;
            else interim += tr;
          }
          if (finals.trim()) onFinal(finals.trim());
          if (interim.trim()) onStatus(`Hearing: "${interim.trim()}"`);
        };
        rec.onerror = (ev) => {
          onStatus(ev.error === "not-allowed" || ev.error === "service-not-allowed"
            ? "Mic blocked: Check Windows Settings → Privacy → Microphone (Allow desktop apps) & Chrome Site Settings."
            : `Voice error: ${ev.error}`);
          stop();
        };
        rec.onend = () => {
          if (listening) stop();
        };
        rec.start();
      } catch (err) {
        if (err && err.name === "NotFoundError") {
          onStatus("No microphone detected on this PC. Please connect/enable a mic.");
        } else if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
          onStatus("Mic blocked: Enable Microphone in Windows Privacy Settings & Chrome Site Settings.");
        } else {
          onStatus(`Could not start voice input: ${err.message}`);
        }
        stop();
      }
    });
    return { stop };
  }

  const aiVoiceLangEl = document.getElementById("aiVoiceLangSelect");
  const aiVoiceCtrl = attachVoiceDictation({
    btn: document.getElementById("btnAiVoiceInput"),
    langGetter: () => (aiVoiceLangEl ? aiVoiceLangEl.value : "hi-IN"),
    idleLabel: "🎙️ Voice Input",
    onStatus: (msg) => { statusAiEl.textContent = msg; },
    onFinal: (text) => {
      const cur = promptEl.value;
      const sep = cur && !/[\s\n]$/.test(cur) ? " " : "";
      promptEl.value = `${cur}${sep}${text}`;
      promptEl.scrollTop = promptEl.scrollHeight;
      statusAiEl.textContent = "✓ Voice added to instructions.";
    }
  });

  attachVoiceDictation({
    btn: document.getElementById("btnEditorVoice"),
    langGetter: () => (currentTypingMode === "english" ? "en-IN" : "hi-IN"),
    idleLabel: "🎙️",
    onStatus: (msg) => { statusEl.textContent = msg; },
    onFinal: (text) => {
      inputEl.focus();
      document.execCommand("insertText", false, `${text} `);
      recompute();
    }
  });

  btnAttachRef.addEventListener("click", () => refFileEl.click());
  refFileEl.addEventListener("change", (e) => {
    if (e.target.files && e.target.files.length) {
      handleMultipleReferenceFiles(e.target.files);
      e.target.value = "";
    }
  });
  btnClearRef.addEventListener("click", clearReference);

  if (dropZoneEl) {
    dropZoneEl.addEventListener("dragover", (e) => { e.preventDefault(); dropZoneEl.style.background = "#e0f2fe"; });
    dropZoneEl.addEventListener("dragleave", () => { dropZoneEl.style.background = "#f8fafc"; });
    dropZoneEl.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZoneEl.style.background = "#f8fafc";
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        handleMultipleReferenceFiles(e.dataTransfer.files);
      }
    });
  }

  aiModalEl.addEventListener("paste", (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    let handled = false;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        if (!handled) { e.preventDefault(); handled = true; }
        const blob = item.getAsFile();
        if (blob) attachImageBlob(blob, `screenshot-${aiAttachments.length + 1}.png`);
      }
    }
  });

  document.getElementById("btnAiTestKey").addEventListener("click", async () => {
    statusAiEl.textContent = "Testing API key...";
    try {
      await persistSettings();
      const out = await generateLetterWithAI({
        provider: providerEl.value,
        apiKey: apiKeyEl.value,
        model: modelEl.value,
        customBaseUrl: customUrlEl.value,
        docType: "official_letter",
        prompt: "Reply with just: Connection OK"
      });
      statusAiEl.textContent = `✓ Key verified (${out.slice(0, 32)})`;
    } catch (err) {
      statusAiEl.textContent = `✗ Error: ${err.message}`;
    }
  });

  document.getElementById("btnAiGenerate").addEventListener("click", async () => {
    const genBtn = document.getElementById("btnAiGenerate");
    genBtn.disabled = true;
    statusAiEl.textContent = "Generating Hindi letter with AI...";
    try {
      await persistSettings();
      saveAiTrainingRules(false);
      const refDocs = aiAttachments.filter(a => a.kind === "doc").map(a => ({ name: a.name, text: a.text }));
      const refImgs = aiAttachments.filter(a => a.kind === "image");
      const draft = await generateLetterWithAI({
        provider: providerEl.value,
        apiKey: apiKeyEl.value,
        model: modelEl.value,
        customBaseUrl: customUrlEl.value,
        docType: docTypeEl.value,
        prompt: promptEl.value,
        currentText: inputEl.innerText || "",
        referenceTexts: refDocs,
        referenceImages: refImgs,
        usePlaceholders: placeholdersEl.checked,
        customRules: customRulesEl ? customRulesEl.value : "",
        sampleLetter: sampleLetterEl ? sampleLetterEl.value : "",
        includeDigitalSigSpace: chkDigitalSigEl ? chkDigitalSigEl.checked : true,
        includeCopyToSeal: chkCopySealEl ? chkCopySealEl.checked : true,
        training: { enabled: true, samples: loadLearnedSamples() }
      });
      outputEl.value = draft;
      statusAiEl.textContent = "✓ Draft ready! Review or edit below, then insert into editor.";
    } catch (err) {
      statusAiEl.textContent = `✗ ${err.message}`;
    } finally {
      genBtn.disabled = false;
    }
  });

  if (docTypeEl && letterpadSelEl) {
    docTypeEl.addEventListener("change", () => {
      if (docTypeEl.value === "application") letterpadSelEl.value = "without";
      else if (["office_order", "memo", "official_letter", "circular", "meeting_notice"].includes(docTypeEl.value)) {
        letterpadSelEl.value = "keep";
      }
    });
  }

  document.getElementById("btnAiReplaceEditor").addEventListener("click", () => {
    const text = outputEl.value.trim();
    if (!text) return;
    if (letterpadSelEl && letterpadSelEl.value !== "keep") {
      chkTemplateEl.checked = letterpadSelEl.value === "with";
      saveTemplateAndRecompute(false);
    }
    window.__lastAiDraft = { docType: docTypeEl.value, text };
    setEditorFromMarkdown(text);
    aiModalEl.style.display = "none";
    statusEl.textContent = "Inserted AI-generated draft and converted to DevLys 010.";
  });

  document.getElementById("btnAiInsertCursor").addEventListener("click", () => {
    const text = outputEl.value.trim();
    if (!text) return;
    window.__lastAiDraft = { docType: docTypeEl.value, text };
    aiModalEl.style.display = "none";
    inputEl.focus();
    document.execCommand("insertHTML", false, markdownToEditorHtml(text));
    recompute();
    statusEl.textContent = "Inserted AI draft at cursor.";
  });
}

/**
 * Gesture-based Manual Signature Pad (mouse / touch / stylus) with local IndexedDB persistence.
 */
function initSignaturePad() {
  const btnOpen = document.getElementById("fmtSignature");
  const canvas = document.getElementById("sigCanvas");
  if (!btnOpen || !sigModalEl || !canvas) return;

  const ctx = canvas.getContext("2d");
  const colorEl = document.getElementById("sigColorInput");
  const strokeEl = document.getElementById("sigStrokeSelect");
  const widthEl = document.getElementById("sigWidthInput");
  const alignEl = document.getElementById("sigAlignSelect");
  const uploadEl = document.getElementById("sigUploadInput");

  let drawing = false;
  let hasInk = false;
  let lastPt = null;

  function getPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInk = false;
  }

  function exportTrimmedSignature() {
    if (!hasInk) return null;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { data, width, height } = imgData;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const pad = 8;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);
    const out = document.createElement("canvas");
    out.width = sw;
    out.height = sh;
    const octx = out.getContext("2d");
    octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    const targetW = Math.max(60, Math.min(280, parseInt(widthEl.value, 10) || 130));
    const targetH = Math.max(20, Math.round(targetW * (sh / sw)));
    return { dataUrl: out.toDataURL("image/png"), width: targetW, height: targetH };
  }

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    hasInk = true;
    lastPt = getPoint(e);
    ctx.strokeStyle = colorEl.value || "#0f172a";
    ctx.lineWidth = parseFloat(strokeEl.value) || 2.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(lastPt.x + 0.01, lastPt.y + 0.01);
    ctx.stroke();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drawing || !lastPt) return;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPt = pt;
  });

  const stopDrawing = () => {
    drawing = false;
    lastPt = null;
  };
  canvas.addEventListener("pointerup", stopDrawing);
  canvas.addEventListener("pointercancel", stopDrawing);

  btnOpen.addEventListener("mousedown", (e) => e.preventDefault());
  btnOpen.addEventListener("click", async () => {
    closeAllDropdowns();
    sigModalEl.style.display = "flex";
    const saved = await getSavedSignature();
    if (saved && saved.dataUrl && !hasInk) {
      const img = new Image();
      img.onload = () => {
        clearCanvas();
        const scale = Math.min((canvas.width - 20) / img.width, (canvas.height - 20) / img.height, 1);
        const dw = Math.round(img.width * scale);
        const dh = Math.round(img.height * scale);
        ctx.drawImage(img, Math.round((canvas.width - dw) / 2), Math.round((canvas.height - dh) / 2), dw, dh);
        hasInk = true;
      };
      img.src = saved.dataUrl;
      if (saved.width) widthEl.value = saved.width;
    }
  });

  document.getElementById("btnCloseSig").addEventListener("click", () => {
    sigModalEl.style.display = "none";
  });

  document.getElementById("btnSigClear").addEventListener("click", async () => {
    clearCanvas();
    await saveSignatureData(null);
  });

  document.getElementById("btnSigUpload").addEventListener("click", () => uploadEl.click());
  uploadEl.addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        clearCanvas();
        const scale = Math.min((canvas.width - 20) / img.width, (canvas.height - 20) / img.height);
        const dw = Math.round(img.width * scale);
        const dh = Math.round(img.height * scale);
        ctx.drawImage(img, Math.round((canvas.width - dw) / 2), Math.round((canvas.height - dh) / 2), dw, dh);
        hasInk = true;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
    uploadEl.value = "";
  });

  async function insertSignature(mode) {
    const sig = exportTrimmedSignature();
    if (!sig) {
      alert("Please draw or upload a signature first.");
      return;
    }
    await saveSignatureData(sig);
    const align = alignEl.value || "right";
    const imgHtml = `<img data-signature="1" draggable="true" src="${sig.dataUrl}" width="${sig.width}" height="${sig.height}" style="max-width:100%;height:auto;" />`;
    const pStyle = align === "right"
      ? "margin-left:52%;text-align:center;margin-top:4pt;margin-bottom:4pt;"
      : `text-align:${align};margin-top:4pt;margin-bottom:4pt;`;
    sigModalEl.style.display = "none";

    if (mode === "cursor") {
      inputEl.focus();
      document.execCommand("insertHTML", false, `<p data-align="${align}" style="${pStyle}">${imgHtml}</p>`);
      recompute();
      const insertedImg = inputEl.querySelector('img[data-signature="1"]');
      if (insertedImg) selectSignatureImg(insertedImg);
      statusEl.textContent = "Inserted signature at cursor (drag or use Move bar to adjust).";
      return;
    }

    // Replace previous bottom signature if present so re-signing doesn't duplicate
    inputEl.querySelectorAll('img[data-signature="1"]').forEach(oldImg => {
      const parentP = oldImg.closest("p, div");
      if (parentP && parentP !== inputEl && !(parentP.textContent || "").trim()) parentP.remove();
      else oldImg.remove();
    });

    const sigP = document.createElement("p");
    sigP.setAttribute("data-align", align);
    sigP.style.cssText = pStyle;
    sigP.innerHTML = imgHtml;

    const children = [...inputEl.children];
    let inserted = false;
    // 1) Prefer placing directly below भवदीय / प्रार्थी / विनीत / आवेदक
    for (let i = children.length - 1; i >= Math.max(0, children.length - 8); i--) {
      const el = children[i];
      const t = (el.textContent || "").trim();
      if (/^(?:भवदीय|प्रार्थी|विनीत|आवेदक)\b/i.test(t)) {
        const linesHtml = el.innerHTML.split(/<br\s*\/?>/i);
        if (linesHtml.length > 1) {
          const restHtml = linesHtml.slice(1).join("<br>");
          el.innerHTML = linesHtml[0];
          const afterP = document.createElement("p");
          afterP.innerHTML = restHtml;
          inputEl.insertBefore(afterP, el.nextSibling);
          inputEl.insertBefore(sigP, afterP);
        } else {
          inputEl.insertBefore(sigP, el.nextSibling);
        }
        inserted = true;
        break;
      }
    }
    // 2) Fallback: place directly above (नाम) / [अपना...] / अधिकृत अधिकारी
    if (!inserted) {
      for (let i = children.length - 1; i >= Math.max(0, children.length - 8); i--) {
        const t = (children[i].textContent || "").trim();
        if (/^(?:\(|\[अपना|अधिकृत|जिला\s+अधिकारी|प्रभारी)/i.test(t)) {
          inputEl.insertBefore(sigP, children[i]);
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) inputEl.appendChild(sigP);
    recompute();
    const placedImg = sigP.querySelector('img[data-signature="1"]');
    if (placedImg) selectSignatureImg(placedImg);
    statusEl.textContent = "Inserted manual signature (drag or use Move bar to reposition anywhere).";
  }

  // ---- Movable / Draggable Signature Controls ----
  const sigMoveBarEl = document.getElementById("sigMoveBar");
  let activeSigImg = null;
  let draggedSigImg = null;

  function getSigBlock(img) {
    if (!img) return null;
    const blk = img.closest("p, div");
    return blk && blk !== inputEl && blk.parentElement === inputEl ? blk : img;
  }

  function selectSignatureImg(img) {
    inputEl.querySelectorAll('img[data-signature="1"].sig-selected').forEach(el => el.classList.remove("sig-selected"));
    activeSigImg = img || null;
    if (activeSigImg) {
      activeSigImg.setAttribute("draggable", "true");
      activeSigImg.classList.add("sig-selected");
      if (sigMoveBarEl) sigMoveBarEl.style.display = "flex";
    } else if (sigMoveBarEl) {
      sigMoveBarEl.style.display = "none";
    }
  }

  inputEl.addEventListener("click", (e) => {
    const img = e.target.closest && e.target.closest('img[data-signature="1"]');
    if (img) {
      selectSignatureImg(img);
    } else if (activeSigImg && !e.target.closest("#sigMoveBar")) {
      selectSignatureImg(null);
    }
  });

  inputEl.addEventListener("dragstart", (e) => {
    const img = e.target.closest && e.target.closest('img[data-signature="1"]');
    if (!img) return;
    draggedSigImg = img;
    selectSignatureImg(img);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", "signature");
    }
  });

  inputEl.addEventListener("dragover", (e) => {
    if (!draggedSigImg) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
  });

  inputEl.addEventListener("drop", (e) => {
    if (!draggedSigImg) return;
    e.preventDefault();
    const srcBlk = getSigBlock(draggedSigImg);
    if (!srcBlk) { draggedSigImg = null; return; }
    let target = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement;
    while (target && target.parentElement !== inputEl) target = target.parentElement;
    if (target && target !== srcBlk) {
      const rect = target.getBoundingClientRect();
      const insertAfter = e.clientY > rect.top + rect.height / 2;
      if (insertAfter) inputEl.insertBefore(srcBlk, target.nextSibling);
      else inputEl.insertBefore(srcBlk, target);
      recompute();
      selectSignatureImg(draggedSigImg);
      statusEl.textContent = "Moved signature to new position.";
    }
    draggedSigImg = null;
  });

  inputEl.addEventListener("dragend", () => { draggedSigImg = null; });

  const getActiveSig = () => (activeSigImg && inputEl.contains(activeSigImg)) ? activeSigImg : inputEl.querySelector('img[data-signature="1"]');

  document.getElementById("btnSigMoveUp")?.addEventListener("click", () => {
    const img = getActiveSig();
    const blk = getSigBlock(img);
    if (blk && blk.previousElementSibling) {
      inputEl.insertBefore(blk, blk.previousElementSibling);
      recompute();
      selectSignatureImg(img);
    }
  });

  document.getElementById("btnSigMoveDown")?.addEventListener("click", () => {
    const img = getActiveSig();
    const blk = getSigBlock(img);
    if (blk && blk.nextElementSibling) {
      inputEl.insertBefore(blk.nextElementSibling, blk);
      recompute();
      selectSignatureImg(img);
    }
  });

  const setSigAlign = (al) => {
    const img = getActiveSig();
    const blk = getSigBlock(img);
    if (!blk || blk === img) return;
    blk.setAttribute("data-align", al);
    blk.style.cssText = al === "right"
      ? "margin-left:52%;text-align:center;margin-top:4pt;margin-bottom:4pt;"
      : `text-align:${al};margin-top:4pt;margin-bottom:4pt;`;
    recompute();
    selectSignatureImg(img);
  };
  document.getElementById("btnSigAlignLeft")?.addEventListener("click", () => setSigAlign("left"));
  document.getElementById("btnSigAlignCenter")?.addEventListener("click", () => setSigAlign("center"));
  document.getElementById("btnSigAlignRight")?.addEventListener("click", () => setSigAlign("right"));

  const resizeSig = (factor) => {
    const img = getActiveSig();
    if (!img) return;
    const curW = parseInt(img.getAttribute("width"), 10) || img.width || 140;
    const curH = parseInt(img.getAttribute("height"), 10) || img.height || 50;
    const nextW = Math.max(40, Math.min(360, Math.round(curW * factor)));
    const nextH = Math.max(15, Math.round(curH * (nextW / curW)));
    img.setAttribute("width", String(nextW));
    img.setAttribute("height", String(nextH));
    recompute();
    selectSignatureImg(img);
  };
  document.getElementById("btnSigSizeDown")?.addEventListener("click", () => resizeSig(0.85));
  document.getElementById("btnSigSizeUp")?.addEventListener("click", () => resizeSig(1.15));

  document.getElementById("btnSigDelete")?.addEventListener("click", () => {
    const img = getActiveSig();
    const blk = getSigBlock(img);
    if (blk && blk !== img && !(blk.textContent || "").trim()) blk.remove();
    else img?.remove();
    selectSignatureImg(null);
    recompute();
    statusEl.textContent = "Removed signature.";
  });

  document.getElementById("btnCloseSigBar")?.addEventListener("click", () => selectSignatureImg(null));

  document.getElementById("btnSigInsertCursor").addEventListener("click", () => insertSignature("cursor"));
  document.getElementById("btnSigInsertBottom").addEventListener("click", () => insertSignature("bottom"));
}

/**
 * Loads Google AdSense only in production builds when configured and online.
 * Keeps localhost development and offline PWA mode completely ad-free.
 */
function initAdSense() {
  const slotEl = document.getElementById("adBannerSlot");
  const isPreview = new URLSearchParams(window.location.search).has("previewAd");
  if (isPreview && slotEl) {
    slotEl.style.display = "flex";
    slotEl.innerHTML = `<div style="width:100%;max-width:728px;height:78px;border:1.5px dashed #94a3b8;border-radius:6px;background:#ffffff;display:flex;align-items:center;justify-content:center;gap:8px;color:#475569;font-size:12.5px;font-weight:600;">📢 Google AdSense Banner Slot Preview (728 × 90 Responsive)</div>`;
    return;
  }

  const client = import.meta.env.VITE_ADSENSE_CLIENT;
  if (!import.meta.env.PROD || !client || !navigator.onLine) return;

  const slotId = import.meta.env.VITE_ADSENSE_SLOT_BOTTOM;

  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(script);

  if (slotEl && slotId) {
    slotEl.style.display = "flex";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "inline-block";
    ins.style.width = "100%";
    ins.style.maxWidth = "728px";
    ins.style.height = "90px";
    ins.setAttribute("data-ad-client", client);
    ins.setAttribute("data-ad-slot", slotId);
    slotEl.appendChild(ins);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      slotEl.style.display = "none";
    }
  }
}

bootstrap();
