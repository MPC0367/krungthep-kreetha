// node cms/test.mjs: the kit's checks (cms/kit/test-site.mjs) on a copy of this website. 1/3, 2/3, 3/3: a third of them, so the
// parts can run side by side. They type numbers and a % sign, which this website refuses (site.forbid), so that one rule is
// left out here; the website's source tests it by itself.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testSite } from './kit/test-site.mjs';
import { site } from './site.mjs';

testSite(path.resolve(fileURLToPath(new URL('..', import.meta.url))), { ...site, forbid: [] });
