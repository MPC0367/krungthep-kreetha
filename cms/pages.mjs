// The texts of the built pages, and changing them in place. Krungthep Kreetha's part of the texts kit.
//
// The public repository holds built pages only, so this is how both ways of publishing work on it: SPINE's workflow
// (on GitHub) and our own hand publish (scripts/pages.mjs, on O2's computer). A text is an English and a Thai sentence
// that stand in the same place of the English and the Thai page. Its place is its path through the page's elements, which
// is the same in both languages because one template makes both. Chinese and Japanese pages are never read or written here.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { attr, decode, escAttr, escText, parse } from "./kit/html.mjs";

/** Attributes that visitors read or hear, and those the page scripts show as they are (a caption, a chosen label). */
const ATTRS = ["alt", "aria-label", "placeholder", "title", "data-selected-label", "data-stage-cap", "data-label", "data-loading", "data-on", "data-off"];
const META = /^(description|og:title|og:description|twitter:title|twitter:description)$/;
const ENTITY = { rarr: "→", larr: "←", times: "×", minus: "−", ndash: "–", mdash: "—", copy: "©", nearr: "↗", middot: "·", hellip: "…", deg: "°" };
/** Words as a reader sees them: entities as their marks, one space between words. */
export const words = (raw) => decode(raw.replace(/&([a-z]+);/g, (m, n) => ENTITY[n] ?? m)).replace(/\s+/g, " ").trim();

/** Every text of a page: { at, kind, words, raw, start, end, el }. start and end mark the words alone, without the spaces
 *  around them; el is the element they stand in. */
export function units(html) {
  const out = [];
  const put = (el, at, kind, from, to) => {
    const all = html.slice(from, to), start = from + all.length - all.trimStart().length, end = from + all.trimEnd().length;
    if (end > start) out.push({ at, kind, raw: html.slice(start, end), words: words(html.slice(start, end)), start, end, el });
  };
  const value = (el, name) => {
    const tag = html.slice(el.start, el.openEnd), m = new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag);
    return m ? [el.start + m.index + m[0].length - 1 - m[1].length, el.start + m.index + m[0].length - 1] : null;
  };
  (function walk(node, at) {
    node.children.forEach((c, i) => {
      if (c.name === undefined) { if (!c.raw) put(node, `${at}#${i}`, "text", c.start, c.end); return; }
      const here = `${at}/${c.name}${i}`;
      if (c.name === "title" && node.name === "head") { put(c, `${here}#0`, "title", c.openEnd, c.closeStart); return; }
      for (const a of ATTRS) if (attr(c, a)) { const v = value(c, a); if (v) put(c, `${here}@${a}`, a, ...v); }
      if (c.name === "meta" && META.test(attr(c, "name") ?? attr(c, "property") ?? "")) { const v = value(c, "content"); if (v) put(c, `${here}@content`, attr(c, "name") ?? attr(c, "property"), ...v); }
      if (c.name === "script" || c.name === "style") return;
      walk(c, here);
    });
  })(parse(html), "");
  return out;
}

/** The words as they are written in the page at that place (an attribute keeps its quotes closed). */
export const written = (kind, w) => (kind === "text" || kind === "title" ? escText(w) : escAttr(w));
/** A text's key comes from its own sentence in the source, so it stays when the sentence moves, and a sentence that O2
 *  rewrites is a new text. */
export const keyOf = (en, th) => `t.${createHash("sha256").update(`${en}\u0000${th}`).digest("hex").slice(0, 12)}`;

/** Every page of a language: its path without the language, "" for the first page. */
export function pagesIn(root, lang) {
  const out = [];
  (function rec(at) {
    for (const e of fs.readdirSync(path.join(root, lang, at), { withFileTypes: true })) {
      if (e.isDirectory()) rec(`${at}${e.name}/`);
      else if (e.name === "index.html") out.push(at);
    }
  })("");
  return out.sort();
}
export const fileOf = (lang, page) => `${lang}/${page}index.html`;
export const readPage = (root, lang, page) => fs.readFileSync(path.join(root, fileOf(lang, page)), "utf8");

/** Change words in place: want is Map(place -> new words). Nothing else on the page moves. */
export function setWords(html, want) {
  const edits = [], left = new Set(want.keys());
  for (const u of units(html)) {
    if (!want.has(u.at)) continue;
    left.delete(u.at);
    if (want.get(u.at) !== u.words) edits.push([u.start, u.end, written(u.kind, want.get(u.at))]);
  }
  if (left.size) throw new Error(`no such place on the page: ${[...left].slice(0, 3).join(", ")}`);
  let out = "", at = 0;
  for (const [a, b, s] of edits.sort((x, y) => x[0] - y[0])) { out += html.slice(at, a) + s; at = b; }
  return out + html.slice(at);
}
