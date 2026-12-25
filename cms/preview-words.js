/* O2: SPINE's preview for a website whose pages carry no keys (Next.js). Loaded only when a page is opened as
   ?spine-preview=1 inside SPINE's Website > Texts. SPINE sends the drafts and the text being typed; they are shown here,
   in this frame only, and nothing is saved or sent anywhere. Each text is found by the words it has now, inside the part of
   the page the list gives it (scope). What this website needs is said before this, by cms/spine-preview.js (window.SPINE_SITE):
     hide   what stays out of the way (an opening film, a cookie question), as a selector
     show   function (element): brings a closed panel into view, or closes one that is no longer needed
     find   function (key): asked when a text is nowhere on the page yet; makes the page show it, and answers true
     fills  { course: '.+?' }: what a mark like {course} can stand for, as a pattern; without it, anything
     rare   the keys (a pattern) of texts that only show now and then, and may say the same as the text that shows otherwise
            ("only one is shown"): such a text is never pointed at in the other's place */
(function () {
  'use strict';
  var ORIGINS = ['https://spine.o2-designstudio.com', 'http://127.0.0.1:4400', 'http://localhost:4400', 'http://127.0.0.1:4410', 'http://localhost:4410'];
  var d = document, me = d.currentScript, site = window.SPINE_SITE || {}, from = null, drafts = {}, places = [], known = new Map(), seen = new WeakMap(), observer = null, focused = null;
  if (window.parent === window || !me) return;
  var home = new URL('../', me.src).href, lang = (d.documentElement.lang || 'en').slice(0, 2);
  var st = d.createElement('style');
  st.textContent = (site.hide ? site.hide + '{display:none!important}' : '') + '[data-spine-focus]{outline:3px solid #e0262b!important;outline-offset:3px!important;border-radius:2px}';
  d.head.appendChild(st);
  var ATTRS = ['aria-label', 'alt', 'placeholder', 'title'], tidy = function (s) { return String(s).replace(/\u200b/g, '').replace(/\s+/g, ' ').trim(); };
  var get = function (json) { return fetch(home + json, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(json); return r.json(); }); };

  /* what a mark can stand for: "Call {phone}" is not "Call the resort", and "Reserve {course}" is not "Reserve a seat" */
  var fills = { phone: '[+(]?\\d.*?' };
  ['count', 'n', 'pct', 'year', 'time', 'date', 'rating', 'scale'].forEach(function (m) { fills[m] = '.*?\\d.*?'; });
  for (var m in site.fills) fills[m] = site.fills[m];

  /* words written for the middle of a sentence, on a page that gives them a capital */
  function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function big(p) { if (upper(p.words) === p.words) return null; var q = {}; for (var k in p) q[k] = p[k]; q.words = upper(p.words); q.big = true; return q; }
  /* the texts of this language, by their words: "Reserve {course}" is found as whatever the page put in its place */
  function learn(fields, content) {
    fields.forEach(function (f) {
      var w = (content[f.key] || {})[lang] || (f.langs.length === 1 ? (content[f.key] || {}).en : null);
      if (!w) return;
      var p = { key: f.key, scope: f.scope || null, own: !!f.paths && f.paths[lang] === location.pathname, words: tidy(w), tokens: f.tokens || [], re: null };
      if (p.tokens.length) { var marks = []; p.re = new RegExp('^' + p.words.split(/(\{[^{}]*\})/).map(function (x) { if (/^\{[^{}]*\}$/.test(x)) { marks.push(x); return '(' + (fills[x.slice(1, -1)] || '.+?') + ')'; } return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('') + '$'); p.marks = marks; p.said = p.words.replace(/\{[^{}]*\}/g, '').length; places.push(p); }
      else [p, big(p)].forEach(function (p) { if (!p) return; if (!known.has(p.words)) known.set(p.words, []); known.get(p.words).push(p); });
    });
  }
  /* which text these words are, here: its own page first, then the closest part (filled: only texts with something filled in) */
  function which(words, el, filled) {
    var w = tidy(words), fits = function (p) { return !p.scope || el.closest(p.scope); };
    var rank = function (p) { for (var n = (p.own ? 1000 : 0) - (p.big ? 0.5 : 0) - (site.rare && site.rare.test(p.key) ? 5000 : 0), x = p.scope && el.closest(p.scope); x; x = x.parentElement) n++; return n; };
    var all = (filled ? places.filter(function (p) { return p.re.test(w); }) : known.get(w) || []).filter(fits);
    all.sort(function (a, b) { return filled && a.words !== b.words ? (b.own - a.own) || (b.said - a.said) : rank(b) - rank(a); });
    if (!all.length) return null;
    return { p: all[0], also: all.slice(1).filter(function (p) { return p.words === all[0].words; }).map(function (p) { return p.key; }), vals: filled ? all[0].re.exec(w).slice(1) : [] };
  }
  /* A text is one piece of the page, or a run of pieces: an italic word, a link inside a sentence and a Thai phrase each stand
     in an element of their own. The run is looked for inside the closest block (paragraph, heading, button, list item). */
  var BLOCK = 'p,h1,h2,h3,h4,h5,h6,li,dt,dd,button,label,legend,summary,option,figcaption,caption,blockquote,td,th,div,section,article,header,footer,nav,main,aside,ul,ol,dl,table,tr,form,fieldset,figure,dialog,body', KEPT = 'em,i,strong,b,a', RUN = 60;
  var uses = [];
  /* the new words over the pieces: an italic word or a link stays where it is while the words still have it */
  function oneLine(n) { return /nowrap/.test(getComputedStyle(n.parentElement).whiteSpace); }
  function spread(words, was, nodes, block) {
    var out = nodes.map(function () { return ''; }), at = 0, free = -1, last;
    if (nodes.length === 1) return [words];
    nodes.forEach(function (n, i) {
      var k = n.parentElement.closest(KEPT), kept = !!k && k !== block && block.contains(k), piece = tidy(was[i]), p = kept && piece ? words.indexOf(piece, at) : -1;
      /* not into a word the page keeps on one line, if another piece is there: it would look cut, and on the website it is not */
      if (p < 0) { if (!kept && piece && (free < 0 || (oneLine(nodes[free]) && !oneLine(n)))) free = i; return; }
      out[free < 0 ? i : free] += words.slice(at, p); out[i] += piece; at = p + piece.length; free = -1;
    });
    if (at < words.length) {
      last = free;
      if (last < 0) for (last = nodes.length - 1; last > 0 && !out[last]; last--);
      out[last] += words.slice(at);
    }
    return out;
  }
  function live(u) { return !u.gone && u.el.isConnected && (u.attr || u.nodes[0].isConnected); }
  /* two texts may say the same. A place belongs to the text that fits it best; another with the same words is taken to stand
     there only while it has no place of its own on this page */
  function lent(k) { return !(site.rare && site.rare.test(k)) && !uses.some(function (u) { return u.key === k && live(u); }); }
  function put(u) {
    var w = [u.key].concat(u.also).filter(function (k) { return typeof drafts[k] === 'string' && (k === u.key || lent(k)); }).map(function (k) { return drafts[k]; })[0], v = u.was;
    if (typeof w === 'string') {
      (u.p.marks || []).forEach(function (m, i) { w = w.split(m).join(u.vals[i]); });
      if (u.p.big) w = upper(w);
      v = u.attr ? [w] : spread(w, u.was, u.nodes, u.block);
      v[0] = u.lead + v[0]; v[v.length - 1] += u.trail;
    }
    v.forEach(function (x, i) {
      if (u.now[i] === x) return;
      u.now[i] = x;
      if (u.attr) u.el.setAttribute(u.attr, x); else u.nodes[i].nodeValue = x;
    });
  }
  function keep(hit, words, more) {
    var u = { key: hit.p.key, also: hit.also, p: hit.p, vals: hit.vals, was: words, now: words.slice(), lead: /^\s*/.exec(words[0])[0], trail: /\s*$/.exec(words[words.length - 1])[0] };
    for (var k in more) u[k] = more[k];
    uses.push(u);
    return u;
  }
  function useAttr(el, attr) {
    var words = el.getAttribute(attr), mine = seen.get(el) || {}, old = mine[attr], hit;
    if (!words || !/\S/.test(words) || (old && old.now[0] === words)) return;
    if (old) old.gone = true;
    delete mine[attr];
    hit = which(words, el) || which(words, el, true);
    if (hit) { mine[attr] = keep(hit, [words], { el: el, attr: attr }); put(mine[attr]); }
    seen.set(el, mine);
  }
  /* seen.get(a piece) = { u: the text it belongs to, i: its place there }, or { plain: words that are no text of the list } */
  function ours(n) { var r = seen.get(n); return !!r && (r.u ? r.u.now[r.i] : r.plain) === n.nodeValue; }
  function wordsOf(n) { var r = seen.get(n); return r && r.u && ours(n) ? r.u.was[r.i] : n.nodeValue; }
  function skip(n) { return /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.tagName); }
  function readBlock(block) {
    var t = d.createTreeWalker(block, 5, { acceptNode: function (n) { return n.nodeType === 3 ? 1 : skip(n) || n.matches(BLOCK) ? 2 : 3; } }), nodes = [], n, i, j, k, hit, h, u;
    while ((n = t.nextNode())) nodes.push(n);
    var before = seen.get(block) || {};
    if (before.nodes && before.nodes.length === nodes.length && nodes.every(function (x, i) { return before.nodes[i] === x && ours(x); })) return;
    var was = nodes.map(wordsOf), full = function (i) { return !!tidy(was[i]); }, say = function (i, j) { return was.slice(i, j + 1).join(''); };
    var near = function (i, j) { if (i === j) return nodes[i].parentElement; var r = d.createRange(); r.setStart(nodes[i], 0); r.setEnd(nodes[j], 0); var c = r.commonAncestorContainer; return c.nodeType === 1 ? c : c.parentElement; };
    nodes.concat(before.nodes || []).forEach(function (x) { var r = seen.get(x); if (r && r.u) r.u.gone = true; });
    /* sentences of this page with something filled in; then whole texts, the longest run first; then what else has something filled in */
    var taken = [], free = function (i, j) { for (; i <= j; i++) if (taken[i]) return false; return true; };
    var take = function (i, j, hit) { for (var n = i; n <= j; n++) taken[n] = { i: i, k: j, hit: hit }; };
    var filled = function (own) {
      for (var i = 0; i < nodes.length; i++) if (full(i)) for (var j = i, best = null, at = 0, h; j <= Math.min(nodes.length - 1, i + RUN) && free(i, j); j++) {
        if (full(j) && (h = which(say(i, j), near(i, j), true)) && (!own || (h.p.own && h.p.said > 2 && !((which(say(i, j), near(i, j)) || { p: {} }).p.own) && h.vals.every(function (v) { return v.length < 60; }))) && (!best || (h.p.own - best.p.own || h.p.said - best.p.said) > 0)) { best = h; at = j; }
        if (best && (j === Math.min(nodes.length - 1, i + RUN) || !free(i, j + 1))) { take(i, at, best); break; }
      }
    };
    filled(true);
    for (i = 0; i < nodes.length; i++) if (full(i)) for (j = Math.min(nodes.length - 1, i + RUN); j >= i; j--) if (full(j) && free(i, j) && (hit = which(say(i, j), near(i, j)))) {
      h = hit.p.own ? null : which(say(i, j), near(i, j), true); take(i, j, h && h.p.own ? h : hit); break;
    }
    filled(false);
    for (i = 0; i < nodes.length; i++) {
      if (!taken[i]) { if (nodes[i].nodeValue !== was[i]) nodes[i].nodeValue = was[i]; seen.set(nodes[i], { plain: was[i] }); continue; }
      k = taken[i].k; u = keep(taken[i].hit, was.slice(i, k + 1), { nodes: nodes.slice(i, k + 1), block: block, el: near(i, k) });
      u.now = u.nodes.map(function (x) { return x.nodeValue; });
      u.nodes.forEach(function (x, at) { seen.set(x, { u: u, i: at }); });
      put(u); i = k;
    }
    before.nodes = nodes; seen.set(block, before);
  }
  function scan(root) {
    var blocks = new Set(), n, i, t;
    var add = function (n) { var p = n.parentElement && !n.parentElement.closest('script,style,noscript') && n.parentElement.closest(BLOCK); if (p) blocks.add(p); };
    if (root.nodeType === 3) add(root);
    if (root.nodeType === 1 && !skip(root)) {
      t = d.createTreeWalker(root, 5, { acceptNode: function (n) { return n.nodeType === 1 && skip(n) ? 2 : 1; } });
      for (n = root; n; n = t.nextNode()) {
        if (n.nodeType === 3) add(n);
        else for (i = 0; i < ATTRS.length; i++) if (n.hasAttribute(ATTRS[i])) useAttr(n, ATTRS[i]);
      }
    }
    blocks.forEach(readBlock);
  }
  /* on show: 2 = plainly, 1 = only for the eye (a label a screen reader hears elsewhere), 0 = not */
  function visible(el) {
    var b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (b.width <= 2 || b.height <= 2 || cs.visibility === 'hidden' || el.closest('[hidden],[inert],dialog:not([open]),details:not([open]) > :not(summary)')) return 0;
    if (!el.closest('[aria-hidden="true"]')) return 2;
    return el.checkVisibility && el.checkVisibility({ opacityProperty: true }) ? 1 : 0;
  }
  function box(u) { return u.el.tagName === 'OPTION' ? u.el.closest('select') : u.el; }
  function here(key) {
    var own = uses.filter(function (u) { return u.key === key && live(u); });
    return own.length || !lent(key) ? own : uses.filter(function (u) { return u.also.indexOf(key) >= 0 && live(u); });
  }
  function mark(key) {
    var old = d.querySelectorAll('[data-spine-focus]'), all = here(key), i, hit = null;
    for (i = 0; i < old.length; i++) old[i].removeAttribute('data-spine-focus');
    all.sort(function (a, b) { return !!a.attr - !!b.attr; });   /* words to be read before a label only a screen reader says */
    for (var least = 2; least && !hit; least--) for (i = 0; i < all.length && !hit; i++) if (visible(box(all[i])) >= least) hit = all[i];
    return { hit: hit, first: hit || all[0] || null };
  }
  function focusOn(key) {
    var again = focused === key; focused = key;
    var r = mark(key || '');
    if (!key) return;
    if (!r.first && site.find && site.find(key)) { setTimeout(function () { if (focused === key) finish(mark(key), false); }, 450); return; }
    if (!r.hit && r.first && site.show) { site.show(r.first.el); setTimeout(function () { if (focused === key) finish(mark(key), false); }, 450); return; }
    if (r.hit && site.show) site.show(r.hit.el);
    finish(r, again);
    function finish(r, quiet) {
      if (r.hit) { box(r.hit).setAttribute('data-spine-focus', ''); if (!quiet) box(r.hit).scrollIntoView({ block: 'center', behavior: 'instant' }); }
      if (from) parent.postMessage({ type: 'spine:focus', key: key, found: !!r.first, shown: !!r.hit }, from);
    }
  }
  function begin() {
    window.addEventListener('message', function (e) {
      if (e.source !== parent || ORIGINS.indexOf(e.origin) < 0) return;
      var m = e.data || {}, content = m.content || {}, next = {}, k;
      if (m.type !== 'spine:preview') return;
      from = e.origin;
      for (k in content) if (/^[A-Za-z0-9._-]{1,120}$/.test(k) && content[k] && typeof content[k][lang] === 'string') next[k] = content[k][lang];
      drafts = next;
      uses = uses.filter(function (u) { return !u.gone; });
      uses.forEach(put);
      focusOn(typeof m.focus === 'string' ? m.focus : null);
    });
    scan(d.body);
    observer = new MutationObserver(function (list) {
      list.forEach(function (m) { if (m.type === 'childList') m.addedNodes.forEach(scan); else if (m.type === 'attributes') useAttr(m.target, m.attributeName); else scan(m.target); });
      uses.forEach(function (u) { if (u.also.length && live(u)) put(u); });   /* a text may have got a place of its own just now */
    });
    observer.observe(d.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    parent.postMessage({ type: 'spine:ready' }, '*');
  }
  /* once the page has taken over its own markup (React), so nothing here is mistaken for a fault of the page */
  function settled(then, left) {
    var el = d.querySelector('main') || d.body, own = Object.keys(el).some(function (k) { return k.indexOf('__react') === 0; });
    if (d.readyState === 'complete' && (own || left <= 0)) setTimeout(then, 120); else setTimeout(function () { settled(then, left - 1); }, 60);
  }
  Promise.all([get('cms/registry.json'), get('content/manifest.json').then(function (m) { return get(m.url); })])
    .then(function (x) { learn(x[0].fields, x[1].content); }, function () { /* without the list the page is still shown */ })
    .then(function () { settled(begin, 120); });
})();
