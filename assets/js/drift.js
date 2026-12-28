// The self-moving galleries ([data-drift], src/build/facilities.mjs). They go on moving slowly by themselves, and the
// visitor can move them too (founder, 28 Dec 2026): sideways on a trackpad, a wheel with Shift, a finger, or a drag with the
// mouse, in both directions and without an end. A flick carries on and slows down; then the strip waits a moment and moves
// by itself again. It stands still under the mouse, under the keyboard's focus, with reduced motion and with the site's
// "Pause motion"; it can still be moved by hand then. A press without a drag opens the picture, as before.
const reduce = matchMedia("(prefers-reduced-motion: reduce)"), html = document.documentElement;
const REST = 1400; // ms after the visitor's last move before it goes on by itself
const SLIP = 5; // px a press may wander and still be a press

function drift(view) {
  const track = view.querySelector(".drift-track"), fig = view.closest(".drift");
  let x = 0, loop = 0, speed = 0, throwing = 0, glide = null, last = 0, raf = 0, seen = false, over = false, until = 0, grip = null, dragged = false;
  const show = () => { if (loop) x = ((x % loop) + loop) % loop; track.style.transform = `translate3d(${-x.toFixed(2)}px, 0, 0)`; };
  const measure = () => {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0, now = (track.scrollWidth + gap) / 2;
    if (!view.clientWidth || Math.abs(now - loop) < .5) return;
    if (loop) x *= now / loop;
    loop = now; show();
  };
  const own = () => loop / (parseFloat(fig.style.getPropertyValue("--drift-dur")) || 60); // px a second, as the design has it
  const calm = () => reduce.matches || html.classList.contains("is-paused");
  const focused = () => { const a = document.activeElement; return view.contains(a) && a.matches(":focus-visible"); };
  function step(now) {
    raf = 0;
    if (!seen || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (glide != null) { const d = glide * (1 - Math.exp(-dt * 11)); x += d; glide -= d; if (Math.abs(glide) < .4) { x += glide; glide = null; } until = now + REST; }
    else if (grip?.moving) speed = 0;
    else if (Math.abs(throwing) > 12) { x += throwing * dt; throwing *= Math.exp(-dt / .38); speed = 0; until = now + REST; }
    else {
      throwing = 0;
      const want = calm() || over || focused() || grip || now < until ? 0 : own();
      speed += (want - speed) * (1 - Math.exp(-dt * 4)); // starts and stops softly
      x += speed * dt;
    }
    show();
    raf = requestAnimationFrame(step);
  }
  const wake = () => { if (!raf && seen && !document.hidden) { last = 0; raf = requestAnimationFrame(step); } };
  const touched = () => { until = performance.now() + REST; wake(); };

  // Sideways on a trackpad, or a wheel with Shift. Up and down stays the page's.
  view.addEventListener("wheel", (e) => {
    const side = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!side || e.ctrlKey) return;
    e.preventDefault(); // also keeps the browser from going back a page
    x += side * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view.clientWidth : 1);
    throwing = 0; glide = null; show(); touched();
  }, { passive: false });

  // A drag: the mouse's main button, a finger or a pen. A finger going up or down scrolls the page (touch-action in site.css).
  view.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    dragged = false; throwing = 0; glide = null;
    grip = { id: e.pointerId, from: e.clientX, at: x, moving: false, trail: [[e.timeStamp, e.clientX]] };
    wake();
  });
  view.addEventListener("pointermove", (e) => {
    if (e.pointerId !== grip?.id) return;
    if (!grip.moving) {
      if (Math.abs(e.clientX - grip.from) <= SLIP) return;
      grip.moving = dragged = true; grip.from += Math.sign(e.clientX - grip.from) * SLIP; // no jump when it takes hold
      try { view.setPointerCapture(e.pointerId); } catch {}
      view.classList.add("is-dragging");
    }
    x = grip.at - (e.clientX - grip.from); show();
    grip.at = x + (e.clientX - grip.from); // stays right when the strip comes round
    grip.trail.push([e.timeStamp, e.clientX]);
    while (grip.trail.length > 2 && e.timeStamp - grip.trail[0][0] > 90) grip.trail.shift();
  });
  const release = (e) => {
    if (e.pointerId !== grip?.id) return;
    const { moving, trail } = grip; grip = null; view.classList.remove("is-dragging");
    if (!moving) return;
    const [t0, x0] = trail[0], [t1, x1] = trail.at(-1);
    // thrown only when it was still moving at the end
    throwing = e.type === "pointerup" && t1 > t0 && e.timeStamp - t1 < 90 ? Math.max(-3200, Math.min(3200, -(x1 - x0) / (t1 - t0) * 1000)) : 0;
    if (reduce.matches) throwing = 0;
    touched();
  };
  view.addEventListener("pointerup", release);
  view.addEventListener("pointercancel", release);
  view.addEventListener("dragstart", (e) => e.preventDefault());
  // the end of a drag is not a press on the picture under it
  view.addEventListener("click", (e) => { if (dragged && e.detail) { e.preventDefault(); e.stopPropagation(); } dragged = false; }, true);

  view.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") over = true; });
  view.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { over = false; wake(); } });
  // The keyboard: the picture in focus comes into view. The browser's own scrolling of the box is undone.
  view.addEventListener("scroll", () => { if (view.scrollLeft) view.scrollLeft = 0; });
  view.addEventListener("focusin", (e) => {
    const b = e.target.closest("button"); if (!b || !b.matches(":focus-visible")) return;
    view.scrollLeft = 0;
    // The places of the strip where this very picture is in view (its copy does not hold the focus), and the shorter way
    // round to the nearer end of them.
    const edge = view.clientWidth * .06, at = b.getBoundingClientRect().left - track.getBoundingClientRect().left, hi = Math.min(loop - 1, Math.max(1, at - edge)), lo = Math.min(hi, Math.max(1, at + b.offsetWidth - view.clientWidth + edge)); // 1: clear of the seam
    throwing = 0;
    if (loop && (x < lo || x > hi)) {
      const [way] = [lo, hi].map((v) => v - x - loop * Math.round((v - x) / loop)).sort((p, q) => Math.abs(p) - Math.abs(q));
      if (calm()) { x += way; show(); } else glide = way;
    }
    touched();
  });

  view.classList.add("is-live");
  new ResizeObserver(measure).observe(track);
  new ResizeObserver(measure).observe(view);
  new IntersectionObserver((l) => { seen = l.at(-1).isIntersecting; wake(); }).observe(view);
  document.addEventListener("visibilitychange", wake);
  measure();
}

for (const view of document.querySelectorAll("[data-drift]")) drift(view);
