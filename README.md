<p align="center"><img src="assets/logo.svg" width="380" alt="bahth بحث"></p>

<p align="center">
  <a href="https://www.npmjs.com/package/@majhul/bahth"><img src="https://img.shields.io/npm/v/@majhul/bahth?label=npm&color=1B2B52" alt="npm version"></a>
  <a href="https://github.com/goldenarabesque/bahth/actions/workflows/test.yml"><img src="https://github.com/goldenarabesque/bahth/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/dependencies-0-A8823A" alt="No dependency">
  <img src="https://img.shields.io/badge/license-MIT-5E8580" alt="MIT licence">
</p>

# bahth بحث

Arabic search for the web. It finds a word however it is written: with or without harakat, with any hamza or alef, in Arabic script, or in a French, English or arabizi spelling.

**[Try the demo](https://majhul.xyz/bahth/)** — made for [majhul.xyz](https://majhul.xyz).

One file, about 14 KB (under 6 KB gzipped). No dependency, no build step. Works in browsers and in Node.

| You type | It finds |
|---|---|
| `bukhari`, `boukhari`, `al-Bukhari` | صَحِيحُ البُخَارِيِّ |
| `صحيح البخاري` | صَحِيحُ البُخَارِيِّ (harakat ignored) |
| `riyadh us saliheen`, `riad salihine` | رياض الصالحين |
| `tirmizi`, `tirmidhi` | جامع الترمذي |
| `mohammed`, `mouhamad` | محمد |
| `ayesha`, `عايشه` | عائشة (no hamza, ه for ة) |
| `shawarma`, `chawarma` | شاورما |
| `ihya 3ouloum` | إحياء علوم الدين (arabizi) |
| `coran`, `qur'an` | تفسير القرآن العظيم |
| `bukhar` | صحيح البخاري (while typing) |

## Use it

```
npm install @majhul/bahth
```

```js
import { createSearch, highlight } from '@majhul/bahth';
```

Types for TypeScript and editors come with it. Without a build step, import it from a CDN,

```js
import { createSearch, highlight } from 'https://cdn.jsdelivr.net/npm/@majhul/bahth/src/bahth.js';
```

or copy `src/bahth.js` (and `src/bahth.d.ts`) into your project. Then:

```js
const books = [
  { title: 'صحيح البخاري', latin: 'Sahih al-Boukhari', author: 'البخاري' },
  { title: 'رياض الصالحين', latin: 'Riyad as-Salihin', author: 'النووي' },
];

const search = createSearch(books, { fields: { title: 2, latin: 2, author: 1 } });

for (const r of search.search('boukhari')) {
  r.item;        // the book
  r.score;       // higher is better, results come sorted
  r.matches;     // [{ query: 'boukhari', kind: 'exact', field: 'latin', word: 'Boukhari' }]
  el.innerHTML = highlight(r.item.title, r.highlights.title?.[0]); // صحيح <mark>البخاري</mark>
}
```

Every word of the query has to match something in the item. Articles and small words (`al`, `an-` before *n*, `de`, `the`, `في`, `من`…) are not required.

## What happens to a word

**1. It is cleaned up** (`normalize`):

| | before | after |
|---|---|---|
| harakat, shadda, Quranic marks | صَحِيحُ البُخَارِيِّ | صحيح البخاري |
| tatweel | تفسـيـر | تفسير |
| alef forms | أ إ آ ٱ | ا |
| ya and ta marbuta | الغزالى · فاطمة | الغزالي · فاطمه |
| hamza | مسائل · مؤمن · إحياء | مسايل · مومن · احيا |
| Arabic digits | ٤٠ ۱۲ | 40 12 |
| ligatures, presentation forms | ﻻ ﷺ | لا صلي الله عليه وسلم |
| invisible characters | zero-width and direction marks | removed |
| Latin | Ṣaḥīḥ, Qur'an, l'imam | sahih, quran, l imam |

**2. Arabic words are lightly stemmed** (`stem`): the article, an attached و ف ب ك ل, and common suffixes go, so والكتاب and كتاب meet, and الصالحين and صالح.

**3. Every word gets transliteration keys** (`keys`): a consonant skeleton that the Arabic word and its usual Latin spellings share. Vowels, alef, و, ي and ع are left out; letters that transliterations confuse share a key.

| key | Arabic | Latin |
|---|---|---|
| `b` | ب | b, p |
| `t` | ت ط ث | t, th |
| `j` | ج | j, dj |
| `h` | ح ه | h |
| `x` | خ | kh, x, 5 |
| `d` | د ذ ض ظ ز | d, dh, z |
| `s` | س ص ش | s, sh, ch |
| `g` | غ | gh, g |
| `k` | ق ك | q, k, c, 9 |
| `r` `f` `l` `m` `n` | ر ف ل م ن | r, f/v, l, m, n |

So البخاري, *Bukhari* and *Boukhari* all give `bxr`; القرآن, *Coran* and *Qur'an* give `krn`. Arabizi digits count inside words: *3ouloum* gives `lm` like علوم, *7adith* gives `hdt` like حديث.

## How results are ranked

Each query word takes its best match in the item, times the weight of the field it matched in:

| kind | score | example |
|---|---|---|
| `exact` | 1 | صحيح ↔ صَحِيحُ |
| `stem` | 0.9 | الأربعين ↔ الأربعون |
| `prefix` | 0.8 | boukhar ↔ Boukhari (the last word, while typing) |
| `transliteration` | 0.75 | tirmizi ↔ الترمذي (0.65 when the key has only two consonants: ayesha ↔ عائشة) |
| `partial` | 0.6 | the start of another spelling |
| `typo` | 0.55 | one letter off, words of 4 letters or more |
| `loose` | 0.45 | short words with one consonant: abou ↔ ابو |

Among equal scores, shorter items come first.

`partial`, `typo` and `loose` are fallbacks: when some items match every query word by `exact`, `stem`, `prefix` or `transliteration`, the items that need a look-alike are left out. Searching *nawawi* gives an-Nawawi's books, not *at-Tibb an-Nabawi* one letter away. Pass `fuzzy: 'always'` to keep them.

A key of two consonants says little on its own (صيد and سعدي are both `sd`), so it only counts between two Latin spellings that are almost alike (*nur* / *nour*), or against Arabic when both words start alike: *ayesha* meets عائشة, but *baz* does not meet عبد, nor *prière* the French *pour*. *ibn*, *bin* and *ben* are the same word, and *abdel*, *abdul* or *abdou* meet عبد (in *abdelwahab*, the name meets الوهاب).

## API

| | |
|---|---|
| `createSearch(items, { fields, options, limit, fuzzy })` | `fields`: `{ name: weight }` or a list of names. A field can be a string or an array of strings. `limit` defaults to 20. `fuzzy`: `'fallback'` (default, look-alikes only when nothing matches well) or `'always'`. Returns `{ search(query, { limit }) }`. |
| `normalize(text, options)` | Options, all `true` by default: `harakat`, `tatweel`, `letters` (alef, ya, ta marbuta, Persian forms), `hamza`, `digits`, `latin`. |
| `tokenize(text)` | Words with their `start` and `end` in the original text and their `norm`. |
| `stem(word)`, `keys(word)` | For one normalized word. |
| `analyse(text)` | What the engine sees: every word with `norm`, `stem`, `keys`, `article`, `skip`. |
| `highlight(text, ranges, open, close)` | Escaped HTML with the ranges wrapped (default `<mark>`). |

## Limits

- It scans every item: around 40 ms over 5,000 titles (measured in Node). Fine for a catalogue or a site search; for hundreds of thousands of items, put a real index in front.
- Keys are loose on purpose, so unrelated words sometimes share one (*saadi* and صيد). Exact and stem matches always rank above them.
- Light stemming is not morphology: it does not link كتب, كاتب and مكتبة.

## Develop

```
npm test
```

Releases: bump `version` in `package.json`, then publish a GitHub release tagged `v` + that version. The workflow tests and publishes it to npm.

The demo is `index.html`: open it through any static server (`python -m http.server`), as browsers refuse modules from `file://`.

## License

MIT
