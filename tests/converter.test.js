import { describe, it, expect, beforeEach } from "vitest";
import {
  convertDevanagariRun,
  convertDevlysToUnicode,
  cleanUnicodeText,
  isLikelyDevlysText,
  splitDevlysPdfRuns,
  splitHindiEnglishRuns,
  setCustomWordOverrides
} from "../src/core/devlys-converter.js";

describe("Unicode -> DevLys 010 Converter", () => {
  beforeEach(() => {
    setCustomWordOverrides({});
  });

  it("converts basic Hindi words accurately", () => {
    expect(convertDevanagariRun("कार्यालय")).toBe("dk;kZy;");
    expect(convertDevanagariRun("आदेश")).toBe("vkns'k");
    expect(convertDevanagariRun("दिनांक")).toBe("fnukad");
    expect(convertDevanagariRun("क्रमांक")).toBe("Øekad");
  });

  it("handles conjuncts, reph, chhoti ee, nukta, and trailing halant", () => {
    expect(convertDevanagariRun("प्रौद्योगिकी")).toBe("izkS|ksfxdh");
    expect(convertDevanagariRun("निर्देश")).toBe("funsZ'k");
    expect(convertDevanagariRun("जिला")).toBe("ftyk");
    expect(convertDevanagariRun("सलूम्बर")).toBe("lywEcj");
    expect(convertDevanagariRun("फ़ाइल")).toBe("Q+kby");
    expect(convertDevanagariRun("श्रीमान्")).toBe("Jheku~");
    expect(convertDevanagariRun("अर्थात्")).toBe("vFkkZr~");
  });

  it("supports custom word overrides", () => {
    setCustomWordOverrides({ सलूम्बर: "CUSTOM_SLR" });
    expect(convertDevanagariRun("जिला सलूम्बर")).toBe("ftyk CUSTOM_SLR");
  });

  it("keeps English runs separate from Hindi runs", () => {
    const runs = splitHindiEnglishRuns("कार्यालय Office Order 2026");
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ text: "dk;kZy;", isHindi: true });
    expect(runs[1]).toMatchObject({ text: " Office Order 2026", isHindi: false });
  });
});

describe("DevLys 010 -> Unicode Reverse Converter", () => {
  it("converts DevLys text back to Unicode Hindi", () => {
    expect(convertDevlysToUnicode("dk;kZy; vkns'k")).toBe("कार्यालय आदेश");
    expect(convertDevlysToUnicode("fnukad")).toBe("दिनांक");
    expect(convertDevlysToUnicode("funsZ'k")).toBe("निर्देश");
    expect(convertDevlysToUnicode("ftyk")).toBe("जिला");
    expect(convertDevlysToUnicode("vfèkdkjh]")).toBe("अधिकारी,");
    expect(convertDevlysToUnicode("Js.kh")).toBe("श्रेणी");
    expect(convertDevlysToUnicode("lacafèkr")).toBe("संबंधित");
    expect(convertDevlysToUnicode("lacaf/kr")).toBe("संबंधित");
    expect(convertDevlysToUnicode("çdj.k")).toBe("प्रकरण");
    expect(convertDevlysToUnicode("fo#)")).toBe("विरुद्ध");
    expect(convertDevlysToUnicode("mijksä")).toBe("उपरोक्त");
    expect(convertDevlysToUnicode("vf/k—r")).toBe("अधिकृत");
    expect(convertDevlysToUnicode("çnku")).toBe("प्रदान");
    expect(convertDevlysToUnicode("vr%")).toBe("अतः");
    expect(convertDevlysToUnicode("–ष्टिगत")).toBe("दृष्टिगत");
    expect(convertDevlysToUnicode("j[krs")).toBe("रखते");
    expect(convertDevlysToUnicode("çkoèkkuksa")).toBe("प्रावधानों");
    expect(convertDevlysToUnicode("iqu%")).toBe("पुनः");
  });

  it("round-trips 30+ complex Hindi & Rajasthani government words accurately", () => {
    const words = [
      "कार्यालय", "आदेश", "दिनांक", "क्रमांक", "प्रौद्योगिकी", "निर्देश", "सलूम्बर",
      "अधिकारी", "प्रतिलिपि", "राजस्थान", "सरकार", "संचार", "विभाग", "सूचना",
      "संबंधित", "निर्धारित", "प्रक्रिया", "प्रकरण", "प्रावधानों", "दस्तावेजों",
      "सुनिश्चित", "आवश्यक", "प्राथमिकता", "तत्काल", "प्रभाव", "अंतर्गत",
      "स्पष्टीकरण", "समीक्षा", "अधोहस्ताक्षरकर्ता", "अधिकृत", "श्रेणी", "राष्ट्रीय",
      "आशीर्वाद", "ईर्ष्या", "स्थिति", "उपलब्धि", "क्रिया", "फ़ाइल", "ज़िला", "सड़क",
      "श्रीमान्", "अर्थात्", "सम्यक्"
    ];
    for (const w of words) {
      const dev = convertDevanagariRun(w);
      const back = convertDevlysToUnicode(dev);
      expect(back).toBe(w);
    }
    expect(convertDevanagariRun("श्रीमान्")).toBe("Jheku~");
  });

  it("detects legacy DevLys text reliably and never misclassifies English addresses", () => {
    expect(isLikelyDevlysText("dk;kZy; vkns'k fnukad 01.01.2026")).toBe(true);
    expect(isLikelyDevlysText("This is normal English text.")).toBe(false);
    expect(isLikelyDevlysText("यह सामान्य हिंदी पाठ है।")).toBe(false);
    expect(isLikelyDevlysText("Protean eGov Technologies Limited")).toBe(false);
    expect(isLikelyDevlysText("BHARAT NIRMAN RAJIV GANDHI SEVA KENDRA, GP-JAWAD, PS- JAISAMAND, UDAIPUR")).toBe(false);
    expect(isLikelyDevlysText("BHIMAWAT PHALA ,ORWADIYA ,PANCHAYAT SAMITI-SALUMBAR,UDAIPUR")).toBe(false);
  });

  it("cleans stray spaces before matras and zero-width characters", () => {
    expect(cleanUnicodeText("कार्या\u200Bलय ा")).toBe("कार्यालया");
  });

  it("fixes RajKaj / Chanakya / Kruti Dev mixed artifacts in Unicode Hindi", () => {
    const dirty = "अिèाकारी] सलूम्बर çाप्त ¼NFSA½ निèाार्रित आवश्यक@वैèा ई&मित्र माèयम çकरण";
    const cleaned = cleanUnicodeText(dirty);
    expect(cleaned).toBe("अधिकारी, सलूम्बर प्राप्त (NFSA) निर्धारित आवश्यक/वैध ई-मित्र माध्यम प्रकरण");
  });

  it("keeps TitleCase/slash/bracket DevLys tokens Hindi and splits ASCII punctuation in imported DOCX", () => {
    const sample = "fo\"k;: 299 vizpfyr/vdk;kZRed dk;kZy;/,tsalh F4.2(350)/RISL/Tech/2017/Vol-II/ esa Hkh Lrj ij M/S Vsyfll }kjk l[rh ls la/kkfjr laca/k (nhid /kkdM+)";
    const runs = splitDevlysPdfRuns(sample);
    const hindiText = runs.filter(r => r.isHindi).map(r => r.text).join(" ");
    const engText = runs.filter(r => !r.isHindi).map(r => r.text).join(" ");
    expect(hindiText).toContain("Hkh");
    expect(hindiText).toContain("Lrj");
    expect(hindiText).toContain("Vsyfll");
    expect(hindiText).toContain("l[rh");
    expect(hindiText).toContain("la/kkfjr");
    expect(hindiText).toContain("laca/k");
    expect(hindiText).toContain("vizpfyr");
    expect(hindiText).toContain("vdk;kZRed");
    expect(engText).toContain(":");
    expect(engText).toContain("/");
    expect(engText).toContain("F4.2(350)/RISL/Tech/2017/Vol-II/");
    expect(engText).toContain("M/S");
    expect(engText).toContain("(");
    expect(engText).toContain(")");

    const nesdaRuns = splitDevlysPdfRuns("lanHkZ% DoIT&C, jktLFkku ds i= (NeSDA) 2025 Citizen Survey esa");
    const nesdaEng = nesdaRuns.filter(r => !r.isHindi).map(r => r.text).join(" ");
    expect(nesdaEng).toContain("DoIT&C");
    expect(nesdaEng).toContain("NeSDA");
  });
});
