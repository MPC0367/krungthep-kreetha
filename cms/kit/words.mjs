// The checks every text passes before it reaches a page. SPINE makes most of them too, on the screen; the website makes
// them again, because it is the website that publishes. Used by every site that has this kit.

/** Marks nobody sees, often pasted along with words: they go quietly. Two stay where they do something: a zero-width space
 *  between Thai letters (it says where a line may break), and the joiner inside an emoji. */
const seen = (s) => s.replace(/[\u00ad\u034f\u115f\u1160\u180e\u200c\u2060-\u2064\u2800\u3164\ufeff\uffa0]|\u200d(?!\p{Extended_Pictographic})/gu, '')
  .replace(/\u200b+/g, '\u200b').replace(/(?<![\u0e00-\u0e7f])\u200b|\u200b(?![\u0e00-\u0e7f])/g, '');
/** Words as they are kept: no unseen marks, one kind of line end, single spaces of the plain kind, no space at the ends. */
export const norm = (s) => seen(String(s ?? '')).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[^\S\n]+/g, ' ').trim()).join('\n').trim();

const NAME = { en: 'the English', th: 'the Thai' };
/** What is wrong with these words for this text, or null.
 *  site.forbid: [{ re, say }] words this site never uses; field.tokens: marks such as {t} the page fills in. */
export function checkWords(field, lang, raw, site = {}) {
  const v = norm(raw), who = NAME[lang] ?? lang;
  // only marks nobody sees (zero-width, soft hyphen, an accent on nothing) is empty too
  if (!v.replace(/[\s\p{Default_Ignorable_Code_Point}\p{C}\p{Z}\p{M}\u2800]/gu, '')) return `${who} is empty`;
  if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(v)) return `${who} has an invisible mark that turns the direction of the text: type it again instead of pasting it`;
  if (!v.isWellFormed()) return `${who} has half of a character: type it again instead of pasting it`;
  if (/[<>]/.test(v)) return `${who} has < or >`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/.test(v)) return 'there is a control character';
  if (field.maxLen && [...v].length > field.maxLen) return `${who} is longer than ${field.maxLen} characters`;
  if (v.includes('\n')) return 'a line break where the page has one line';
  for (const t of field.tokens ?? []) if (v.split(t).length !== 2) return `${who} must have ${t} once: the page puts a value there`;
  const marks = v.match(/\{[^{}]*\}/g) ?? [];
  for (const m of marks) if (!(field.tokens ?? []).includes(m)) return `${who} has ${m}, which this text does not use`;
  for (const f of site.forbid ?? []) { const m = f.re.exec(v); if (m) return `${who} has “${m[0]}”: ${f.say}`; }
  return null;
}
/** How long a text may be: room to grow, never less than 80. */
export const limitOf = (...w) => Math.min(4000, Math.max(80, Math.ceil(Math.max(...w.map((x) => [...(x ?? '')].length)) * 2.5) + 40));
