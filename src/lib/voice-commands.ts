import { normalizeVoiceText, voiceSimilarity } from "@/lib/voice-match";

export type VoiceLineItem = {
  name: string;
  qty?: number;
  rate?: number;
  discount?: number;
  batch?: string;
  expiry?: string;
  mrp?: number;
  gst?: number;
  free?: number;
};

export type VoiceFormData = {
  account?: string;
  client?: string;
  items: VoiceLineItem[];
};

/** Parsed header + line fields for dictating directly into an open invoice/bill form. */
export type VoiceFormFill = VoiceFormData & {
  invoiceNumber?: string;
  date?: string;
  invoiceType?: "1" | "2" | "3" | "4";
  memo?: string;
};

export type VoiceIntent =
  | { action: "search_stock"; query: string }
  | { action: "create_invoice"; account?: string; detail?: VoiceFormData }
  | { action: "create_bill"; account?: string; detail?: VoiceFormData }
  | { action: "create_credit_note"; account?: string }
  | { action: "create_distributor_credit_note"; account?: string }
  | { action: "create_payment"; account?: string }
  | { action: "navigate"; path: string }
  | { action: "unknown"; text: string };

type PatternEntry = { re: RegExp; build: (m: RegExpMatchArray) => VoiceIntent };

// ---- English patterns ----
const enPatterns: PatternEntry[] = [
  { re: /(?:search|find|check|show)\s+(?:stock|item|medicine|inventory)\s+(?:for\s+|of\s+)?(.+)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  { re: /(?:stock|item|medicine)\s+(?:search|find|check)\s+(.+)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  { re: /(?:search|find)\s+(.+)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },

  { re: /(?:create|new|make|add|start)\s+(?:an?\s+)?invoice\s+(?:for\s+)?(.+)/i, build: (m) => ({ action: "create_invoice", account: m[1].trim() }) },
  { re: /(?:create|new|make|add|start)\s+(?:an?\s+)?invoice/i, build: () => ({ action: "create_invoice" }) },

  { re: /(?:create|new|make|add|start)\s+(?:an?\s+)?bill\s+(?:for\s+)?(.+)/i, build: (m) => ({ action: "create_bill", account: m[1].trim() }) },
  { re: /(?:create|new|make|add|start)\s+(?:an?\s+)?bill/i, build: () => ({ action: "create_bill" }) },

  { re: /(?:create|new|make|add)\s+(?:a\s+)?(?:customer\s+)?credit\s*note\s+(?:for\s+)?(.+)/i, build: (m) => ({ action: "create_credit_note", account: m[1].trim() }) },
  { re: /(?:create|new|make|add)\s+(?:a\s+)?(?:customer\s+)?credit\s*note/i, build: () => ({ action: "create_credit_note" }) },

  { re: /(?:create|new|make|add)\s+(?:a\s+)?(?:distributor|supplier|vendor)\s+credit\s*note\s+(?:for\s+)?(.+)/i, build: (m) => ({ action: "create_distributor_credit_note", account: m[1].trim() }) },
  { re: /(?:create|new|make|add)\s+(?:a\s+)?(?:distributor|supplier|vendor)\s+credit\s*note/i, build: () => ({ action: "create_distributor_credit_note" }) },

  { re: /(?:create|new|make|add|record)\s+(?:a\s+)?(?:payment|receipt)\s+(?:for\s+|from\s+)?(.+)/i, build: (m) => ({ action: "create_payment", account: m[1].trim() }) },
  { re: /(?:create|new|make|add|record)\s+(?:a\s+)?(?:payment|receipt)/i, build: () => ({ action: "create_payment" }) },

  { re: /(?:go\s+to|open|show)\s+dashboard/i, build: () => ({ action: "navigate", path: "/dashboard" }) },
  { re: /(?:go\s+to|open|show)\s+(?:stock|inventory)/i, build: () => ({ action: "navigate", path: "/stock" }) },
  { re: /(?:go\s+to|open|show)\s+reports?/i, build: () => ({ action: "navigate", path: "/reports" }) },
  { re: /(?:go\s+to|open|show)\s+(?:accounts?|customers?|distributors?)/i, build: () => ({ action: "navigate", path: "/accounts" }) },
  { re: /(?:go\s+to|open|show)\s+(?:items?|medicines?)/i, build: () => ({ action: "navigate", path: "/items" }) },
  { re: /(?:go\s+to|open|show)\s+invoices?/i, build: () => ({ action: "navigate", path: "/invoices" }) },
  { re: /(?:go\s+to|open|show)\s+bills?/i, build: () => ({ action: "navigate", path: "/bills" }) },
  { re: /(?:go\s+to|open|show)\s+settings?/i, build: () => ({ action: "navigate", path: "/settings" }) },
];

// ---- Hindi / Hinglish patterns ----
// Devanagari: खोजो/खोजें/ढूंढो = search, दिखाओ = show, बनाओ/बनाएं = create, नया/नई = new, खोलो = open
const hiPatterns: PatternEntry[] = [
  // Stock search: "stock में paracetamol खोजो", "paracetamol खोजो", "दवाई खोजो paracetamol"
  { re: /(?:stock|स्टॉक|दवाई|दवा|आइटम|medicine)\s+(?:में\s+)?(.+?)\s+(?:खोजो|खोजें|ढूंढो|ढूंढें|दिखाओ|दिखाएं|बताओ)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  { re: /(.+?)\s+(?:का\s+)?(?:stock|स्टॉक)\s+(?:खोजो|खोजें|ढूंढो|ढूंढें|दिखाओ|दिखाएं|बताओ|देखो|चेक\s+करो)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  { re: /(.+?)\s+(?:खोजो|खोजें|ढूंढो|ढूंढें)\s*$/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  // "search करो paracetamol" (Hinglish)
  { re: /(?:search|सर्च)\s+(?:करो|करें|कर)\s+(.+)/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },
  { re: /(.+?)\s+(?:search|सर्च)\s+(?:करो|करें|कर)\s*$/i, build: (m) => ({ action: "search_stock", query: m[1].trim() }) },

  // Invoice: "नया invoice बनाओ", "invoice बनाओ", "बिल बनाओ [name] के लिए"
  { re: /(?:नया|नई|new)?\s*(?:invoice|इनवॉइस|इन्वॉइस)\s+(?:बनाओ|बनाएं|बना|खोलो)\s+(.+?)(?:\s+(?:के\s+लिए|का|की))?\s*$/i, build: (m) => ({ action: "create_invoice", account: m[1].trim() }) },
  { re: /(?:नया|नई|new)?\s*(?:invoice|इनवॉइस|इन्वॉइस)\s+(?:बनाओ|बनाएं|बना|खोलो)/i, build: () => ({ action: "create_invoice" }) },
  { re: /(.+?)\s+(?:के\s+लिए|का|की)\s+(?:invoice|इनवॉइस|इन्वॉइस)\s+(?:बनाओ|बनाएं|बना)/i, build: (m) => ({ action: "create_invoice", account: m[1].trim() }) },

  // Bill: "नया बिल बनाओ", "bill बनाओ"
  { re: /(?:नया|नई|new)?\s*(?:bill|बिल|खरीद)\s+(?:बनाओ|बनाएं|बना|खोलो)\s+(.+?)(?:\s+(?:के\s+लिए|का|की))?\s*$/i, build: (m) => ({ action: "create_bill", account: m[1].trim() }) },
  { re: /(?:नया|नई|new)?\s*(?:bill|बिल|खरीद)\s+(?:बनाओ|बनाएं|बना|खोलो)/i, build: () => ({ action: "create_bill" }) },

  // Credit note: "credit note बनाओ", "क्रेडिट नोट बनाओ"
  { re: /(?:नया|नई)?\s*(?:credit\s*note|क्रेडिट\s*नोट)\s+(?:बनाओ|बनाएं|बना|खोलो)/i, build: () => ({ action: "create_credit_note" }) },
  { re: /(?:नया|नई)?\s*(?:distributor|डिस्ट्रीब्यूटर|वितरक|supplier|सप्लायर)\s+(?:credit\s*note|क्रेडिट\s*नोट)\s+(?:बनाओ|बनाएं|बना|खोलो)/i, build: () => ({ action: "create_distributor_credit_note" }) },

  // Payment: "payment करो", "पेमेंट करो", "भुगतान करो"
  { re: /(?:नया|नई)?\s*(?:payment|पेमेंट|भुगतान|receipt|रसीद)\s+(?:करो|करें|बनाओ|बनाएं|बना|दर्ज\s+करो)\s+(.+?)(?:\s+(?:के\s+लिए|का|की|से))?\s*$/i, build: (m) => ({ action: "create_payment", account: m[1].trim() }) },
  { re: /(?:नया|नई)?\s*(?:payment|पेमेंट|भुगतान|receipt|रसीद)\s+(?:करो|करें|बनाओ|बनाएं|बना|दर्ज\s+करो)/i, build: () => ({ action: "create_payment" }) },

  // Navigation: "dashboard दिखाओ", "dashboard खोलो", "stock दिखाओ"
  { re: /(?:dashboard|डैशबोर्ड)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/dashboard" }) },
  { re: /(?:stock|स्टॉक|inventory|इन्वेंटरी)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/stock" }) },
  { re: /(?:report|रिपोर्ट)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/reports" }) },
  { re: /(?:accounts?|अकाउंट|customers?|कस्टमर|ग्राहक)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/accounts" }) },
  { re: /(?:items?|आइटम|दवाइयां|medicines?)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/items" }) },
  { re: /(?:invoices?|इनवॉइस)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/invoices" }) },
  { re: /(?:bills?|बिल)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/bills" }) },
  { re: /(?:settings?|सेटिंग)\s+(?:दिखाओ|दिखाएं|खोलो|खोलें|पर\s+जाओ)/i, build: () => ({ action: "navigate", path: "/settings" }) },

  // Hinglish create: "create करो invoice", "invoice create करो"
  { re: /(?:invoice|इनवॉइस)\s+(?:create|क्रिएट)\s+(?:करो|करें|कर)/i, build: () => ({ action: "create_invoice" }) },
  { re: /(?:bill|बिल)\s+(?:create|क्रिएट)\s+(?:करो|करें|कर)/i, build: () => ({ action: "create_bill" }) },
  { re: /(?:create|क्रिएट)\s+(?:करो|करें|कर)\s+(?:invoice|इनवॉइस)/i, build: () => ({ action: "create_invoice" }) },
  { re: /(?:create|क्रिएट)\s+(?:करो|करें|कर)\s+(?:bill|बिल)/i, build: () => ({ action: "create_bill" }) },

  // Hinglish open: "dashboard open करो", "open करो stock"
  { re: /(?:dashboard|डैशबोर्ड)\s+(?:open|ओपन)\s+(?:करो|करें|कर)/i, build: () => ({ action: "navigate", path: "/dashboard" }) },
  { re: /(?:stock|स्टॉक)\s+(?:open|ओपन)\s+(?:करो|करें|कर)/i, build: () => ({ action: "navigate", path: "/stock" }) },
  { re: /(?:open|ओपन)\s+(?:करो|करें|कर)\s+(?:dashboard|डैशबोर्ड)/i, build: () => ({ action: "navigate", path: "/dashboard" }) },
  { re: /(?:open|ओपन)\s+(?:करो|करें|कर)\s+(?:stock|स्टॉक)/i, build: () => ({ action: "navigate", path: "/stock" }) },
  { re: /(?:open|ओपन)\s+(?:करो|करें|कर)\s+(?:report|रिपोर्ट)/i, build: () => ({ action: "navigate", path: "/reports" }) },
  { re: /(?:open|ओपन)\s+(?:करो|करें|कर)\s+(?:invoices?|इनवॉइस)/i, build: () => ({ action: "navigate", path: "/invoices" }) },
  { re: /(?:open|ओपन)\s+(?:करो|करें|कर)\s+(?:bills?|बिल)/i, build: () => ({ action: "navigate", path: "/bills" }) },
];

const patterns: PatternEntry[] = [...enPatterns, ...hiPatterns];

// Parse freeform item segments into structured line items.
// Handles both positional ("paracetamol 10 at 50") and labelled ("paracetamol 500mg qty 3 rate 30 discount 5") styles.
const UNIT_WORDS = /(?:strips?|tablets?|bottles?|pieces?|pcs?|units?|boxes?|पीस|स्ट्रिप|गोली|बोतल|बॉक्स)/i;

function extractLabelled(s: string, label: RegExp): { value: number; rest: string } | null {
  const m = s.match(label);
  if (!m || m.index == null) return null;
  const after = s.slice(m.index + m[0].length).match(/^\s*(\d+(?:\.\d+)?)\s*%?/);
  if (!after) return null;
  const value = Number(after[1]);
  const rest = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length + after[0].length)).replace(/\s{2,}/g, " ").trim();
  return { value, rest };
}

function parseLineItems(raw: string): VoiceLineItem[] {
  if (!raw.trim()) return [];
  const segments = raw.split(/\s*(?:,|and|aur|और|तथा)\s*/i).filter(Boolean);
  const items: VoiceLineItem[] = [];

  for (let s of segments) {
    s = s.trim();
    if (!s) continue;

    let qty: number | undefined;
    let rate: number | undefined;
    let discount: number | undefined;

    // Extract labelled fields: "qty 3", "quantity 3", "rate 30", "price 30", "discount 5"
    const qtyLabel = extractLabelled(s, /\b(?:qty|quantity|मात्रा|units?)\s*/i);
    if (qtyLabel) { qty = qtyLabel.value; s = qtyLabel.rest; }

    const rateLabel = extractLabelled(s, /\b(?:rate|price|कीमत|रेट|at|@|rupees?|रुपये?|rs\.?|₹)\s*/i);
    if (rateLabel) { rate = rateLabel.value; s = rateLabel.rest; }

    const discLabel = extractLabelled(s, /\b(?:discount|disc|छूट|off)\s*/i);
    if (discLabel) { discount = discLabel.value; s = discLabel.rest; }

    // If no labelled qty, try positional: "name [dosage] NUMBER [unit]"
    if (qty == null) {
      // "paracetamol 500mg 10 strips" or "paracetamol 10"
      const positional = s.match(new RegExp(
        `^(.+?)\\s+(\\d+(?:\\.\\d+)?)\\s*${UNIT_WORDS.source}?\\s*$`, "i"
      ));
      if (positional) {
        qty = Number(positional[2]);
        s = positional[1].trim();
      }
    }

    // If still no labelled rate but we have trailing "at/@ NUMBER" after name extraction
    if (rate == null) {
      const rateMatch = s.match(/\s+(?:at|@|rate|price|रेट)\s+(\d+(?:\.\d+)?)\s*(?:rupees?|रुपये?|rs\.?|₹)?\s*$/i);
      if (rateMatch && rateMatch.index != null) { rate = Number(rateMatch[1]); s = s.slice(0, rateMatch.index).trim(); }
    }

    // Strip "with" filler from item name
    s = s.replace(/\b(?:with|ke\s+saath|के\s+साथ)\b/gi, " ").replace(/\s{2,}/g, " ").trim();

    // If segment had only labelled fields and no item name left, merge into previous item
    if (!s && items.length > 0) {
      const prev = items[items.length - 1];
      if (qty != null && prev.qty == null) prev.qty = qty;
      if (rate != null && prev.rate == null) prev.rate = rate;
      if (discount != null && prev.discount == null) prev.discount = discount;
      continue;
    }

    if (!s) continue;
    items.push({ name: s, qty, rate, discount });
  }
  return items;
}

// Where a person-name ends and item data begins: a word followed by a digit (item + qty/dosage pattern)
const ITEM_BOUNDARY = /(?=\b[a-z\u0900-\u097F][\w\u0900-\u097F]*\s+\d)/i;
// Known field-introducing keywords that stop a name
const FIELD_KW = /\b(?:qty|quantity|rate|price|discount|disc|at|मात्रा|कीमत|रेट|छूट|with|add|items?)\b/i;
// Person-role keywords that stop an account name
const PERSON_KW = /\b(?:patient|client|मरीज़?|पेशेंट)\b/i;

// Extract a person-name after a label keyword. Name ends at: comma, another label keyword, person keyword, or item boundary.
function extractName(text: string, extraStop?: RegExp): { name: string; rest: string } {
  const s = text.replace(/^\s+/, "");
  const boundaries = [
    s.search(ITEM_BOUNDARY),
    s.search(FIELD_KW),
    extraStop ? s.search(extraStop) : -1,
    s.indexOf(","),
  ].filter((i) => i > 0);
  if (boundaries.length > 0) {
    const cut = Math.min(...boundaries);
    return { name: s.slice(0, cut).replace(/[\s,]+$/, "").trim(), rest: s.slice(cut).replace(/^[\s,]+/, "") };
  }
  return { name: s.trim(), rest: "" };
}

// Remove a matched region from text and return cleaned text
function snip(text: string, start: number, length: number): string {
  return (text.slice(0, start) + " " + text.slice(start + length)).replace(/\s{2,}/g, " ").trim();
}

// Parse freeform speech into { account, client, items }
// Handles: "rahu ne for client saqib paracetamol 500mg qty 3 rate 30"
//           "for Sharma Medical patient Rahul paracetamol 10 at 50 and crocin 5 at 30"
//           "Sharma ke liye paracetamol 10 at 50 discount 5"
function parseInvoiceDetail(raw: string, _assumeAccountBeforeComma = false): VoiceFormData {
  const labelled = parseLabelledFormVoice(raw);
  if (labelled) {
    return { account: labelled.account, client: labelled.client, items: labelled.items };
  }
  let rest = raw.trim();
  let account: string | undefined;
  let client: string | undefined;

  // ── Pass 1: extract labelled account ──
  // "[name] ne / ने" (Hindi ergative — "rahu ne" means "by rahu")
  const neMatch = rest.match(/^(.+?)\s+(?:ne|ने)\b/i);
  if (neMatch) {
    account = neMatch[1].trim();
    rest = rest.slice(neMatch[0].length).replace(/^\s+/, "");
  }

  // "for/to [name]" or "customer [name]"
  if (!account) {
    const forMatch = rest.match(/\b(?:for|to|customer|ग्राहक)\s+/i);
    if (forMatch && forMatch.index != null) {
      const after = rest.slice(forMatch.index + forMatch[0].length);
      // Check if next word is "client/patient" — then "for" introduces client, not account
      if (/^(?:client|patient|मरीज़?|पेशेंट)\b/i.test(after)) {
        // Skip — will be handled by client extraction below
      } else {
        const ex = extractName(after, PERSON_KW);
        if (ex.name) {
          account = ex.name;
          rest = snip(rest, forMatch.index, forMatch[0].length + (after.length - ex.rest.length));
        }
      }
    }
  }

  // "[name] ke liye / के लिए / ka / की"
  if (!account) {
    const hiMatch = rest.match(/^(.+?)\s+(?:के\s+लिए|ke\s+liye|ka\b|की\b)/i);
    if (hiMatch) {
      account = hiMatch[1].trim();
      rest = rest.slice(hiMatch[0].length).replace(/^[\s,]+/, "");
    }
  }

  // Fallback: "[name]," at the start (before comma, no digits)
  if (!account && _assumeAccountBeforeComma) {
    const comma = rest.indexOf(",");
    if (comma > 1 && !/\d/.test(rest.slice(0, comma))) {
      account = rest.slice(0, comma).trim();
      rest = rest.slice(comma + 1).trim();
    }
  }

  // ── Pass 2: extract labelled client/patient ──
  // "client [name]", "patient [name]", "for client [name]", "मरीज़ [name]"
  // Person name: 1-3 words, stops before any word that is followed by a digit or a field keyword
  const clientMatch = rest.match(/\b(?:for\s+)?(?:patient|client|मरीज़?|पेशेंट)\s+/i);
  if (clientMatch && clientMatch.index != null) {
    const after = rest.slice(clientMatch.index + clientMatch[0].length);
    // Greedily take words that are NOT followed by a digit on the same word (like "paracetamol 10")
    // A person-name word is a word whose next token is also a letter-word or end-of-string
    const words = after.split(/\s+/);
    const nameWords: string[] = [];
    for (let w = 0; w < words.length && w < 3; w++) {
      const word = words[w];
      if (/\d/.test(word)) break;
      const nextWord = words[w + 1];
      // Stop if next token is a digit, or next token is a field keyword (qty, rate, etc.)
      if (nextWord && (/^\d/.test(nextWord) || FIELD_KW.test(nextWord))) break;
      nameWords.push(word);
    }
    if (nameWords.length > 0) {
      client = nameWords.join(" ").trim();
      const consumed = clientMatch[0].length + nameWords.join(" ").length;
      rest = snip(rest, clientMatch.index, consumed);
    }
  }

  // ── Pass 3: clean up and parse items ──
  rest = rest.replace(/^[\s,;]+/, "").replace(/\b(?:add|with|items?)\b/gi, " ").replace(/\s{2,}/g, " ").trim();

  const items = parseLineItems(rest);
  return { account, client, items };
}

export function parseVoiceCommand(text: string): VoiceIntent {
  const trimmed = text.replace(/[.!?,।]+$/g, "").trim();

  // Try detailed invoice/bill first (longer phrases with items)
  const invoiceDetail = trimmed.match(
    /^(?:create|new|make|add|start|बनाओ|बनाएं)?\s*(?:an?\s+)?(?:invoice|इनवॉइस|इन्वॉइस)\s+(?:बनाओ\s+|बनाएं\s+)?(.+)$/i
  );
  if (invoiceDetail) {
    const detail = parseInvoiceDetail(invoiceDetail[1]);
    if (detail.account || detail.items.length > 0) {
      return { action: "create_invoice", account: detail.account, detail };
    }
  }

  const billDetail = trimmed.match(
    /^(?:create|new|make|add|start|बनाओ|बनाएं)?\s*(?:an?\s+)?(?:bill|बिल|खरीद)\s+(?:बनाओ\s+|बनाएं\s+)?(.+)$/i
  );
  if (billDetail) {
    const detail = parseInvoiceDetail(billDetail[1]);
    if (detail.account || detail.items.length > 0) {
      return { action: "create_bill", account: detail.account, detail };
    }
  }

  // Hindi: "invoice बनाओ [details]" / "[account] ke liye invoice बनाओ [items]"
  const hiInvoiceDetail = trimmed.match(
    /^(?:नया|नई)?\s*(?:invoice|इनवॉइस)\s+(?:बनाओ|बनाएं)\s+(.+)$/i
  );
  if (hiInvoiceDetail) {
    const detail = parseInvoiceDetail(hiInvoiceDetail[1]);
    if (detail.account || detail.items.length > 0) {
      return { action: "create_invoice", account: detail.account, detail };
    }
  }

  const hiBillDetail = trimmed.match(
    /^(?:नया|नई)?\s*(?:bill|बिल)\s+(?:बनाओ|बनाएं)\s+(.+)$/i
  );
  if (hiBillDetail) {
    const detail = parseInvoiceDetail(hiBillDetail[1]);
    if (detail.account || detail.items.length > 0) {
      return { action: "create_bill", account: detail.account, detail };
    }
  }

  // Fall through to simple patterns
  for (const { re, build } of patterns) {
    const m = trimmed.match(re);
    if (m) return build(m);
  }
  return { action: "unknown", text: trimmed };
}

export function intentDescription(intent: VoiceIntent): string {
  switch (intent.action) {
    case "search_stock": return `Searching stock for "${intent.query}"`;
    case "create_invoice": {
      const d = intent.detail;
      const parts = [d?.account ? `for ${d.account}` : "", d?.items?.length ? `${d.items.length} item${d.items.length > 1 ? "s" : ""}` : ""];
      const extra = parts.filter(Boolean).join(", ");
      return extra ? `Creating invoice ${extra}` : "Opening new invoice";
    }
    case "create_bill": {
      const d = intent.detail;
      const parts = [d?.account ? `for ${d.account}` : "", d?.items?.length ? `${d.items.length} item${d.items.length > 1 ? "s" : ""}` : ""];
      const extra = parts.filter(Boolean).join(", ");
      return extra ? `Creating bill ${extra}` : "Opening new bill";
    }
    case "create_credit_note": return intent.account ? `Creating credit note for ${intent.account}` : "Opening new credit note";
    case "create_distributor_credit_note": return intent.account ? `Creating distributor credit note for ${intent.account}` : "Opening new distributor credit note";
    case "create_payment": return intent.account ? `Recording payment for ${intent.account}` : "Opening new payment";
    case "navigate": return `Navigating to ${intent.path}`;
    case "unknown": return `Didn't understand: "${intent.text}"`;
  }
}

export function intentToPath(intent: VoiceIntent): string | null {
  switch (intent.action) {
    case "search_stock": return `/stock?q=${encodeURIComponent(intent.query)}`;
    case "create_invoice": return "/invoices?new=1";
    case "create_bill": return "/bills?new=1";
    case "create_credit_note": return "/credit-notes?new=1";
    case "create_distributor_credit_note": return "/distributor-credit-notes?new=1";
    case "create_payment": return "/payments?new=1";
    case "navigate": return intent.path;
    case "unknown": return null;
  }
}

function normalizeVoiceDate(raw: string): string {
  const text = raw.trim().toLowerCase();
  const localIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (text === "today" || text === "आज") return localIso(new Date());
  if (text === "tomorrow" || text === "कल") {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return localIso(d);
  }
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(text);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    const month = Number(dmy[2]), day = Number(dmy[1]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return localIso(d);
    }
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return normalizeVoiceDate(`${iso[3]}/${iso[2]}/${iso[1]}`);
  return "";
}

// ---- Labelled dictation ----
// "customer name Sharma Medical patient name Rahim item name paracetamol qty 10 rate 50 discount 5"
// Labels are matched by pronunciation (fuzzy/skeleton similarity), so misheard or Hinglish
// spellings like "kastomer name", "paishant", "kity", "rait", "discaunt" still resolve.

type FieldLabel =
  | "customer" | "client" | "item" | "qty" | "rate" | "discount" | "mrp"
  | "batch" | "expiry" | "gst" | "free" | "number" | "date" | "type" | "memo";

const LABEL_ALIASES: { field: FieldLabel; text: string }[] = [
  { field: "customer", text: "customer name" },
  { field: "customer", text: "customer" },
  { field: "customer", text: "kastomer name" },
  { field: "customer", text: "kastomer" },
  { field: "customer", text: "customer ka naam" },
  { field: "customer", text: "kastomer ka naam" },
  { field: "customer", text: "gramhak ka naam" },
  { field: "customer", text: "billed to" },
  { field: "customer", text: "account name" },
  { field: "customer", text: "ग्राहक" },
  { field: "customer", text: "कस्टमर नाम" },
  { field: "client", text: "patient name" },
  { field: "client", text: "patient" },
  { field: "client", text: "paishant name" },
  { field: "client", text: "paishant" },
  { field: "client", text: "pashant" },
  { field: "client", text: "client name" },
  { field: "client", text: "client" },
  { field: "client", text: "mareez ka naam" },
  { field: "client", text: "paishant ka naam" },
  { field: "client", text: "मरीज़" },
  { field: "client", text: "क्लाइंट" },
  { field: "item", text: "item name" },
  { field: "item", text: "item" },
  { field: "item", text: "items name" },
  { field: "item", text: "medicine name" },
  { field: "item", text: "medicine" },
  { field: "item", text: "dawai ka naam" },
  { field: "item", text: "item ka naam" },
  { field: "item", text: "dawai" },
  { field: "item", text: "आइटम नाम" },
  { field: "item", text: "आइटम" },
  { field: "item", text: "दवाई" },
  { field: "qty", text: "quantity" },
  { field: "qty", text: "kwantity" },
  { field: "qty", text: "kwanity" },
  { field: "qty", text: "qty" },
  { field: "qty", text: "kity" },
  { field: "qty", text: "ktee" },
  { field: "qty", text: "qti" },
  { field: "qty", text: "क्वांटिटी" },
  { field: "qty", text: "मात्रा" },
  { field: "qty", text: "matra" },
  { field: "rate", text: "rate" },
  { field: "rate", text: "rait" },
  { field: "rate", text: "reth" },
  { field: "rate", text: "price" },
  { field: "rate", text: "keemat" },
  { field: "rate", text: "रेट" },
  { field: "rate", text: "कीमत" },
  { field: "rate", text: "दाम" },
  { field: "discount", text: "discount" },
  { field: "discount", text: "discaunt" },
  { field: "discount", text: "discunt" },
  { field: "discount", text: "disc" },
  { field: "discount", text: "chhoot" },
  { field: "discount", text: "chhut" },
  { field: "discount", text: "डिस्काउंट" },
  { field: "discount", text: "छूट" },
  { field: "discount", text: "off" },
  { field: "mrp", text: "mrp" },
  { field: "mrp", text: "एमआरपी" },
  { field: "batch", text: "batch number" },
  { field: "batch", text: "batch" },
  { field: "batch", text: "बैच" },
  { field: "expiry", text: "expiry date" },
  { field: "expiry", text: "exp date" },
  { field: "expiry", text: "expiry" },
  { field: "expiry", text: "expire" },
  { field: "expiry", text: "एक्सपायरी" },
  { field: "gst", text: "gst percent" },
  { field: "gst", text: "gst" },
  { field: "gst", text: "vat" },
  { field: "gst", text: "tax" },
  { field: "gst", text: "जीएसटी" },
  { field: "free", text: "free" },
  { field: "free", text: "फ्री" },
  { field: "number", text: "invoice number" },
  { field: "number", text: "bill number" },
  { field: "number", text: "invoice no" },
  { field: "number", text: "bill no" },
  { field: "number", text: "nambar" },
  { field: "number", text: "number" },
  { field: "number", text: "नंबर" },
  { field: "date", text: "invoice date" },
  { field: "date", text: "bill date" },
  { field: "date", text: "tarikh" },
  { field: "date", text: "date" },
  { field: "date", text: "तारीख" },
  { field: "type", text: "invoice type" },
  { field: "type", text: "bill type" },
  { field: "type", text: "type" },
  { field: "type", text: "टाइप" },
  { field: "memo", text: "memo" },
  { field: "memo", text: "notes" },
  { field: "memo", text: "remark" },
  { field: "memo", text: "रिमार्क" },
];

const VALUE_FILLER =
  /^(?:rupees?|rs\.?|₹|pcs?|pieces?|strip|strips|tablet|tablets|box|boxes|per|each|only|hai|है|रुपये|रुपया|units?|percent|%|and|aur|और|then|next|please|प्लीज़|ka|ki|ke|for|to|of|the|is|hai)$/i;

function cleanVoiceValue(segment: string): string {
  let s = segment.trim().replace(/^[\s,;:•-]+/, "");
  for (let i = 0; i < 3; i++) {
    s = s.replace(/^(?:is|are|hai|है|हैं|the|to|for|of|ka|ki|ke|naam|नाम|:|=|-)\s+/i, "");
  }
  return s.replace(/\s+(?:and|aur|और|then|next|also|phir|please|प्लीज़)\s*$/i, "").replace(/[\s,;:]+$/, "").trim();
}

function toAsciiDigits(value: string): string {
  return value.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
}

function numberAndLeftover(segment: string): { value?: number; leftover: string } {
  const s = toAsciiDigits(cleanVoiceValue(segment));
  const leading = s.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (leading) return { value: Number(leading[1]), leftover: cleanVoiceValue(leading[2]) };
  const anywhere = s.match(/(\d+(?:\.\d+)?)/);
  if (anywhere && anywhere.index != null) {
    const before = cleanVoiceValue(s.slice(0, anywhere.index));
    const after = cleanVoiceValue(s.slice(anywhere.index + anywhere[0].length));
    return { value: Number(anywhere[1]), leftover: cleanVoiceValue(`${before} ${after}`) };
  }
  return { value: undefined, leftover: cleanVoiceValue(s) };
}

function implicitItemName(leftover: string): string {
  const words = cleanVoiceValue(leftover).split(/\s+/).filter(Boolean);
  const kept = words.filter((w) => !VALUE_FILLER.test(w) && !/\d/.test(toAsciiDigits(w)));
  return kept.join(" ").trim();
}

const CONNECTOR_WORD = /^(?:for|to|of|the|is|at|and|aur|with|by|a|an|in|on|ka|ki|ke|naam|नाम|hai|₹|rs\.?)$/i;

function detectVoiceLabels(tokens: string[]): { start: number; end: number; field: FieldLabel }[] {
  const found: { start: number; end: number; field: FieldLabel }[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (CONNECTOR_WORD.test(tokens[i])) { i += 1; continue; }
    let best: { len: number; field: FieldLabel; score: number } | null = null;
    for (let len = Math.min(3, tokens.length - i); len >= 1; len--) {
      const window = tokens.slice(i, i + len).join(" ");
      for (const alias of LABEL_ALIASES) {
        const aliasLen = normalizeVoiceText(alias.text).length;
        const threshold = aliasLen <= 5 ? 0.85 : aliasLen <= 7 ? 0.78 : 0.76;
        const score = voiceSimilarity(window, alias.text);
        if (score < threshold) continue;
        const adjusted = score + len * 0.015;
        if (!best || adjusted > best.score) best = { len, field: alias.field, score: adjusted };
      }
    }
    if (best) {
      found.push({ start: i, end: i + best.len, field: best.field });
      i += best.len;
    } else {
      i += 1;
    }
  }
  return found;
}

function voiceTypeCode(value: string): "1" | "2" | "3" | "4" | undefined {
  const candidates = [
    { value: "1" as const, text: "regular" },
    { value: "2" as const, text: "quick" },
    { value: "3" as const, text: "manual" },
    { value: "4" as const, text: "expense" },
  ];
  const cleaned = cleanVoiceValue(value).replace(/\b(?:invoice|bill)\b/gi, "").trim();
  const norm = normalizeVoiceText(cleaned);
  for (const c of candidates) {
    if (voiceSimilarity(norm, c.text) >= 0.72) return c.value;
  }
  return undefined;
}

function parseLabelledFormVoice(text: string): VoiceFormFill | null {
  const tokens = text.replace(/[.!?,।]+$/g, "").trim().split(/\s+/).filter(Boolean);
  const labels = detectVoiceLabels(tokens);
  if (labels.length === 0) return null;

  const fill: VoiceFormFill = { items: [] };
  let current: VoiceLineItem | null = null;
  let pending: Partial<VoiceLineItem> = {};

  const ensureItem = (name?: string): VoiceLineItem => {
    const differentName = name && current?.name && normalizeVoiceText(name) !== normalizeVoiceText(current.name);
    if (!current || differentName || (name && !current.name)) {
      current = { name: name ?? "", ...pending };
      pending = {};
      fill.items.push(current);
    }
    return current;
  };

  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    const segment = tokens.slice(label.end, labels[i + 1]?.start ?? tokens.length).join(" ");
    const value = cleanVoiceValue(segment);

    switch (label.field) {
      case "customer": if (value) fill.account = value.slice(0, 120); break;
      case "client": if (value) fill.client = value.slice(0, 120); break;
      case "date": {
        const date = normalizeVoiceDate(value);
        if (date) fill.date = date;
        break;
      }
      case "type": {
        const code = voiceTypeCode(value);
        if (code) fill.invoiceType = code;
        break;
      }
      case "number": {
        const token = value.match(/[A-Za-z0-9][A-Za-z0-9/-]{0,19}/);
        if (token) fill.invoiceNumber = token[0];
        break;
      }
      case "memo": if (value) fill.memo = value.slice(0, 200); break;
      case "item": {
        const next: VoiceLineItem = { name: value ? value.slice(0, 120) : "", ...pending };
        pending = {};
        fill.items.push(next);
        current = next;
        break;
      }
      case "qty":
      case "rate":
      case "discount":
      case "mrp":
      case "gst":
      case "free": {
        const { value: number, leftover } = numberAndLeftover(segment);
        const target = current ?? (number != null ? ensureItem() : null);
        if (target && number != null) target[label.field] = number;
        const nextName = implicitItemName(leftover);
        if (nextName) ensureItem(nextName.slice(0, 120));
        break;
      }
      case "batch": if (value) { if (current) current.batch = value.slice(0, 60); else pending.batch = value.slice(0, 60); } break;
      case "expiry": if (value) { if (current) current.expiry = value.slice(0, 30); else pending.expiry = value.slice(0, 30); } break;
    }
  }

  fill.items = fill.items.filter((item) => item.name || item.qty != null || item.rate != null || item.discount != null || item.batch || item.expiry || item.mrp != null || item.gst != null || item.free != null);
  // A lone "patient X paracetamol 10 at 50" is legacy freeform dictation, not a labelled client value.
  if (labels.length < 2 && fill.items.length === 0) {
    const loneName = fill.account ?? fill.client ?? "";
    if (/\d/.test(toAsciiDigits(loneName)) || loneName.split(/\s+/).length > 3) return null;
  }
  const hasHeader = Boolean(fill.account || fill.client || fill.invoiceNumber || fill.date || fill.invoiceType || fill.memo);
  return hasHeader || fill.items.length > 0 ? fill : null;
}

/** Parses free-form dictation for an already-open invoice/bill form (header + lines). */
export function parseFormVoice(text: string): VoiceFormFill {
  const labelled = parseLabelledFormVoice(text);
  if (labelled) return labelled;

  let rest = text.replace(/[.!?,।]+$/g, "").trim();
  const fill: Omit<VoiceFormFill, "items"> = {};

  rest = rest.replace(/^(?:create|new|make|add|start)?\s*(?:an?\s+)?(?:invoice|इनवॉइस|इन्वॉइस)\s*(?:बनाओ|बनाएं|बना)?\s*/i, "");

  const dateMatch = rest.match(/(?:dated?|date|तारीख)\s+(today|आज|tomorrow|कल|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/i);
  if (dateMatch) {
    fill.date = normalizeVoiceDate(dateMatch[1]);
    rest = rest.replace(dateMatch[0], " ");
  }

  const typeMatch = rest.match(/\b(quick|manual|expense|regular)\s+(?:invoice|बिल)\b|\b(?:invoice|बिल)\s+(quick|manual|expense|regular)\b/i);
  if (typeMatch) {
    const kind = (typeMatch[1] ?? typeMatch[2]).toLowerCase();
    fill.invoiceType = kind === "quick" ? "2" : kind === "manual" ? "3" : kind === "expense" ? "4" : "1";
    rest = rest.replace(typeMatch[0], " ");
  }

  const numberMatch = rest.match(/(?:\b(?:invoice|bill)\s*)?(?:\bnumber\b|\bno\.?\s*|#|नंबर)\s*[:=]?\s*([A-Za-z0-9][A-Za-z0-9/-]{0,19})/i);
  if (numberMatch) {
    fill.invoiceNumber = numberMatch[1];
    rest = rest.replace(numberMatch[0], " ");
  }

  const memoMatch = rest.match(/(?:\bmemo\b|\bnotes?\b|\bremark\b|रिमार्क)\s*[:=]?\s*(.+)$/i);
  if (memoMatch) {
    fill.memo = memoMatch[1].trim().slice(0, 200);
    rest = rest.replace(memoMatch[0], " ");
  }

  rest = rest.replace(/^[\s,;:-]+/, "").replace(/\s{2,}/g, " ").trim();
  const detail = parseInvoiceDetail(rest, true);
  return { ...detail, ...fill };
}
