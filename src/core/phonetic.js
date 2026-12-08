const PHONETIC_DICT = {
  karyalay: "कार्यालय", vibhag: "विभाग", salumbar: "सलूम्बर", rajasthan: "राजस्थान",
  jaipur: "जयपुर", adhikari: "अधिकारी", dinank: "दिनांक", kramank: "क्रमांक",
  vishay: "विषय", sandarbh: "संदर्भ", mahoday: "महोदय", bhavdiya: "भवदीय",
  pratilipi: "प्रतिलिपि", suchna: "सूचना", praudyogiki: "प्रौद्योगिकी", sanchar: "संचार",
  adesh: "आदेश", prabhari: "प्रभारी", samast: "समस्त", sunishchit: "सुनिश्चित",
  karyavahi: "कार्यवाही", nirdesh: "निर्देश", nirdeshit: "निर्देशित", sarkar: "सरकार",
  jila: "जिला", block: "ब्लॉक", karmik: "कार्मिक", praman: "प्रमाण", patra: "पत्र",
  paripatra: "परिपत्र", gyapan: "ज्ञापन", baithak: "बैठक", samiksha: "समीक्षा",
  avashyak: "आवश्यक", prathamikta: "प्राथमिकता", tatkal: "तत्काल", prabhav: "प्रभाव",
  lagu: "लागू", honge: "होंगे", dwara: "द्वारा", antargat: "अंतर्गत", upasthit: "उपस्थित",
  shasan: "शासन", mantralaya: "मंत्रालय", sachivalaya: "सचिवालय", ayukt: "आयुक्त",
  collector: "कलेक्टर", tehseel: "तहसील", panchayat: "पंचायत", gram: "ग्राम",
  sevak: "सेवक", yojana: "योजना", pragati: "प्रगति", vivaran: "विवरण",
  tippani: "टिप्पणी", anurodh: "अनुरोध", anumodan: "अनुमोदन", sweekriti: "स्वीकृति",
  nirast: "निरस्त", sanshodhan: "संशोधन", prastav: "प्रस्ताव", sangh: "संघ"
};

const PH_CONS = [
  ["ksh", "क्ष"], ["gy", "ज्ञ"], ["tr", "त्र"], ["shr", "श्र"],
  ["kh", "ख"], ["gh", "घ"], ["chh", "छ"], ["ch", "च"], ["jh", "झ"],
  ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"], ["sh", "श"],
  ["k", "क"], ["g", "ग"], ["j", "ज"], ["t", "त"], ["d", "द"], ["n", "न"],
  ["p", "प"], ["f", "फ"], ["b", "ब"], ["m", "म"], ["y", "य"], ["r", "र"],
  ["l", "ल"], ["v", "व"], ["w", "व"], ["s", "स"], ["h", "ह"]
];

const PH_VOWELS_INIT = [
  ["aa", "आ"], ["ee", "ई"], ["oo", "ऊ"], ["ai", "ऐ"], ["au", "औ"], ["ri", "ऋ"],
  ["a", "अ"], ["i", "इ"], ["u", "उ"], ["e", "ए"], ["o", "ओ"]
];

const PH_MATRAS = [
  ["aa", "ा"], ["ee", "ी"], ["oo", "ू"], ["ai", "ै"], ["au", "ौ"], ["ri", "ृ"],
  ["a", ""], ["i", "ि"], ["u", "ु"], ["e", "े"], ["o", "ो"]
];

export function romanToDevanagariWord(word) {
  const lower = word.toLowerCase();
  if (PHONETIC_DICT[lower]) return PHONETIC_DICT[lower];
  let i = 0;
  let out = "";
  while (i < lower.length) {
    if (i === 0) {
      const v = PH_VOWELS_INIT.find(([r]) => lower.startsWith(r, i));
      if (v) { out += v[1]; i += v[0].length; continue; }
    }
    const c = PH_CONS.find(([r]) => lower.startsWith(r, i));
    if (c) {
      out += c[1];
      i += c[0].length;
      if (i < lower.length) {
        const m = PH_MATRAS.find(([r]) => lower.startsWith(r, i));
        if (m) {
          out += m[1];
          i += m[0].length;
        } else if (PH_CONS.some(([r]) => lower.startsWith(r, i))) {
          if ((c[0] === "n" || c[0] === "m") && !PH_MATRAS.some(([r]) => lower.startsWith(r, i))) {
            out = out.slice(0, -1) + "ं";
          } else {
            out += "्";
          }
        }
      }
      continue;
    }
    const m = PH_MATRAS.find(([r]) => lower.startsWith(r, i));
    if (m) { out += m[1]; i += m[0].length; continue; }
    out += word[i++];
  }
  return out;
}

export function getPhoneticCandidates(word, limit = 5) {
  if (!word || !/^[A-Za-z]+$/.test(word)) return [];
  const lower = word.toLowerCase();
  const seen = new Set();
  const list = [];

  const primary = romanToDevanagariWord(word);
  if (primary) {
    seen.add(primary);
    list.push(primary);
  }

  for (const [k, v] of Object.entries(PHONETIC_DICT)) {
    if (k.startsWith(lower) && !seen.has(v)) {
      seen.add(v);
      list.push(v);
      if (list.length >= limit) break;
    }
  }
  return list;
}
