// Krungthep Kreetha's part of the texts kit: where each text stands on the built pages, and how new words reach them.
//
//   cms/places.json    every listed text: what the source says, and its places on the pages. Written by a hand publish.
//   cms/registry.json  the list SPINE reads: what each text is called, whether it may change, and why not.
//   cms/texts.json     the words typed in SPINE: { key: { en: { was, now }, th: { was, now } } }. "was" is the source's.
//
// English and Thai pages only. Chinese and Japanese pages are never read or written: they keep their own words.
import fs from "node:fs";
import path from "node:path";
import { NEVER } from "./never.mjs";
import { fileOf, pagesIn, setWords, units } from "./pages.mjs";

export const BASE = "/krungthep-kreetha/";
export const LANGS = ["en", "th"], OTHERS = ["zh", "ja"];
const NOTE = "Words typed in SPINE (Website > Texts). was: what the website's source said then. A hand publish lays them over the pages again; a sentence rewritten in the source is a new text. Written by cms/, not by hand.";

const json = (root, f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
/** The words typed in SPINE. A list that is not there is never taken for an empty one. */
export function readTexts(root) {
  const t = json(root, "cms/texts.json")?.texts;
  if (!t || typeof t !== "object" || Array.isArray(t)) throw new Error("cms/texts.json holds no list of texts");
  return t;
}
export const textsFile = (texts) => JSON.stringify({ note: NOTE, texts: Object.fromEntries(Object.entries(texts).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1) + "\n";

/** Lay words over the pages: where is Map(key -> [[page, place]]), say(key, lang) the words to show. Returns the pages changed. */
export function layWords(root, where, say) {
  const by = new Map(), changed = [];
  for (const [key, places] of where) for (const [page, at] of places) { if (!by.has(page)) by.set(page, []); by.get(page).push([at, key]); }
  for (const [page, list] of by) for (const lang of LANGS) {
    const p = path.join(root, fileOf(lang, page)), html = fs.readFileSync(p, "utf8"), now = setWords(html, new Map(list.map(([at, key]) => [at, say(key, lang)])));
    if (now !== html) { fs.writeFileSync(p, now); changed.push(fileOf(lang, page)); }
  }
  return changed;
}

const placesOf = (root) => { const p = json(root, "cms/places.json"); return new Map(Object.entries(p.texts).map(([key, x]) => [key, { en: x.en, th: x.th, at: x.at.map(([i, at]) => [p.pages[i], at]) }])); };

export const site = {
  name: "krungthep-kreetha", url: `https://mpc0367.github.io${BASE}`, schema: "krungthep-kreetha.content/1",
  forbid: NEVER,

  /** Every page: the English and Thai ones may change, the others are watched so that they never do. */
  files: (root) => [...LANGS, ...OTHERS].filter((l) => fs.existsSync(path.join(root, l))).flatMap((l) => pagesIn(root, l).map((p) => fileOf(l, p))),
  /** Nothing to build: the pages in the public repository are the built ones. */
  build() {},

  read(root) {
    const files = this.files(root), source = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]));
    const reg = json(root, "cms/registry.json"), places = placesOf(root), content = {}, seen = new Map();
    const at = (lang, page) => { const f = fileOf(lang, page); if (!seen.has(f)) { if (!(f in source)) throw new Error(`${f} is not there`); seen.set(f, new Map(units(source[f]).map((u) => [u.at, u.words]))); } return seen.get(f); };
    for (const [key, x] of places) {
      content[key] = {};
      for (const lang of LANGS) for (const [page, place] of x.at) {
        const w = at(lang, page).get(place);
        if (w === undefined) throw new Error(`${key} is not in its place on ${fileOf(lang, page)}`);
        if ((content[key][lang] ??= w) !== w) throw new Error(`${key} says two things: on ${fileOf(lang, page)} and before it`);
      }
    }
    const lost = reg.fields.filter((f) => !places.has(f.key));
    if (lost.length || reg.fields.length !== places.size) throw new Error("cms/registry.json and cms/places.json do not hold the same texts");
    return { pages: reg.pages, files, source, fields: reg.fields, content, facts: {} };
  },

  write(root, words) {
    const places = placesOf(root), texts = readTexts(root);
    for (const [key, w] of words) {
      const x = places.get(key), e = {};
      for (const lang of LANGS) if (w[lang] !== x[lang]) e[lang] = { was: x[lang], now: w[lang] };
      if (Object.keys(e).length) texts[key] = e; else delete texts[key];
    }
    layWords(root, new Map([...words.keys()].map((k) => [k, places.get(k).at])), (key, lang) => words.get(key)[lang]);
    fs.writeFileSync(path.join(root, "cms/texts.json"), textsFile(texts));
  },

  /** A page with its texts taken out. Chinese and Japanese pages have none to take out: they may not change at all. */
  shape(root, file, src) {
    if (!LANGS.includes(file.split("/")[0])) return src;
    let out = "", at = 0;
    for (const u of units(src).sort((a, b) => a.start - b.start)) { out += src.slice(at, u.start) + "\u0001"; at = u.end; }
    return out + src.slice(at);
  },
  pictureProblem: () => "photographs are changed by O2",
};
