/**
 * Client-side AI Letter Writer supporting Google Gemini (direct CORS)
 * and NVIDIA NIM / OpenAI-compatible APIs (via stateless /api/ai-proxy).
 */

export const AI_PROVIDERS = {
  gemini: {
    label: "Google Gemini",
    models: [
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (Best + Vision)", vision: true },
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite (Fast + Vision)", vision: true }
    ]
  },
  nvidia: {
    label: "NVIDIA NIM",
    endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
    modelsEndpoint: "https://integrate.api.nvidia.com/v1/models",
    visionFallback: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    models: [
      { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", label: "Nemotron 3.5 Super VL 120B (Vision + Text)", vision: true },
      { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra 550B", vision: false },
      { id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B Instruct", vision: false },
      { id: "meta/llama-3.2-90b-vision-instruct", label: "Llama 3.2 90B Vision (Screenshot + Text)", vision: true },
      { id: "qwen/qwen2.5-72b-instruct", label: "Qwen 2.5 72B Instruct", vision: false }
    ]
  },
  openai_compat: {
    label: "OpenAI / Groq / Custom",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Groq: Llama 3.3 70B", vision: false },
      { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Groq: Llama 4 Scout (Vision)", vision: true },
      { id: "gpt-4o-mini", label: "OpenAI: GPT-4o mini (Vision)", vision: true }
    ]
  }
};

const DOC_TYPE_HINTS = {
  auto: "Automatically detect the exact document type from the user's request (विभागीय पत्र, कार्यालय आदेश, कार्यालय ज्ञापन, नोटशीट, परिपत्र, बैठक सूचना, प्रार्थना पत्र, अनुस्मारक पत्र, or निरीक्षण रिपोर्ट) and follow its exact structure.",
  office_order: "कार्यालय आदेश (Office Order) — center heading 'कार्यालय आदेश', क्रमांक/दिनांक, विषय/संदर्भ (if applicable), background/observations, SLA/rule clauses, unambiguous operative order, effective date, authorized signature, and प्रतिलिपि.",
  memo: "कार्यालय ज्ञापन / स्पष्टीकरण (Office Memorandum) — center heading 'कार्यालय ज्ञापन', विषय, संदर्भ, background, specific irregularity/issue, explanation required with time limit (e.g. 03 दिवस), and signature.",
  official_letter: "विभागीय पत्र (Official Departmental Letter) — क्रमांक/दिनांक, प्रेषिती (प्रति), विषय, संदर्भ (RajKaj/letter no.), महोदय/महोदया, opening/main/compliance paragraphs, भवदीय/हस्ताक्षर block, and प्रतिलिपि.",
  notesheet: "नोटशीट (RajKaj File Noting) — concise single-paragraph routine file noting with विषय:, नोट:, reference & proposed action, ending with अवलोकनार्थ / आदेशार्थ / अनुमोदनार्थ प्रस्तुत। No letterhead or Copy To unless requested.",
  circular: "परिपत्र (Circular) — center heading 'परिपत्र', क्रमांक/दिनांक, विषय, सभी संबंधित अधिकारियों को संबोधन, numbered instructions, deadline, monitoring, signature, and प्रतिलिपि.",
  meeting_notice: "बैठक सूचना (Meeting Notice) — concise actionable notice with meeting subject, date, time, venue/VC link, participants, agenda, preparation, and attendance instructions.",
  application: "प्रार्थना पत्र (Application) — सेवा में, पदनाम एवं कार्यालय, विषय, महोदय, short request paragraphs, धन्यवाद/सादर, प्रार्थी (नाम, पदनाम, दिनांक). No departmental letterhead or Copy To unless requested.",
  reminder: "अनुस्मारक पत्र (Reminder Letter) — previous letter reference & date, pending action, reason for reminder, clear deadline, direction for immediate compliance, signature, and प्रतिलिपि.",
  inspection_report: "निरीक्षण रिपोर्ट (Inspection Report) — inspection date/location, kiosk/institution name, inspecting officer, purpose, numbered observations, statements, evidence, irregularities found, conclusion, recommended action (do not state unverified allegations as proven facts).",
  reply_reference: "Write a formal Hindi official reply/action letter based directly on the attached reference document or screenshot.",
  polish: "Improve grammar, clarity, and formal official Hindi tone of the provided text while preserving all facts, names, dates, numbers, and English technical terms.",
  translate_hi: "Translate the provided English text/document into formal official Hindi while keeping technical terms, IDs, codes, URLs, and numbers in English."
};

export const DEFAULT_AI_OFFICE_RULES = [
  "# GOVERNMENT & OFFICE DRAFTING PROCEDURE RULES",
  "1. LANGUAGE & TONE: Use formal, clear, grammatically accurate administrative Hindi (सरकारी भाषा) such as 'अवगत कराना है कि...', 'उपरोक्त विषयान्तर्गत...', 'संदर्भित पत्र के क्रम में...', 'अतः निर्देशित किया जाता है कि...', 'नियमानुसार आवश्यक कार्यवाही सुनिश्चित करें।'. Keep English technical terms, portal/software names, emails, reference numbers, IDs, and dates exact.",
  "2. AUTO-DETECT DOCUMENT TYPE: Match the exact structure for each type: विभागीय पत्र (Official Letter), कार्यालय आदेश (Office Order — center heading, unambiguous decision), कार्यालय ज्ञापन (Memo — specific issue & deadline), नोटशीट (File Noting — concise single-para note ending with अवलोकन/आदेश/अनुमोदनार्थ प्रस्तुत, no Copy To), परिपत्र (Circular), बैठक सूचना (Meeting Notice), प्रार्थना पत्र (Application — no Copy To/letterhead), अनुस्मारक पत्र (Reminder), निरीक्षण रिपोर्ट (Inspection Report — evidence-based).",
  "3. ACCURACY & LEGAL SAFETY: Preserve exact file numbers, reference IDs, dates, names, and codes from user inputs. Never invent circular numbers, clauses, dates, officer names, or findings. Use {{placeholders}} when details are missing.",
  "4. TABLES & DEADLINES: Use inline Markdown tables with serial numbers for prescribed formats. State deadlines clearly with 'अनिवार्य रूप से' and NIL report instructions where applicable.",
  "5. SIGNATURE & COPY TO: Right-align the signature block (leave 2-3 blank lines above for Digital Signature without writing placeholder text). Use 'प्रतिलिपि: सूचनार्थ एवं आवश्यक कार्यवाही हेतु—' with only relevant recipients and a Copy-To signature block where applicable."
].join("\n\n");

export function buildSystemPrompt(docType = "official_letter", usePlaceholders = false, opts = {}) {
  const cfg = opts || {};
  const customRules = cfg.customRules || (cfg.enabled !== false ? cfg.styleRules : "") || "";
  const sampleLetter = cfg.sampleLetter || "";
  const includeDigitalSigSpace = cfg.includeDigitalSigSpace !== false;
  const includeCopyToSeal = cfg.includeCopyToSeal !== false;
  const samples = cfg.enabled !== false && Array.isArray(cfg.samples) ? cfg.samples : [];
  const hint = DOC_TYPE_HINTS[docType] || DOC_TYPE_HINTS.official_letter;
  const placeholderRule = usePlaceholders
    ? "Where specific names, dates, or office details are missing, use clean {{placeholder_name}} tags (e.g., {{कार्यालय_नाम}}, {{दिनांक}}, {{विषय}})."
    : "Write complete, ready-to-use text without unnecessary placeholders unless the user asked for a template.";

  const lines = [
    "You are an expert Indian/Rajasthan government and office correspondence drafter.",
    `Task style: ${hint}`,
    "Output ONLY clean Unicode Hindi (Devanagari) mixed with English technical terms, numbers, codes, emails, and IDs where appropriate.",
    "Format the letter cleanly using simple Markdown: # or **bold** for headings/labels (like विषय:, संदर्भ:, प्रतिलिपि :), 1. 2. for numbered points, and Markdown tables if tabular data is needed.",
    placeholderRule
  ];

  const noCopyTypes = new Set(["application", "notesheet"]);
  if (includeDigitalSigSpace && !noCopyTypes.has(docType)) {
    lines.push("Leave 2-3 blank lines above the issuing officer's name/designation/office block so there is empty space for a Digital Signature / e-Sign. Do NOT write placeholder text like '(डिजिटल हस्ताक्षर)' or '[Digital Signature]'.");
  }
  if (includeCopyToSeal && !noCopyTypes.has(docType)) {
    lines.push("Include a **प्रतिलिपि :** (Copy To) numbered list at the end (where applicable), followed by a second Seal & Signature block (अधिकारी का नाम/पदनाम व कार्यालय) below the Copy To list.");
  }
  if (customRules && customRules.trim()) {
    lines.push(`Office Procedure & Training Rules:\n${customRules.trim().slice(0, 12000)}`);
  }
  if (sampleLetter && sampleLetter.trim()) {
    lines.push(`Follow the tone, structure, and formatting of this ideal reference letter:\n---\n${sampleLetter.trim().slice(0, 8000)}\n---`);
  }
  if (samples.length) {
    const sorted = [...samples].sort((a, b) => (b.docType === docType ? 1 : 0) - (a.docType === docType ? 1 : 0));
    lines.push("\nTrained Reference Examples from this office (match this tone, structure, and phrasing):");
    sorted.slice(0, 3).forEach((s, idx) => {
      lines.push(`--- Example ${idx + 1}: ${s.title || s.docType || "Sample"} ---\n${(s.text || "").trim().slice(0, 3500)}`);
    });
  }

  lines.push("Do NOT wrap your output in ```markdown code fences, and do NOT include conversational preamble or explanations—output only the letter content.");
  return lines.join("\n");
}

export function buildUserInstruction({ docType, prompt, currentText, referenceText, referenceDocs = [], referenceTexts = [] }) {
  const parts = [];
  if (prompt && prompt.trim()) {
    parts.push(`User instruction:\n${prompt.trim()}`);
  }
  const allRefs = [];
  if (referenceText && referenceText.trim()) {
    allRefs.push({ name: "Reference Document", text: referenceText.trim() });
  }
  const extraDocs = Array.isArray(referenceDocs) && referenceDocs.length ? referenceDocs : referenceTexts;
  if (Array.isArray(extraDocs)) {
    extraDocs.forEach((r, idx) => {
      if (r && r.text && r.text.trim()) {
        allRefs.push({ name: r.name || `Document ${idx + 1}`, text: r.text.trim() });
      }
    });
  }
  if (allRefs.length) {
    const budgetPerDoc = Math.max(4000, Math.floor(40000 / allRefs.length));
    allRefs.forEach((r, idx) => {
      parts.push(`Reference document ${idx + 1} (${r.name}):\n---\n${r.text.slice(0, budgetPerDoc)}\n---`);
    });
  }
  if ((docType === "polish" || docType === "translate_hi") && currentText && currentText.trim()) {
    parts.push(`Current editor text to process:\n---\n${currentText.trim().slice(0, 40000)}\n---`);
  } else if (!parts.length && currentText && currentText.trim()) {
    parts.push(`Draft based on this context:\n${currentText.trim().slice(0, 20000)}`);
  }
  if (!parts.length) {
    parts.push("Draft a standard formal Hindi official letter.");
  }
  return parts.join("\n\n");
}

export function buildAiRequest({
  provider = "gemini",
  apiKey = "",
  model = "",
  docType = "official_letter",
  prompt = "",
  currentText = "",
  referenceText = "",
  referenceDocs = [],
  referenceTexts = [],
  referenceImage = null,
  referenceImages = [],
  usePlaceholders = false,
  customRules = "",
  sampleLetter = "",
  includeDigitalSigSpace = true,
  includeCopyToSeal = true,
  training = null,
  customBaseUrl = ""
}) {
  const key = (apiKey || "").trim();
  if (!key) throw new Error("Please enter an API key first.");

  const allImages = [];
  if (referenceImage && (referenceImage.base64 || referenceImage.dataUrl)) {
    allImages.push(referenceImage);
  }
  if (Array.isArray(referenceImages)) {
    referenceImages.forEach(img => {
      if (img && (img.base64 || img.dataUrl)) allImages.push(img);
    });
  }

  const systemPrompt = buildSystemPrompt(docType, usePlaceholders, {
    ...(training || {}),
    customRules: customRules || (training && training.enabled !== false ? training.styleRules : ""),
    sampleLetter,
    includeDigitalSigSpace,
    includeCopyToSeal
  });
  const userText = buildUserInstruction({ docType, prompt, currentText, referenceText, referenceDocs, referenceTexts });

  if (provider === "gemini") {
    const chosenModel = model || AI_PROVIDERS.gemini.models[0].id;
    const parts = [{ text: userText }];
    allImages.forEach(img => {
      if (img.base64) {
        parts.push({
          inline_data: {
            mime_type: img.mimeType || "image/png",
            data: img.base64
          }
        });
      }
    });
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(key)}`,
      useProxy: false,
      headers: { "Content-Type": "application/json" },
      body: {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 8192 }
      }
    };
  }

  // OpenAI-compatible (NVIDIA NIM, Groq, OpenAI, Custom)
  const providerCfg = AI_PROVIDERS[provider] || AI_PROVIDERS.nvidia;
  let chosenModel = model || providerCfg.models[0].id;
  if (allImages.length && provider === "nvidia") {
    const modelMeta = providerCfg.models.find(m => m.id === chosenModel);
    const looksVision = /vl|vision|multimodal|e2b|e4b|gemma-3/i.test(chosenModel);
    if ((modelMeta && !modelMeta.vision) || (!modelMeta && !looksVision)) {
      chosenModel = AI_PROVIDERS.nvidia.visionFallback;
    }
  }

  const targetUrl = (provider === "openai_compat" && customBaseUrl && customBaseUrl.trim())
    ? customBaseUrl.trim()
    : providerCfg.endpoint;

  const userContent = allImages.length
    ? [
        { type: "text", text: userText },
        ...allImages.filter(img => img.dataUrl).map(img => ({
          type: "image_url",
          image_url: { url: img.dataUrl }
        }))
      ]
    : userText;

  return {
    url: targetUrl,
    useProxy: true,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`
    },
    body: {
      model: chosenModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent }
      ],
      temperature: 0.35,
      max_tokens: 8192
    }
  };
}

export function cleanAiOutput(text) {
  return (text || "")
    .replace(/^```(?:markdown|md|text)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .replace(/^\s*[\(\[;]*\s*(?:डिजिटल\s*हस्ताक्षर|fMftVy\s*gLrk\{kj|Digital\s*Signature(?:\s*Space)?|e-?Sign(?:\s*Space)?)\s*(?:द्ध|[)\]।;])*\s*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseAiResponse(provider, data) {
  if (!data) throw new Error("Empty response from AI provider.");
  if (data.error) {
    const msg = typeof data.error === "string" ? data.error : (data.error.message || JSON.stringify(data.error));
    throw new Error(msg);
  }
  if (provider === "gemini") {
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    if (!text.trim()) throw new Error("Gemini returned an empty response.");
    return cleanAiOutput(text);
  }
  const text = data.choices?.[0]?.message?.content || "";
  if (!text.trim()) throw new Error("AI model returned an empty response.");
  return cleanAiOutput(text);
}

export async function fetchAvailableModels(provider, apiKey = "", customBaseUrl = "") {
  if (provider === "gemini") {
    const key = (apiKey || "").trim();
    if (!key) return AI_PROVIDERS.gemini.models;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.models) throw new Error(data?.error?.message || `HTTP ${res.status}`);
    return data.models
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map(m => {
        const id = (m.name || "").replace(/^models\//, "");
        return { id, label: m.displayName ? `${m.displayName} (${id})` : id, vision: true };
      });
  }

  const providerCfg = AI_PROVIDERS[provider] || AI_PROVIDERS.nvidia;
  let modelsUrl = providerCfg.modelsEndpoint;
  if (provider === "openai_compat") {
    const base = (customBaseUrl || providerCfg.endpoint).trim().replace(/\/chat\/completions\/?$/, "");
    modelsUrl = `${base}/models`;
  }
  if (!modelsUrl) return providerCfg.models;

  const headers = { "Content-Type": "application/json" };
  if (apiKey && apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

  const res = await fetch("/api/ai-proxy", {
    method: "POST",
    headers,
    body: JSON.stringify({ targetUrl: modelsUrl, method: "GET" })
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.data)) {
    throw new Error(data?.error?.message || data?.error || `HTTP ${res.status}`);
  }
  return data.data
    .map(m => m.id)
    .filter(id => id && !/embed|rerank|guard|safety|retriever|detector|deplot|paligemma|kosmos/i.test(id))
    .sort((a, b) => a.localeCompare(b))
    .map(id => ({
      id,
      label: /vl|vision|multimodal|e2b|e4b|gemma-3/i.test(id) ? `${id} (Vision)` : id,
      vision: /vl|vision|multimodal|e2b|e4b|gemma-3/i.test(id)
    }));
}

async function sendAiRequest(opts) {
  const req = buildAiRequest(opts);
  const fetchUrl = req.useProxy ? "/api/ai-proxy" : req.url;
  const fetchBody = req.useProxy
    ? JSON.stringify({ targetUrl: req.url, payload: req.body })
    : JSON.stringify(req.body);

  const res = await fetch(fetchUrl, {
    method: "POST",
    headers: req.headers,
    body: fetchBody
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const errMsg = (data && (data.error?.message || data.error || data.detail)) || `HTTP ${res.status}`;
    throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
  }
  return parseAiResponse(opts.provider, data);
}

export async function generateLetterWithAI(opts) {
  try {
    return await sendAiRequest(opts);
  } catch (err) {
    const msg = String(err?.message || "");
    const isDegraded = /DEGRADED|cannot be invoked|Service Unavailable|503/i.test(msg);
    if (opts.provider === "nvidia" && isDegraded) {
      const hasImages = Boolean(
        (opts.referenceImage && (opts.referenceImage.base64 || opts.referenceImage.dataUrl)) ||
        (Array.isArray(opts.referenceImages) && opts.referenceImages.some(img => img && (img.base64 || img.dataUrl)))
      );
      const fallbacks = hasImages
        ? ["meta/llama-3.2-90b-vision-instruct", "nvidia/nemotron-3.5-super-vl-120b-a12b"]
        : ["meta/llama-3.3-70b-instruct", "qwen/qwen2.5-72b-instruct", "nvidia/nemotron-3-ultra-550b-a55b"];
      for (const fb of fallbacks) {
        if (fb === opts.model) continue;
        try {
          return await sendAiRequest({ ...opts, model: fb });
        } catch (_) {}
      }
      throw new Error(`NVIDIA model is temporarily degraded on NVIDIA servers (${msg}). Please select another Model or switch to Google Gemini.`);
    }
    throw err;
  }
}
