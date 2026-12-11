// bahth (بحث): Arabic search for the web.
// Finds a word however it is written: with or without harakat, with any
// hamza or alef, in Arabic script or in Latin transliteration (English,
// French or chat "arabizi" spellings). No dependencies, works in browsers
// and in Node.
//
// MIT licence.

// ---------------------------------------------------------------- normalize

// Harakat, Quranic annotation marks and other combining marks of the Arabic script.
const HARAKAT = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ࣓-ࣣ࣡-ࣿ]/g;
const TATWEEL = /ـ/g;
// Zero-width characters and direction marks that sneak in from copy-paste.
const INVISIBLE = /[​-‏‪-‮⁦-⁩؜﻿­]/g;

const LETTERS = [
  [/[أإآٱٲٳ]/g, 'ا'],
  [/ى/g, 'ي'],
  [/ة/g, 'ه'],
  [/[کڪ]/g, 'ك'], // Persian and Urdu kaf
  [/[یۍېۑ]/g, 'ي'], // Persian and Urdu ya
  [/[ۀەۂ]/g, 'ه'],
];
const HAMZA = [
  [/ؤ/g, 'و'],
  [/ئ/g, 'ي'],
  [/ء/g, ''],
];
const DIGITS = /[٠-٩۰-۹]/g;

const defaults = { harakat: true, tatweel: true, letters: true, hamza: true, digits: true, latin: true };

/**
 * Normalizes text for search. Every step can be turned off:
 * harakat, tatweel, letters (alef / ya / ta marbuta / Persian forms),
 * hamza (ؤ ئ ء), digits (٠١٢ → 012), latin (lower case, no accents, no apostrophes).
 */
export function normalize(text, options) {
  const o = options ? { ...defaults, ...options } : defaults;
  // NFKC turns presentation forms and ligatures (ﻻ, ﷺ) into plain letters.
  let s = String(text ?? '').normalize('NFKC').replace(INVISIBLE, '');
  if (o.harakat) s = s.replace(HARAKAT, '');
  if (o.tatweel) s = s.replace(TATWEEL, '');
  if (o.letters) for (const [re, to] of LETTERS) s = s.replace(re, to);
  if (o.hamza) for (const [re, to] of HAMZA) s = s.replace(re, to);
  if (o.digits) s = s.replace(DIGITS, (d) => String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06F0 ? 0x06F0 : 0x0660)));
  if (o.latin) {
    s = s.toLowerCase()
      // French elision: l'imam, d'Ibn → l imam, d ibn
      .replace(/(^|[^\p{L}])(l|d|qu|j|n|s|t|m|c)['’](?=\p{L})/gu, '$1$2 ')
      .replace(/[A-Za-zÀ-ɏḀ-ỿ]+/g, (w) => w.normalize('NFD').replace(/\p{M}/gu, ''))
      .replace(/[ʿʾʻʼ'’‘`´]/g, '');
  }
  return s.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- tokenize

const WORD = /[\p{L}\p{N}\p{M}ـʿʾʻʼ'’‘`]+/gu;
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

export const isArabic = (s) => ARABIC.test(s);

/** Splits text into words, keeping where each one is in the original text. */
export function tokenize(text, options) {
  const out = [];
  const src = String(text ?? '');
  for (const m of src.matchAll(WORD)) {
    const raw = m[0].replace(/^['’‘`]+|['’‘`]+$/g, '');
    if (!raw) continue;
    const start = m.index + m[0].indexOf(raw);
    for (const part of splitNormalized(raw, options)) {
      out.push({ text: raw, start, end: start + raw.length, norm: part });
    }
  }
  return out;
}

// One original word can give two (French elision: l'imam → l + imam).
function splitNormalized(raw, options) {
  const n = normalize(raw, options);
  return n ? n.split(' ') : [];
}

// ---------------------------------------------------------------- articles

const LATIN_ARTICLES = new Set(['al', 'el', 'ul', 'l']);
const SUN = /^[aeu](t|th|d|dh|r|z|s|sh|ch|n)$/; // an-Nawawi, ash-Shafi'i, Riyadh-us-Saliheen…
// Small words that a query may contain but a title may not: never required to match.
const STOP = new Set([
  'd', 'qu', 'j', 'de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'et', 'en', 'au', 'aux',
  'the', 'of', 'and', 'a', 'to', 'in', 'on',
  'في', 'من', 'عن', 'علي', 'الي', 'و',
]);

/** True for "al", "el", "ul" and sun-letter forms such as "an" in "an-Nawawi" or "us" in "Riyadh-us-Saliheen". */
export function isLatinArticle(word, next) {
  if (LATIN_ARTICLES.has(word)) return true;
  const m = SUN.exec(word);
  return !!(m && next && next.startsWith(m[1]));
}

/** Articles and small words (de, the, في…) that a search does not require. */
export const isStopWord = (word) => STOP.has(word);

// ---------------------------------------------------------------- stem

// Light stemming (after Larkey et al., "light10"): strips the article,
// attached conjunctions and prepositions, and common suffixes. Works on
// normalized words (ة is already ه).
const PREFIXES = ['وال', 'فال', 'بال', 'كال', 'لل', 'ال'];
const SUFFIXES = ['ها', 'ان', 'ات', 'ون', 'ين', 'يه', 'ه', 'ي'];

export function stem(word) {
  let s = word;
  if (!isArabic(s)) return s;
  for (const p of PREFIXES) {
    if (s.startsWith(p) && s.length - p.length >= 2) { s = s.slice(p.length); break; }
  }
  if (s.length > 3 && s[0] === 'و') s = s.slice(1);
  for (const x of SUFFIXES) {
    if (s.endsWith(x) && s.length - x.length >= 2) s = s.slice(0, -x.length);
  }
  return s;
}

// Without its article only: "البخاري" → "بخاري", "والكتاب" → "كتاب".
function withoutArticle(word) {
  const m = /^[وفبك]?(ال|لل)(.{2,})$/.exec(word);
  return m ? m[2] : word;
}

// ---------------------------------------------------------------- keys

// Transliteration keys: Arabic and Latin spellings of the same word collapse
// to the same consonant skeleton. صحيح البخاري, Sahih al-Bukhari and
// Sahih al-Boukhari all give "shh" + "bxr".
const AR_KEY = {
  'ب': 'b', 'پ': 'b', 'ت': 't', 'ط': 't', 'ث': 't', 'ج': 'j', 'چ': 'j', 'ح': 'h', 'ه': 'h',
  'خ': 'x', 'د': 'd', 'ذ': 'd', 'ض': 'd', 'ظ': 'd', 'ز': 'd', 'ژ': 'd', 'ر': 'r',
  'س': 's', 'ص': 's', 'ش': 's', 'غ': 'g', 'گ': 'g', 'ف': 'f', 'ڤ': 'f', 'ق': 'k', 'ك': 'k',
  'ل': 'l', 'م': 'm', 'ن': 'n',
  // ا و ي ع ء are vowels or glides in transliteration: left out.
};
const LAT_KEY = {
  b: 'b', p: 'b', t: 't', j: 'j', g: 'g', h: 'h', x: 'x', d: 'd', z: 'd', r: 'r', s: 's',
  f: 'f', v: 'f', q: 'k', k: 'k', c: 'k', l: 'l', m: 'm', n: 'n',
};
// Arabizi digits, only inside words that also have letters (3ouloum, 7adith).
const ARABIZI = { '7': 'h', '5': 'x', '6': 't', '9': 'k', '8': 'g' };
const DIGRAPHS = { kh: 'x', gh: 'g', sh: 's', ch: 's', th: 't', dh: 'd', dj: 'j', zh: 'd', ph: 'f', ck: 'k' };

function push(k, c) { return c && k[k.length - 1] !== c ? k + c : k; }

function arabicSkeleton(w) {
  let k = '';
  for (const c of w) k = push(k, AR_KEY[c] || '');
  return k;
}

function latinSkeleton(w, digraphs) {
  const arabizi = /\p{L}/u.test(w) && /\d/.test(w);
  let k = '';
  for (let i = 0; i < w.length;) {
    const two = digraphs ? DIGRAPHS[w.slice(i, i + 2)] : undefined;
    if (two) { k = push(k, two); i += 2; continue; }
    const c = w[i++];
    k = push(k, LAT_KEY[c] || (arabizi && ARABIZI[c]) || '');
  }
  return k;
}

/** Transliteration keys of one normalized word, Arabic or Latin. */
export function keys(word) {
  const out = new Set();
  const add = (k) => { if (k) out.add(k); };
  if (isArabic(word)) {
    // The article is left out of the key: البخاري, al-Bukhari and Bukhari meet on "bxr".
    for (const f of [withoutArticle(word)]) {
      add(arabicSkeleton(f));
      if (f.endsWith('ه') && f.length > 2) add(arabicSkeleton(f.slice(0, -1))); // ة: Fatima / Fatimah
    }
  } else if (/\p{L}/u.test(word)) {
    const forms = new Set([word]);
    // "albukhari": the fused article goes, but only before a real name ("albani" keeps its al)
    const m = /^(al|el|ul)(.{3,})$/.exec(word);
    if (m && latinSkeleton(m[2], true).length >= 3) forms.add(m[2]);
    // "abdel", "abdul", "abdou" are عبد and meet "abd"; in "abdelwahab" the name tells more,
    // so it meets "wahhab"
    const abd = /^abd(?:el|al|ul|oul|ou|u|e|o)?(.*)$/.exec(word);
    if (abd) {
      if (abd[1].length >= 3) forms.add(abd[1]);
      else add(latinSkeleton('abd', true));
    }
    for (const f of forms) {
      for (const g of /[aeiouy]h$/.test(f) ? [f, f.slice(0, -1)] : [f]) {
        add(latinSkeleton(g, true));
        add(latinSkeleton(g, false)); // "ishaq": s + h, not sh
      }
    }
  }
  return [...out];
}

// ---------------------------------------------------------------- distance

// Optimal string alignment distance (a swap counts as one), stopping early above max.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null;
  let p1 = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    p2 = p1;
    p1 = cur;
  }
  return p1[b.length];
}

// ---------------------------------------------------------------- analyse

/** What the engine sees for each word of a text (useful to debug a search). */
export function analyse(text, options) {
  const toks = tokenize(text, options);
  return toks.map((t, i) => {
    const article = !isArabic(t.norm) && isLatinArticle(t.norm, toks[i + 1]?.norm);
    const skip = article || isStopWord(t.norm);
    return { ...t, article, skip, stem: stem(t.norm), keys: article ? [] : keys(t.norm) };
  });
}

// ---------------------------------------------------------------- search

export const MATCH = {
  exact: 1,
  stem: 0.9,
  prefix: 0.8,
  transliteration: 0.75,
  partial: 0.6,
  typo: 0.55,
  loose: 0.45,
};

// Spellings of ابن in names: Ibn Kathir, Muhammad bin Salih, Ben Badis.
const IBN = new Set(['ibn', 'bin', 'ben', 'ebn', 'ibnu', 'bnu', 'ابن', 'بن']);
// Whether a word starts with a vowel sound: a, i, ou… in Latin; ا ع و ي… in Arabic (article left out).
const startsSoft = (w, arabic) => (arabic ? /^[اأإآٱعءؤئوي]/.test(withoutArticle(w)) : /^[aeiouyw2-4]/.test(w));

// Two consonants say little on their own (صيد and سعدي are both s-d), so a two-consonant key
// only counts, and scores a little less than a longer one, when:
// - Latin against Latin spelled almost alike (nur / nour, saadi / sadi; "priere" is not "pour");
// - Arabic against Arabic;
// - Latin against Arabic, both starting alike (ayesha / عائشة, but "baz" is not عبد,
//   "sira" is not أسرار).
// Returns the score, or 0.
const SHORT_KEY = 0.65;
function twoConsonants(q, t, qa, ta) {
  if (!qa && !ta) return distance(q.norm, t.norm, 1) <= 1 ? MATCH.transliteration : 0;
  if (qa && ta) return SHORT_KEY;
  return startsSoft(q.norm, qa) === startsSoft(t.norm, ta) ? SHORT_KEY : 0;
}

function compare(q, t, last) {
  if (q.norm === t.norm) return ['exact', MATCH.exact];
  if (IBN.has(q.norm) && IBN.has(t.norm)) return ['transliteration', MATCH.transliteration];
  const qa = isArabic(q.norm), ta = isArabic(t.norm);
  if (qa && ta && q.stem.length >= 3 && q.stem === t.stem) return ['stem', MATCH.stem];
  if (qa === ta && q.norm.length >= 2 && (t.norm.startsWith(q.norm) || (qa && withoutArticle(t.norm).startsWith(q.norm)))) {
    return last ? ['prefix', MATCH.prefix] : ['prefix', MATCH.partial];
  }
  let loose = false;
  let short = 0;
  for (const a of q.keys) {
    for (const b of t.keys) {
      if (a === b) {
        if (a.length >= 3) return ['transliteration', MATCH.transliteration];
        if (a.length === 2) short = Math.max(short, twoConsonants(q, t, qa, ta));
        // abou / ابو / abi: one consonant each, so only for real words with vowels
        else if (a.length === 1 && q.norm.length >= 3 && t.norm.length >= 3 && (qa || /[aeiouy]/.test(q.norm))) loose = true;
      }
    }
  }
  if (short) return ['transliteration', short];
  if (last) {
    // While typing: "boukh" → البخاري. Two consonants only against Arabic starting alike
    // ("aisha" is not on its way to "sharh").
    const longEnough = (a) => a.length >= 3 || (a.length === 2 && qa !== ta && startsSoft(q.norm, qa) === startsSoft(t.norm, ta));
    for (const a of q.keys) if (longEnough(a) && t.keys.some((b) => b.length > a.length && b.startsWith(a))) return ['partial', MATCH.partial];
  }
  if (qa === ta && q.norm.length >= 4 && distance(q.norm, t.norm, 1) <= 1) return ['typo', MATCH.typo];
  if (loose) return ['loose', MATCH.loose];
  return null;
}

function readFields(fields) {
  if (Array.isArray(fields)) return fields.map((f) => (typeof f === 'string' ? { name: f, weight: 1 } : { weight: 1, ...f }));
  return Object.entries(fields).map(([name, weight]) => ({ name, weight }));
}

function values(item, name) {
  const v = typeof name === 'function' ? name(item) : item[name];
  return v == null ? [] : Array.isArray(v) ? v.map(String) : [String(v)];
}

/**
 * Builds a search over items.
 *   const s = createSearch(books, { fields: { title: 2, author: 1 } })
 *   s.search('boukhari') → [{ item, score, matches, highlights }]
 * fields: names (or { name, weight }) of string or string[] properties.
 */
// Matches that only look alike: dropped when other items match every word well.
const WEAK = new Set(['partial', 'typo', 'loose']);

export function createSearch(items, { fields, options, limit = 20, fuzzy = 'fallback' } = {}) {
  if (!fields) throw new Error('bahth: fields is required');
  const F = readFields(fields);
  const docs = items.map((item) => ({
    item,
    fields: F.map((f) => values(item, f.name).map((text) => ({
      text,
      tokens: analyse(text, options).filter((t) => !t.article),
    }))),
  }));

  function search(query, { limit: lim = limit } = {}) {
    const all = analyse(query, options);
    const q = all.some((t) => !t.skip) ? all.filter((t) => !t.skip) : all;
    if (!q.length) return [];
    const results = [];
    for (const doc of docs) {
      let score = 0;
      const matches = [];
      const hits = [];
      let ok = true;
      for (let qi = 0; ok && qi < q.length; qi++) {
        const qt = q[qi];
        const last = qi === q.length - 1;
        let best = null;
        const found = [];
        doc.fields.forEach((vals, fi) => vals.forEach((v, vi) => v.tokens.forEach((t) => {
          const r = compare(qt, t, last);
          if (!r) return;
          found.push({ r, fi, vi, t });
          const s = r[1] * F[fi].weight;
          if (!best || s > best.s) best = { s, kind: r[0], field: F[fi].name, token: t };
        })));
        if (!best) { ok = false; break; }
        score += best.s;
        matches.push({ query: qt.text, kind: best.kind, field: best.field, word: best.token.text });
        // highlight every word of the item that this query word matches about as well
        const floor = Math.min(MATCH[best.kind], MATCH.transliteration);
        for (const f of found) if (f.r[1] >= floor) hits.push({ field: F[f.fi].name, value: f.vi, start: f.t.start, end: f.t.end });
      }
      if (!ok) continue;
      // Shorter texts first among equals: "Sahih Muslim" before a long commentary.
      const words = doc.fields.reduce((n, vals) => n + vals.reduce((m, v) => m + v.tokens.length, 0), 0);
      results.push({ item: doc.item, score: score / q.length - words * 0.0005, matches, highlights: group(hits) });
    }
    // A typo, a partial key or a loose match is a fallback: when some items match every word
    // exactly, by stem, by prefix or by transliteration, the look-alikes would only be noise.
    const weak = (r) => r.matches.some((m) => WEAK.has(m.kind));
    const kept = fuzzy !== 'always' && results.some((r) => !weak(r)) ? results.filter((r) => !weak(r)) : results;
    kept.sort((a, b) => b.score - a.score);
    return kept.slice(0, lim);
  }

  return { search, size: docs.length };
}

function group(hits) {
  const out = {};
  for (const h of hits) {
    const f = (out[h.field] ||= []);
    const v = (f[h.value] ||= []);
    if (!v.some(([s, e]) => s === h.start && e === h.end)) v.push([h.start, h.end]);
  }
  for (const f of Object.values(out)) for (const v of f) if (v) v.sort((a, b) => a[0] - b[0]);
  return out;
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** HTML of text with the given [start, end] ranges wrapped in <mark> (escaped). */
export function highlight(text, ranges = [], open = '<mark>', close = '</mark>') {
  let html = '';
  let at = 0;
  for (const [s, e] of ranges || []) {
    if (s < at) continue;
    html += esc(text.slice(at, s)) + open + esc(text.slice(s, e)) + close;
    at = e;
  }
  return html + esc(text.slice(at));
}
