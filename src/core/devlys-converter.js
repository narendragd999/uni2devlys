const NUKTA_DECOMPOSE = {
  "\u0958": "\u0915\u093c", "\u0959": "\u0916\u093c", "\u095a": "\u0917\u093c",
  "\u095b": "\u091c\u093c", "\u095c": "\u0921\u093c", "\u095d": "\u0922\u093c",
  "\u095e": "\u092b\u093c", "\u095f": "\u092f\u093c"
};

const VOWELS_SIGNS = {
  "अ": "v", "आ": "vk", "इ": "b", "ई": "bZ", "उ": "m", "ऊ": "Å", "ऋ": "_",
  "ए": ",", "ऐ": ",s", "ऍ": ",W", "ॲ": "vW", "ऑ": "vkW", "ओ": "vks", "औ": "vkS",
  "ॐ": "¦", "।": "A", "॥": "AA", "ऽ": "·"
};

const MATRAS = {
  "\u093e": "k", "\u093f": "f", "\u0940": "h", "\u0941": "q", "\u0942": "w",
  "\u0943": "`", "\u0945": "W", "\u0947": "s", "\u0948": "S", "\u0949": "kW",
  "\u094b": "ks", "\u094c": "kS", "\u0902": "a", "\u0901": "¡", "\u0903": "%"
};

const CONSONANTS_FULL = {
  "क": "d", "ख": "[k", "ग": "x", "घ": "?k", "ङ": "³",
  "च": "p", "छ": "N", "ज": "t", "झ": ">", "ञ": "¥",
  "ट": "V", "ठ": "B", "ड": "M", "ढ": "<", "ण": ".k",
  "त": "r", "थ": "Fk", "द": "n", "ध": "/k", "न": "u",
  "प": "i", "फ": "Q", "ब": "c", "भ": "Hk", "म": "e",
  "य": ";", "र": "j", "ल": "y", "ळ": "G", "व": "o",
  "श": "'k", "ष": "\"k", "स": "l", "ह": "g"
};

const CONSONANTS_HALF = {
  "क": "D", "ख": "[", "ग": "X", "घ": "?", "ङ": "³~",
  "च": "P", "छ": "N~", "ज": "T", "झ": ">~", "ञ": "¥~",
  "ट": "V~", "ठ": "B~", "ड": "M~", "ढ": "<~", "ण": ".",
  "त": "R", "थ": "F", "द": "n~", "ध": "/", "न": "U",
  "प": "I", "फ": "¶", "ब": "C", "भ": "H", "म": "E",
  "य": "~;", "र": "Z", "ल": "Y", "ळ": "G~", "व": "O",
  "श": "'", "ष": "\"", "स": "L", "ह": "g~"
};

const CONJUNCTS_FULL = {
  "क्ष": "{k", "त्र": "=", "ज्ञ": "K", "श्र": "J", "क्त": "Dr", "क्र": "Ø",
  "प्र": "iz", "द्र": "nz", "द्य": "|", "द्व": "}", "द्ध": ")", "त्त": "Ùk",
  "हृ": "â", "ह्म": "ã", "ह्य": "á", "ट्ट": "ê", "ट्ठ": "ë", "ड्ड": "ì", "ड्ढ": "í",
  "ट्र": "Vª", "ठ्र": "Bª", "ड्र": "Mª", "ढ्र": "<ª", "छ्र": "Nª",
  "फ्र": "Qz", "ब्र": "cz", "ग्र": "xz", "घ्र": "?kz", "ख्र": "[kz",
  "भ्र": "Hkz", "ध्र": "/kz", "व्र": "oz", "स्र": "lz", "म्र": "ez",
  "न्र": "uz", "च्र": "pz", "ज्र": "tz", "य्र": ";z", "ह्र": "gz"
};

const CONJUNCTS_HALF = {
  "क्ष": "{", "त्र": "=k~", "ज्ञ": "K~", "श्र": "J~", "क्त": "Dr~",
  "क्र": "Ø~", "प्र": "iz~", "द्य": "|~", "द्व": "}~", "द्ध": ")~", "त्त": "Ù"
};

const NUKTA_FULL = { "क": "d+", "ख": "[k+", "ग": "x+", "ज": "t+", "ड": "M+", "ढ": "<+", "फ": "Q+", "य": ";+" };
const NUKTA_HALF = { "क": "D+", "ख": "[+", "ग": "X+", "ज": "T+", "ड": "M+~", "ढ": "<+~", "फ": "¶+", "य": ";+~" };
const DEV_DIGITS = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9" };
const CONJUNCT_KEYS = Object.keys(CONJUNCTS_FULL).sort((a, b) => b.length - a.length);
const HALANT = "\u094d";
const NUKTA = "\u093c";
const CHHOTI_EE = "\u093f";

let customWordOverrides = {};

export function setCustomWordOverrides(map) {
  customWordOverrides = map || {};
}

export function cleanUnicodeText(raw) {
  if (!raw) return "";
  let text = raw.replace(/\u200B/g, "");
  for (const [k, v] of Object.entries(NUKTA_DECOMPOSE)) text = text.split(k).join(v);
  if (/[\u0900-\u097F]/.test(text)) {
    text = text
      // Fix common broken RajKaj / Kruti Dev / Chanakya artifacts inside Unicode Hindi
      .replace(/निèाार्रित/g, "निर्धारित")
      .replace(/\u093fèा/g, "धि")
      .replace(/èा/g, "ध")
      .replace(/è/g, "ध्")
      .replace(/ç(?=[\u0900-\u097F])/g, "प्र")
      .replace(/–(?=[\u0900-\u097F])/g, "दृ")
      .replace(/¼/g, "(")
      .replace(/½/g, ")")
      .replace(/([\u0900-\u097F])\]/g, "$1,")
      .replace(/([\u0900-\u097F])@([\u0900-\u097F])/g, "$1/$2")
      .replace(/([\u0900-\u097F])&([\u0900-\u097F])/g, "$1-$2")
      .replace(/अ\u093e\u0949/g, "ऑ")
      .replace(/अ\u093e\u094b/g, "ओ")
      .replace(/अ\u093e\u094c/g, "औ")
      .replace(/अ\u093e/g, "आ")
      .replace(/ए\u0947/g, "ऐ")
      .replace(/[ \t]+([\u093e-\u094d\u0901-\u0903।॥])/g, "$1");
  }
  return text;
}

export function convertDevanagariRun(raw) {
  let text = raw;
  for (const [hw, dw] of Object.entries(customWordOverrides)) {
    if (hw && text.includes(hw)) text = text.split(hw).join(dw);
  }
  text = cleanUnicodeText(text);

  let i = 0;
  const n = text.length;
  const out = [];
  while (i < n) {
    const ch = text[i];
    if (DEV_DIGITS[ch]) { out.push(DEV_DIGITS[ch]); i++; continue; }
    if (VOWELS_SIGNS[ch]) {
      let val = VOWELS_SIGNS[ch];
      i++;
      while (i < n && ["\u0902", "\u0901", "\u0903", "\u0945"].includes(text[i])) {
        val += MATRAS[text[i]]; i++;
      }
      out.push(val); continue;
    }
    if (CONSONANTS_FULL[ch]) {
      let hasReph = false;
      if (ch === "र" && i + 2 < n && text[i + 1] === HALANT && CONSONANTS_FULL[text[i + 2]]) {
        hasReph = true;
        i += 2;
      }
      const cluster = [];
      let hasChhotiEe = false;
      let trailingHalant = false;
      while (i < n && CONSONANTS_FULL[text[i]]) {
        if (text[i] === "र" && i + 1 < n && (text[i + 1] === "\u0941" || text[i + 1] === "\u0942") && !cluster.length) {
          cluster.push(text[i + 1] === "\u0941" ? "#" : ":");
          i += 2;
          break;
        }
        const matched = CONJUNCT_KEYS.find(k => text.startsWith(k, i));
        if (matched) {
          const endIdx = i + matched.length;
          if (endIdx < n && text[endIdx] === HALANT) {
            if (CONJUNCTS_HALF[matched]) {
              i = endIdx + 1;
              const isTrailing = i >= n || !CONSONANTS_FULL[text[i]];
              if (isTrailing) {
                const halfVal = CONJUNCTS_HALF[matched];
                cluster.push(halfVal.endsWith("~") ? halfVal : (CONJUNCTS_FULL[matched] + "~"));
                trailingHalant = true;
                break;
              }
              cluster.push(CONJUNCTS_HALF[matched]);
              continue;
            }
          } else {
            cluster.push(CONJUNCTS_FULL[matched]);
            i = endIdx;
            break;
          }
        }
        const c = text[i++];
        let hasNukta = false;
        if (i < n && text[i] === NUKTA) { hasNukta = true; i++; }
        if (i < n && text[i] === HALANT) {
          i++;
          const isTrailing = i >= n || !CONSONANTS_FULL[text[i]];
          const halfGlyph = hasNukta ? (NUKTA_HALF[c] || CONSONANTS_HALF[c] + "+") : CONSONANTS_HALF[c];
          if (isTrailing && !halfGlyph.endsWith("~")) {
            const fullGlyph = hasNukta ? (NUKTA_FULL[c] || CONSONANTS_FULL[c] + "+") : CONSONANTS_FULL[c];
            cluster.push(fullGlyph + "~");
            trailingHalant = true;
            break;
          }
          cluster.push(halfGlyph);
          if (isTrailing) { trailingHalant = true; break; }
        } else {
          cluster.push(hasNukta ? (NUKTA_FULL[c] || CONSONANTS_FULL[c] + "+") : CONSONANTS_FULL[c]);
          break;
        }
      }
      const post = [];
      const nasal = [];
      if (!trailingHalant) {
        while (i < n && MATRAS[text[i]]) {
          const m = text[i++];
          if (m === CHHOTI_EE) hasChhotiEe = true;
          else if (m === "\u0902" || m === "\u0901" || m === "\u0903") nasal.push(MATRAS[m]);
          else post.push(MATRAS[m]);
        }
      }
      out.push((hasChhotiEe ? "f" : "") + cluster.join("") + post.join("") + (hasReph ? "Z" : "") + nasal.join(""));
      continue;
    }
    if (MATRAS[ch]) { out.push(MATRAS[ch]); i++; continue; }
    if (ch === HALANT) { out.push("~"); i++; continue; }
    out.push(ch); i++;
  }
  return out.join("");
}

// ---- Reverse Converter: DevLys 010 / Kruti Dev 010 -> Unicode Devanagari ----
const REV_TABLE = [
  // Multi-char vowels & matras
  ["vkS", "औ"], ["vks", "ओ"], ["vkW", "ऑ"], ["vk", "आ"], ["vW", "ॲ"],
  ["bZ", "ई"], [",s", "ऐ"], [",W", "ऍ"], ["AA", "॥"],
  ["kS", "\u094c"], ["ks", "\u094b"], ["kW", "\u0949"],
  // Half conjuncts
  ["Dr~", "क्त्"], ["Ø~", "क्र्"], ["iz~", "प्र्"], ["|~", "द्य्"], ["}~", "द्व्"],
  [")~", "द्ध्"], ["=k~", "त्र्"], ["=~", "त्र्"], ["K~", "ज्ञ्"], ["J~", "श्र्"], ["Ù", "त्त्"],
  // Full conjuncts & special glyphs
  ["{k", "क्ष"], ["Dr", "क्त"], ["iz", "प्र"], ["nz", "द्र"], ["Ùk", "त्त"],
  ["Vª", "ट्र"], ["Bª", "ठ्र"], ["Mª", "ड्र"], ["<ª", "ढ्र"], ["Nª", "छ्र"],
  ["Qz", "फ्र"], ["cz", "ब्र"], ["xz", "ग्र"], ["?kz", "घ्र"], ["[kz", "ख्र"],
  ["Hkz", "भ्र"], ["/kz", "ध्र"], ["oz", "व्र"], ["lz", "स्र"], ["ez", "म्र"],
  ["uz", "न्र"], ["pz", "च्र"], ["tz", "ज्र"], [";z", "य्र"], ["gz", "ह्र"],
  ["=", "त्र"], ["K", "ज्ञ"], ["J", "श्र"], ["Ø", "क्र"], ["|", "द्य"],
  ["}", "द्व"], [")", "द्ध"], ["â", "हृ"], ["ã", "ह्म"], ["á", "ह्य"],
  ["ê", "ट्ट"], ["ë", "ट्ठ"], ["ì", "ड्ड"], ["í", "ड्ढ"],
  // Nukta half & full
  ["M+~", "ड़्"], ["<+~", "ढ़्"], [";+~", "य़्"],
  ["[k+", "ख़"], ["d+", "क़"], ["x+", "ग़"], ["t+", "ज़"], ["M+", "ड़"], ["<+", "ढ़"], ["Q+", "फ़"], [";+", "य़"],
  ["D+", "क़्"], ["[+", "ख़्"], ["X+", "ग़्"], ["T+", "ज़्"], ["¶+", "फ़्"],
  // Full consonants (2-char before 1-char)
  ["[k", "ख"], ["?k", "घ"], [".k", "ण"], ["Fk", "थ"], ["/k", "ध"], ["èk", "ध"], ["Hk", "भ"], ["'k", "श"], ["\"k", "ष"],
  ["ç", "प्र"], ["ä", "क्त"], ["—", "कृ"], ["–", "दृ"], ["¼", "("], ["½", ")"], ["]", ","], ["è", "ध्"],
  ["d", "क"], ["x", "ग"], ["³", "ङ"], ["p", "च"], ["N", "छ"], ["t", "ज"], [">", "झ"], ["¥", "ञ"],
  ["V", "ट"], ["B", "ठ"], ["M", "ड"], ["<", "ढ"], ["r", "त"], ["n", "द"], ["u", "न"],
  ["i", "प"], ["Q", "फ"], ["c", "ब"], ["e", "म"], [";", "य"], ["j", "र"], ["y", "ल"], ["G", "ळ"],
  ["o", "व"], ["l", "स"], ["g", "ह"],
  // Half consonants
  ["³~", "ङ्"], ["N~", "छ्"], [">~", "झ्"], ["¥~", "ञ्"], ["V~", "ट्"], ["B~", "ठ्"],
  ["M~", "ड्"], ["<~", "ढ्"], ["n~", "द्"], ["~;", "य्"], ["G~", "ळ्"], ["g~", "ह्"],
  ["D", "क्"], ["[", "ख्"], ["X", "ग्"], ["?", "घ्"], ["P", "च्"], ["T", "ज्"],
  [".", "ण्"], ["R", "त्"], ["F", "थ्"], ["/", "ध्"], ["U", "न्"], ["I", "प्"],
  ["¶", "फ्"], ["C", "ब्"], ["H", "भ्"], ["E", "म्"], ["Y", "ल्"], ["O", "व्"],
  ["'", "श्"], ["\"", "ष्"], ["L", "स्"], ["{", "क्ष्"],
  // Special r-u / r-oo
  ["#", "रु"], [":", "रू"],
  // Single vowels & punctuation
  ["v", "अ"], ["b", "इ"], ["m", "उ"], ["Å", "ऊ"], ["_", "ऋ"], [",", "ए"],
  ["¦", "ॐ"], ["A", "।"], ["·", "ऽ"], ["\\", "?"],
  // Matras & signs
  ["k", "\u093e"], ["h", "\u0940"], ["q", "\u0941"], ["w", "\u0942"],
  ["`", "\u0943"], ["W", "\u0945"], ["s", "\u0947"], ["S", "\u0948"],
  ["a", "\u0902"], ["¡", "\u0901"], ["%", "\u0903"], ["~", "\u094d"]
];

const REV_SORTED = [...REV_TABLE].sort((a, b) => b[0].length - a[0].length);

export function convertDevlysToUnicode(raw) {
  if (!raw) return "";
  // Normalize smart single & double quotes to ASCII quotes used in DevLys
  const text = raw.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  let out = "";
  let i = 0;
  const n = text.length;

  while (i < n) {
    // Handle 'f' (chhoti ee \u093f) which precedes the consonant cluster in DevLys
    if (text[i] === "f") {
      i++;
      // Read full consonant cluster (half consonants + one full consonant)
      let cluster = "";
      let foundConsonant = false;
      while (i < n) {
        const match = REV_SORTED.find(([k]) => text.startsWith(k, i));
        if (!match) break;
        const [k, v] = match;
        // Stop if it's a matra/punctuation rather than consonant
        if (/^[\u093e-\u094c\u0901-\u0903।॥]$/.test(v)) break;
        cluster += v;
        i += k.length;
        foundConsonant = true;
        if (!v.endsWith(HALANT)) break;
      }
      if (foundConsonant) {
        out += cluster + CHHOTI_EE;
      } else {
        out += CHHOTI_EE;
      }
      continue;
    }

    // Handle 'Z' (reph र्) which appears after the consonant+matra in DevLys
    if (text[i] === "Z") {
      i++;
      // Walk backwards in `out` past any trailing matras/signs and the preceding consonant cluster
      let idx = out.length;
      while (idx > 0 && /[\u0901-\u0903\u093a-\u094f]/.test(out[idx - 1])) idx--;
      if (idx > 0 && /[\u0915-\u0939]/.test(out[idx - 1])) {
        idx--;
        while (idx >= 2 && out[idx - 1] === HALANT && /[\u0915-\u0939]/.test(out[idx - 2])) {
          idx -= 2;
        }
        out = out.slice(0, idx) + "र्" + out.slice(idx);
      } else {
        out += "र्";
      }
      continue;
    }

    const match = REV_SORTED.find(([k]) => text.startsWith(k, i));
    if (match) {
      out += match[1];
      i += match[0].length;
    } else {
      out += text[i++];
    }
  }

  return cleanUnicodeText(out);
}

const HINDI_SPAN_RE = /([\u0900-\u097F\u200c\u200d]+(?:[ \t]+[\u0900-\u097F\u200c\u200d]+)*)/g;
const DEVLYS_SIG_RE = /[;~{}\\|ØÙª½¼¦çèä—–]|[A-Za-z][,’'‘"][A-Za-z]|[’'‘"][A-Za-z]|[A-Za-z][’'‘"=]|[A-Za-z]\][A-Za-z]|[A-Za-z]{2,}\]|[a-z]{2,}\/[a-z,]{1,}|[A-Za-z]\[[A-Za-z]|\.k|\[k|f\/k|[A-Za-z]+%$|[A-Za-z]#\)/;
const DEVLYS_MIXED_RE = /[a-z][A-Z]|[A-Z]{2,}[a-z]|[a-z]+A$/;

const COMMON_DEVLYS = new Set([
  "dk", "ds", "dh", "es", "esa", "ls", "dks", "gS", "gSa", "ij", "rFkk",
  "fnukad", "fnuakd", "lwpuk", "foHkkx", "ftyk", "lfpo", "eq[;", "egksn;", "izfr",
  "vkns'k", "dk;kZy;", "funsZ'k", "ek/;e", "rgr", "vuqlkj", "vkt", "rd",
  "fd", "vkfn", "ckn", "iwoZ", "leLr", "lHkh", "djsa", "gks", "tk", "jgk",
  "jgh", "jgs", "Fkk", "Fkh", "Fks", "t;iqj", "lywEcj", "vuqikyuk", "jsQ",
  "uEcj", "lgk;d", "CykWd", "lsUVj", "Qkj", "f}rh;", "fnolh;", "e/;kgu",
  "i'pkr", "fu;r", "le;", "mifLFkr", "gksos", "gksosA", "tkrk", "fd;k",
  "okyh", "oa", "ikB", "ukxfjdksa", "losZ", "funsZf'kr", "dk;Zokgh", "lqfuf'pr",
  "Hkonh;", "izk:i", "fo\"k;", "lanHkZ", "Øekad", "jktLFkku", "Hkkjr", "ljdkj",
  "Jh", "Jheku", "Jheku~", "dqekj", "lsu", "nhid", "/kkdM", "izksxzkej",
  "izfrfyfi", "layXu", "uksV", "ekg", "dkfeZd", "vf/kdkjh", "izHkkjh", "leUo;d"
]);

const COMMON_ENGLISH = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "date", "do", "e",
  "for", "from", "governance", "he", "in", "induction", "is", "it", "me",
  "my", "no", "of", "office", "on", "or", "procedure", "programme", "salumbar",
  "signed", "so", "the", "to", "training", "up", "we", "with", "order",
  "number", "uuid", "bios", "serial", "machine", "survey", "citizen",
  "application", "mobile", "inspection", "geo", "district", "block",
  "rajkaj", "rajdharaa", "whatsapp", "youtube", "ref", "sign", "e-sign",
  "egov", "protean", "technologies", "limited", "private", "india", "computers",
  "services", "village", "panchayat", "samiti", "tehsil", "dist", "pin",
  "kiosk", "address", "name", "code", "sla", "action", "fraud", "priority",
  "house", "hold", "yojana", "antyodaya", "anna", "udaipur", "rajasthan",
  "nesda", "doit", "doit&c", "risl", "uidai", "nic", "csc", "otp", "gps", "vc"
]);

export function isLikelyDevlysText(text) {
  if (!text || /[\u0900-\u097F]/.test(text)) return false;
  const tokens = text.match(/\S+/g) || [];
  let score = 0;
  for (const tok of tokens) {
    if (isDevlysToken(tok) === true) score += 2;
  }
  return score >= 3;
}

export function isDevlysToken(tok) {
  if (!tok) return false;
  const stripped = tok.replace(/^[.,:;()[\]{}"']+|[.,:;()[\]{}"']+$/g, "");
  if (stripped && COMMON_ENGLISH.has(stripped.toLowerCase())) return false;
  if (/^[A-Z]{3,}$/.test(stripped)) return false;
  if (/^[A-Za-z]+&[A-Za-z]+$/.test(stripped)) return false;
  if (/^[A-Za-z]{1,2}[A-Z]{2,}$/.test(stripped) || /^[A-Z][a-z][A-Z]{2,}[a-z]*$/.test(stripped)) return false;
  if (/^[A-Z0-9]{1,3}\/[A-Z0-9]{1,3}$/.test(stripped)) return false;
  if (tok.includes("/") && (/\d/.test(tok) || /\/[A-Z]{2,}/.test(tok) || /^[A-Z0-9.()\-]+\//.test(tok) || /(?:^|\/)(?:Tech|Vol|DoIT|RISL|SPL|IT|NIC|E-?Mitra)\b/i.test(tok))) return false;
  if (stripped.includes("-") && /^[A-Za-z0-9-]+$/.test(stripped)) return false;
  if (DEVLYS_SIG_RE.test(tok) || DEVLYS_MIXED_RE.test(tok)) return true;
  if (!stripped) return false;
  if (COMMON_DEVLYS.has(stripped)) return true;
  if (/^[0-9.,:/\-_]+$/.test(stripped)) return false;
  if (/^[A-Z][a-z]{2,}$/.test(stripped)) {
    // TitleCase words without standard English vowels (e.g., Hkh, Lrj, Vsyfll, CykWd) are often DevLys
    if (!/[aeiou]/i.test(stripped)) return null;
    return false;
  }
  if (/^[A-Za-z]+$/.test(stripped)) return null;
  return false;
}

export function splitDevlysPdfRuns(text, bold = false, italic = false, underline = false, forceAllDevlys = false) {
  if (!text) return [];
  if (forceAllDevlys) {
    return [{ text: text.replace(/[\u2018\u2019]/g, "'"), isHindi: true, bold, italic, underline }];
  }
  const parts = text.split(/(\s+)/);
  const labels = parts.map(p => (!p || /^\s+$/.test(p)) ? null : isDevlysToken(p));
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === "A" || parts[i] === "%") {
      let left = null;
      for (let j = i - 1; j >= 0; j--) { if (labels[j] !== null) { left = labels[j]; break; } }
      if (left === true) labels[i] = true;
    } else if (parts[i] && !/^\s+$/.test(parts[i]) && labels[i] === null) {
      let left = null, right = null;
      for (let j = i - 1; j >= 0; j--) { if (labels[j] !== null) { left = labels[j]; break; } }
      for (let j = i + 1; j < parts.length; j++) { if (labels[j] !== null) { right = labels[j]; break; } }
      labels[i] = (left === true || right === true);
    }
  }
  const runs = [];
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i];
    if (!p) continue;
    let isH;
    if (/^\s+$/.test(p)) {
      const prevH = runs.length ? runs[runs.length - 1].isHindi : false;
      let nextH = false;
      for (let j = i + 1; j < parts.length; j++) { if (labels[j] !== null) { nextH = Boolean(labels[j]); break; } }
      isH = prevH && nextH;
    } else {
      isH = Boolean(labels[i]);
      if (isH) p = p.replace(/[\u2018\u2019]/g, "'");
    }
    if (runs.length && runs[runs.length - 1].isHindi === isH) runs[runs.length - 1].text += p;
    else runs.push({ text: p, isHindi: isH, bold, italic, underline });
  }

  // Split ASCII punctuation (leading '(' or trailing '):,') and slash-joined DevLys words
  // so imported DevLys DOCX text doesn't render ':' as 'रू', ',' as 'ए', or '(' ')' as '; ... द्ध'.
  const finalRuns = [];
  const pushRun = (t, isH) => {
    if (!t) return;
    if (finalRuns.length && finalRuns[finalRuns.length - 1].isHindi === isH) {
      finalRuns[finalRuns.length - 1].text += t;
    } else {
      finalRuns.push({ text: t, isHindi: isH, bold, italic, underline });
    }
  };
  for (const r of runs) {
    if (!r.isHindi) { pushRun(r.text, false); continue; }
    const subTokens = r.text.split(/(\s+)/);
    for (const tok of subTokens) {
      if (!tok || /^\s+$/.test(tok)) { pushRun(tok, true); continue; }
      let core = tok;
      let lead = "";
      let trail = "";
      const lm = /^(\(+)(.+)$/.exec(core);
      if (lm) { lead = lm[1]; core = lm[2]; }
      const tm = /^(.+?)([):,]+)$/.exec(core);
      if (tm) { core = tm[1]; trail = tm[2]; }
      if (lead) pushRun(lead, false);
      // Split slash-separated Hindi words like vizpfyr/vdk;kZRed or dk;kZy;/,tsalh
      // while preserving DevLys 'ध्' ('/') in la/kkfjr, izfrfuf/k, vf/kdkjh, v/kksgLrk{kjdrkZ
      const slashIdx = core.indexOf("/");
      if (slashIdx >= 3 && core.length - slashIdx - 1 >= 3 && !/^k/i.test(core.slice(slashIdx + 1))) {
        pushRun(core.slice(0, slashIdx), true);
        pushRun("/", false);
        pushRun(core.slice(slashIdx + 1), true);
      } else {
        pushRun(core, true);
      }
      if (trail) pushRun(trail, false);
    }
  }
  return finalRuns;
}

export function splitHindiEnglishRuns(text, bold = false, italic = false, underline = false, devlysMode = false, forceAllDevlys = false) {
  if (!text) return [];
  if (devlysMode) return splitDevlysPdfRuns(text, bold, italic, underline, forceAllDevlys);
  const cleaned = cleanUnicodeText(text);
  const runs = [];
  let pos = 0;
  HINDI_SPAN_RE.lastIndex = 0;
  let m;
  while ((m = HINDI_SPAN_RE.exec(cleaned)) !== null) {
    if (m.index > pos) runs.push({ text: cleaned.slice(pos, m.index), isHindi: false, bold, italic, underline });
    runs.push({ text: convertDevanagariRun(m[1]), isHindi: true, bold, italic, underline });
    pos = m.index + m[0].length;
  }
  if (pos < cleaned.length) runs.push({ text: cleaned.slice(pos), isHindi: false, bold, italic, underline });
  return runs;
}
