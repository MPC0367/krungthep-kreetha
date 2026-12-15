// One dropdown style for the whole site. Every native <select> is enhanced into the site's own listbox:
// a button (aria-haspopup="listbox") opens a list that follows the keyboard (arrows, Home, End, Page
// keys, typeahead, Enter, Space, Escape, Tab), the pointer and touch, and scrolls inside the viewport.
// The native select stays in the DOM (hidden) for forms and no-JS, keeps its value, and still fires
// "input" and "change", so existing code (home.js, teetimes.js, forms.js, staff.js) keeps working.
// Setting select.value or selectedIndex from code updates the button too. Selects added later (staff
// screens draw theirs at run time) are enhanced as they appear. Opt out with data-native.
const html = document.documentElement;
const P = HTMLSelectElement.prototype;
const VALUE = Object.getOwnPropertyDescriptor(P, "value");
const INDEX = Object.getOwnPropertyDescriptor(P, "selectedIndex");
const CHEV = `<svg class="kk-select-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="M2.5 4.25 6 7.75l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TICK = `<svg class="kk-tick" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false"><path d="M2.75 7.25 5.6 10l5.65-6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const instances = new WeakMap();
let uid = 0;
let current = null;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || html.classList.contains("is-paused");

function enhance(select) {
  if (!(select instanceof HTMLSelectElement) || instances.has(select) || select.multiple || select.size > 1 || select.hasAttribute("data-native") || select.closest("[data-native]")) return null;
  const id = select.id || (select.id = `kks-${++uid}`);
  const wrap = document.createElement("div");
  wrap.className = "kk-select";
  if (select.style.width === "auto" || select.classList.contains("inline")) wrap.classList.add("is-inline");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = ["kk-select-btn", ...[...select.classList].filter((c) => c !== "kk-native")].join(" ");
  btn.id = `${id}-kk`;
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  const val = document.createElement("span");
  val.className = "kk-select-value";
  val.id = `${id}-kk-v`;
  btn.append(val);
  btn.insertAdjacentHTML("beforeend", CHEV);
  const list = document.createElement("ul");
  list.className = "kk-select-list";
  list.id = `${id}-kk-l`;
  list.setAttribute("role", "listbox");
  list.tabIndex = -1;
  list.hidden = true;
  btn.setAttribute("aria-controls", list.id);
  // Name: the select's own label(s), then the chosen value; or its aria-label.
  const labels = [...(select.labels || [])];
  let names = labels.map((l) => l.id || (l.id = `${id}-kk-n${++uid}`));
  if (!names.length && select.getAttribute("aria-labelledby")) names = select.getAttribute("aria-labelledby").split(/\s+/);
  if (names.length) { btn.setAttribute("aria-labelledby", `${names.join(" ")} ${val.id}`); list.setAttribute("aria-labelledby", names.join(" ")); }
  else if (select.getAttribute("aria-label")) { const s = document.createElement("span"); s.className = "sr-only"; s.textContent = `${select.getAttribute("aria-label")} `; btn.prepend(s); list.setAttribute("aria-label", select.getAttribute("aria-label")); }
  labels.forEach((l) => l.addEventListener("click", (e) => { e.preventDefault(); if (!btn.disabled) btn.focus(); }));
  if (select.getAttribute("aria-describedby")) btn.setAttribute("aria-describedby", select.getAttribute("aria-describedby"));

  select.classList.add("kk-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.after(wrap);
  wrap.append(btn, list);

  let active = -1, dirty = true, placeAbove = false, closeTimer = 0, buf = "", bufTimer = 0;
  const opts = () => [...select.options];
  const enabled = () => opts().map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const item = (i) => list.querySelector(`[data-i="${i}"]`);

  function build() {
    dirty = false;
    list.textContent = "";
    let group = null;
    opts().forEach((o, i) => {
      if (o.parentElement?.tagName === "OPTGROUP" && o.parentElement !== group) {
        group = o.parentElement;
        const g = document.createElement("li"); g.className = "kk-group"; g.setAttribute("role", "presentation"); g.textContent = group.label; list.append(g);
      }
      const li = document.createElement("li");
      li.id = `${id}-kk-o${i}`;
      li.dataset.i = i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === select.selectedIndex));
      if (o.disabled) li.setAttribute("aria-disabled", "true");
      const span = document.createElement("span"); span.textContent = o.textContent.trim(); li.append(span);
      li.insertAdjacentHTML("beforeend", TICK);
      list.append(li);
    });
  }
  function sync() {
    const o = select.options[select.selectedIndex];
    val.textContent = o ? o.textContent.trim() : "";
    btn.disabled = select.disabled;
    wrap.hidden = select.hidden;
    if (dirty) { if (!list.hidden) build(); return; }
    list.querySelectorAll("[role=option]").forEach((li) => li.setAttribute("aria-selected", String(Number(li.dataset.i) === select.selectedIndex)));
  }
  function setActive(i, scroll = true) {
    active = i;
    list.querySelectorAll(".is-active").forEach((x) => x.classList.remove("is-active"));
    const li = item(i);
    if (!li) { list.removeAttribute("aria-activedescendant"); return; }
    li.classList.add("is-active");
    list.setAttribute("aria-activedescendant", li.id);
    if (scroll) { const t = li.offsetTop, b = t + li.offsetHeight; if (t < list.scrollTop) list.scrollTop = t - 4; else if (b > list.scrollTop + list.clientHeight) list.scrollTop = b - list.clientHeight + 4; }
  }
  function move(delta) {
    const e = enabled(); if (!e.length) return;
    let k = e.indexOf(active); if (k < 0) k = Math.max(0, e.indexOf(select.selectedIndex));
    else k = Math.max(0, Math.min(e.length - 1, k + delta));
    setActive(e[k]);
  }
  // The list is fixed to the viewport (no clipping by the hero or a panel), below the button, or above
  // it when there is more room there, and never taller than the room it has.
  function place() {
    const r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return close(false);
    const top0 = parseFloat(getComputedStyle(html).getPropertyValue("--header-h")) || 0;
    const below = innerHeight - r.bottom - 12, above = r.top - 12 - Math.min(top0, r.top - 12);
    list.style.maxHeight = "";
    const natural = Math.min(list.scrollHeight, 360);
    placeAbove = below < Math.min(natural, 220) && above > below;
    const room = Math.max(120, placeAbove ? above : below);
    list.style.maxHeight = `${Math.floor(Math.min(room, 360))}px`;
    list.style.minWidth = `${Math.round(r.width)}px`;
    const w = Math.max(r.width, list.offsetWidth);
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    const top = placeAbove ? r.top - 6 - list.offsetHeight : r.bottom + 6;
    list.style.left = `${left}px`; list.style.top = `${top}px`;
    list.classList.toggle("is-above", placeAbove);
    // A transformed ancestor would move a fixed list; measure and correct once.
    const got = list.getBoundingClientRect();
    if (Math.abs(got.left - left) > 1 || Math.abs(got.top - top) > 1) { list.style.left = `${left + (left - got.left)}px`; list.style.top = `${top + (top - got.top)}px`; }
  }
  const onScroll = (e) => { if (e.target instanceof Node && (e.target === list || list.contains(e.target))) return; requestAnimationFrame(() => { if (!list.hidden) place(); }); };
  const onOutside = (e) => { if (!wrap.contains(e.target)) close(false); };
  function open() {
    if (btn.disabled || !list.hidden) return;
    if (current && current !== api) current.close(false);
    clearTimeout(closeTimer);
    if (dirty) build(); else sync();
    list.hidden = false;
    list.classList.remove("is-in");
    place();
    btn.setAttribute("aria-expanded", "true");
    wrap.classList.add("is-open");
    const start = select.selectedIndex >= 0 && !select.options[select.selectedIndex]?.disabled ? select.selectedIndex : enabled()[0];
    setActive(start);
    if (still()) list.classList.add("is-in"); else requestAnimationFrame(() => list.classList.add("is-in"));
    list.focus({ preventScroll: true });
    current = api;
    document.addEventListener("pointerdown", onOutside, true);
    addEventListener("scroll", onScroll, true);
    addEventListener("resize", onScroll);
  }
  function close(focusBtn = true) {
    if (list.hidden) return;
    btn.setAttribute("aria-expanded", "false");
    wrap.classList.remove("is-open");
    list.classList.remove("is-in");
    list.removeAttribute("aria-activedescendant");
    document.removeEventListener("pointerdown", onOutside, true);
    removeEventListener("scroll", onScroll, true);
    removeEventListener("resize", onScroll);
    if (current === api) current = null;
    const hide = () => { if (!wrap.classList.contains("is-open")) list.hidden = true; };
    if (still()) hide(); else closeTimer = setTimeout(hide, 110);
    if (focusBtn) btn.focus({ preventScroll: true });
  }
  function choose(i) {
    const o = select.options[i];
    if (!o || o.disabled) return;
    const changed = select.selectedIndex !== i;
    INDEX.set.call(select, i);
    sync();
    if (changed) { select.dispatchEvent(new Event("input", { bubbles: true })); select.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  // Typeahead: letters jump to the next option that starts with them; repeating one letter cycles.
  function typeahead(ch) {
    clearTimeout(bufTimer);
    buf += ch.toLocaleLowerCase();
    bufTimer = setTimeout(() => { buf = ""; }, 650);
    const all = opts(), n = all.length; if (!n) return -1;
    const cycling = [...buf].every((c) => c === buf[0]);
    const needle = cycling ? buf[0] : buf;
    const from = active >= 0 && !list.hidden ? active : select.selectedIndex;
    for (let k = cycling ? 1 : 0; k <= n; k++) {
      const i = (Math.max(0, from) + k) % n;
      if (!all[i].disabled && all[i].textContent.trim().toLocaleLowerCase().startsWith(needle)) return i;
    }
    return -1;
  }
  const printable = (e) => e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;

  btn.addEventListener("click", () => (list.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); open(); if (e.key === "ArrowUp") move(-1); return; }
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); open(); const en = enabled(); setActive(e.key === "Home" ? en[0] : en[en.length - 1]); return; }
    if (printable(e)) { const i = typeahead(e.key); if (i >= 0) choose(i); e.preventDefault(); }
  });
  list.addEventListener("keydown", (e) => {
    const en = enabled();
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); move(1); break;
      case "ArrowUp": e.preventDefault(); move(-1); break;
      case "Home": e.preventDefault(); setActive(en[0]); break;
      case "End": e.preventDefault(); setActive(en[en.length - 1]); break;
      case "PageDown": e.preventDefault(); move(8); break;
      case "PageUp": e.preventDefault(); move(-8); break;
      case "Enter": case " ": e.preventDefault(); choose(active); close(); break;
      case "Escape": e.preventDefault(); e.stopPropagation(); close(); break;
      case "Tab": choose(active); close(); break; // focus is on the button, so Tab moves on from there
      default: if (printable(e)) { e.preventDefault(); const i = typeahead(e.key); if (i >= 0) setActive(i); }
    }
  });
  list.addEventListener("click", (e) => { const li = e.target.closest("[role=option]"); if (!li || li.getAttribute("aria-disabled") === "true") return; choose(Number(li.dataset.i)); close(); });
  list.addEventListener("pointermove", (e) => { const li = e.target.closest("[role=option]"); if (li && e.pointerType === "mouse" && Number(li.dataset.i) !== active && li.getAttribute("aria-disabled") !== "true") setActive(Number(li.dataset.i), false); });
  list.addEventListener("focusout", (e) => { if (!list.hidden && !wrap.contains(e.relatedTarget)) close(false); });
  select.addEventListener("focus", () => btn.focus());
  select.addEventListener("change", sync);
  select.form?.addEventListener("reset", () => setTimeout(sync));
  new MutationObserver(() => { dirty = true; sync(); }).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "hidden", "label", "selected"] });
  // Code that sets the value directly (select.value = "member") moves the button with it.
  Object.defineProperty(select, "value", { configurable: true, get() { return VALUE.get.call(this); }, set(v) { VALUE.set.call(this, v); sync(); } });
  Object.defineProperty(select, "selectedIndex", { configurable: true, get() { return INDEX.get.call(this); }, set(v) { INDEX.set.call(this, v); sync(); } });

  const api = { select, button: btn, list, open, close, sync, refresh() { dirty = true; sync(); } };
  instances.set(select, api);
  sync();
  return api;
}

function enhanceAll(root = document) {
  if (root instanceof HTMLSelectElement) return enhance(root);
  root.querySelectorAll?.("select").forEach(enhance);
}

enhanceAll();
new MutationObserver((list) => {
  for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1 && !n.closest?.(".kk-select")) enhanceAll(n); });
}).observe(document.body, { childList: true, subtree: true });

window.kk = window.kk || {};
window.kk.select = { enhance, enhanceAll, get: (s) => instances.get(s) || null };
export { enhance, enhanceAll };
