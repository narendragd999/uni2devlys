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
});
