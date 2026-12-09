import { describe, it, expect } from "vitest";
import { buildAiRequest, parseAiResponse } from "../src/core/ai-writer.js";

describe("AI Letter Writer", () => {
  it("builds a multimodal Google Gemini request when a screenshot is attached", () => {
    const req = buildAiRequest({
      provider: "gemini",
      apiKey: "AIzaTestKey123",
      model: "gemini-3.8-flash",
      docType: "reply_reference",
      prompt: "Draft a clarification notice based on this screenshot",
      referenceImage: {
        mimeType: "image/jpeg",
        base64: "AQIDBA==",
        dataUrl: "data:image/jpeg;base64,AQIDBA=="
      }
    });

    expect(req.useProxy).toBe(false);
    expect(req.url).toContain("generativelanguage.googleapis.com");
    expect(req.body.contents[0].parts).toHaveLength(2);
    expect(req.body.contents[0].parts[1].inline_data.data).toBe("AQIDBA==");
  });

  it("auto-selects NVIDIA Vision model when an image is attached to a text-only NVIDIA model", () => {
    const req = buildAiRequest({
      provider: "nvidia",
      apiKey: "nvapi-test",
      model: "meta/llama-3.3-70b-instruct",
      docType: "office_order",
      prompt: "Create office order from this image",
      referenceText: "",
      referenceImage: {
        mimeType: "image/jpeg",
        base64: "AQID",
        dataUrl: "data:image/jpeg;base64,AQID"
      }
    });

    expect(req.useProxy).toBe(true);
    expect(req.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(req.body.model).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    expect(req.body.messages[1].content[1].image_url.url).toBe("data:image/jpeg;base64,AQID");
  });

  it("includes extracted reference document text and strips markdown fences from responses", () => {
    const req = buildAiRequest({
      provider: "nvidia",
      apiKey: "nvapi-test",
      model: "meta/llama-3.3-70b-instruct",
      docType: "memo",
      prompt: "Reply to this memo",
      referenceText: "Ref No. 123 dated 01.12.2026"
    });
    expect(req.body.messages[1].content).toContain("Ref No. 123 dated 01.12.2026");

    const parsed = parseAiResponse("gemini", {
      candidates: [{ content: { parts: [{ text: "```markdown\n**विषय:** टेस्ट\n\n(डिजिटल हस्ताक्षर)\n\n(दीपक धाकड़)\n```" }] } }]
    });
    expect(parsed).toBe("**विषय:** टेस्ट\n\n(दीपक धाकड़)");
  });

  it("injects AI training style rules and matching sample letters into the system instruction", () => {
    const req = buildAiRequest({
      provider: "gemini",
      apiKey: "AIzaTestKey123",
      model: "gemini-3.8-flash",
      docType: "application",
      prompt: "Leave application for 2 days",
      training: {
        enabled: true,
        styleRules: "Sign as सूचना सहायक, सलूम्बर",
        samples: [
          { id: "1", title: "Sample App", docType: "application", text: "सेवा में, श्रीमान्..." }
        ]
      }
    });
    const sysText = req.body.system_instruction.parts[0].text;
    expect(sysText).toContain("Sign as सूचना सहायक, सलूम्बर");
    expect(sysText).toContain("सेवा में, श्रीमान्...");
  });

  it("supports multiple reference documents and multiple screenshots in a single request", () => {
    const req = buildAiRequest({
      provider: "gemini",
      apiKey: "AIzaTestKey123",
      model: "gemini-3.8-flash",
      docType: "reply_reference",
      prompt: "Combine all references",
      referenceDocs: [
        { name: "order1.pdf", text: "First order text" },
        { name: "order2.docx", text: "Second order text" }
      ],
      referenceImages: [
        { mimeType: "image/jpeg", base64: "AA==", dataUrl: "data:image/jpeg;base64,AA==" },
        { mimeType: "image/jpeg", base64: "BB==", dataUrl: "data:image/jpeg;base64,BB==" }
      ]
    });
    expect(req.body.contents[0].parts).toHaveLength(3);
    expect(req.body.contents[0].parts[0].text).toContain("order1.pdf");
    expect(req.body.contents[0].parts[0].text).toContain("order2.docx");
  });
});
