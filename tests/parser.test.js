import { describe, it, expect } from "vitest";
import {
  parseMarkdownOrPlain,
  parseRichHtml,
  blocksToWordHtml,
  buildHeaderFooterParts,
  suggestFilename
} from "../src/core/parser.js";

describe("Markdown & Rich HTML Parsers", () => {
  it("parses markdown tables, ordered lists, and headings", () => {
    const md = `# कार्यालय आदेश\n\n1. प्रथम बिंदु\n2. द्वितीय बिंदु\n\n| क्र.सं. | विवरण |\n|---|---|\n| 1 | Test |`;
    const blocks = parseMarkdownOrPlain(md, "auto");
    expect(blocks.map(b => b.kind)).toEqual(["heading", "ol_item", "ol_item", "table"]);
    expect(blocks[3].tableRows).toHaveLength(2);
    expect(blocks[3].hasHeader).toBe(true);
  });

  it("renders MS Word HTML with DevLys 010 and Times New Roman mso-* styles", () => {
    const blocks = parseRichHtml("<p>कार्यालय <b>Office</b></p>", "auto");
    const html = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(html).toContain("font-family:'DevLys 010'");
    expect(html).toContain("font-family:'Times New Roman'");
    expect(html).toContain("font-weight:bold;");
  });

  it("suggests standardized short English filenames ({Title}_{YYYY-MM-DD}.ext)", () => {
    const name = suggestFilename("विषय: वार्षिक समीक्षा बैठक।\nदिनांक: 05.12.2026", ".docx");
    expect(name).toMatch(/^[A-Za-z0-9_]+_2026-12-05\.docx$/);
    expect(name.length).toBeLessThanOrEqual(45);
    const devName = suggestFilename("dk;kZy; vkns'k\nfnukad: 05.12.2026", ".doc");
    expect(devName).toBe("Office_Order_2026-12-05.doc");
    const tplName = suggestFilename("कार्यालय ज्ञापन\nविषय: {{विषय}} के संबंध में।\nदिनांक: 08.12.2026", ".docx");
    expect(tplName).toBe("Office_Memo_2026-12-08.docx");
  });

  it("handles pasted HTML tables inside Letterpad header/footer without crashing", () => {
    const hdrTable = "<table><tr><td><p>राजस्थान सरकार</p><p><b>जिला कार्यालय</b></p></td></tr></table>";
    const { headerHtml, footerHtml } = buildHeaderFooterParts("DevLys 010", "Times New Roman", 14, 12, hdrTable, "<p>E-Mail - test@gov.in</p>");
    expect(headerHtml).toContain("jktLFkku ljdkj");
    expect(headerHtml).toContain("</span><br/><span");
    expect(headerHtml).toContain("ftyk dk;kZy;");
    expect(footerHtml).toContain("test@gov.in");
  });

  it("does not right-align paragraphs typed after a multi-line signature block", () => {
    const html = "<p>(अधिकारी)<br/>अधिकृत अधिकारी<br/>विभाग</p><p>Next normal paragraph</p>";
    const blocks = parseRichHtml(html, "auto", { autoSig: true });
    expect(blocks[0].align).toBe("right");
    expect(blocks[1].align).toBeFalsy();
  });

  it("preserves Enter blank lines and inline signature images in preview HTML", () => {
    const html = `<p>Line 1</p><p><br></p><p style="text-align:right"><img src="data:image/png;base64,AA==" width="120" height="40" /></p><p>Line 2</p>`;
    const blocks = parseRichHtml(html, "auto");
    expect(blocks).toHaveLength(4);
    expect(blocks[1].isBlank).toBe(true);
    expect(blocks[2].lines[0][0].isImage).toBe(true);
    const out = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(out).toContain(">&nbsp;</p>");
    expect(out).toContain('src="data:image/png;base64,AA=="');
  });

  it("keeps signature image and name block aligned together below भवदीय", () => {
    const html = `<p>भवदीय,</p><p data-align="right" style="margin-left:52%;text-align:center;"><img src="data:image/png;base64,AA==" width="120" height="40" /></p><p>(अधिकारी का नाम)</p>`;
    const blocks = parseRichHtml(html, "auto", { autoSig: true });
    expect(blocks).toHaveLength(3);
    expect(blocks[0].align).toBe("right");
    expect(blocks[1].align).toBe("right");
    expect(blocks[2].align).toBe("right");
  });

  it("splits top File/Ref and Date header line into left and right columns", () => {
    const blocks = parseMarkdownOrPlain("File : F.9(1)(1)E-MITRA/DOIT&C/2023-00060-4218653\tSalumber Date: Signed Date", "auto");
    const html = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(html).toContain("<table");
    expect(html).toContain("text-align:left");
    expect(html).toContain("text-align:right");
    expect(html).toContain("Salumber Date: Signed Date");
  });

  it("justifies long body prose paragraphs, indents विषय/संदर्भ by 2 tabs, adds paragraph spacing, and strips डिजिटल हस्ताक्षर placeholders", () => {
    const md = [
      "**विषय:** परीक्षण आदेश",
      "**संदर्भ:**",
      "महोदय,",
      "उपरोक्त विषयान्तर्गत एवं संदर्भित पत्रों के क्रम में लेख है कि आपके ब्लॉक अंतर्गत संचालित समस्त कार्यालयों से वांछित सूचना समय पर भिजवाना सुनिश्चित करें।",
      ";डिजिटल हस्ताक्षरद्ध",
      "**प्रतिलिपि निम्नलिखित को सूचनार्थ प्रेषित है:**"
    ].join("\n\n");
    const blocks = parseMarkdownOrPlain(md, "auto");
    const html = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(html).toContain("text-align:justify;");
    expect(html).toContain("margin-left:36pt;");
    expect(html).toContain("text-indent:36pt;");
    expect(html).toContain("margin-top:0pt;margin-bottom:6pt;");
    expect(html).toContain("margin-top:6pt;margin-bottom:0pt;");
    expect(html).not.toContain("fMftVy");
  });

  it("right-aligns Copy-To trailing signature without name and indents संदर्भ list items", () => {
    const md = [
      "**संदर्भ:**",
      "",
      "1. विभागीय पत्र 1",
      "2. विभागीय पत्र 2",
      "",
      "**प्रतिलिपि निम्नलिखित को सूचनार्थ प्रेषित है:**",
      "",
      "1. जिला कलेक्टर, सलूम्बर।",
      "",
      "एनालिस्ट कम प्रोग्रामर (उप निदेशक)",
      "सूचना प्रौद्योगिकी और संचार विभाग",
      "सलूम्बर"
    ].join("\n");
    const blocks = parseMarkdownOrPlain(md, "auto", { autoSig: true });
    expect(blocks[blocks.length - 1].align).toBe("right");
    const html = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(html).toContain("margin-left:36pt;padding-left:18pt;");
    expect(html).toContain("margin-left:52%;text-align:center;");
  });

  it("picks latest date or preferredDate in suggestFilename and skips duplicate top File/Ref row", () => {
    const nameLatest = suggestFilename("विषय: ई-मित्र कियोस्क\nसंदर्भ:\n1. पत्र दिनांक 07.04.2022\n2. पत्र दिनांक 30.11.2026", ".docx");
    expect(nameLatest).toMatch(/_2026-11-30\.docx$/);
    const namePref = suggestFilename("विषय: ई-मित्र कियोस्क\nदिनांक 07.04.2022", ".docx", "दिनांक : 08.12.2026");
    expect(namePref).toMatch(/_2026-12-08\.docx$/);

    const blocks = parseMarkdownOrPlain("File : F.9(1)/DOIT/2023\tSalumber Date: Signed Date\n\nमहोदय,", "auto");
    const html = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12, "", "", "File : F.9(1)/DOIT/2023", "दिनांक : 08.12.2026");
    expect(html).not.toContain("Signed Date");
    expect(html).toContain("08.12.2026");
  });

  it("preserves explicit DevLys 010 vs Times New Roman font spans from imported DOCX HTML", () => {
    const htmlIn = `<p><span style="font-family:'DevLys 010';"><b>fo"k;</b></span><span style="font-family:'Times New Roman';">: F4.2(350)/RISL/Tech/</span></p>`;
    const blocks = parseRichHtml(htmlIn, "auto");
    const out = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(out).toContain("font-family:'DevLys 010'");
    expect(out).toContain('fo"k;');
    expect(out).toContain("font-family:'Times New Roman'");
    expect(out).toContain(": F4.2(350)/RISL/Tech/");
  });

  it("preserves explicit blank Enter lines (<p><br></p>) between paragraphs in preview", () => {
    const htmlIn = `<p>पहला पैराग्राफ</p><p><br></p><p>दूसरा पैराग्राफ</p>`;
    const blocks = parseRichHtml(htmlIn, "auto");
    expect(blocks.some(b => b.isBlank)).toBe(true);
    const out = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(out).toContain("&nbsp;</p>");
  });

  it("snaps Tab non-breaking spaces and CSS indents before DevLys spans to exact 36pt alignment", () => {
    const htmlIn = `<p>lsok esa]</p><p>\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0<span style="font-family:'Kruti Dev 010';">Jheku~</span></p><p>\u00a0 \u00a0 \u00a0<span style="font-family:'Kruti Dev 010';">lwpuk</span></p><p style="margin-left:36pt;">bfUnjk</p>`;
    const blocks = parseRichHtml(htmlIn, "devlys");
    const out = blocksToWordHtml(blocks, "Kruti Dev 010", "Times New Roman", 12, 12);
    expect(out.match(/margin-left:36pt;/g)).toHaveLength(3);
    expect(out).not.toContain("\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0");
  });

  it("preserves explicit editor line-height, margin-top, margin-bottom, and alignment in preview", () => {
    const htmlIn = `<p style="text-align:center;line-height:1.5;margin-top:10pt;margin-bottom:12pt;margin-left:24pt;">परीक्षण</p>`;
    const blocks = parseRichHtml(htmlIn, "auto");
    const out = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(out).toContain("text-align:center;");
    expect(out).toContain("line-height:1.5;");
    expect(out).toContain("margin-top:10pt;margin-bottom:12pt;");
    expect(out).toContain("margin-left:24pt;");
  });

  it("groups multi-line right-aligned signature paragraphs without adding 24pt gaps between them", () => {
    const htmlIn = `<p>egksn;,</p><p style="margin-left:52%;text-align:center;">(nhid /kkdM+)</p><p style="margin-left:52%;text-align:center;">lwpuk foHkkx</p><p style="margin-left:52%;text-align:center;">lywEcj</p>`;
    const blocks = parseRichHtml(htmlIn, "devlys", { autoSig: true });
    expect(blocks[1].align).toBe("right");
    expect(blocks[2].align).toBe("right");
    expect(blocks[3].align).toBe("right");
    const out = blocksToWordHtml(blocks, "Kruti Dev 010", "Times New Roman", 13, 11);
    expect(out.match(/margin-top:24pt;/g)).toHaveLength(1);
    expect(out.match(/margin-left:52%;text-align:center;/g)).toHaveLength(3);
  });

  it("drops blank line between संदर्भ/प्रतिलिपि and its list and aligns संदर्भ list at 36pt", () => {
    const htmlIn = `<p><b>संदर्भ:</b></p><p><br></p><ol><li>पत्र 1</li><li>पत्र 2</li></ol><p><b>प्रतिलिपि:</b></p><p><br></p><ol><li>कलेक्टर</li></ol>`;
    const blocks = parseRichHtml(htmlIn, "auto");
    expect(blocks.some(b => b.isBlank)).toBe(false);
    const out = blocksToWordHtml(blocks, "DevLys 010", "Times New Roman", 14, 12);
    expect(out).toContain("margin-left:36pt;padding-left:18pt;");
  });
});
