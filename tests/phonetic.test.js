import { describe, it, expect } from "vitest";
import { romanToDevanagariWord, getPhoneticCandidates } from "../src/core/phonetic.js";

describe("Phonetic Hindi Engine", () => {
  it("resolves common government words from dictionary", () => {
    expect(romanToDevanagariWord("karyalay")).toBe("कार्यालय");
    expect(romanToDevanagariWord("dinank")).toBe("दिनांक");
    expect(romanToDevanagariWord("salumbar")).toBe("सलूम्बर");
  });

  it("transliterates arbitrary Roman words to Devanagari", () => {
    expect(romanToDevanagariWord("namaste")).toBe("नमस्ते");
    expect(romanToDevanagariWord("bharat")).toBe("भरत");
  });

  it("provides prefix-matched phonetic candidates", () => {
    const cands = getPhoneticCandidates("ka");
    expect(cands.length).toBeGreaterThan(1);
    expect(cands).toContain("कार्यालय");
  });
});
