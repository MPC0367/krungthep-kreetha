// About us and News: category filters and the photo viewer.
//   Filters: a [data-filter-bar] of buttons (data-filter="all" | a tag) inside a [data-filter-scope]; items
//   are [data-filter-item] with space-separated data-tags. Groups ([data-filter-group], the news years) hide
//   when every item in them is filtered out.
//   Viewer: any button.lb-open (data-full = the large picture, data-label = its caption). The set is the
//   nearest [data-lb] container, or the page, and only pictures still shown by the filter. The large file is
//   requested only when a picture is opened. Keyboard: Escape, arrows, Home, End; focus stays inside the
//   dialog and returns to the picture that opened it. Swipe left or right on touch screens.
const html = document.documentElement;
const th = html.lang === "th";
const say = (thText, en) => (th ? thText : en);

// ------------------------------------------------------------------ filters
for (const scope of document.querySelectorAll("[data-filter-scope]")) {
  const bar = scope.querySelector("[data-filter-bar]");
  if (!bar) continue;
  const buttons = [...bar.querySelectorAll("button[data-filter]")];
  const items = [...scope.querySelectorAll("[data-filter-item]")];
  const groups = [...scope.querySelectorAll("[data-filter-group]")];
  const status = scope.querySelector("[data-filter-status]");
  const empty = scope.querySelector("[data-filter-empty]");
  const apply = (f, announce) => {
    let shown = 0;
    for (const it of items) { const on = f === "all" || (it.dataset.tags || "").split(" ").includes(f); it.hidden = !on; if (on) shown++; }
    for (const g of groups) g.hidden = !g.querySelector("[data-filter-item]:not([hidden])");
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.filter === f));
    if (empty) empty.hidden = shown > 0;
    if (status && announce) status.textContent = th ? `แสดง ${shown} จาก ${items.length} รายการ` : `Showing ${shown} of ${items.length}`;
  };
  bar.addEventListener("click", (e) => { const b = e.target.closest("button[data-filter]"); if (b) apply(b.dataset.filter, true); });
  // Arrow keys move along the bar (one tab stop is still each button; this only adds a shortcut).
  bar.addEventListener("keydown", (e) => {
    const i = buttons.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : null;
    if (j == null) return; e.preventDefault(); buttons[(j + buttons.length) % buttons.length].focus();
  });
}

// ------------------------------------------------------------------ viewer
if (document.querySelector(".lb-open")) {
  const lb = document.createElement("div");
  lb.className = "lbx"; lb.hidden = true;
  lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", say("ภาพขยาย", "Photo viewer"));
  lb.innerHTML = `<div class="lbx-top"><span class="lbx-count num" data-count></span><button class="icon-btn" type="button" data-x aria-label="${say("ปิด", "Close")}">&times;</button></div>
<figure class="lbx-stage"><img alt="" decoding="async"><figcaption data-cap></figcaption></figure>
<div class="lbx-nav"><button class="icon-btn" type="button" data-prev aria-label="${say("ภาพก่อนหน้า", "Previous photo")}">&larr;</button><button class="icon-btn" type="button" data-next aria-label="${say("ภาพถัดไป", "Next photo")}">&rarr;</button></div>`;
  document.body.append(lb);
  const im = lb.querySelector("img"), capEl = lb.querySelector("[data-cap]"), countEl = lb.querySelector("[data-count]");
  const nav = lb.querySelector(".lbx-nav");
  let set = [], i = 0, opener = null;
  const visible = (b) => !b.closest("[hidden]");
  const show = () => {
    const b = set[i];
    const text = b.dataset.label || b.getAttribute("aria-label") || "";
    im.classList.remove("is-in");
    im.onload = () => im.classList.add("is-in");
    im.src = b.dataset.full || b.querySelector("img")?.currentSrc || "";
    im.alt = text; capEl.textContent = text;
    countEl.textContent = `${i + 1} / ${set.length}`;
    nav.hidden = set.length < 2;
    // Warm the neighbours so the next picture is ready, without loading the whole set.
    for (const k of [i + 1, i - 1]) { const n = set[(k + set.length) % set.length]; if (n && n !== b && n.dataset.full) { const p = new Image(); p.decoding = "async"; p.src = n.dataset.full; } }
  };
  const open = (b) => {
    const group = b.closest("[data-lb]") || document;
    set = [...group.querySelectorAll(".lb-open")].filter(visible);
    i = Math.max(0, set.indexOf(b)); opener = b;
    show(); lb.hidden = false; document.body.style.overflow = "hidden";
    lb.querySelector("[data-x]").focus();
  };
  const close = () => { lb.hidden = true; im.removeAttribute("src"); document.body.style.overflow = ""; if (opener && opener.isConnected) opener.focus(); };
  const step = (d) => { if (set.length < 2) return; i = (i + d + set.length) % set.length; show(); };
  document.addEventListener("click", (e) => { const b = e.target.closest(".lb-open"); if (b && !lb.contains(b)) { e.preventDefault(); open(b); } });
  lb.querySelector("[data-x]").addEventListener("click", close);
  lb.querySelector("[data-prev]").addEventListener("click", () => step(-1));
  lb.querySelector("[data-next]").addEventListener("click", () => step(1));
  // A click on the dark surround (not the picture or a control) closes the viewer.
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.classList.contains("lbx-stage")) close(); });
  lb.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); return; }
    if (e.key === "Home") { e.preventDefault(); i = 0; show(); return; }
    if (e.key === "End") { e.preventDefault(); i = set.length - 1; show(); return; }
    if (e.key === "Tab") {
      const f = [...lb.querySelectorAll("button")].filter((x) => !x.closest("[hidden]"));
      const a = f.indexOf(document.activeElement);
      if (e.shiftKey && a <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  let sx = null, sy = null;
  lb.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  lb.addEventListener("touchend", (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = sy = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? -1 : 1);
  });
}
