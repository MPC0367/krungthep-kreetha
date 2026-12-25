// The checks every website with this kit must pass, run on a copy in a temporary folder (the website itself is never
// touched). A website runs them from its own cms/test.mjs: testSite(root, site).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { publish, publishQueue, snapshot } from './publish.mjs';
import { PUBLISH, manifestOf, writeAll } from './store.mjs';
import { checkWords, norm } from './words.mjs';

/** node cms/test.mjs 2/3 runs every third check from the second: the parts can run side by side. */
const [part, of] = (/^(\d)\/(\d)$/.exec(process.argv[2] ?? '')?.slice(1) ?? [1, 1]).map(Number);
let count = 0;
export const check = (say, fn) => { if (count++ % of === part - 1) test(say, fn); };

let n = 0;
const nonce = () => (++n).toString(16).padStart(32, '0');
export const pub = (changes, more = {}) => ({ schema: PUBLISH, nonce: nonce(), at: new Date().toISOString(), by: 'test', changes, ...more });
/** A copy of the website to change. */
export function copyOf(root) {
  const to = mkdtempSync(path.join(os.tmpdir(), 'site-texts-'));
  for (const f of readdirSync(root)) if (!['.git', 'node_modules', '.next', 'out'].includes(f)) cpSync(path.join(root, f), path.join(to, f), { recursive: true });
  return to;
}
/** What a visitor gets: every file but the kit's own lists. */
export const pagesOf = (root) => { const s = snapshot(root); s.delete('cms/registry.json'); return s; };
export function sameFiles(a, b, say) {
  assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort(), `${say}: the list of files`);
  for (const [f, x] of a) assert.ok(b.get(f).equals(x), `${say}: ${f} is not what it was`);
}
/** New words for a text, with everything awkward in them (a menu word or a button has room for less). */
export const newWords = (f, i) => {
  const t = (f.tokens ?? []).join(' ');
  const no = i.toString(36);   // short: a menu word may have room for six letters only
  if (f.maxLen < 80) return { en: `${no}&'${t}`, ...(f.langs.includes('th') ? { th: `ก${no}&${t}` } : {}) };
  return { en: `New “words” ${i} & it's "fine" \\ 100% ${t}`.trim(), ...(f.langs.includes('th') ? { th: `คำใหม่ ${i} & 'ทดสอบ' "ใช่" \\ ${t}`.trim() } : {}) };
};
/** The smallest file that says it is a JPEG of this size. */
export const jpeg = (w, h, seed) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), Buffer.from(`seed ${seed}`.padEnd(120, ' ')), Buffer.from([0xff, 0xd9])]);

export function testSite(root, site) {
  const r = site.read(root), texts = r.fields.filter((f) => f.type !== 'picture'), open = texts.filter((f) => f.editable !== false), pics = r.fields.filter((f) => f.type === 'picture');
  const using = (say, fn) => check(say, () => { const dir = copyOf(root); try { fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } });
  const parts = (list, size = 300) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
  const built = (dir, changes) => { const x = publish(dir, site, pub(changes)); assert.equal(x.status, 'built', JSON.stringify(x.problems) + JSON.stringify(x.refused.slice(0, 3))); assert.deepEqual(x.refused, []); return x; };

  check('the list SPINE reads is what the pages say now', () => {
    const reg = JSON.parse(readFileSync(path.join(root, 'cms', 'registry.json'), 'utf8')), man = JSON.parse(readFileSync(path.join(root, 'content', 'manifest.json'), 'utf8'));
    const snap = JSON.parse(readFileSync(path.join(root, man.url), 'utf8'));
    assert.equal(reg.publish, PUBLISH);
    assert.deepEqual(reg.fields, JSON.parse(JSON.stringify(r.fields)));
    assert.deepEqual(snap.content, r.content);
    assert.deepEqual(snap.facts, r.facts);
    assert.equal(snap.revision, man.revision);
  });
  check('marks nobody sees go quietly, and stay where they do something', () => {
    assert.equal(norm('Our\u200b gro\ufeffun\u00adds\u2060 \u3164'), 'Our grounds');
    assert.equal(norm('ร้าน\u200b\u200bอาหาร\u200b Zen\u200b'), 'ร้าน\u200bอาหาร Zen');
    assert.equal(norm('\u{1f468}\u200d\u{1f373} a\u200db'), '\u{1f468}\u200d\u{1f373} ab');
    assert.match(checkWords({ maxLen: 80 }, 'en', 'half \ud83d of one'), /half of a character/);
    if (site.url) assert.match(site.url, /^https:\/\/[^/]+\/(.+\/)?$/, 'the website\u2019s address, with a slash at the end');
  });
  using('a list of revisions that cannot be read stops everything, and nothing is written over', (dir) => {
    const at = path.join(dir, 'content', 'manifest.json'), was = readFileSync(at, 'utf8');
    writeFileSync(at, `<<<<<<< here\n${was}`);
    assert.throws(() => manifestOf(dir), /cannot be read/);
    const before = snapshot(dir, ['.git']), f = open.find((x) => x.langs.length === 2 && !x.tokens);
    assert.throws(() => publish(dir, site, pub([{ key: f.key, ...newWords(f, 1) }])), /cannot be read/);
    sameFiles(before, snapshot(dir, ['.git']), 'after the stop');
  });
  check('every text and photograph is one SPINE can take', () => {
    const seen = new Set();
    for (const f of r.fields) {
      assert.match(f.key, /^[A-Za-z0-9._-]{1,120}$/); assert.ok(!seen.has(f.key), f.key + ' twice'); seen.add(f.key);
      assert.ok(f.tab && f.section && f.where && f.label, f.key + ': where it is');
      assert.ok(f.editable !== false || f.protectReason, f.key + ': locked without a reason');
      if (f.type === 'picture') {
        assert.match(f.value, /^(assets\/web\/[a-z0-9-]{1,100}|media\/(m_[0-9a-f]{16}|[a-z0-9][a-z0-9_-]{0,60}\/[a-z0-9][a-z0-9-]{0,80}))$/);
        for (const v of f.variants) { assert.match(v.file, /^(assets\/web|media|content\/media)\/[A-Za-z0-9_./-]{1,200}$/); assert.ok(existsSync(path.join(root, v.file)), v.file); }
        assert.equal(site.pictureProblem(root, f.key, f.value), null);
        if (f.altKey) assert.ok(r.content[f.altKey], f.altKey);
        continue;
      }
      assert.deepEqual(Object.keys(r.content[f.key]).sort(), [...f.langs].sort(), f.key + ': languages');
      for (const l of f.langs) { const w = r.content[f.key][l]; assert.ok(w && w === w.trim() && !/[<>\n]/.test(w) && [...w].length <= Math.min(f.maxLen, 4000), `${f.key} (${l}): ${w}`); }
      if (f.paths) for (const p of Object.values(f.paths)) assert.ok(p.startsWith('/') && p.endsWith('/') || p.endsWith('.html'), f.key + ': ' + p);
    }
  });
  using('making every page again changes nothing', (dir) => { const was = pagesOf(dir); site.build(dir); sameFiles(was, pagesOf(dir), 'a build'); });
  using('every text that may change is changed, read back on every page, and put back byte for byte', (dir) => {
    const was = pagesOf(dir);
    for (const list of parts(open)) built(dir, list.map((f) => ({ key: f.key, ...newWords(f, open.indexOf(f)), expect: r.content[f.key] })));
    const mid = site.read(dir);
    for (const f of open) assert.deepEqual(mid.content[f.key], newWords(f, open.indexOf(f)), f.key);
    for (const f of texts) if (!open.includes(f)) assert.deepEqual(mid.content[f.key], r.content[f.key], f.key + ' moved');
    if (site.tidy) for (const f of open) assert.equal(mid.fields.find((x) => x.key === f.key).maxLen, Math.max(f.maxLen, ...Object.values(mid.content[f.key]).map((w) => [...w].length)), f.key + ': its room to grow moved');
    // a second change of the same texts starts from the first
    const again = open.filter((_, i) => i % 7 === 0);
    built(dir, again.map((f) => ({ key: f.key, ...newWords(f, 9000 + open.indexOf(f)), expect: mid.content[f.key] })));
    for (const list of parts(open)) built(dir, list.map((f) => ({ key: f.key, ...r.content[f.key] })));
    sameFiles(was, pagesOf(dir), 'back to the first words');
  });
  if (pics.length) using('a photograph is replaced everywhere it shows, and put back byte for byte', (dir) => {
    const was = pagesOf(dir), value = (f, i) => `content/media/${f.key.slice(4)}.${(i + 1).toString(16).padStart(16, 'a')}`;
    mkdirSync(path.join(dir, 'content', 'media'), { recursive: true });
    pics.forEach((f, i) => f.variants.forEach((v) => writeFileSync(path.join(dir, `${value(f, i)}-${v.s}.jpg`), jpeg(v.w, v.h, i))));
    built(dir, pics.map((f, i) => ({ key: f.key, value: value(f, i), expect: { value: r.facts[f.key] } })));
    const mid = site.read(dir);
    pics.forEach((f, i) => { assert.equal(mid.facts[f.key], value(f, i)); assert.ok(mid.fields.find((x) => x.key === f.key).editable !== false, f.key); assert.deepEqual(mid.fields.find((x) => x.key === f.key).variants, JSON.parse(JSON.stringify(f.variants))); });
    built(dir, pics.map((f) => ({ key: f.key, value: r.facts[f.key] })));   // what shows today: perhaps one chosen in SPINE
    sameFiles(was, pagesOf(dir), 'back to the first photographs');
    const [f] = pics, bad = (v) => publish(dir, site, pub([{ key: f.key, value: v }])).refused[0]?.reason;
    assert.equal(bad(`content/media/${f.key.slice(4)}.${'f'.repeat(16)}`), 'invalid', 'a file that is not there');
    writeFileSync(path.join(dir, `content/media/${f.key.slice(4)}.${'e'.repeat(16)}-${f.variants[0].s}.jpg`), jpeg(10, 10, 1));
    assert.equal(bad(`content/media/${f.key.slice(4)}.${'e'.repeat(16)}`), 'invalid', 'the wrong size');
    assert.equal(bad(pics[1].value), 'invalid', 'another photograph');
    assert.equal(bad('../../x'), 'invalid');
    assert.equal(bad(r.facts[f.key]), 'same');
  });
  using('what may not be published is refused, with the reason, and changes nothing', (dir) => {
    const was = pagesOf(dir), f = open.find((x) => x.langs.length === 2 && !x.tokens), ok = newWords(f, 1), locked = texts.find((x) => x.editable === false), tok = open.find((x) => x.tokens);
    const why = (c, more) => { const x = publish(dir, site, pub([c], more)); assert.equal(x.status, 'rejected'); return x.refused[0]?.reason ?? x.problems[0]; };
    assert.equal(why({ key: 'no.such.text', en: 'a', th: 'b' }), 'not_found');
    assert.equal(why({ key: f.key, ...r.content[f.key] }), 'same');
    assert.equal(why({ key: f.key, ...ok, expect: { en: 'older words', th: r.content[f.key].th } }), 'changed');
    for (const bad of [{ en: '' }, { th: '  ' }, { en: 'a <b>' }, { en: 'one\ntwo' }, { en: 'x'.repeat(f.maxLen + 1) }, { en: 'a {t}' }, { th: 'a\u0007' }, { en: '\u200b\u2060 \u00ad' }, { th: '\u3164\ufeff' }, { en: 'right \u202eto left' }, { th: 'ก\u200f' }]) assert.equal(why({ key: f.key, ...ok, ...bad }), 'invalid', JSON.stringify(bad));
    assert.equal(why({ key: f.key, en: 'one language only' }), 'invalid');
    if (tok) assert.equal(why({ key: tok.key, en: 'no mark', th: 'ไม่มี' }), 'invalid');
    if (locked) assert.equal(why({ key: locked.key, ...newWords(locked, 1) }), 'locked');
    assert.equal(why({ key: f.key, ...ok }, { schema: 'x' }), 'not a publication from SPINE');
    assert.equal(why({ key: f.key, ...ok }, { nonce: 'x' }), 'no nonce');
    const named = publish(dir, site, pub([{ key: f.key, ...ok }], { by: 'Whoever Pressed Publish' }));
    assert.equal(named.status, 'built');
    for (const [p, x] of snapshot(dir, ['.git'])) assert.ok(p.startsWith('cms/kit/') || !x.includes('Whoever Pressed Publish'), `${p} says who pressed Publish`);
    assert.equal(publish(dir, site, pub([{ key: f.key, ...r.content[f.key] }])).status, 'built');
    const twice = publish(dir, site, pub([{ key: f.key, ...ok }, { key: f.key, ...ok }]));
    assert.equal(twice.status, 'built'); assert.equal(twice.refused[0].reason, 'twice');
    const same = pub([{ key: f.key, ...r.content[f.key] }]);
    assert.equal(publish(dir, site, same).status, 'built');
    const rev = JSON.parse(readFileSync(path.join(dir, 'content', 'manifest.json'), 'utf8')).revision;
    const more = { ...same, changes: [...same.changes, ...(locked ? [{ key: locked.key, ...newWords(locked, 1) }] : []), { key: 'no.such.text', en: 'a', th: 'b' }] }, dup = publish(dir, site, more);
    assert.equal(dup.status, 'duplicate'); assert.deepEqual(dup.published, [f.key]);
    assert.deepEqual(dup.refused.map((x) => x.reason), [...(locked ? ['locked'] : []), 'not_found'], 'what was refused then is said again');
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'content', 'manifest.json'), 'utf8')).revision, rev);
    sameFiles(was, pagesOf(dir), 'after the refusals');
  });
  using('a build that fails, or moves more than the words asked, leaves the website as it was', (dir) => {
    const was = pagesOf(dir), f = open.find((x) => x.langs.length === 2 && !x.tokens), c = [{ key: f.key, ...newWords(f, 1) }];
    // pages a builder makes: it breaks while the words are put in. Pages made by hand: the writing itself breaks
    let calls = 0;
    const page = site.files(dir)[0], half = (d) => { writeFileSync(path.join(d, page), 'half'); throw new Error('no room left'); };
    const breaks = { ...site, build(d) { if (++calls > 1) half(d); site.build(d); }, write(d, ...more) { site.write.call(this, d, ...more); if (calls < 2) half(d); } };
    assert.equal(publish(dir, breaks, pub(c)).status, 'failed');
    sameFiles(was, pagesOf(dir), 'after a failed build');
    const meddles = { ...site, write(d, w, p) { site.write(d, w, p); if (site.meddle) return site.meddle(d); const at = path.join(d, page); writeFileSync(at, readFileSync(at, 'utf8').replace('</main>', '<p>more</p></main>')); } };
    const x = publish(dir, meddles, pub(c));
    assert.equal(x.status, 'failed'); assert.match(x.problems[0], /moved/);
    sameFiles(was, pagesOf(dir), 'after a build that moved more');
  });
  using('the queue: oldest first, an answer each, a broken file answered too', (dir) => {
    const q = path.join(dir, 'q'), out = path.join(dir, 'out'), [f, g] = open.filter((x) => x.langs.length === 2 && !x.tokens);
    mkdirSync(q);
    const a = pub([{ key: f.key, ...newWords(f, 1) }], { at: '2026-01-01T00:00:00Z' }), b = pub([{ key: f.key, ...newWords(f, 2), expect: newWords(f, 1) }, { key: g.key, ...newWords(g, 3) }], { at: '2026-01-02T00:00:00Z' });
    for (const x of [b, a]) writeFileSync(path.join(q, x.nonce + '.json'), JSON.stringify(x));
    writeFileSync(path.join(q, 'f'.repeat(32) + '.json'), '{');
    const done = publishQueue(dir, site, q, out);
    assert.deepEqual(done.map((x) => x.status).sort(), ['built', 'built', 'rejected']);
    assert.deepEqual(site.read(dir).content[f.key], newWords(f, 2));
    assert.equal(readdirSync(out).length, 3);
    const man = JSON.parse(readFileSync(path.join(dir, 'content', 'manifest.json'), 'utf8'));
    assert.deepEqual(man.recent.slice(-2).map((x) => x.nonce), [a.nonce, b.nonce]);
    assert.equal(writeAll(dir, site, site.read(dir)).newRevision, false, 'reading again writes no new revision');
  });
}
