// The phone book: small pure helpers shared by the tee sheet (one set of search criteria), the portrait
// yardage book on the hole pages (page-turn decisions) and the scorecard (one tee choice across views),
// plus the scorecard's phone list when that page is open. Importing this module has no side effects
// outside the scorecard page, so node tests can load it directly.

export const CATEGORIES = ["visitor", "member_guest", "member"];
/** Scorecard tee sets in explorer order: tee "1" is Blue, "2" White, "3" Yellow, "4" Red. */
export const TEE_SETS = ["blue", "white", "yellow", "red"];
const TEE_KEY = "kk.tee";

/**
 * One set of criteria for the tee sheet. Order: the language switch's own handoff (carried), then valid
 * explicit public query values (a fresh tab from the home finder or a shared link), then the saved
 * search, then defaults. Invalid values are skipped, never coerced. The golfer type is only a search
 * value: whether member prices apply is decided by the service from a verified member number.
 */
export function searchCriteria({ query = "", carried = {}, saved = {}, maxGroup = 20 } = {}) {
  const q = query instanceof URLSearchParams ? query : new URLSearchParams(query || "");
  const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
  const isParty = (n) => n !== "" && n != null && Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= maxGroup;
  const isCat = (c) => CATEGORIES.includes(c);
  const first = (ok, ...vals) => vals.find((v) => v != null && ok(v));
  const g = first(isParty, carried?.golfers, q.get("golfers"), saved?.golfers);
  return {
    date: first(isDate, carried?.date, q.get("date"), saved?.date) ?? null,
    golfers: g == null ? 2 : Number(g),
    category: first(isCat, carried?.category, q.get("category"), saved?.category) ?? "visitor",
  };
}

/** Page turns in the yardage book: horizontal intent first (past a small slop), then about a fifth of
 *  the page width to commit; anything shorter springs back. Touches that start at a screen edge belong
 *  to the browser (back and forward gestures). */
export const TURN = { slop: 10, ratio: 1.15, commit: 0.2, edge: 24, settle: 220 };
export function swipeIntent(dx, dy) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < TURN.slop) return "pending";
  return ax > ay * TURN.ratio ? "turn" : "scroll";
}
/** -1 previous, 1 next, 0 spring back. Dragging left (negative dx) turns to the next page. */
export function swipeCommit(dx, width) { return Math.abs(dx) >= width * TURN.commit ? (dx < 0 ? 1 : -1) : 0; }
export const fromEdge = (x, width) => x < TURN.edge || x > width - TURN.edge;
/** The book's own order stops at 01 and 18: 18 offers the scorecard and a return to 1, 01 offers the index. */
export function turnTo(n, dir, total = 18) { const m = n + dir; return m < 1 || m > total ? null : m; }

export function savedTee() { try { const v = sessionStorage.getItem(TEE_KEY); return /^[1-4]$/.test(v || "") ? v : null; } catch { return null; } }
export function saveTee(id) { try { if (/^[1-4]$/.test(String(id))) sessionStorage.setItem(TEE_KEY, String(id)); } catch {} }

// ---- Scorecard on a phone: one row per hole for the chosen tee; a tapped row opens the hole and Back
// returns to that row. The tee cards are the selector for every view (list, full table and print).
function scorecard(root) {
  const page = root.closest("[data-sc-page]") || document;
  const radios = [...page.querySelectorAll('input[name="sc-tee"]')];
  const list = root.querySelector("[data-sc-list]");
  const ROW = "kk.scRow";
  const apply = (set) => { page.dataset.tee = set; radios.forEach((r) => { r.checked = r.value === set; }); };
  const initial = TEE_SETS[Number(savedTee() || 1) - 1] || "blue";
  apply(initial);
  radios.forEach((r) => r.addEventListener("change", () => { if (!r.checked) return; apply(r.value); saveTee(TEE_SETS.indexOf(r.value) + 1); }));
  list.addEventListener("click", (e) => { const a = e.target.closest("a[data-sc-row]"); if (a) try { sessionStorage.setItem(ROW, a.dataset.scRow); } catch {} });
  const shown = () => getComputedStyle(root).display !== "none";
  const mark = (n, { focus = false } = {}) => {
    const row = list.querySelector(`a[data-sc-row="${n}"]`); if (!row || !shown()) return;
    list.querySelectorAll(".is-target").forEach((x) => x.classList.remove("is-target"));
    row.classList.add("is-target");
    row.scrollIntoView({ block: "center", behavior: "auto" });
    if (focus) row.focus({ preventScroll: true });
  };
  // Back from a hole page: the row that was tapped comes back into view with focus; a #h7 link marks hole 7.
  const back = () => { let n = null; try { n = sessionStorage.getItem(ROW); sessionStorage.removeItem(ROW); } catch {} if (n) mark(n, { focus: true }); };
  const hash = () => { const m = /^#h(\d{1,2})$/.exec(location.hash); if (m) mark(Number(m[1])); };
  addEventListener("pageshow", (e) => { if (e.persisted) { apply(TEE_SETS[Number(savedTee() || 1) - 1] || "blue"); back(); } });
  addEventListener("hashchange", hash);
  let pending = null; try { pending = sessionStorage.getItem(ROW); } catch {}
  if (pending) back(); else hash();
}
if (typeof document !== "undefined") { const sc = document.querySelector("[data-sc-book]"); if (sc) scorecard(sc); }
