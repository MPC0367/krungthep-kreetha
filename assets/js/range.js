// The driving range bay plan and tray service preview (facilities/driving-range/).
// The layout comes from content/venues.json (a draft: the club has not confirmed numbering or the floor
// split). Status is simulated in this browser and stored in localStorage so it survives a reload and is
// shared between tabs: every half minute one or two bays move gently along vacant, in use, awaiting
// pickup, cleaning and back. The golfer's own bay (this device's session) is never changed by the
// simulation except for staff collecting the trays after a pickup request.
//   Scan to order: confirm the bay, choose trays, send once, get an order number; the bay shows In use.
//   Finished? Request tray pickup: the bay shows Awaiting pickup; a repeat press returns the same request.
//   Close bay (a preview control for range staff): ends the session and frees the bay, with a reason.
// Members' trays come from their balance (demo record plus orders placed here); visitors pay at the counter.
import { stateAt, bkk, clock, member } from "./venues.js";

const html = document.documentElement;
const th = html.lang === "th";
const T = (a, b) => (th ? a : b);
const root = document.querySelector("[data-range-plan]");
const cfg = JSON.parse(document.getElementById("rp-config")?.textContent || "null");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || html.classList.contains("is-paused");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const KEY = "kk.range.v1", DEV = "kk.range.device", LEDGER = (id) => `kk.range.ledger.${id}`;
const STALE_MS = 3 * 60e3, TICK_MS = 30e3, COLLECT_MS = 45e3, CLEAN_MS = 30e3;
const STATUSES = ["vacant", "in_use", "pickup", "cleaning", "out_of_service"];
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const ICON = Object.fromEntries([...document.querySelectorAll("[data-counts] li")].slice(0, 5).map((li) => [li.dataset.s, li.querySelector("svg").outerHTML]));
ICON.unknown = root?.querySelector(".rp-bay svg")?.outerHTML || "";
const word = (s) => cfg.words[s] || s;
const floorOf = (id) => cfg.floors.find((f) => id.startsWith(f.code));
const allBays = () => cfg.floors.flatMap((f) => Array.from({ length: f.count }, (_, k) => `${f.code}${String(k + 1).padStart(2, "0")}`));

if (root && cfg) init();

function init() {
  const device = (() => { let d = store.get(DEV); if (!d) { d = `d${Math.random().toString(36).slice(2, 10)}`; store.set(DEV, d); } return d; })();
  const rangeState = () => stateAt(cfg.hours);
  const canOrder = () => ["open", "soon"].includes(rangeState().state);

  // ---- State
  function seed() {
    const open = rangeState().state !== "closed";
    const bays = {};
    for (const id of allBays()) bays[id] = { s: "vacant", since: Date.now() };
    for (const [s, ids] of Object.entries(cfg.seed)) for (const id of ids) if (bays[id] && (open || s === "out_of_service")) bays[id] = { s, since: Date.now(), sid: s === "in_use" || s === "pickup" ? "sim" : null, pickupAt: s === "pickup" ? Date.now() : undefined };
    return { v: 1, at: Date.now(), seq: 17, bays, log: [] };
  }
  let st = store.get(KEY);
  if (!st || st.v !== 1 || !st.bays || allBays().some((id) => !st.bays[id])) { st = seed(); save(); }
  function save() { store.set(KEY, st); }
  function reload() { const s = store.get(KEY); if (s?.v === 1) st = s; }
  const own = (b) => b && b.sid === device;

  // ---- Elements
  const stage = root.querySelector("[data-rp-stage]"), listView = root.querySelector("[data-rp-list]");
  const panel = root.querySelector("[data-rp-panel]"), updated = root.querySelector("[data-rp-updated]");
  const say = document.createElement("p"); say.className = "sr-only"; say.setAttribute("aria-live", "polite"); root.append(say);
  const announce = (t) => { say.textContent = ""; setTimeout(() => { say.textContent = t; }, 30); };
  let floor = cfg.floors[0].id, view = "plan", selected = null, mode = "info", draft = null, shown = "";

  // ---- Paint the plan, counts, list and the updated line
  function paintBay(btn) {
    const id = btn.dataset.bay, b = st.bays[id], s = b?.s || "unknown";
    const mine = own(b) && (s === "in_use" || s === "pickup");
    if (btn.dataset.state !== s) {
      btn.dataset.state = s;
      btn.querySelector("svg").outerHTML = ICON[s];
      btn.querySelector(".rp-s").textContent = word(s);
      if (!still() && shown) { btn.classList.remove("is-changed"); void btn.offsetWidth; btn.classList.add("is-changed"); }
    }
    btn.classList.toggle("is-mine", mine);
    btn.querySelector(".rp-sr").textContent = word(s);
    btn.querySelector(".rp-sr-mine").textContent = mine ? T("ช่องของคุณ", "Your bay") : "";
    btn.setAttribute("aria-pressed", String(id === selected));
  }
  function paint() {
    root.querySelectorAll(".rp-bay").forEach(paintBay);
    for (const f of cfg.floors) {
      const ids = Object.keys(st.bays).filter((id) => id.startsWith(f.code));
      const n = Object.fromEntries(STATUSES.map((s) => [s, ids.filter((id) => st.bays[id].s === s).length]));
      root.querySelectorAll(`[data-counts="${f.id}"] [data-count]`).forEach((el) => { el.textContent = n[el.dataset.count]; });
      const fc = root.querySelector(`[data-floor-vacant="${f.id}"]`);
      if (fc) fc.textContent = T(`ว่าง ${n.vacant}`, `${n.vacant} vacant`);
    }
    // The feed's last update, and a stale warning when it has not refreshed for a while.
    const age = Date.now() - st.at, stale = age > STALE_MS;
    updated.dataset.stale = String(stale);
    const t = clock(bkk(st.at).mins);
    updated.textContent = stale ? T(`ไม่ได้อัปเดตตั้งแต่ ${t} สถานะอาจไม่ตรงกับปัจจุบัน`, `Not updated since ${t}. Statuses may be out of date.`) : T(`อัปเดต ${t}`, `Updated ${t}`);
    if (view === "list") paintList();
    paintPanel();
    shown = "yes";
  }
  function paintList() {
    const f = cfg.floors.find((x) => x.id === floor);
    const ids = Object.keys(st.bays).filter((id) => id.startsWith(f.code)).sort();
    listView.innerHTML = `<h3 class="sr-only">${esc(f.name)}</h3>${STATUSES.map((s) => {
      const these = ids.filter((id) => st.bays[id].s === s);
      return `<section class="rp-group" data-s="${s}"><h4 class="rp-group-h">${ICON[s]}<span>${esc(word(s))}</span><span class="num">${these.length}</span></h4>${these.length ? `<ul class="rp-chips">${these.map((id) => `<li><button type="button" class="rp-chip${own(st.bays[id]) ? " is-mine" : ""}" data-bay="${id}" aria-pressed="${id === selected}"><span class="num">${id}</span>${own(st.bays[id]) ? `<span class="sr-only">${T("ช่องของคุณ", "Your bay")}</span>` : ""}</button></li>`).join("")}</ul>` : `<p class="small muted">${T("ไม่มี", "None")}</p>`}</section>`;
    }).join("")}`;
  }

  // ---- The selected bay
  let balanceCache = null;
  async function balance() {
    const m = member(); if (!m) return null;
    try {
      balanceCache ||= fetch(`${html.dataset.root || "./"}assets/data/demo-members.json`).then((r) => r.json());
      const d = await balanceCache; const rec = d.members.find((x) => x.id === m.id);
      if (!rec) return null;
      return rec.trays.reduce((s, t) => s + t.qty, 0) + store.get(LEDGER(m.id), []).reduce((s, t) => s + t.qty, 0);
    } catch { return null; }
  }
  const head = (id) => { const f = floorOf(id), b = st.bays[id], s = b.s; return `<div class="rp-p-head"><p class="rp-p-k">${T("ช่องที่เลือก", "Selected bay")}</p><h3 class="rp-p-h"><span class="num">${id}</span><span class="rp-p-f">${esc(f.name)}</span></h3><p class="rp-p-s" data-state="${s}">${ICON[s]}<span>${esc(word(s))}</span>${own(b) && (s === "in_use" || s === "pickup") ? `<span class="rp-mine">${T("ช่องของคุณ", "Your bay")}</span>` : ""}</p></div>`; };
  const closedNote = () => { const r = rangeState(); if (r.state === "ended") return `<p class="rp-note">${T(`ปิดรับออร์เดอร์ของวันนี้แล้ว (ปิดการขาย ${clock(toMin(cfg.hours.last))}) ยังเรียกเก็บถาดและขอความช่วยเหลือได้`, `Orders have ended for today (last order ${clock(toMin(cfg.hours.last))}). Pickup and help are still available.`)}</p>`; if (!canOrder()) return `<p class="rp-note">${esc(r.text)}</p><p class="small muted">${T("สั่งถาดได้เมื่อสนามฝึกซ้อมเปิด", "Ordering opens with the range.")}</p>`; return ""; };
  const ordersOf = (b) => (b.orders || []).map((o) => `<li><span>${T("ออร์เดอร์", "Order")}</span> <span class="num">${o.no}</span><span class="rp-o-q">${T(`${o.qty} ถาด`, o.qty === 1 ? "1 tray" : `${o.qty} trays`)}</span><span class="num rp-o-t">${clock(bkk(o.at).mins)}</span></li>`).join("");
  function staffBox(id) {
    return `<div class="rp-staff"><p class="rp-staff-k">${T("สำหรับพนักงานสนามฝึกซ้อม (ตัวอย่าง)", "For range staff (preview control)")}</p>
      <p class="small">${T("ปิดช่องเมื่อเก็บถาดแล้ว หรือเมื่อผู้เล่นกลับไปโดยไม่ได้สแกน การปิดช่องไม่คืนถาดที่หักไปแล้ว", "Close the bay once the trays are collected, or when a golfer leaves without scanning. Closing a bay does not refund trays.")}</p>
      <div class="rp-staff-row"><div class="field"><label for="rp-reason">${T("เหตุผล", "Reason")}</label><select class="input" id="rp-reason" data-rp-reason><option value="collected">${T("เก็บถาดแล้ว", "Trays collected")}</option><option value="left">${T("ผู้เล่นกลับโดยไม่ได้สแกน", "Golfer left without scanning")}</option><option value="other">${T("อื่น ๆ", "Other")}</option></select></div><button type="button" class="btn secondary" data-rp-close="${id}">${T("ปิดช่อง", "Close bay")}</button></div></div>`;
  }
  // The visitor price as the club's poster lists it (content/venues.json); promotions are applied at the counter.
  const visitorPay = () => (cfg.visitorTray ? T(`ชำระที่เคาน์เตอร์สนามฝึกซ้อม ถาดละ ${cfg.visitorTray / 100} บาท ตามโปสเตอร์ของสมาคม`, `Pay at the range counter: THB ${cfg.visitorTray / 100} a tray, as the club's poster lists.`) : T("ชำระที่เคาน์เตอร์สนามฝึกซ้อม", "Pay at the range counter."));
  const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

  function infoHtml(id) {
    const b = st.bays[id], s = b.s, mine = own(b);
    let body = "";
    if (s === "vacant") {
      body = `<p>${T("ช่องนี้ว่างอยู่ เมื่ออยู่ที่สนามฝึกซ้อม การสแกนคิวอาร์โค้ดที่ช่องจะเปิดขั้นตอนนี้", "This bay is free. At the range, scanning the code on the bay opens this step.")}</p>${closedNote()}<p class="vn-actions"><button type="button" class="btn" data-rp-scan${canOrder() ? "" : " disabled"}>${T("สแกนเพื่อสั่งถาด", "Scan to order")}</button></p>`;
    } else if (s === "in_use" && mine) {
      body = `<p>${T("ออร์เดอร์ของคุณในรอบนี้", "Your orders in this session")}</p><ul class="rp-orders">${ordersOf(b)}</ul>${closedNote()}<p class="vn-actions">${canOrder() ? `<button type="button" class="btn secondary" data-rp-more>${T("สั่งถาดเพิ่ม", "Order more trays")}</button>` : ""}<button type="button" class="btn" data-rp-pickup>${T("ซ้อมเสร็จแล้ว เรียกเก็บถาด", "Finished? Request tray pickup")}</button></p>`;
    } else if (s === "in_use") {
      body = `<p>${T("มีผู้เล่นใช้ช่องนี้อยู่ ลองเลือกช่องที่ว่าง", "Another golfer is using this bay. Choose a vacant one.")}</p>`;
    } else if (s === "pickup") {
      body = mine
        ? `<p>${T(`เรียกเก็บถาดแล้วเมื่อ ${clock(bkk(b.pickupAt).mins)} พนักงานกำลังมาเก็บถาด`, `Pickup requested at ${clock(bkk(b.pickupAt).mins)}. Staff are on their way to collect the trays.`)}</p><ul class="rp-orders">${ordersOf(b)}</ul><p class="vn-actions"><button type="button" class="btn" disabled>${T("เรียกเก็บถาดแล้ว", "Pickup requested")}</button></p>`
        : `<p>${T("ผู้เล่นซ้อมเสร็จแล้ว พนักงานจะมาเก็บถาด", "The golfer has finished. Staff will collect the trays.")}</p>`;
    } else if (s === "cleaning") {
      body = `<p>${T("พนักงานกำลังทำความสะอาดช่องนี้ อีกสักครู่จะว่าง", "Staff are cleaning this bay. It will be free shortly.")}</p>`;
    } else if (s === "out_of_service") {
      body = `<p>${T("ช่องนี้งดให้บริการชั่วคราว", "This bay is out of service for now.")}</p>`;
    }
    return `${head(id)}${body}${["in_use", "pickup", "cleaning"].includes(s) ? staffBox(id) : ""}`;
  }
  function orderHtml(id) {
    const f = floorOf(id), b = st.bays[id];
    return `${head(id)}<form class="rp-order" data-rp-order novalidate>
      <h4 class="rp-o-h">${b.s === "in_use" ? T("สั่งถาดเพิ่ม", "Order more trays") : T("สแกนเพื่อสั่งถาด", "Scan to order")}</h4>
      <dl class="rp-confirm"><div><dt>${T("ช่อง", "Bay")}</dt><dd class="num">${id}</dd></div><div><dt>${T("ชั้น", "Floor")}</dt><dd>${esc(f.name)}</dd></div></dl>
      <label class="check"><input type="checkbox" data-rp-ok${draft.ok ? " checked" : ""}><span>${T("ใช่ นี่คือช่องของฉัน", "Yes, this is my bay")}</span></label>
      <div class="rp-qty" role="group" aria-labelledby="rp-qty-l"><span id="rp-qty-l">${T("จำนวนถาด", "Trays")}</span><button type="button" class="rp-step" data-q="-1" aria-label="${T("ลดหนึ่งถาด", "One tray fewer")}"${draft.qty <= 1 ? " disabled" : ""}>&minus;</button><output class="num" data-rp-qty aria-live="polite">${draft.qty}</output><button type="button" class="rp-step" data-q="1" aria-label="${T("เพิ่มหนึ่งถาด", "One tray more")}"${draft.qty >= cfg.trayMax ? " disabled" : ""}>+</button></div>
      <p class="rp-pay" data-rp-pay>${member() ? T("กำลังตรวจยอดถาดของคุณ", "Checking your tray balance") : visitorPay()}</p>
      <p class="rp-err" data-rp-err role="alert" hidden></p>
      <p class="vn-actions"><button type="submit" class="btn" data-rp-send>${T("ส่งออร์เดอร์", "Send order")}</button><button type="button" class="btn secondary" data-rp-cancel>${T("ยกเลิก", "Cancel")}</button></p>
    </form>`;
  }
  async function fillPay() {
    const el = panel.querySelector("[data-rp-pay]"); if (!el) return;
    const m = member();
    if (!m) { el.textContent = visitorPay(); return; }
    const bal = await balance();
    el.textContent = bal == null ? T("ถาดจะหักจากยอดคงเหลือของสมาชิก", "Trays come from your member balance.") : T(`ถาดจะหักจากยอดคงเหลือของคุณ เหลือ ${bal} ถาด`, `Trays come from your member balance: ${bal} left.`);
  }
  function paintPanel(force = false) {
    if (!selected) return;
    const b = st.bays[selected];
    const sig = `${selected}|${mode}|${b.s}|${b.sid === device}|${(b.orders || []).length}|${canOrder()}|${rangeState().state}`;
    if (!force && sig === panel.dataset.sig) return;
    // A form being filled in is never redrawn under the golfer's hands (the simulation leaves the bay alone).
    if (!force && mode === "order" && panel.dataset.sig?.startsWith(`${selected}|order|`)) return;
    panel.dataset.sig = sig;
    panel.innerHTML = mode === "order" ? orderHtml(selected) : infoHtml(selected);
    if (mode === "order") fillPay();
  }
  function select(id, { focus = true } = {}) {
    selected = id; mode = "info"; draft = null;
    const f = floorOf(id); if (f.id !== floor) setFloor(f.id);
    root.querySelectorAll("[data-bay]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.bay === id)));
    paintPanel(true);
    if (focus) {
      panel.focus({ preventScroll: true });
      const r = panel.getBoundingClientRect();
      if (r.top > innerHeight - 140 || r.bottom < 0) panel.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" });
    }
  }

  // ---- Actions
  function placeOrder(form) {
    const err = form.querySelector("[data-rp-err]"), send = form.querySelector("[data-rp-send]");
    const fail = (t) => { err.textContent = t; err.hidden = false; send.disabled = false; send.classList.remove("is-loading"); };
    err.hidden = true;
    if (!form.querySelector("[data-rp-ok]").checked) return fail(T("กรุณายืนยันว่านี่คือช่องของคุณ", "Please confirm that this is your bay."));
    if (!canOrder()) return fail(T("ตอนนี้สั่งถาดไม่ได้ สนามฝึกซ้อมปิดรับออร์เดอร์แล้ว", "Orders are closed at the range right now."));
    if (send.disabled) return; // one submission at a time
    send.disabled = true; send.classList.add("is-loading");
    const key = draft.key, qty = draft.qty, id = selected;
    // The order is sent once: a retry with the same key returns the order already placed.
    setTimeout(async () => {
      reload();
      const b = st.bays[id];
      const done = (b.orders || []).find((o) => o.key === key);
      if (done) return finish(id, done, true);
      if (!(b.s === "vacant" || (b.s === "in_use" && own(b)))) return fail(T("มีผู้เล่นใช้ช่องนี้แล้ว กรุณาเลือกช่องอื่น", "Someone has just taken this bay. Please choose another."));
      const m = member();
      if (m) {
        const bal = await balance();
        if (bal != null && qty > bal) return fail(T(`ยอดถาดไม่พอ เหลือ ${bal} ถาด เลือกจำนวนน้อยลง หรือชำระที่เคาน์เตอร์`, `Not enough trays in your balance (${bal} left). Choose fewer, or pay at the counter.`));
      }
      st.seq = (st.seq || 0) + 1;
      const order = { no: String(2400 + st.seq), qty, at: Date.now(), key, pay: m ? "balance" : "counter" };
      if (b.s === "vacant") st.bays[id] = { s: "in_use", since: Date.now(), sid: device, orders: [order] };
      else b.orders = [...(b.orders || []), order];
      st.log.push({ at: Date.now(), bay: id, what: "order", no: order.no, qty });
      save();
      if (m) { const led = store.get(LEDGER(m.id), []); led.push({ date: bkk().iso, kind: "redemption", qty: -qty, bay: id, order: order.no }); store.set(LEDGER(m.id), led); }
      finish(id, order, false);
    }, 650);
  }
  function finish(id, order, repeat) {
    mode = "info"; draft = null;
    paint(); paintPanel(true);
    const msg = T(`ส่งออร์เดอร์ ${order.no} แล้ว พนักงานจะนำถาดมาส่งที่ช่อง ${id}`, `Order ${order.no} sent. Staff will bring the trays to bay ${id}.`);
    panel.insertAdjacentHTML("afterbegin", `<p class="rp-done" data-rp-done><span>${esc(msg)}</span></p>`);
    announce(repeat ? T(`ออร์เดอร์ ${order.no} ส่งไปแล้ว`, `Order ${order.no} was already sent.`) : msg);
  }
  function requestPickup(id) {
    reload();
    const b = st.bays[id];
    if (!own(b)) return paintPanel(true);
    if (b.s !== "pickup") { b.s = "pickup"; b.pickupAt = Date.now(); st.log.push({ at: Date.now(), bay: id, what: "pickup" }); save(); }
    paint(); paintPanel(true);
    announce(T(`เรียกเก็บถาดที่ช่อง ${id} แล้ว พนักงานกำลังมา`, `Pickup requested for bay ${id}. Staff are on their way.`));
  }
  function closeBay(id, reason) {
    reload();
    const b = st.bays[id]; if (!b || b.s === "vacant" || b.s === "out_of_service") return;
    st.log.push({ at: Date.now(), bay: id, what: "close", reason, operator: "preview", from: b.s });
    st.bays[id] = { s: "vacant", since: Date.now() };
    save(); paint(); paintPanel(true);
    announce(T(`ปิดช่อง ${id} แล้ว ช่องนี้ว่าง`, `Bay ${id} closed. It now shows as vacant.`));
  }

  // ---- The simulation: a gentle feed
  function tick() {
    reload();
    const now = Date.now(), r = rangeState(), taking = ["open", "soon"].includes(r.state);
    // Staff collect trays after a pickup request, then clean the bay.
    for (const [id, b] of Object.entries(st.bays)) {
      if (b.s === "pickup" && now - (b.pickupAt || b.since) > COLLECT_MS) st.bays[id] = { s: "cleaning", since: now };
      else if (b.s === "cleaning" && now - b.since > CLEAN_MS && Math.random() < 0.6) st.bays[id] = { s: "vacant", since: now };
    }
    // One or two other bays change.
    const pool = Object.keys(st.bays).filter((id) => id !== selected && !own(st.bays[id]) && st.bays[id].s !== "out_of_service");
    for (let k = 0; k < (Math.random() < 0.5 ? 1 : 2) && pool.length; k++) {
      const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], b = st.bays[id];
      if (b.s === "vacant" && taking && Math.random() < 0.5) st.bays[id] = { s: "in_use", since: now, sid: "sim" };
      else if (b.s === "in_use" && (!taking || Math.random() < 0.45)) st.bays[id] = { ...b, s: "pickup", pickupAt: now };
    }
    st.at = now;
    save(); paint();
  }
  setInterval(tick, TICK_MS);
  // Back from another tab or a sleeping device: catch up at once.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { reload(); paint(); if (Date.now() - st.at > TICK_MS) tick(); } });
  addEventListener("storage", (e) => { if (e.key === KEY) { reload(); paint(); } });
  setInterval(() => paint(), 60e3); // the updated line and the range's open state

  // ---- Controls
  function setFloor(id) {
    floor = id;
    root.querySelectorAll("[data-floor-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.floorBtn === id)));
    root.querySelectorAll("[data-floor]").forEach((el) => { el.hidden = view !== "plan" || el.dataset.floor !== id; });
    root.querySelectorAll("[data-legend]").forEach((el) => { el.hidden = el.dataset.legend !== id; });
    if (view === "list") paintList();
  }
  function setView(v) {
    view = v;
    root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    listView.hidden = v !== "list";
    setFloor(floor);
  }
  root.addEventListener("click", (e) => {
    const t = e.target;
    const fb = t.closest("[data-floor-btn]"); if (fb) return setFloor(fb.dataset.floorBtn);
    const vb = t.closest("[data-view]"); if (vb) return setView(vb.dataset.view);
    const bay = t.closest("[data-bay]"); if (bay) return select(bay.dataset.bay);
    if (t.closest("[data-rp-scan]") || t.closest("[data-rp-more]")) { mode = "order"; draft = { qty: 1, ok: false, key: `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }; paintPanel(true); panel.querySelector("[data-rp-ok]")?.focus(); return; }
    if (t.closest("[data-rp-cancel]")) { mode = "info"; draft = null; paintPanel(true); return; }
    const step = t.closest("[data-q]");
    if (step && draft) {
      draft.qty = Math.min(cfg.trayMax, Math.max(1, draft.qty + Number(step.dataset.q)));
      panel.querySelector("[data-rp-qty]").textContent = draft.qty;
      panel.querySelector('[data-q="-1"]').disabled = draft.qty <= 1;
      panel.querySelector('[data-q="1"]').disabled = draft.qty >= cfg.trayMax;
      return;
    }
    if (t.closest("[data-rp-pickup]")) return requestPickup(selected);
    const cb = t.closest("[data-rp-close]"); if (cb) return closeBay(cb.dataset.rpClose, panel.querySelector("[data-rp-reason]")?.value || "other");
  });
  root.addEventListener("change", (e) => { if (e.target.matches("[data-rp-ok]") && draft) { draft.ok = e.target.checked; const err = panel.querySelector("[data-rp-err]"); if (err && e.target.checked) err.hidden = true; } });
  root.addEventListener("submit", (e) => { const f = e.target.closest("[data-rp-order]"); if (!f) return; e.preventDefault(); placeOrder(f); });
  document.addEventListener("kk:member", () => { if (mode === "order") fillPay(); });

  paint();
  // A bay named in the address (a scanned code would carry it): #bay-B04 opens it.
  const m = /^#bay-([A-Z]\d{2})$/.exec(location.hash);
  if (m && st.bays[m[1]]) select(m[1], { focus: false });
}
