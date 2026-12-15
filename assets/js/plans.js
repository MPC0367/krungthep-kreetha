// The course and facilities plans (src/build/plans.mjs): a live satellite base under the outlines (with the
// drawn plan kept whenever the imagery cannot load), a readout that follows the pointer and keyboard
// focus, the tee choice, zoom for small screens (the plan grows and pans sideways, so vertical page
// scroll is never taken over), the members clubhouse for signed-in members, and the zoom, position and
// hole put back after the browser's Back button.
const html = document.documentElement;
const lang = html.lang || "en";
const STEPS = [1, 1.6, 2.4, 3.2];
const fmt = (n) => Number(n).toLocaleString("en-US");
const pad2 = (n) => String(n).padStart(2, "0");
const wentBack = (() => { try { return performance.getEntriesByType("navigation")[0]?.type === "back_forward"; } catch { return false; } })();

document.querySelectorAll("[data-plan]").forEach(setup);

function setup(fig) {
  const kind = fig.dataset.plan;
  const view = fig.querySelector("[data-plan-view]"), stage = fig.querySelector("[data-plan-stage]"), svg = fig.querySelector("svg");
  const read = fig.querySelector("[data-plan-readout]");
  const vb = svg.viewBox.baseVal, slice = /slice/.test(svg.getAttribute("preserveAspectRatio") || "");
  const KEY = `kk.plan.${kind}`;
  const items = () => [...fig.querySelectorAll(kind === "course" ? "a.kp-hole" : "a.kp-fac")];

  let z = 0;
  // Numerals and letters keep their size on screen whatever the plan's scale (--k = plan units per pixel).
  const fit = () => {
    const r = svg.getBoundingClientRect(); if (!r.width || !r.height) return;
    const s = slice ? Math.max(r.width / vb.width, r.height / vb.height) : Math.min(r.width / vb.width, r.height / vb.height);
    svg.style.setProperty("--k", (1 / s).toFixed(3));
    const fs = kind === "course" ? (r.width < 480 ? 13 : r.width < 760 ? 16 : 20) : (r.width < 480 ? 16 : 21);
    svg.style.setProperty("--kp-fs", Math.round(fs * Math.min(1.25, Math.pow(STEPS[z] || 1, 0.25))));
  };
  if ("ResizeObserver" in window) new ResizeObserver(fit).observe(svg);
  fit();

  // ---------------------------------------------------------------- zoom
  const zoomBtns = fig.querySelectorAll("[data-zoom]");
  const syncButtons = () => zoomBtns.forEach((b) => { b.disabled = b.dataset.zoom === "in" ? z === STEPS.length - 1 : z === 0; });
  function setZoom(nz, keep) {
    nz = Math.max(0, Math.min(STEPS.length - 1, nz)); if (nz === z) return;
    const before = stage.getBoundingClientRect(), vr = view.getBoundingClientRect();
    // Keep one point of the plan still: the given one, or the middle of the part on screen.
    const top = Math.max(vr.top, 0), bottom = Math.min(vr.bottom, innerHeight);
    const fx = keep ? keep[0] : (vr.left + vr.width / 2 - before.left) / before.width;
    const fy = keep ? keep[1] : ((top + bottom) / 2 - before.top) / before.height;
    const screenY = before.top + fy * before.height;
    z = nz; stage.style.setProperty("--z", STEPS[z]); view.classList.toggle("is-zoomed", z > 0);
    const after = stage.getBoundingClientRect();
    view.scrollLeft = fx * after.width - vr.width / 2;
    const dy = after.top + fy * after.height - screenY;
    if (Math.abs(dy) > 1) window.scrollBy({ top: dy, left: 0, behavior: "instant" });
    syncButtons(); fit();
  }
  zoomBtns.forEach((b) => b.addEventListener("click", () => setZoom(b.dataset.zoom === "reset" ? 0 : z + (b.dataset.zoom === "in" ? 1 : -1))));
  syncButtons();
  // A focused hole or place is brought into view when the plan is zoomed.
  fig.addEventListener("focusin", (e) => {
    const a = e.target.closest?.("a.kp-hole, a.kp-fac"); if (!a || !z) return;
    const r = a.getBoundingClientRect(), vr = view.getBoundingClientRect();
    if (r.left < vr.left || r.right > vr.right) view.scrollLeft += (r.left + r.width / 2) - (vr.left + vr.width / 2);
  });

  // ---------------------------------------------------------------- readout
  let current = null;
  const q = (k) => read?.querySelector(`[data-r="${k}"]`);
  const show = kind === "course" ? courseReadout(fig, q) : facilitiesReadout(fig, q);
  function set(a) {
    current = a || null;
    items().forEach((x) => x.classList.toggle("is-on", x === current));
    if (read) { read.dataset.state = current ? "hole" : "course"; show(current); }
    fig.ownerDocument.querySelectorAll("[data-plan-dir] li").forEach((li) => li.classList.toggle("is-on", !!current && li.dataset.fac === current.dataset.fac));
  }
  fig.addEventListener("pointerover", (e) => { const a = e.target.closest?.("a.kp-hole, a.kp-fac"); if (a && a !== current) set(a); });
  svg.addEventListener("pointerleave", () => { const f = document.activeElement?.closest?.("a.kp-hole, a.kp-fac"); set(f && fig.contains(f) ? f : null); });
  fig.addEventListener("focusin", (e) => { const a = e.target.closest?.("a.kp-hole, a.kp-fac"); if (a) set(a); });
  fig.addEventListener("focusout", (e) => { if (!fig.contains(e.relatedTarget)) set(null); });
  fig._planSet = set; fig._planShowAgain = () => show(current);

  // The directory under the facilities plan lights its place on the plan.
  const dir = document.querySelector("[data-plan-dir]");
  if (kind === "facilities" && dir) {
    const find = (li) => items().find((a) => a.dataset.fac === li?.dataset.fac) || null;
    dir.addEventListener("pointerover", (e) => { const li = e.target.closest("li"); if (li) set(find(li)); });
    dir.addEventListener("pointerleave", () => set(null));
    dir.addEventListener("focusin", (e) => set(find(e.target.closest("li"))));
    dir.addEventListener("focusout", (e) => { if (!dir.contains(e.relatedTarget)) set(null); });
  }

  const sat = satellite(fig, svg, view, kind === "facilities" ? { min: 18, max: 19, base: 18 } : { min: 16, max: 18 });
  zoomBtns.forEach((b) => b.addEventListener("click", () => sat.refresh()));
  if (kind === "course") teeChoice(fig, set, () => current);
  if (kind === "facilities") membersLayer(fig, items, set);

  // ---------------------------------------------------------------- Back restores zoom, position and choice
  fig.addEventListener("click", (e) => {
    const a = e.target.closest("a.kp-hole, a.kp-fac"); if (!a) return;
    try { sessionStorage.setItem(KEY, JSON.stringify({ z, sl: view.scrollLeft, id: a.dataset.n || a.dataset.fac, at: Date.now() })); } catch {}
  });
  if (wentBack) {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (s && Date.now() - s.at < 30 * 60e3) {
        if (s.z) { z = Math.min(s.z, STEPS.length - 1); stage.style.setProperty("--z", STEPS[z]); view.classList.add("is-zoomed"); syncButtons(); fit(); requestAnimationFrame(() => { view.scrollLeft = s.sl; }); }
        const a = items().find((x) => (x.dataset.n || x.dataset.fac) === String(s.id));
        if (a) { a.focus({ preventScroll: true }); set(a); }
      }
    } catch {}
  }
}

// The course readout: the whole course by default, a hole under the pointer or focus.
function courseReadout(fig, q) {
  const totals = fig.dataset.totals.split(" "), out = fig.dataset.out.split(" "), inn = fig.dataset.in.split(" ");
  const par0 = q("par").textContent;
  return (a) => {
    const t = Number(fig.dataset.teeChoice || 0);
    if (!a) {
      q("n").textContent = "18"; q("par").textContent = par0; q("third").textContent = `${fmt(out[t])} / ${fmt(inn[t])}`;
      totals.forEach((y, i) => { const el = q(`y${i}`); if (el) el.textContent = fmt(y); });
      return;
    }
    q("n").textContent = pad2(a.dataset.n); q("par").textContent = a.dataset.par; q("third").textContent = a.dataset.si;
    a.dataset.yards.split(" ").forEach((y, i) => { const el = q(`y${i}`); if (el) el.textContent = fmt(y); });
  };
}

// Tee choice: the readout, the colour dot and every hole's accessible name follow it.
function teeChoice(fig, set, current) {
  const tpl = fig.dataset.label || "Hole {n}, par {p}, {y} yards";
  const btns = [...fig.querySelectorAll("[data-tee]")];
  const apply = (i) => {
    fig.dataset.teeChoice = i;
    btns.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    fig.querySelectorAll("a.kp-hole").forEach((a) => a.setAttribute("aria-label", tpl.replace("{n}", a.dataset.n).replace("{p}", a.dataset.par).replace("{y}", a.dataset.yards.split(" ")[i])));
    set(current());
  };
  btns.forEach((b, i) => b.addEventListener("click", () => { apply(i); try { sessionStorage.setItem("kk.planTee", String(i)); } catch {} }));
  let saved = 0; try { saved = Number(sessionStorage.getItem("kk.planTee") || 0); } catch {}
  if (saved > 0 && saved < btns.length) apply(saved); else fig.dataset.teeChoice = 0;
}

// The facilities readout: the key by default, then the place's letter, name and line from the directory.
function facilitiesReadout(fig, q) {
  return (a) => {
    if (!a) return;
    const li = document.querySelector(`[data-plan-dir] li[data-fac="${a.dataset.fac}"]`);
    q("n").textContent = li?.querySelector(".kp-dir-letter")?.textContent || "";
    q("name").textContent = li?.querySelector("a")?.textContent || a.getAttribute("aria-label") || "";
    q("desc").textContent = li?.querySelector("p")?.textContent || "";
  };
}

// ---------------------------------------------------------------- members clubhouse
// Never in the page's HTML: drawn from assets/data/plan-members.json only while a member is signed in
// (window.kk.member() and the "kk:member" event from src/client/member.js).
function membersLayer(fig, items, set) {
  const NS = "http://www.w3.org/2000/svg";
  const member = () => { try { return typeof window.kk?.member === "function" ? window.kk.member() : null; } catch { return null; } };
  let data = null, busy = false;
  const root = html.dataset.root || "../../";
  const pageUrl = (p) => `${root}${lang}/${p}${html.dataset.target === "artifact" && p.endsWith("/") ? "index.html" : ""}`;
  async function target() {
    for (const p of data.links || []) {
      const url = pageUrl(p);
      try { const r = await fetch(url, { method: "HEAD", cache: "no-store" }); if (r.ok) return url; } catch {}
    }
    return fig.dataset.membersFallback;
  }
  const remove = () => { fig.querySelector("#kp-dim-mask use[data-members]")?.remove(); fig.querySelector('a.kp-fac[data-fac="members"]')?.remove(); document.querySelector('[data-plan-dir] li[data-fac="members"]')?.remove(); };
  async function sync() {
    const m = member();
    if (!m) { remove(); set(null); return; }
    if (busy || fig.querySelector('a.kp-fac[data-fac="members"]')) return;
    busy = true;
    try {
      if (!data) data = await fetch(fig.dataset.members).then((r) => r.json());
      if (!member()) return;
      const href = await target();
      const t = (o) => o?.[lang] ?? o?.en ?? "";
      const a = document.createElementNS(NS, "a");
      a.setAttribute("href", href); a.setAttribute("class", "kp-fac members"); a.dataset.fac = "members";
      a.setAttribute("aria-label", `${data.letter}. ${t(data.name)} (${t(data.tag)})`);
      const path = document.createElementNS(NS, "path"); path.setAttribute("class", "kp-zone members"); path.id = "kp-z-members";
      const cut = document.createElementNS(NS, "use"); cut.setAttribute("href", "#kp-z-members"); cut.setAttribute("fill", "#000"); cut.dataset.members = "";
      fig.querySelector("#kp-dim-mask")?.append(cut); path.setAttribute("d", data.zone.d);
      const disc = document.createElementNS(NS, "circle"); disc.setAttribute("class", "kp-ldisc"); disc.setAttribute("cx", data.zone.anchor[0]); disc.setAttribute("cy", data.zone.anchor[1]); disc.setAttribute("r", "18");
      const text = document.createElementNS(NS, "text"); text.setAttribute("class", "kp-letter"); text.setAttribute("x", data.zone.anchor[0]); text.setAttribute("y", data.zone.anchor[1]); text.setAttribute("dy", ".35em"); text.textContent = data.letter;
      a.append(path, disc, text);
      fig.querySelector("[data-plan-facs]")?.append(a);
      const dir = document.querySelector("[data-plan-dir]");
      if (dir) {
        const li = document.createElement("li"); li.dataset.fac = "members";
        const letter = document.createElement("span"); letter.className = "kp-dir-letter"; letter.setAttribute("aria-hidden", "true"); letter.textContent = data.letter;
        const box = document.createElement("div");
        const link = document.createElement("a"); link.href = href; link.textContent = t(data.name);
        const tag = document.createElement("span"); tag.className = "tag outline"; tag.textContent = t(data.tag);
        const p = document.createElement("p"); p.textContent = t(data.desc);
        box.append(link, tag, p); li.append(letter, box); dir.append(li);
      }
    } catch { /* the public plan stays as it is */ } finally { busy = false; }
  }
  document.addEventListener("kk:member", sync);
  sync();
}

// ---------------------------------------------------------------- satellite base
// Esri World Imagery tiles, requested at run time only (never stored), placed in plan units through the
// registration in data-sat, and only for the part of the plan on screen (panning a zoomed plan fetches
// the rest). The level follows the displayed size within each plan's range: the course plan uses z16 to
// z18 (about z17 on phones and desktops); the facilities plan, a small corner shown large, always lays
// z18 and adds z19 on high-density screens or when zoomed. A z19 tile that is missing or only Esri's
// "not yet available" placeholder is skipped, so the z18 tile under it shows. The figure switches to the
// imagery (class is-sat) once the first set has arrived; any failure before that (offline, a Content
// Security Policy, a blocked host, nothing within a few seconds) leaves the drawn plan exactly as it was.
function satellite(fig, svg, view, { min = 16, max = 18, base = 0 } = {}) {
  const none = { refresh() {} };
  const conf = fig.dataset.sat; const layer = svg.querySelector("[data-sat-layer]");
  if (!conf || !layer || !("IntersectionObserver" in window)) return none;
  const NS = "http://www.w3.org/2000/svg", O = 20037508.342789244, FETCHED = 19;
  const [X0, Y0, s, TX, TY] = conf.split(" ").map(Number);
  const vb = svg.viewBox.baseVal, slice = /slice/.test(svg.getAttribute("preserveAspectRatio") || "");
  const tileUrl = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  const tiles = new Set(), layers = {};
  let failed = false, shown = false, started = false, first = null;
  const scale = () => { const r = svg.getBoundingClientRect(); return r.width ? (slice ? Math.max(r.width / vb.width, r.height / vb.height) : Math.min(r.width / vb.width, r.height / vb.height)) : 0; };
  const level = () => Math.max(min, Math.min(max, Math.floor(Math.log2((2 * O / 256) * s * (scale() || 0.5) * (window.devicePixelRatio || 1)) + 0.35)));
  const layerFor = (z) => layers[z] || (layers[z] = (() => { const g = document.createElementNS(NS, "g"); g.dataset.z = z; layer.insertBefore(g, [...layer.children].find((c) => Number(c.dataset.z) > z) || null); return g; })());
  /** The plan area on screen (inside the view, which crops a zoomed plan), in plan units, with a margin. */
  function visible() {
    const v = view.getBoundingClientRect(), r = svg.getBoundingClientRect(), m = svg.getScreenCTM()?.inverse();
    if (!m || !r.width) return [vb.x, vb.y, vb.x + vb.width, vb.y + vb.height];
    const a = new DOMPoint(Math.max(v.left, r.left), r.top).matrixTransform(m), b = new DOMPoint(Math.min(v.right, r.right), r.bottom).matrixTransform(m);
    const pad = (b.x - a.x) * 0.08;
    return [Math.max(vb.x, a.x - pad), Math.max(vb.y, a.y), Math.min(vb.x + vb.width, b.x + pad), Math.min(vb.y + vb.height, b.y)];
  }
  const fail = () => { if (shown || failed) return; failed = true; fig.dataset.satState = "off"; layer.replaceChildren(); };
  const settle = () => {
    if (!first || first.pending || shown || failed) return;
    if (first.ok && first.bad <= Math.max(1, first.ok * 0.1)) { shown = true; fig.classList.add("is-sat"); fig.dataset.satState = "on"; } else fail();
  };
  function addTile(z, x, y, batch) {
    const key = `${z}/${x}/${y}`; if (tiles.has(key)) return; tiles.add(key);
    const size = (2 * O) / 2 ** z, w = size * s;
    const img = document.createElementNS(NS, "image");
    img.setAttribute("x", ((-O + x * size - X0) * s + TX).toFixed(2)); img.setAttribute("y", ((Y0 - (O - y * size)) * s + TY).toFixed(2));
    img.setAttribute("width", (w + 0.8).toFixed(2)); img.setAttribute("height", (w + 0.8).toFixed(2));
    img.setAttribute("preserveAspectRatio", "none");
    const done = (good) => { if (batch) { batch.pending--; good ? batch.ok++ : batch.bad++; if (!good && !shown && batch.bad >= 3 && !batch.ok) fail(); settle(); } if (!good) img.remove(); };
    img.addEventListener("load", () => done(true), { once: true });
    img.addEventListener("error", () => done(false), { once: true });
    if (batch) batch.pending++;
    layerFor(z).append(img);
    if (z < FETCHED) { img.setAttribute("href", tileUrl(z, x, y)); return; }
    // The sharpest level is checked first: where Esri has no picture it answers with a flat grey
    // "not yet available" tile, which is skipped so the z18 tile under it shows. (The site's Content
    // Security Policy allows images from Esri but no fetch, so the check reads a small canvas copy.)
    const url = tileUrl(z, x, y), probe = new Image();
    probe.crossOrigin = "anonymous";
    probe.onload = () => { if (placeholder(probe)) return done(false); img.setAttribute("href", url); };
    probe.onerror = () => done(false);
    probe.src = url;
  }
  function placeholder(im) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 16; const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; let grey = 0, sum = 0;
      for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - d[i + 1]) < 5 && Math.abs(d[i + 1] - d[i + 2]) < 5) grey++; sum += d[i + 1]; }
      const mean = sum / 256; return grey > 230 && mean > 190 && mean < 230;
    } catch { return false; }
  }
  function ensure() {
    if (failed) return;
    const [ax, ay, bx, by] = visible(), z = level();
    const levels = [...new Set([base || z, z])].filter((l) => l >= min && l <= max);
    for (const l of levels) {
      const size = (2 * O) / 2 ** l;
      const x0 = Math.floor(((ax - TX) / s + X0 + O) / size), x1 = Math.floor(((bx - TX) / s + X0 + O) / size);
      const y0 = Math.floor((O - (Y0 - (ay - TY) / s)) / size), y1 = Math.floor((O - (Y0 - (by - TY) / s)) / size);
      // The first set decides between imagery and the drawn plan: the base level, or the only level.
      const batch = !first && l === levels[0] ? (first = { pending: 0, ok: 0, bad: 0 }) : null;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) addTile(l, x, y, batch);
    }
    settle();
    if (!shown) setTimeout(() => { if (!shown) fail(); }, 7000);
  }
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !started) { started = true; io.disconnect(); ensure(); } }, { rootMargin: "320px 0px" });
  io.observe(fig);
  let raf = 0; const soon = () => { if (started && !failed && !raf) raf = requestAnimationFrame(() => { raf = 0; ensure(); }); };
  view.addEventListener("scroll", soon, { passive: true });
  return { refresh: soon };
}
