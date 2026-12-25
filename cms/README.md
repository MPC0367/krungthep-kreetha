# This website's texts in SPINE

SPINE (O2's back office) has a page, Website > Texts, where some of this website's sentences are changed in English and
Thai. This folder is the website's side of it. No page loads it, except inside SPINE's own preview.

## Who changes what

| | Where the words go |
|---|---|
| **SPINE** | Its change arrives on the branch `cms-inbox`. The workflow there puts the new words on the English and Thai pages, reads every page back, writes them in `cms/texts.json` and commits to `main`. If anything but the asked words moved, nothing is published. SPINE is told only when the website itself shows the words, usually after two or three minutes. If something fails, the run is red, nothing is told and the change waits: press Re-run when the cause is gone. |
| **O2, by hand** | `node scripts/push-pages.mjs "What changed"` in the website's source, on O2's computer. It takes the newest `main` first, builds the pages, lays `cms/texts.json` over them and pushes. If SPINE published meanwhile, it does the last part again. |

Chinese and Japanese pages keep their own words. SPINE cannot change them, so facts, prices, hours, names and rules are locked
there: O2 changes those in all four languages at once.

## For whoever edits this website by hand

- **Publish only with `scripts/push-pages.mjs`** from the released source. A change made straight on GitHub is lost at the next hand
  publish.
- **A check before every push** stops an older copy of the script, a part of the website, and anything that would drop SPINE's words.
  A new clone of this repository gets that check by running the script once.
- **A sentence rewritten in the source is a new text.** It is locked until somebody has read it: put it in
  `scripts/texts/read.json`, under `open` or `ask`. The publish stops and names an entry that is not on the website any more.
- **If SPINE had changed that sentence**, the publish stops and shows SPINE's words. Put the ones that should stay into the source, and
  then let the old entry go by name: `--let-go <key>`. It prints what it drops.
- To see the pages with SPINE's words without publishing: `node scripts/push-pages.mjs --no-push`, then look at the checkout. It
  prints the command that puts the checkout back.
- Two texts whose published words are the same show each other's draft in SPINE's preview. The website itself is right.

## The files

| | |
|---|---|
| `texts.json` | The words typed in SPINE, each beside what the source said. The one list both ways of publishing use. |
| `registry.json`, `../content/` | What SPINE reads: every listed text, whether it may change and why not, and every revision. |
| `places.json` | Where each text stands on the pages. |
| `pages.mjs`, `site.mjs` | This website's part: finding a text on a page and changing it in place. |
| `kit/`, `build.mjs`, `extract.mjs`, `cms-inbox/` | The same for every O2 website. `cms-inbox/` is what the branch of that name holds. |
| `never.mjs` | What a text typed in SPINE may not say: figures, prices, hours, who may play, booking, green speed, addresses, however they are typed. |
| `preview-words.js`, `spine-preview.js` | SPINE's preview: shows the words being typed, inside SPINE's frame only. One line at the end of `assets/js/app.js` loads them there. |
| `test.mjs` | `node cms/test.mjs`: the checks, on a copy. Node 24, nothing to install. |

There is no workflow on `main`: these pages change only through SPINE's workflow and O2's hand publish, and both write the list
themselves.

`registry.json`, `places.json`, `texts.json` and `content/` are written by the tools, never by hand. They are public, like
everything here: nothing private belongs in a reason or a label, and nobody's name goes in with a publication.

## The way back

One way, at any time:

1. Disconnect Texts in SPINE, and take away what still waits in `inbox/queue` on `cms-inbox`.
2. In the website's source: `node scripts/push-pages.mjs --without-texts "Texts out of SPINE"`. It publishes the pages as the source says
   them, without `cms/`, `content/`, `.gitattributes` and the line in `app.js`, and prints the words typed in SPINE that go with them.
   Words that should stay go into the source first.

After it, publish with `--without-texts`, until `--first-texts` starts the list again.
