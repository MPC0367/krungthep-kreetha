// Golf schools.
//   academy/: a slow, endlessly looping rail of school cards. It pauses while the pointer rests on it,
//   while anything inside has focus, while a finger or mouse drags it, when it is off screen or the tab is
//   hidden, under reduced motion and under the site's Pause motion; Pause, Previous, Next and View all are
//   always there, and Pause is remembered. The loop uses copies of the cards made here, which are inert
//   and hidden from assistive tech, so each school's link exists once for keyboards and screen readers.
//   The school last opened stays selected when the visitor comes back.
//   academy/<school>/: remembers the school, and loads the map only when asked.
const html = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const LAST = "kk.school.last", PAUSE = "kk.schoolRail";
const st = (area) => ({ get(k) { try { return area().getItem(k); } catch { return null; } }, set(k, v) { try { area().setItem(k, v); } catch {} } });
const session = st(() => sessionStorage), local = st(() => localStorage);

// ---- School page
const page = document.querySelector("[data-school]");
if (page) session.set(LAST, page.dataset.school);

// The map is only fetched and drawn when the visitor asks for it; the address and the directions link
// work without it.
document.querySelectorAll("[data-map-slot]").forEach((slot) => {
  const btn = slot.querySelector("[data-map-load]"), tpl = slot.querySelector("[data-map-tpl]");
  if (!btn || !tpl) return;
  btn.addEventListener("click", async () => {
    const ph = slot.querySelector(".sw-map-ph");
    ph.replaceWith(tpl.content.cloneNode(true));
    const map = slot.querySelector(".kmap");
    try { await import("./map.js"); } catch { map?.classList.add("is-failed"); }
    map?.querySelector("canvas")?.focus({ preventScroll: true });
  }, { once: true });
});

// ---- Directory rail
const rail = document.querySelector("[data-rail]");
if (rail) initRail(rail);

function initRail(rail) {
  const view = rail.querySelector("[data-rail-view]");
  const track = rail.querySelector("[data-rail-track]");
  const real = [...track.children];
  const n = real.length;
  if (!n) return;
  const toggle = rail.querySelector("[data-rail-toggle]");
  const wrapEl = rail.querySelector(".wrap");

  const copies = () => real.map((li) => {
    const c = li.cloneNode(true);
    c.removeAttribute("aria-label"); c.setAttribute("aria-hidden", "true"); c.inert = true; c.classList.add("is-clone");
    c.querySelectorAll("a").forEach((a) => { a.tabIndex = -1; });
    c.querySelectorAll("img").forEach((im) => { im.loading = "eager"; });
    return c;
  });
  track.prepend(...copies());
  track.append(...copies());
  rail.classList.add("is-live");
  // The rail moves by transform only. The view must never keep a scroll offset of its own (left over from
  // the no-script snap scroller, or made by the browser when focus lands on a partly hidden card).
  view.scrollLeft = 0;
  view.addEventListener("scroll", () => { if (view.scrollLeft) view.scrollLeft = 0; }, { passive: true });

  let set = 1, starts = [], inset = 0, pos = 0;
  let userPaused = local.get(PAUSE) === "paused";
  let hover = false, focusIn = false, dragging = false, visible = true, holdUntil = 0, anim = null, last = 0;
  const speed = () => (innerWidth < 640 ? 16 : 22); // px per second: slow enough to read
  const sitePaused = () => html.classList.contains("is-paused");
  const still = () => reduce.matches || sitePaused();

  function measure() {
    const old = set;
    const base = real[0].offsetLeft;
    set = track.children[2 * n].offsetLeft - base;
    starts = real.map((li) => li.offsetLeft - base);
    const vr = view.getBoundingClientRect();
    inset = wrapEl ? wrapEl.getBoundingClientRect().left + parseFloat(getComputedStyle(wrapEl).paddingLeft) - vr.left : 0;
    if (old > 1 && set > 1) pos = (pos / old) * set;
    apply();
  }
  const norm = (p) => ((p % set) + set) % set;
  function apply() { track.style.transform = `translate3d(${(inset - real[0].offsetLeft - pos).toFixed(2)}px, 0, 0)`; }
  const current = () => { let best = 0, bd = Infinity; starts.forEach((s, i) => { const d = Math.min(Math.abs(s - pos), Math.abs(s - pos - set), Math.abs(s - pos + set)); if (d < bd) { bd = d; best = i; } }); return best; };

  function running() { return !userPaused && !hover && !focusIn && !dragging && visible && !document.hidden && !still() && !anim && performance.now() > holdUntil; }
  function frame(t) {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
    if (anim) {
      const k = Math.min(1, (t - anim.t0) / anim.dur); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      pos = anim.from + (anim.to - anim.from) * e;
      if (k >= 1) { pos = norm(anim.to); anim = null; }
      apply();
    } else if (running()) { pos = norm(pos + speed() * dt); apply(); }
    requestAnimationFrame(frame);
  }
  function moveTo(target) {
    if (still()) { pos = norm(target); anim = null; apply(); return; }
    let from = pos;
    // Travel the short way round the loop.
    if (target - from > set / 2) from += set; else if (from - target > set / 2) from -= set;
    anim = { from, to: target, t0: performance.now(), dur: 620 };
  }
  const hold = (ms) => { holdUntil = performance.now() + ms; };
  function step(dir) {
    const i = current();
    const j = (i + dir + n) % n;
    let target = starts[j];
    if (dir > 0 && j === 0) target = set; // wrap forwards
    if (dir < 0 && i === 0) target = starts[n - 1] - set; // wrap backwards
    moveTo(target); hold(6000);
  }
  rail.querySelector("[data-rail-next]")?.addEventListener("click", () => step(1));
  rail.querySelector("[data-rail-prev]")?.addEventListener("click", () => step(-1));

  function paint() {
    const paused = userPaused;
    toggle.setAttribute("aria-pressed", String(paused));
    toggle.querySelector("[data-when-playing]").hidden = paused;
    toggle.querySelector("[data-when-paused]").hidden = !paused;
    toggle.hidden = still(); // nothing moves on its own, so there is nothing to pause
  }
  toggle.addEventListener("click", () => { userPaused = !userPaused; local.set(PAUSE, userPaused ? "paused" : "playing"); paint(); });
  reduce.addEventListener?.("change", paint);
  new MutationObserver(paint).observe(html, { attributes: true, attributeFilter: ["class"] });

  // Pointer rest, focus, drag and visibility.
  view.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });
  view.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hover = false; });
  rail.addEventListener("focusin", (e) => {
    focusIn = true;
    const li = e.target.closest?.(".srail-slide");
    const i = real.indexOf(li);
    if (i < 0) return;
    // Bring the focused card fully into view.
    const vr = view.getBoundingClientRect(), r = li.getBoundingClientRect();
    if (r.left < vr.left + inset - 1 || r.right > vr.right - 1) moveTo(starts[i]);
  });
  rail.addEventListener("focusout", (e) => { if (!rail.contains(e.relatedTarget)) focusIn = false; });
  track.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const li = e.target.closest(".srail-slide"); const i = real.indexOf(li); if (i < 0) return;
    e.preventDefault();
    real[(i + (e.key === "ArrowRight" ? 1 : -1) + n) % n].querySelector("a")?.focus();
  });
  let sx = 0, sp = 0, moved = 0, pid = null;
  view.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pid = e.pointerId; sx = e.clientX; sp = pos; moved = 0; anim = null;
  });
  view.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx));
    if (!dragging && moved > 6) { dragging = true; rail.classList.add("is-dragging"); try { view.setPointerCapture(pid); } catch {} }
    if (dragging) { pos = norm(sp - dx); apply(); }
  });
  const release = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (dragging) { dragging = false; rail.classList.remove("is-dragging"); hold(4000); }
  };
  view.addEventListener("pointerup", release);
  view.addEventListener("pointercancel", release);
  // A drag is not a click on the card under the pointer.
  view.addEventListener("click", (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
  view.addEventListener("dragstart", (e) => e.preventDefault());
  if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(view);

  // The school last opened (or the one named in the address) starts selected, in the rail and the list.
  const fromHash = /^#school-([\w-]+)$/.exec(location.hash)?.[1];
  const lastSlug = fromHash || session.get(LAST);
  const li = real.find((x) => x.dataset.slug === lastSlug);
  measure();
  if (li) {
    pos = starts[real.indexOf(li)]; apply();
    li.classList.add("is-current");
    const row = document.getElementById(`school-${lastSlug}`);
    if (row && !fromHash) { row.classList.add("is-last"); const lab = row.querySelector("[data-last-label]"); if (lab) lab.hidden = false; }
  }
  addEventListener("resize", () => requestAnimationFrame(measure));
  document.fonts?.ready?.then(measure);
  addEventListener("load", measure);
  paint();
  requestAnimationFrame(frame);
  // Read-only handle for the QA scripts.
  window.kk = window.kk || {};
  window.kk.schoolRail = () => ({ pos, set, index: current(), running: running(), userPaused, clones: track.querySelectorAll(".is-clone").length });
}
