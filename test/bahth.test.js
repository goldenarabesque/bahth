import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, tokenize, stem, keys, analyse, createSearch, highlight, isLatinArticle } from '../src/bahth.js';
import books from '../demo/books.js';
import everyday from '../demo/everyday.js';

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
  assert.ok(isLatinArticle('us', 'saliheen'));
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

const search = createSearch(books, { fields: { ar: 2, en: 2, fr: 2, author: 1, authorLat: 1 } });
const top = (q) => search.search(q)[0]?.item.en;

test('search: the expected book comes first', () => {
  const cases = {
    'bukhari': 'Sahih al-Bukhari',
    'boukhari': 'Sahih al-Bukhari',
    'صَحِيحُ البُخَارِيِّ': 'Sahih al-Bukhari',
    'صحيح البخاري': 'Sahih al-Bukhari',
    'riyadh us saliheen': 'Riyad as-Salihin: Gardens of the Righteous',
    'riad salihine': 'Riyad as-Salihin: Gardens of the Righteous',
    'jardins des vertueux': 'Riyad as-Salihin: Gardens of the Righteous',
    'الصالحين': 'Riyad as-Salihin: Gardens of the Righteous',
    'tirmizi': 'Jami‘ at-Tirmidhi',
    'اغاثه': 'Ighathat al-Lahfan',
    'coran': 'Tafsir Ibn Kathir',
    'fortress of the muslim': 'Fortress of the Muslim (Hisn al-Muslim)',
    'citadelle du musulman': 'Fortress of the Muslim (Hisn al-Muslim)',
    'حصن المسلم': 'Fortress of the Muslim (Hisn al-Muslim)',
    'sealed nectar': 'The Sealed Nectar (Ar-Raheeq al-Makhtum)',
    '40 hadith nawawi': 'An-Nawawi’s Forty Hadith',
    'الأربعين': 'An-Nawawi’s Forty Hadith',
    'ihya 3ouloum': 'Ihya’ ‘Ulum ad-Din: The Revival of the Religious Sciences',
    'ihya ulum ud din': 'Ihya’ ‘Ulum ad-Din: The Revival of the Religious Sciences',
    'muwata': 'Al-Muwatta’',
    'abou daoud': 'Sunan Abi Dawud',
    'aqeeda': 'Al-‘Aqidah al-Wasitiyyah',
    'muqaddima': 'The Muqaddimah',
  };
  for (const [q, want] of Object.entries(cases)) assert.equal(top(q), want, q);
});

test('search: typing a word finds it already', () => {
  assert.equal(top('bukhar'), 'Sahih al-Bukhari');
  assert.ok(search.search('صحي').length >= 2);
});

test('search: every word of the query has to match', () => {
  assert.equal(search.search('bukhari tawhid').length, 0);
  assert.equal(search.search('zzzz').length, 0);
});

test('search: small words do not block a match', () => {
  assert.equal(top('the fortress of the muslim'), 'Fortress of the Muslim (Hisn al-Muslim)');
  assert.equal(top('les 40 hadiths de nawawi'), 'An-Nawawi’s Forty Hadith');
});

test('search: highlights point at the matched words', () => {
  const [r] = search.search('bukhari');
  const [[s, e]] = r.highlights.ar[0];
  assert.equal(r.item.ar.slice(s, e), 'البُخَارِيِّ');
  assert.equal(highlight(r.item.en, r.highlights.en[0]), 'Sahih al-<mark>Bukhari</mark>');
});

const daily = createSearch(everyday, { fields: { ar: 2, en: 2, fr: 2 } });
const first = (q) => daily.search(q)[0]?.item.en;

test('search: everyday words, English and French spellings', () => {
  const cases = {
    'mohammed': 'Muhammad', 'mouhamad': 'Muhammad', 'ayesha': 'Aisha', 'عايشه': 'Aisha',
    'yousuf': 'Yusuf', 'mecca': 'Makkah, Mecca', 'madina': 'Madinah, Medina', 'marrakech': 'Marrakesh',
    'chawarma': 'Shawarma', 'chorba': 'Shorba (soup)', 'ramadhan': 'Ramadan', 'aid': 'Eid',
    'inshallah': 'Insha’Allah', 'hamdoulillah': 'Alhamdulillah', 'suhur': 'Suhoor',
    'abderrahmane': 'Abdur-Rahman', 'zainab': 'Zaynab', 'knafeh': 'Kunafa', 'hommos': 'Hummus',
    'الحمد لله': 'Alhamdulillah', 'quds': 'Jerusalem (al-Quds)',
  };
  for (const [q, want] of Object.entries(cases)) assert.equal(first(q), want, q);
});

// A real catalogue mixes Arabic, transliterations and plain French: short consonant
// skeletons must not make unrelated words meet.
const shelf = [
  { id: 'salat', title: 'Les secrets de la prière', ar: 'أسرار الصلاة', author: 'Ibn al-Qayyim' },
  { id: 'conseils', title: 'Conseils pour les jeunes', ar: 'نصائح', author: 'Muhammad ibn Salih al-Uthaymin' },
  { id: 'paroles', title: 'Les bonnes paroles', ar: 'الكلم الطيب', author: 'Ibn Taymiyya' },
  { id: 'sifat', title: 'La description de la prière du Prophète', ar: 'صفة صلاة النبي', author: 'Muhammad Nasir ad-Din al-Albani' },
  { id: 'iman', title: "Shajarat al-Iman", ar: 'شجرة الإيمان والبيان', author: 'Abd ar-Rahman as-Sadi' },
  { id: 'tawhid', title: 'Kitab at-Tawhid', ar: 'كتاب التوحيد', author: 'Muhammad ibn Abd al-Wahhab', authorAr: 'محمد بن عبد الوهاب' },
  { id: 'durus', title: 'Les leçons importantes', ar: 'الدروس المهمة', author: 'Abd al-Aziz ibn Baz', authorAr: 'عبد العزيز بن باز' },
  { id: 'sharh', title: 'Sharh as-Sunna', ar: 'شرح السنة', author: 'al-Barbahari' },
];
const lib = createSearch(shelf, { fields: { title: 3, ar: 3, author: 2, authorAr: 2 } });
const ids = (q, opts) => lib.search(q, opts).map((r) => r.item.id);

test('search: French words do not meet by their consonants', () => {
  assert.deepEqual(ids('prière').sort(), ['salat', 'sifat']); // not "pour", not "paroles"
  assert.deepEqual(ids('albani'), ['sifat']); // not "ibn", not والبيان
  assert.ok(!ids('sira').includes('salat')); // not أسرار, even as a fallback
});

test('search: ibn / bin and abdel / abdul', () => {
  assert.deepEqual(ids('bin baz'), ['durus']); // "baz" is not عبد
  assert.deepEqual(ids('ibn baz'), ['durus']);
  assert.deepEqual(ids('abdel wahhab'), ['tawhid']);
  assert.deepEqual(ids('abdelwahab'), ['tawhid']);
  assert.deepEqual(ids('muhammad bin abdul wahhab'), ['tawhid']);
});

test('search: look-alikes only when nothing matches well', () => {
  // "aisha" is not on its way to "sharh": nothing here
  assert.deepEqual(ids('aisha'), []);
  // a typo still finds the book when it is the best there is
  assert.deepEqual(ids('barbahary'), ['sharh']);
  // "nawawi" matches its own books; "nabawi" (one letter apart) would only be noise
  const n = createSearch([{ t: 'al-Arbain an-Nawawiyya' }, { t: 'at-Tibb an-Nabawi' }, { t: 'Riyad as-Salihin, an-Nawawi' }], { fields: ['t'] });
  assert.deepEqual(n.search('nawawi').map((r) => r.item.t).sort(), ['Riyad as-Salihin, an-Nawawi', 'al-Arbain an-Nawawiyya']);
  assert.equal(n.search('nawawi', {}).length, 2);
  const all = createSearch([{ t: 'al-Arbain an-Nawawiyya' }, { t: 'at-Tibb an-Nabawi' }], { fields: ['t'], fuzzy: 'always' });
  assert.equal(all.search('nawawi').length, 2);
});

test('highlight escapes HTML', () => {
  assert.equal(highlight('<b>x</b>', [[3, 4]]), '&lt;b&gt;<mark>x</mark>&lt;/b&gt;');
});
