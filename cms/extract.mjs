// What SPINE reads: every text and photograph of this website, as the pages are now.
//   node cms/extract.mjs            says what it found
//   node cms/extract.mjs --write    writes cms/registry.json, and a new revision in content/ when a word changed
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runExtract } from './kit/publish.mjs';
import { site } from './site.mjs';
process.exit(runExtract(path.resolve(fileURLToPath(new URL('..', import.meta.url))), site, process.argv.slice(2)));
