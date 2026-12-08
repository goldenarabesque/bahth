import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, tokenize, stem, keys, analyse, createSearch, highlight, isLatinArticle } from '../src/bahth.js';
import books from '../demo/books.js';

test('normalize: harakat, tatweel, alef, ya, ta marbuta, hamza', () => {
  assert.equal(normalize('صَحِيحُ البُخَارِيِّ'), 'صحيح البخاري');
  assert.equal(normalize('تفسـيـر'), 'تفسير');
  assert.equal(normalize('أإآٱ'), 'اااا');
  assert.equal(normalize('الغزالى'), 'الغزالي');
  assert.equal(normalize('فاطمة'), 'فاطمه');
  assert.equal(normalize('مسائل مؤمن إحياء'), 'مسايل مومن احيا');
  assert.equal(normalize('رِيَاضُ الصَّالِحِينَ'), normalize('رياض الصالحين'));
});

test('normalize: digits, ligatures, invisible characters', () => {
  assert.equal(normalize('٤٠ ۱۲'), '40 12');
  assert.equal(normalize('ﻻ'), 'لا');
  assert.equal(normalize('ﷺ'), 'صلي الله عليه وسلم');
  assert.equal(normalize('ب‏خاري‌'), 'بخاري');
});

test('normalize: Latin accents, case, apostrophes and French elision', () => {
  assert.equal(normalize('Ṣaḥīḥ al-Bukhārī'), 'sahih al-bukhari');
  assert.equal(normalize("Jami‘ at-Tirmidhi"), 'jami at-tirmidhi');
  assert.equal(normalize("l'imam d'Ibn"), 'l imam d ibn');
  assert.equal(normalize("Qur'an"), 'quran');
});

test('options turn steps off', () => {
  assert.equal(normalize('صَحِيح', { harakat: false }), 'صَحِيح');
  assert.equal(normalize('فاطمة', { letters: false }), 'فاطمة');
  assert.equal(normalize('ABC', { latin: false }), 'ABC');
});

test('tokenize keeps positions in the original text', () => {
  const text = 'صَحِيحُ البُخَارِيِّ';
  const t = tokenize(text);
  assert.equal(t.length, 2);
  assert.equal(text.slice(t[1].start, t[1].end), 'البُخَارِيِّ');
  assert.equal(t[1].norm, 'البخاري');
});

test('light stem', () => {
  assert.equal(stem('والكتاب'), 'كتاب');
  assert.equal(stem('الصالحين'), 'صالح');
  assert.equal(stem('للمسلمين'), 'مسلم');
  assert.equal(stem('sahih'), 'sahih'); // Latin is left alone
  assert.equal(stem('الله'), 'له'); // never shorter than two letters
});

test('Latin articles, sun letters included', () => {
  assert.ok(isLatinArticle('al'));
  assert.ok(isLatinArticle('an', 'nawawi'));
  assert.ok(isLatinArticle('ash', 'shafii'));
  assert.ok(!isLatinArticle('an', 'apple'));
});

// Same word, different spellings: they must share a transliteration key.
const PAIRS = [
  ['boukhari', 'البخاري'], ['bukhari', 'البخاري'], ['albukhari', 'البخاري'],
  ['tirmidhi', 'الترمذي'], ['tirmizi', 'الترمذي'], ['coran', 'القرآن'], ["qur'an", 'القرآن'],
  ['riyad', 'رياض'], ['salihin', 'الصالحين'], ['fatima', 'فاطمة'], ['fatimah', 'فاطمة'],
  ['ishaq', 'إسحاق'], ['kathir', 'كثير'], ['3ouloum', 'علوم'], ['wasitiyya', 'الواسطية'],
  ['muhammad', 'محمد'], ['mohamed', 'محمد'], ['khaldoun', 'خلدون'], ['ghazali', 'الغزالي'],
  ['7adith', 'حديث'], ['hadith', 'حديث'], ['chafii', 'الشافعي'], ['shafii', 'الشافعي'],
  ['dhahabi', 'الذهبي'], ['zahabi', 'الذهبي'], ['aqida', 'العقيدة'], ['taymiyya', 'تيمية'],
];
for (const [lat, ar] of PAIRS) {
  test(`keys: ${lat} ≈ ${ar}`, () => {
    const a = keys(normalize(lat)), b = keys(normalize(ar));
    assert.ok(a.some((k) => b.includes(k)), `${a} / ${b}`);
  });
}

test('analyse explains every word', () => {
  const a = analyse('Riyad as-Salihin');
  assert.deepEqual(a.map((t) => t.norm), ['riyad', 'as', 'salihin']);
  assert.equal(a[1].article, true);
  assert.ok(a[2].keys.includes('slhn'));
});

const search = createSearch(books, { fields: { ar: 2, lat: 2, author: 1, authorLat: 1 } });
const top = (q) => search.search(q)[0]?.item.lat;

test('search: the expected book comes first', () => {
  const cases = {
    'boukhari': 'Sahih al-Boukhari',
    'صَحِيحُ البُخَارِيِّ': 'Sahih al-Boukhari',
    'صحيح البخاري': 'Sahih al-Boukhari',
    'ryad salihin': 'Riyad as-Salihin',
    'riad salihine': 'Riyad as-Salihin',
    'الصالحين': 'Riyad as-Salihin',
    'tirmizi': 'Jami‘ at-Tirmidhi',
    'اغاثه': 'Ighathat al-Lahfan',
    'coran': 'Tafsir Ibn Kathir',
    'حصن المسلم': 'La Citadelle du musulman (Hisn al-Mouslim)',
    '40 nawawi': 'Les 40 hadiths de an-Nawawi',
    'الأربعين': 'Les 40 hadiths de an-Nawawi',
    'ihya 3ouloum': 'Ihya’ ‘Ouloum ad-Din',
    'muwata': 'Al-Mouwatta’',
    'abou daoud': 'Sounan Abi Daoud',
    'aqeeda': 'Al-‘Aqida al-Wasitiyya',
    'muqaddimah': 'La Muqaddima',
    'rahiq makhtum': 'Le Nectar cacheté (Ar-Rahiq al-Makhtoum)',
  };
  for (const [q, want] of Object.entries(cases)) assert.equal(top(q), want, q);
});

test('search: typing a word finds it already', () => {
  assert.equal(top('boukhar'), 'Sahih al-Boukhari');
  assert.ok(search.search('صحي').length >= 2);
});

test('search: every word of the query has to match', () => {
  assert.equal(search.search('boukhari tawhid').length, 0);
  assert.equal(search.search('zzzz').length, 0);
});

test('search: small words do not block a match', () => {
  assert.equal(top('les 40 hadiths de nawawi'), 'Les 40 hadiths de an-Nawawi');
  assert.equal(top('the citadel of the muslim'), 'La Citadelle du musulman (Hisn al-Mouslim)');
});

test('search: highlights point at the matched words', () => {
  const [r] = search.search('boukhari');
  const [[s, e]] = r.highlights.ar[0];
  assert.equal(r.item.ar.slice(s, e), 'البُخَارِيِّ');
  assert.equal(highlight(r.item.lat, r.highlights.lat[0]), 'Sahih al-<mark>Boukhari</mark>');
});

test('highlight escapes HTML', () => {
  assert.equal(highlight('<b>x</b>', [[3, 4]]), '&lt;b&gt;<mark>x</mark>&lt;/b&gt;');
});
