// Publishes what SPINE sends (cms/kit/publish.mjs says how each change is checked and proved):
//   node cms/build.mjs --queue <queue folder> --results <results folder>
//   node cms/build.mjs <publish.json> [result.json]
//   node cms/build.mjs --served <results folder>     is it on the website, as a visitor gets it?
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPublish } from './kit/publish.mjs';
import { site } from './site.mjs';
process.exit(await runPublish(path.resolve(fileURLToPath(new URL('..', import.meta.url))), site, process.argv.slice(2)));
