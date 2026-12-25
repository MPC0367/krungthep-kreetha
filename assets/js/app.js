// Runs on every page: header state, the main menu and its submenus, the language menu, the compact menu
// sheet, motion controls, language-switch state carry, the action bar, toasts, the gallery lightbox and
// the shared conditions strip. select.js gives every <select> the site's own dropdown; member.js runs
// the member preview (window.kk.member()).
import { getApi } from "./api.js";
import { formatClock, formatDateTime, bkkDate } from "./core/util.js";
import "./select.js";
import "./member.js";

const html = document.documentElement;
const lang = html.lang === "th" ? "th" : "en";
const th = lang === "th";
window.kk = window.kk || {};
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

// Header: solid after the hero, and a thin reading-progress line.
const header = document.querySelector(".site-header");
const hasHero = document.body.classList.contains("has-hero");
let ticking = false;
function onScroll() {
  ticking = false;
  const y = scrollY;
  // At the top the header is unchanged (the fading shade over a hero photograph, plain paper elsewhere).
  // Once the page scrolls, every page gets paper at 60% opacity (founder, 15 Dec 2026), so the page shows through.
  if (hasHero) header.classList.toggle("is-solid", y > 12);
  header.classList.toggle("is-scrolled", y > 12);
  const max = document.documentElement.scrollHeight - innerHeight;
  header.style.setProperty("--p", max > 0 ? (y / max).toFixed(4) : 0);
  const bar = document.querySelector("[data-action-bar]");
  if (bar) {
    const footer = document.querySelector(".site-footer").getBoundingClientRect().top < innerHeight - 40;
    const dock = document.querySelector("[data-dock]");
    const dockVisible = dock && (() => { const r = dock.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })();
    const hide = footer || !!dockVisible || document.activeElement?.matches?.("input, select, textarea");
    // Leaving a field (a tap on "Check details", say) closes the phone keyboard and would bring the bar back under
    // the finger before the tap ends, so the press landed on the bar. A hidden bar waits until the press is over.
    const wait = barHold - Date.now();
    if (!hide && wait > 0 && bar.classList.contains("is-hidden")) { clearTimeout(barTimer); barTimer = setTimeout(onScroll, wait + 20); }
    else bar.classList.toggle("is-hidden", hide);
  }
}
let barHold = 0, barTimer = 0;
const holdBar = (ms) => { barHold = Math.max(barHold, Date.now() + ms); };
document.addEventListener("pointerdown", () => holdBar(700), true);
document.addEventListener("focusout", (e) => { if (e.target?.matches?.("input, select, textarea")) holdBar(700); }, true);
addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener("resize", onScroll);
document.addEventListener("focusin", onScroll);
document.addEventListener("focusout", () => setTimeout(onScroll, 50));
onScroll();

// ---- Main menu ----
// Each section is a parent link plus a separate disclosure button for its submenu. A fine pointer may
// preview a submenu after 140 ms; click, tap and the keyboard always work. Escape closes one level and
// returns focus; an outside press, Tab away or navigation closes. Panels fade in with 5px of travel over
// 160 ms and close in 110 ms (no motion under reduced motion or the site's Pause).
const still = () => reduce.matches || html.classList.contains("is-paused");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const disclosures = [];
let openD = null;
function disclosure({ root, toggle, panel, hover = false, fit }) {
  const d = { root, toggle, panel, pinned: false, timer: 0 };
  const links = () => [...panel.querySelectorAll("a, button")].filter((x) => x.offsetParent);
  d.open = ({ focus = false, pinned = true } = {}) => {
    if (openD && openD !== d) openD.close({ now: true });
    clearTimeout(d.timer);
    // A late hover preview never unpins a submenu that was opened on purpose.
    d.pinned = root.classList.contains("is-open") ? d.pinned || pinned : pinned;
    if (root.classList.contains("is-open")) { if (focus) (panel.querySelector('[aria-current="page"], [aria-current="true"]') || links()[0])?.focus(); return; }
    panel.hidden = false;
    root.classList.add("is-open");
    toggle.setAttribute("aria-expanded", "true");
    fit?.(d);
    if (still()) panel.classList.add("is-in"); else requestAnimationFrame(() => requestAnimationFrame(() => { if (root.classList.contains("is-open")) panel.classList.add("is-in"); }));
    openD = d;
    if (focus) (panel.querySelector('[aria-current="page"], [aria-current="true"]') || links()[0])?.focus();
  };
  d.close = ({ now = false, focus = false } = {}) => {
    // Already closing: leave its hide timer alone (or finish it now).
    if (!root.classList.contains("is-open")) { if (now) { clearTimeout(d.timer); panel.hidden = true; } return; }
    clearTimeout(d.timer);
    root.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    panel.classList.remove("is-in");
    d.pinned = false;
    if (openD === d) openD = null;
    const hide = () => { if (!root.classList.contains("is-open")) panel.hidden = true; };
    if (now || still()) hide(); else d.timer = setTimeout(hide, 110);
    if (focus) toggle.focus();
  };
  toggle.addEventListener("click", () => (root.classList.contains("is-open") && d.pinned ? d.close() : d.open({ pinned: true })));
  toggle.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); d.open({ focus: true }); }
    if (e.key === "Escape" && root.classList.contains("is-open")) { e.preventDefault(); e.stopPropagation(); d.close({ focus: true }); }
  });
  panel.addEventListener("keydown", (e) => {
    const l = links(), i = l.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); d.close({ focus: true }); }
    else if (e.key === "ArrowDown") { e.preventDefault(); l[Math.min(l.length - 1, i + 1)]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) toggle.focus(); else l[i - 1].focus(); }
    else if (e.key === "Home") { e.preventDefault(); l[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); l[l.length - 1]?.focus(); }
  });
  root.addEventListener("focusout", (e) => { if (e.relatedTarget && !root.contains(e.relatedTarget)) d.close(); });
  panel.addEventListener("click", (e) => { if (e.target.closest("a")) d.close({ now: true }); });
  if (hover) {
    let enterT = 0, leaveT = 0;
    root.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || !finePointer.matches) return;
      clearTimeout(leaveT); clearTimeout(enterT);
      if (root.classList.contains("is-open")) return;
      enterT = setTimeout(() => d.open({ pinned: false }), openD && openD.hover ? 0 : 140);
    });
    root.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(enterT);
      if (d.pinned) return;
      leaveT = setTimeout(() => { if (!d.pinned) d.close(); }, 200);
    });
  }
  d.hover = hover;
  disclosures.push(d);
  return d;
}
// A panel stays inside the window: shifted left when it would cross the right edge, and scrolling
// within the height that is left below the header.
function fitPanel(d) {
  const card = d.panel.firstElementChild || d.panel;
  d.panel.style.removeProperty("--shift");
  card.style.maxHeight = "";
  const r = card.getBoundingClientRect();
  const over = r.right - (document.documentElement.clientWidth - 12);
  if (over > 0) d.panel.style.setProperty("--shift", `${-Math.ceil(over)}px`);
  card.style.maxHeight = `${Math.max(180, Math.floor(innerHeight - card.getBoundingClientRect().top - 14))}px`;
}
document.querySelectorAll("[data-nav-item]").forEach((root) => disclosure({ root, toggle: root.querySelector("[data-nav-toggle]"), panel: root.querySelector("[data-nav-panel]"), hover: true, fit: fitPanel }));
const langMenu = document.querySelector("[data-lang-menu]");
if (langMenu) disclosure({ root: langMenu, toggle: langMenu.querySelector("[data-lang-toggle]"), panel: langMenu.querySelector("[data-lang-panel]"), fit: fitPanel });
document.addEventListener("pointerdown", (e) => { if (openD && !openD.root.contains(e.target)) openD.close(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openD) openD.close({ focus: openD.root.contains(document.activeElement) }); });
addEventListener("pageshow", () => disclosures.forEach((d) => d.close({ now: true })));

// Switch to the compact menu before any label collides: first shorter utilities, then the menu sheet.
// Measured, not guessed, so Thai, Chinese and Japanese labels get the room they need.
const navBox = header?.querySelector("[data-nav]");
function fitHeader() {
  if (!navBox) return;
  const wrap = header.querySelector(".wrap"), list = navBox.firstElementChild;
  const tight = () => list.scrollWidth > navBox.clientWidth - 8 || wrap.scrollWidth > wrap.clientWidth + 1;
  header.classList.remove("is-compact", "is-tight");
  if (!tight()) return;
  header.classList.add("is-tight");
  if (!tight()) return;
  header.classList.remove("is-tight");
  header.classList.add("is-compact");
  disclosures.forEach((d) => { if (d.hover) d.close({ now: true }); });
}
fitHeader();
let fitRaf = 0;
addEventListener("resize", () => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(() => { fitHeader(); if (openD) fitPanel(openD); }); });
document.fonts?.ready?.then(fitHeader);

// ---- Menu sheet (the compact menu, and the full index on any screen) with a focus trap ----
const sheet = document.getElementById("menu-sheet");
const openBtn = document.querySelector("[data-menu-open]");
function trap(e) {
  if (e.key === "Escape") return closeMenu();
  if (e.key !== "Tab") return;
  const f = [...sheet.querySelectorAll("a, button")].filter((x) => x.offsetParent);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
}
function openMenu() {
  openD?.close({ now: true });
  sheet.hidden = false; openBtn.setAttribute("aria-expanded", "true"); document.body.style.overflow = "hidden";
  // The section of the current page starts open.
  sheet.querySelectorAll("[data-sheet-group]").forEach((g) => setGroup(g, g.classList.contains("is-current")));
  sheet.querySelector("[data-menu-close]").focus(); sheet.addEventListener("keydown", trap);
}
function closeMenu() { sheet.hidden = true; openBtn.setAttribute("aria-expanded", "false"); document.body.style.overflow = ""; sheet.removeEventListener("keydown", trap); openBtn.focus(); }
function setGroup(g, on) { g.classList.toggle("is-open", on); g.querySelector("[data-sheet-toggle]")?.setAttribute("aria-expanded", String(on)); }
sheet?.querySelectorAll("[data-sheet-toggle]").forEach((b) => b.addEventListener("click", () => { const g = b.closest("[data-sheet-group]"); setGroup(g, !g.classList.contains("is-open")); }));
openBtn?.addEventListener("click", openMenu);
sheet?.querySelector("[data-menu-close]")?.addEventListener("click", closeMenu);
// A link to the page already open (or to a place on it) just closes the sheet.
sheet?.addEventListener("click", (e) => { const a = e.target.closest("a[href]"); if (a && !a.hasAttribute("data-lang-link") && a.href.split("#")[0] === location.href.split("#")[0]) closeMenu(); });

// Motion: pause continuous motion on request, when hidden, and under reduced motion.
const pauseBtn = document.querySelector("[data-pause-motion]");
const setPaused = (p) => { html.classList.toggle("is-paused", p); pauseBtn?.setAttribute("aria-pressed", String(p)); if (pauseBtn) pauseBtn.textContent = p ? (th ? "เล่นการเคลื่อนไหว" : "Play motion") : (th ? "หยุดการเคลื่อนไหว" : "Pause motion"); };
pauseBtn?.addEventListener("click", () => { const p = !html.classList.contains("is-paused"); setPaused(p); try { localStorage.setItem("kk.motion", p ? "off" : "on"); } catch {} });
try { if (localStorage.getItem("kk.motion") === "off") setPaused(true); } catch {}
if (reduce.matches && pauseBtn) pauseBtn.hidden = true;
document.addEventListener("visibilitychange", () => html.classList.toggle("is-hidden-tab", document.hidden));

// Atmosphere follows a fine pointer within bounds, eased; touch devices keep the autonomous drift.
if (matchMedia("(pointer: fine)").matches && !reduce.matches) {
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
  const fields = [...document.querySelectorAll("[data-atmos]")];
  const step = () => { x += (tx - x) * 0.06; y += (ty - y) * 0.06; fields.forEach((f) => { f.style.setProperty("--ax", x.toFixed(3)); f.style.setProperty("--ay", y.toFixed(3)); }); raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0; };
  if (fields.length) addEventListener("pointermove", (e) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; if (!raf) raf = requestAnimationFrame(step); }, { passive: true });
}

// Language switch keeps the page and its safe state (no personal data travels in the URL), and focus
// returns to the language control on the new page.
// The choice is saved (kk.lang) so a later visit to the site root opens the same language.
document.querySelectorAll("[data-lang-link]").forEach((a) => a.addEventListener("click", () => {
  try { localStorage.setItem("kk.lang", a.dataset.langLink); } catch {}
  try { sessionStorage.setItem("kk.langFocus", a.closest("#menu-sheet") ? "sheet" : "1"); } catch {}
  try { const s = window.kk.carry?.(); if (s) sessionStorage.setItem("kk.carry", JSON.stringify({ ...s, page: html.dataset.page, at: Date.now() })); } catch {}
  if (location.hash) a.href = a.href.split("#")[0] + location.hash;
}));
try {
  const lf = sessionStorage.getItem("kk.langFocus");
  if (lf) {
    sessionStorage.removeItem("kk.langFocus");
    const el = [...document.querySelectorAll("[data-lang-toggle], [data-menu-open]")].find((x) => x.offsetParent);
    el?.focus({ preventScroll: true });
  }
} catch {}
window.kk.takeCarry = () => {
  try { const s = JSON.parse(sessionStorage.getItem("kk.carry") || "null"); sessionStorage.removeItem("kk.carry"); return s && s.page === html.dataset.page && Date.now() - s.at < 60e3 ? s : null; } catch { return null; }
};

// Toasts
window.kk.toast = (msg) => {
  const region = document.querySelector("[data-toasts]"); if (!region) return;
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; region.append(t);
  setTimeout(() => t.remove(), 4200);
};

// Scorecard: a link such as #h7 (from a hole page) brings that hole's column into view and marks it.
function scorecardTarget() {
  document.querySelectorAll(".sc .is-target").forEach((c) => c.classList.remove("is-target"));
  const m = /^#h(\d{1,2})$/.exec(location.hash); if (!m) return;
  const head = document.getElementById(`h${m[1]}`); const table = head?.closest("table.sc"); if (!table) return;
  const col = [...head.parentElement.children].indexOf(head);
  table.querySelectorAll("tr").forEach((tr) => tr.children[col]?.classList.add("is-target"));
  const wrap = table.closest(".sc-wrap");
  head.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
  if (wrap) wrap.scrollLeft = Math.max(0, head.offsetLeft - wrap.clientWidth / 2 + head.offsetWidth / 2);
}
if (document.querySelector("table.sc")) { scorecardTarget(); addEventListener("hashchange", scorecardTarget); }

// Gallery lightbox: keyboard, Escape, focus return, swipe.
function lightbox() {
  if (!document.querySelector("[data-gallery]") && !document.querySelector("[data-explorer]")) return;
  const lb = document.createElement("div");
  lb.className = "lightbox"; lb.hidden = true; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", th ? "ภาพขยาย" : "Photo viewer");
  lb.innerHTML = `<div class="lb-top"><span class="num" data-count></span><button class="icon-btn" type="button" data-x aria-label="${th ? "ปิด" : "Close"}">&times;</button></div><figure><img alt=""><figcaption></figcaption></figure><div class="lb-nav"><button class="icon-btn" type="button" data-prev aria-label="${th ? "ภาพก่อนหน้า" : "Previous photo"}">&larr;</button><button class="icon-btn" type="button" data-next aria-label="${th ? "ภาพถัดไป" : "Next photo"}">&rarr;</button></div>`;
  document.body.append(lb);
  let items = [], i = 0, opener = null;
  // A button with a visible caption names the photo once (the picture inside it has empty alt text).
  const show = () => { const b = items[i]; const im = b.querySelector("img"); const text = b.querySelector(".cap")?.textContent || im.alt; lb.querySelector("img").src = b.dataset.full || im.currentSrc || im.src; lb.querySelector("img").alt = text; lb.querySelector("figcaption").textContent = text; lb.querySelector("[data-count]").textContent = `${i + 1} / ${items.length}`; };
  const close = () => { lb.hidden = true; document.body.style.overflow = ""; opener?.focus(); };
  // Auto-scrolling strips draw each image twice; the copies ([data-dup]) open their original.
  // Delegated, so galleries a script fills in later (a hole change, the Photos view) open too.
  document.addEventListener("click", (e) => { const g = e.target.closest("[data-gallery]"); if (!g) return; let b = e.target.closest("button"); if (!b || !g.contains(b)) return; items = [...g.querySelectorAll("button:not([data-dup])")]; if (b.hasAttribute("data-dup")) b = items[Number(b.dataset.dup)] || b; i = Math.max(0, items.indexOf(b)); opener = b; show(); lb.hidden = false; document.body.style.overflow = "hidden"; lb.querySelector("[data-x]").focus(); });
  lb.querySelector("[data-x]").onclick = close;
  lb.querySelector("[data-prev]").onclick = () => { i = (i - 1 + items.length) % items.length; show(); };
  lb.querySelector("[data-next]").onclick = () => { i = (i + 1) % items.length; show(); };
  lb.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowLeft") lb.querySelector("[data-prev]").click(); if (e.key === "ArrowRight") lb.querySelector("[data-next]").click(); if (e.key === "Tab") { const f = [...lb.querySelectorAll("button")]; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } } });
  let sx = null; lb.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) (dx > 0 ? lb.querySelector("[data-prev]") : lb.querySelector("[data-next]")).click(); sx = null; });
}
lightbox();

// Today's conditions strip (homepage and anywhere it is placed).
const strip = document.querySelector("[data-conditions-strip]");
if (strip) {
  const FRESH = { CURRENT: th ? "ล่าสุดวันนี้" : "Current", AGING: th ? "วัดไว้หลายชั่วโมงแล้ว" : "Measured some hours ago", STALE: th ? "ยังไม่มีค่าของวันนี้" : "No reading today yet", NOT_MEASURED: th ? "ยังไม่ได้วัด" : "Not measured" };
  const STATUS = { open: th ? "เปิดให้บริการ" : "Open", partial: th ? "เปิดบางส่วน" : "Partly open", closed: th ? "ปิด" : "Closed" };
  const render = async () => {
    try {
      const api = await getApi();
      const c = await api.getConditions();
      const q = (k) => strip.querySelector(`[data-c="${k}"]`);
      q("status").textContent = STATUS[c.course?.status] || (th ? "ไม่ทราบ" : "Unknown");
      if (c.reading && c.freshness !== "STALE") {
        const r = c.reading; const v = r.range ? `${r.range[0]} to ${r.range[1]}` : r.value;
        q("speed").innerHTML = `${v} <small>${th ? "ฟุต" : "ft"}</small>`;
        const when = bkkDate(r.measuredAt) === bkkDate(c.serverTime) ? formatClock(r.measuredAt, lang) : formatDateTime(r.measuredAt, lang);
        q("measured").textContent = th ? `วัดเมื่อ ${when} (${FRESH[c.freshness]})` : `Measured ${when} (${FRESH[c.freshness].toLowerCase()})`;
      } else { q("speed").textContent = FRESH[c.freshness]; q("measured").textContent = c.reading ? `${th ? "ค่าล่าสุดวัดเมื่อ" : "Last reading"} ${formatDateTime(c.reading.measuredAt, lang)}` : ""; }
      q("notice").textContent = c.notices[0] ? c.notices[0][lang] : th ? "ไม่มีประกาศ" : "No notices";
    } catch { /* the strip keeps its link to the conditions page */ }
  };
  render();
  getApi().then((api) => api.subscribe("conditions", render));
}

/* SPINE's preview (cms/README.md): only inside SPINE's own frame */
if (window.parent !== window && /[?&]spine-preview=1(&|$)/.test(location.search)) for (const f of ["spine-preview.js", "preview-words.js"]) { const s = document.createElement("script"); s.async = false; s.src = new URL("../../cms/" + f, import.meta.url).href; document.head.append(s); }
