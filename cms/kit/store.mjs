// What SPINE reads from a website: cms/registry.json (every text and photograph, where it is and how it may change),
// content/r<N>.json (all the words of one revision) and content/manifest.json (which revision is on the website now, and
// the publications already taken). A new revision is written only when a word or a photograph changed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const canonical = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));

export function manifestOf(root) {
  const at = path.join(root, 'content', 'manifest.json');
  if (!existsSync(at)) return { revision: 0, recent: [] };
  // there but not readable (marks a merge left in it): stop. Counting from 1 again would write over content/r1.json
  let man = null;
  try { man = JSON.parse(readFileSync(at, 'utf8')); } catch { /* said below */ }
  if (!Number.isInteger(man?.revision) || !Array.isArray(man.recent ?? [])) throw new Error('content/manifest.json cannot be read. Put it right by hand; nothing is published until then');
  return man;
}

/** The name of a publication and of its answer. The registry says which one this website takes, and SPINE sends that one. */
export const PUBLISH = 'spine.publish/1', RESULT = 'spine.publish-result/1';

/** How long each text could be so far. A limit never shrinks: a paragraph made short can always be made long again. */
export function limitsOf(root) {
  try { return new Map(JSON.parse(readFileSync(path.join(root, 'cms', 'registry.json'), 'utf8')).fields.map((f) => [f.key, f.maxLen ?? 0])); } catch { return new Map(); }
}

/** Write the registry and, when something changed (or a publication asks), a new revision. r: what site.read() gives. */
export function writeAll(root, site, r, { publication = null, at = new Date().toISOString() } = {}) {
  mkdirSync(path.join(root, 'content'), { recursive: true });
  const regPath = path.join(root, 'cms', 'registry.json');
  const regText = JSON.stringify({ schema: site.schema, publish: PUBLISH, pages: r.pages, fields: r.fields }) + '\n';
  const regChanged = !existsSync(regPath) || readFileSync(regPath, 'utf8') !== regText;
  if (regChanged) writeFileSync(regPath, regText);
  const man = manifestOf(root), facts = r.facts ?? {};
  const hash = sha(canonical({ content: r.content, facts }));
  if (man.contentHash === hash && !publication) return { regChanged, revision: man.revision, newRevision: false };
  const revision = (man.revision || 0) + 1;
  writeFileSync(path.join(root, 'content', `r${revision}.json`), JSON.stringify({ schema: site.schema, revision, publishedAt: at, contentHash: hash, publication, content: r.content, facts }) + '\n');
  const recent = [...(man.recent ?? []), ...(publication ? [{ revision, nonce: publication.nonce, at, keys: publication.keys }] : [])].slice(-500);
  writeFileSync(path.join(root, 'content', 'manifest.json'), JSON.stringify({ schema: site.schema, revision, url: `content/r${revision}.json`, publishedAt: at, contentHash: hash, recent }, null, 1) + '\n');
  return { regChanged, revision, newRevision: true };
}
