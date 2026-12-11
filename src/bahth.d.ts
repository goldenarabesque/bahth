// Types for bahth (بحث): Arabic search for the web.

/** Steps of `normalize`, all on by default. */
export interface NormalizeOptions {
  /** Remove harakat, shadda and Quranic marks. */
  harakat?: boolean;
  /** Remove tatweel (ـ). */
  tatweel?: boolean;
  /** One form for alef (أ إ آ ٱ → ا), ya (ى → ي), ta marbuta (ة → ه) and Persian letters. */
  letters?: boolean;
  /** ؤ → و, ئ → ي, ء removed. */
  hamza?: boolean;
  /** Arabic and Persian digits → 0-9. */
  digits?: boolean;
  /** Lower case, no accents, no apostrophes, French elision split (l'imam → l imam). */
  latin?: boolean;
}

/** One word of a text, with where it is in the original text. */
export interface Token {
  /** The word as written. */
  text: string;
  /** Index of its first character in the original text. */
  start: number;
  /** Index just after its last character. */
  end: number;
  /** The word once normalized. */
  norm: string;
}

/** What the engine sees for one word. */
export interface AnalysedToken extends Token {
  /** A Latin article: al, el, an- before n… */
  article: boolean;
  /** An article or a small word (de, the, في…) that a search does not require. */
  skip: boolean;
  /** Light stem (Arabic only; Latin words are left as they are). */
  stem: string;
  /** Transliteration keys shared by the spellings of the word. */
  keys: string[];
}

/** How a query word matched a word of the item, best first. */
export type MatchKind = 'exact' | 'stem' | 'prefix' | 'transliteration' | 'partial' | 'typo' | 'loose';

export interface Match {
  /** The query word. */
  query: string;
  kind: MatchKind;
  /** Name of the field it matched in. */
  field: string;
  /** The word of the item it matched. */
  word: string;
}

/** [start, end] in the original text. */
export type Range = [number, number];

export interface Result<T> {
  item: T;
  /** Higher is better; results come sorted. */
  score: number;
  /** One entry per query word. */
  matches: Match[];
  /** Per field, per value of the field (a field can hold an array), the ranges to highlight. */
  highlights: Record<string, Range[][]>;
}

/** A field name and its weight, or a function that reads the text from an item. */
export type FieldSpec<T> =
  | Record<string, number>
  | Array<string | { name: string | ((item: T) => string | string[] | null | undefined); weight?: number }>;

export interface SearchOptions<T> {
  /** Fields to search: `{ title: 2, author: 1 }` or a list of names. */
  fields: FieldSpec<T>;
  /** Normalization options, applied to items and queries. */
  options?: NormalizeOptions;
  /** Maximum number of results (20 by default). */
  limit?: number;
  /**
   * 'fallback' (default): partial, typo and loose matches only count when no item matches every
   * query word exactly, by stem, by prefix or by transliteration. 'always': keep them anyway.
   */
  fuzzy?: 'fallback' | 'always';
}

export interface Search<T> {
  search(query: string, options?: { limit?: number }): Result<T>[];
  /** Number of items searched. */
  readonly size: number;
}

/** Scores of each kind of match. */
export declare const MATCH: Readonly<Record<MatchKind, number>>;

/** Normalizes text for search. */
export declare function normalize(text: unknown, options?: NormalizeOptions): string;

/** True if the text contains Arabic script. */
export declare function isArabic(text: string): boolean;

/** Splits text into words, keeping where each one is in the original text. */
export declare function tokenize(text: unknown, options?: NormalizeOptions): Token[];

/** True for "al", "el", "ul" and sun-letter forms such as "an" in "an-Nawawi". */
export declare function isLatinArticle(word: string, next?: string): boolean;

/** Articles and small words (de, the, في…) that a search does not require. */
export declare function isStopWord(word: string): boolean;

/** Light stem of one normalized Arabic word. */
export declare function stem(word: string): string;

/** Transliteration keys of one normalized word, Arabic or Latin. */
export declare function keys(word: string): string[];

/** What the engine sees for each word of a text. */
export declare function analyse(text: unknown, options?: NormalizeOptions): AnalysedToken[];

/** Builds a search over items. */
export declare function createSearch<T>(items: readonly T[], options: SearchOptions<T>): Search<T>;

/** Escaped HTML of text with the ranges wrapped (in `<mark>` by default). */
export declare function highlight(text: string, ranges?: readonly Range[] | null, open?: string, close?: string): string;
