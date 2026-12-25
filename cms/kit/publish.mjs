// Publishes the changes SPINE sends. Runs on GitHub Actions when SPINE pushes a publication to the cms-inbox branch
// (inbox/queue/<nonce>.json), and by hand the same way.
//
// A change is taken only if its key is a text of the website that may change, every language the text has is given, the
// words pass the checks, and the text on the website is still the one the change was typed on ("expect"); otherwise that
// change is refused, with the reason and the words now on the website. The website is then rebuilt and read back: every
// accepted text must read exactly as sent, every other text must read as before, and nothing but words may have moved on
// any page. If anything else happened, every file goes back to what it was and the publication fails.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkWords, norm } from './words.mjs';
import { PUBLISH, RESULT, manifestOf, writeAll } from './store.mjs';

const MAX = 2 * 1024 * 1024;

/** Every file a build may write, as it is now (pictures, git and the kit's own output left out). */
export function snapshot(root, skip = ['.git', '.github', 'node_modules', '.next', 'out', 'media', 'content', 'img']) {
  const out = new Map();
  (function rec(dir, at) {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f), rel = at ? `${at}/${f}` : f;
      if (statSync(p).isDirectory()) { if (at || !skip.includes(f)) rec(p, rel); }
      else if (/\.(html|js|mjs|css|json|xml|txt|md|webmanifest)$/.test(f)) out.set(rel, readFileSync(p));
    }
  })(root, '');
  return out;
}
export function goBack(root, snap) {
  for (const rel of snapshot(root).keys()) if (!snap.has(rel)) rmSync(path.join(root, rel));
  for (const [rel, bytes] of snap) { const p = path.join(root, rel); if (!existsSync(p) || !readFileSync(p).equals(bytes)) writeFileSync(p, bytes); }
}

export function publish(root, site, inbox) {
  const result = { schema: RESULT, at: new Date().toISOString(), nonce: inbox?.nonce ?? null, status: 'rejected', revision: null, published: [], refused: [], problems: [] };
  if (inbox?.schema !== PUBLISH) result.problems.push('not a publication from SPINE');
  if (!/^[0-9a-f]{32}$/.test(String(inbox?.nonce ?? ''))) result.problems.push('no nonce');
  if (!Array.isArray(inbox?.changes) || !inbox.changes.length) result.problems.push('no changes');
  else if (inbox.changes.length > 300) result.problems.push('more than 300 changes');
  if (result.problems.length) return result;
  const seen = (manifestOf(root).recent ?? []).find((x) => x.nonce === inbox.nonce);
  if (seen) {
    // on the website already, but its answer was lost: say again what was not taken then, with the words there now
    const now = site.read(root), fields = new Map(now.fields.map((f) => [f.key, f])), took = new Set(seen.keys ?? []);
    for (const key of new Set(inbox.changes.map((c) => String(c?.key ?? '')))) {
      const f = fields.get(key);
      if (took.has(key)) continue;
      result.refused.push(!f ? { key, reason: 'not_found' } : f.editable === false ? { key, reason: 'locked', problems: [f.protectReason].filter(Boolean) }
        : { key, reason: 'changed', now: f.type === 'picture' ? { value: now.facts[key] } : now.content[key] });
    }
    return { ...result, status: 'duplicate', revision: seen.revision, published: [...took] };
  }

  const snap = snapshot(root);
  try {
    // a line put into a list by hand, and not read again yet: SPINE's words go where their sentences are now
    say(site.tidy?.(root));
    // the website as its own builder makes it today, so what a later build would change anyway (a show whose date has
    // passed) is never mistaken for a change of this publication
    site.build(root);
    const now = site.read(root), fields = new Map(now.fields.map((f) => [f.key, f]));
    const words = new Map(), pictures = new Map(), refuse = (key, reason, more = {}) => result.refused.push({ key, reason, ...more });
    for (const c of inbox.changes) {
      const key = String(c?.key ?? ''), f = fields.get(key);
      if (!f) { refuse(key, 'not_found'); continue; }
      if (words.has(key) || pictures.has(key)) { refuse(key, 'twice'); continue; }
      if (f.editable === false) { refuse(key, 'locked', { problems: [f.protectReason].filter(Boolean) }); continue; }
      if (f.type === 'picture') {
        const v = String(c.value ?? '').trim(), live = now.facts[key], bad = site.pictureProblem(root, key, v);
        if (bad) { refuse(key, 'invalid', { problems: [bad] }); continue; }
        if (c.expect?.value != null && String(c.expect.value) !== live) { refuse(key, 'changed', { now: { value: live } }); continue; }
        if (v === live) { refuse(key, 'same'); continue; }
        pictures.set(key, v);
        continue;
      }
      const live = now.content[key], problems = [], w = {};
      for (const lang of f.langs) { const p = checkWords(f, lang, c[lang], site); if (p) problems.push(p); else w[lang] = norm(c[lang]); }
      if (problems.length) { refuse(key, 'invalid', { problems }); continue; }
      for (const l of f.langs) if (w[l] === norm(live[l])) w[l] = live[l];
      if (f.langs.some((l) => c.expect?.[l] != null && norm(c.expect[l]) !== norm(live[l]))) { refuse(key, 'changed', { now: Object.fromEntries(f.langs.map((l) => [l, live[l]])) }); continue; }
      if (f.langs.every((l) => w[l] === live[l])) { refuse(key, 'same'); continue; }
      words.set(key, w);
    }
    const keys = [...words.keys(), ...pictures.keys()];
    if (!keys.length) { goBack(root, snap); result.problems.push('none of the changes could be published'); return result; }

    site.write(root, words, pictures, now);
    const after = site.read(root), wrong = [];
    for (const [k, w] of words) for (const [l, v] of Object.entries(w)) if (after.content[k]?.[l] !== v) wrong.push(`${k} (${l})`);
    for (const [k, c] of Object.entries(now.content)) { const w = words.get(k) ?? {}, a = after.content[k]; for (const l of Object.keys(c)) if (!(l in w) && a?.[l] !== c[l]) wrong.push(`${k} (${l}) moved`); }
    for (const k of Object.keys(after.content)) if (!(k in now.content)) wrong.push(`${k} is new`);
    for (const [k, v] of Object.entries(now.facts)) if (after.facts[k] !== (pictures.get(k) ?? v)) wrong.push(`${k} (picture)`);
    // nothing but words moved: each page and shared script, with its words taken out, is what it was
    if (now.files.join() !== after.files.join()) wrong.push('the list of pages moved');
    for (const f of now.files) if (site.shape(root, f, now.source[f]) !== site.shape(root, f, after.source[f])) wrong.push(`${f} moved`);
    if (wrong.length) {
      goBack(root, snap);
      return { ...result, status: 'failed', refused: result.refused, problems: ['the website did not read back as sent: ' + wrong.slice(0, 5).join(', ')] };
    }
    // who pressed Publish is never written down here: every file of the website is public
    const w = writeAll(root, site, after, { publication: { nonce: inbox.nonce, keys } });
    return { ...result, status: 'built', revision: w.revision, published: keys, pages: now.files.filter((f) => now.source[f] !== after.source[f]) };
  } catch (e) {
    goBack(root, snap);
    return { ...result, status: 'failed', problems: ['the website could not be built: ' + String(e?.message ?? e).split('\n')[0].slice(0, 300)] };
  }
}

/** What happened to SPINE's words after somebody changed the content by hand, for the run's own page on GitHub. */
function say(tidied) {
  for (const m of tidied?.moved ?? []) console.log(`SPINE's words went with their sentence: ${m}`);
  for (const g of tidied?.gone ?? []) console.log(`::warning title=Words from SPINE are gone::${g.replace(/%/g, '%25').replace(/\s+/g, ' ')}. The same text was changed by hand since, so the website shows what the file says`);
}

/** Every publication waiting in the queue, oldest first; each answer goes to results/<nonce>.json. */
export function publishQueue(root, site, queueDir, resultsDir) {
  manifestOf(root);   // not readable: stop before anything is answered
  const list = existsSync(queueDir) ? readdirSync(queueDir).filter((f) => /^[0-9a-f]{32}\.json$/.test(f)) : [];
  const items = list.map((f) => {
    try {
      const text = readFileSync(path.join(queueDir, f), 'utf8');
      if (text.length > MAX) throw new Error('larger than 2 MB');
      const j = JSON.parse(text);
      if (j.nonce !== f.slice(0, 32)) throw new Error('its file name is not its nonce');
      return { f, j };
    } catch (e) { return { f, error: String(e.message ?? e) }; }
  }), when = (it) => (typeof it.j?.at === 'string' ? it.j.at : '');
  items.sort((a, b) => when(a).localeCompare(when(b)) || a.f.localeCompare(b.f));
  mkdirSync(resultsDir, { recursive: true });
  const unread = (it, e) => ({ schema: RESULT, at: new Date().toISOString(), nonce: it.f.slice(0, 32), status: 'rejected', problems: ['could not read the publication: ' + e] });
  return items.map((it) => {
    let r;   // one file nobody can read never holds back the others
    try { r = it.error ? unread(it, it.error) : publish(root, site, it.j); } catch (e) { r = unread(it, String(e?.message ?? e).slice(0, 300)); }
    writeFileSync(path.join(resultsDir, it.f), JSON.stringify(r, null, 1) + '\n');
    return { file: it.f, status: r.status, revision: r.revision ?? null, published: r.published?.length ?? 0 };
  });
}

/** Does the website itself, as a visitor gets it, have every publication these answers say is on main? Its own list names them. */
export async function served(site, resultsDir) {
  const want = readdirSync(resultsDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(resultsDir, f), 'utf8'))).filter((r) => /^(built|duplicate)$/.test(r.status)).map((r) => r.nonce);
  try {
    const at = new URL('content/manifest.json', process.env.SITE_URL || site.url);
    at.searchParams.set('n', String(Date.now()));   // past every cache on the way
    const r = await fetch(at, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!r.ok) return false;
    const has = new Set((await r.json()).recent.map((x) => x.nonce));
    return want.every((n) => has.has(n));
  } catch { return false; }
}

/** node cms/build.mjs --queue <queue folder> --results <results folder>, or node cms/build.mjs <publish.json> [result.json],
 *  or node cms/build.mjs --served <results folder>: ends well only when the website shows those publications. */
export async function runPublish(root, site, args) {
  if (args[0] === '--served') return (await served(site, path.resolve(args[1]))) ? 0 : 1;
  if (args[0] === '--queue') {
    const done = publishQueue(root, site, path.resolve(args[1]), path.resolve(args[3] ?? path.join(args[1], '..', 'results')));
    console.log(JSON.stringify(done, null, 1));
    const built = done.filter((d) => d.status === 'built');
    if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `changed=${built.length > 0}\nrevision=${built.at(-1)?.revision ?? ''}\n`, { flag: 'a' });
    return 0;
  }
  let r;
  try {
    const text = readFileSync(args[0], 'utf8');
    if (text.length > MAX) throw new Error('larger than 2 MB');
    r = publish(root, site, JSON.parse(text));
  } catch (e) { r = { schema: RESULT, at: new Date().toISOString(), status: 'rejected', problems: ['could not read the publication: ' + String(e.message ?? e)] }; }
  if (args[1]) writeFileSync(args[1], JSON.stringify(r, null, 1) + '\n');
  console.log(JSON.stringify({ ...r, published: r.published?.length ?? 0 }, null, 1));
  return r.status === 'built' || r.status === 'duplicate' ? 0 : 1;
}

/** node cms/extract.mjs [--write]: the texts as they are on the pages now. --write also lets words typed in SPINE follow
 *  their sentence when somebody put a line into a list by hand, and forgets those whose text was changed by hand since. */
export function runExtract(root, site, args) {
  if (args.includes('--write')) say(site.tidy?.(root));
  const r = site.read(root), texts = r.fields.filter((f) => f.type !== 'picture'), open = texts.filter((f) => f.editable !== false);
  console.log(`${r.pages.length} pages, ${texts.length} texts (${open.length} can be changed in SPINE, ${texts.length - open.length} are locked), ${r.fields.length - texts.length} photographs`);
  if (args.includes('--write')) console.log(writeAll(root, site, r));
  return 0;
}
