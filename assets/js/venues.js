// Facility pages (src/build/pages/venues.mjs): the live open/closed line for each venue, worked out in
// Bangkok time from the hours in content/venues.json (embedded as #vn-hours), restaurant table requests
// for signed-in members (kept in this browser, always "awaiting the restaurant's reply", never confirmed),
// and the members clubhouse, whose content exists only while window.kk.member() returns a member.
// English is written here for en, zh and ja; i18n-runtime.js translates it on Chinese and Japanese pages.
const html = document.documentElement;
const th = html.lang === "th";
const T = (a, b) => (th ? a : b);
const LOCALE = { th: "th-TH", en: "en-GB", zh: "zh-CN", ja: "ja-JP" }[html.lang] || "en-GB";
const BKK = 7 * 3600e3; // Thailand keeps UTC+7 all year
const DK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY = th ? ["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
/** "07:30" from minutes after midnight. */
export const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** A time as the page's language writes it: "07:30", or "07.30 น." in Thai. */
export const clock = (m) => (th ? `${hhmm(m).replace(":", ".")} น.` : hhmm(m));
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
export const member = () => { try { return typeof window.kk?.member === "function" ? window.kk.member() : null; } catch { return null; } };
const toast = (m) => window.kk?.toast?.(m);

/** Bangkok calendar parts of an instant. */
export function bkk(ms = Date.now()) {
  const d = new Date(ms + BKK);
  return { iso: d.toISOString().slice(0, 10), dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const DATA = (() => { try { return JSON.parse(document.getElementById("vn-hours")?.textContent || "null"); } catch { return null; } })();
const HOLIDAYS = DATA?.holidays || [];

/** A venue's spans on a Bangkok date, in minutes: [[open, close], ...], [] when closed, "tbc" when unstated. */
export function spansOn(hours, iso, dow, holidays = HOLIDAYS) {
  const key = DK[dow], hol = hours.holiday;
  // A dated change from SPINE replaces that day's hours (spans null = closed all day).
  const ex = (hours.exceptions || []).find((e) => e.date === iso);
  if (ex) return (ex.spans || []).map(([a, b]) => [hm(a), hm(b)]);
  if (hol && holidays.includes(iso) && (!hol.days || hol.days.includes(key))) {
    if (hol.tbc) return "tbc";
    if (hol.spans) return hol.spans.map(([a, b]) => [hm(a), hm(b)]);
  }
  return (hours.week[key] || []).map(([a, b]) => [hm(a), hm(b)]);
}

/** The state of a venue at an instant: open, soon (within the hour of closing or last order), ended
 *  (orders over, still open), closed or unknown, with the words to show. */
export function stateAt(hours, ms = Date.now()) {
  const now = bkk(ms);
  const today = spansOn(hours, now.iso, now.dow);
  if (today === "tbc") return { state: "unknown", text: T("วันหยุดนักขัตฤกษ์ กรุณาโทรสอบถามเวลาเปิดวันนี้", "Public holiday: please call to check today's hours") };
  const ex = (hours.exceptions || []).find((e) => e.date === now.iso);
  const lastHM = ex ? (ex.last ?? hours.last) : hours.last; // a change without its own last order keeps the usual one
  const last = lastHM ? hm(lastHM) : null;
  const span = today.find(([a, b]) => now.mins >= a && now.mins < b);
  if (span) {
    const close = span[1];
    if (last != null && last < close) {
      if (now.mins >= last) return { state: "ended", text: T(`ปิดรับออร์เดอร์แล้ว เปิดถึง ${clock(close)}`, `Orders have ended. Open until ${clock(close)}`) };
      return { state: last - now.mins <= 60 ? "soon" : "open", text: T(`เปิดอยู่ ปิดการขาย ${clock(last)}`, `Open now, last order ${clock(last)}`) };
    }
    if (close - now.mins <= 60) return { state: "soon", text: T(`ใกล้ปิด ปิด ${clock(close)}`, `Closing soon, at ${clock(close)}`) };
    return { state: "open", text: T(`เปิดอยู่ ถึง ${clock(close)}`, `Open now, until ${clock(close)}`) };
  }
  const later = today.find(([a]) => a > now.mins);
  if (later) return { state: "closed", text: T(`ปิดอยู่ เปิด ${clock(later[0])}`, `Closed now, opens at ${clock(later[0])}`), next: later[0] };
  for (let k = 1; k <= 7; k++) {
    const d = bkk(ms + k * 864e5);
    const s = spansOn(hours, d.iso, d.dow);
    if (s === "tbc") return { state: "closed", text: T(`ปิดอยู่ ${DAY[d.dow]}เป็นวันหยุดนักขัตฤกษ์ กรุณาโทรสอบถามเวลาเปิด`, `Closed now. ${DAY[d.dow]} is a public holiday: please call to check the hours`) };
    if (s.length) return { state: "closed", text: k === 1 ? T(`ปิดอยู่ เปิดพรุ่งนี้ ${clock(s[0][0])}`, `Closed now, opens tomorrow at ${clock(s[0][0])}`) : T(`ปิดอยู่ เปิด${DAY[d.dow]} ${clock(s[0][0])}`, `Closed now, opens ${DAY[d.dow]} at ${clock(s[0][0])}`) };
  }
  return { state: "closed", text: T("ปิด", "Closed") };
}

// ---- Live lines
function paintStates() {
  if (!DATA) return;
  for (const el of document.querySelectorAll("[data-vn-state]")) {
    const h = DATA.venues[el.dataset.vnState]; if (!h) continue;
    const s = stateAt(h);
    el.dataset.state = s.state;
    const span = el.querySelector("span");
    if (span.textContent !== s.text) span.textContent = s.text;
  }
}
paintStates();
// Repaint on the next minute, then every minute; and when the page comes back into view.
setTimeout(() => { paintStates(); setInterval(paintStates, 60e3); }, 60e3 - (Date.now() % 60e3) + 50);
document.addEventListener("visibilitychange", () => { if (!document.hidden) paintStates(); });

// ---- Restaurant table requests (members)
const RES_KEY = (id) => `kk.dining.requests.${id}`;
const dateLabel = (iso, today) => {
  const s = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Bangkok" }).format(new Date(`${iso}T12:00:00+07:00`));
  return iso === today ? T(`วันนี้ ${s}`, `Today, ${s}`) : s;
};
const partyText = (n) => (th ? `${n} ท่าน` : n === 1 ? "1 person" : `${n} people`);

function reservations(root) {
  const id = root.dataset.reserve, name = root.dataset.venueName;
  const hours = DATA?.venues[id];
  const out = root.querySelector("[data-reserve-out]"), form = root.querySelector("[data-reserve-form]"), list = root.querySelector("[data-reserve-list]");
  const dateSel = form.querySelector("[data-res-date]"), timeSel = form.querySelector("[data-res-time]"), err = form.querySelector("[data-res-error]");
  const submit = form.querySelector("[data-res-submit]");

  function fillDates() {
    const now = bkk(), keep = dateSel.value;
    const opts = [];
    for (let k = 0; k < 14; k++) {
      const d = bkk(Date.now() + k * 864e5);
      const s = hours ? spansOn(hours, d.iso, d.dow) : [];
      if (s === "tbc" || !s.length) continue;
      opts.push(`<option value="${d.iso}">${esc(dateLabel(d.iso, now.iso))}</option>`);
    }
    dateSel.innerHTML = opts.join("");
    if (keep && [...dateSel.options].some((o) => o.value === keep)) dateSel.value = keep;
    fillTimes();
  }
  function fillTimes() {
    const keep = timeSel.value, iso = dateSel.value;
    if (!iso || !hours) { timeSel.innerHTML = ""; return; }
    const d = new Date(`${iso}T12:00:00+07:00`), dow = bkk(d.getTime()).dow, now = bkk();
    const spans = spansOn(hours, iso, dow);
    const slots = [];
    // Every half hour from opening to an hour before closing; the restaurant sets its own last seating.
    if (Array.isArray(spans)) for (const [a, b] of spans) for (let m = Math.ceil(a / 30) * 30; m <= b - 60; m += 30) if (iso !== now.iso || m > now.mins + 30) slots.push(m);
    timeSel.innerHTML = slots.length ? slots.map((m) => `<option value="${hhmm(m)}">${esc(clock(m))}</option>`).join("") : `<option value="" disabled selected>${esc(T("วันนี้ไม่มีเวลาให้เลือกแล้ว", "No times left on this day"))}</option>`;
    const preferred = [...timeSel.options].find((o) => o.value === keep) || [...timeSel.options].find((o) => o.value === "18:30") || timeSel.options[0];
    if (preferred) timeSel.value = preferred.value;
  }
  const mine = () => { const m = member(); return m ? store.get(RES_KEY(m.id), []).filter((r) => r.venue === id) : []; };
  function renderList() {
    const rows = mine();
    list.hidden = !rows.length;
    if (!rows.length) { list.innerHTML = ""; return; }
    const today = bkk().iso;
    list.innerHTML = `<h3 class="h3">${esc(T("คำขอของคุณ", "Your requests"))}</h3><ul class="vn-res-items">${rows.slice().reverse().map((r) => `<li class="vn-res-item" data-state="${r.status}">
      <p class="vn-res-when"><span>${esc(dateLabel(r.date, today))}</span><span class="num">${esc(clock(hm(r.time)))}</span><span>${esc(partyText(r.party))}</span></p>
      <p class="vn-res-status"><span>${esc(r.status === "withdrawn" ? T("ถอนคำขอแล้ว", "Withdrawn") : T("รอร้านตอบกลับ", "Awaiting the restaurant's reply"))}</span></p>
      ${r.note ? `<p class="vn-res-note">${esc(r.note)}</p>` : ""}
      ${r.status === "awaiting" ? `<p><button type="button" class="btn secondary small" data-res-withdraw="${esc(r.id)}">${esc(T("ถอนคำขอ", "Withdraw request"))}</button></p>` : ""}
    </li>`).join("")}</ul>`;
  }
  function render() {
    const m = member();
    out.hidden = !!m; form.hidden = !m;
    if (m) fillDates();
    renderList();
  }
  dateSel.addEventListener("change", fillTimes);
  form.addEventListener("change", () => { err.hidden = true; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const m = member(); if (!m) return render();
    err.hidden = true;
    const f = new FormData(form);
    const rec = { id: `R${Date.now().toString(36).toUpperCase()}`, venue: id, venueName: name, party: Number(f.get("party")), date: f.get("date"), time: f.get("time"), note: String(f.get("note") || "").trim().slice(0, 300), contact: f.get("contact"), at: Date.now(), status: "awaiting" };
    if (!rec.date || !rec.time) { err.textContent = T("กรุณาเลือกวันที่และเวลา", "Choose a date and a time."); err.hidden = false; return; }
    const all = store.get(RES_KEY(m.id), []);
    if (all.some((r) => r.venue === id && r.date === rec.date && r.time === rec.time && r.status === "awaiting")) {
      err.textContent = T("คุณส่งคำขอสำหรับวันและเวลานี้ไว้แล้ว ร้านจะตอบกลับคำขอเดิม", "You have already asked for this date and time. The restaurant will reply to that request."); err.hidden = false; return;
    }
    submit.disabled = true;
    all.push(rec);
    if (!store.set(RES_KEY(m.id), all)) { submit.disabled = false; err.textContent = T("บันทึกคำขอไม่สำเร็จ กรุณาโทรหาร้าน", "Your request could not be saved. Please call the restaurant."); err.hidden = false; return; }
    form.querySelector("textarea").value = "";
    submit.disabled = false;
    renderList();
    toast(T("ส่งคำขอแล้ว ยังไม่ถือว่ายืนยันจนกว่าร้านจะตอบกลับ", "Request sent. It is not confirmed until the restaurant replies."));
  });
  list.addEventListener("click", (e) => {
    const b = e.target.closest("[data-res-withdraw]"); const m = member(); if (!b || !m) return;
    const all = store.get(RES_KEY(m.id), []).map((r) => (r.id === b.dataset.resWithdraw ? { ...r, status: "withdrawn" } : r));
    store.set(RES_KEY(m.id), all); renderList();
  });
  document.addEventListener("kk:member", render);
  render();
}
document.querySelectorAll("[data-reserve]").forEach(reservations);

// ---- Members clubhouse: content only while a member is signed in
const mc = document.querySelector("[data-members-clubhouse]");
if (mc) {
  const gate = mc.querySelector("[data-mc-gate]"), box = mc.querySelector("[data-mc-content]");
  const root = html.dataset.root || "./";
  const explicit = html.dataset.target === "artifact";
  const link = (p) => `${root}${html.lang}/${p}${explicit ? "index.html" : ""}`;
  const office = mc.dataset.office || "";
  const tel = `tel:+66${office.replace(/\D/g, "").replace(/^0/, "")}`;
  const tbc = T("รอยืนยัน", "To be confirmed");
  const row = (k, v, note) => `<div><dt>${esc(k)}</dt><dd><span class="vn-tbc">${esc(v)}</span>${note ? `<span class="vn-note">${esc(note)}</span>` : ""}</dd></div>`;
  const draw = () => {
    const m = member();
    if (!m) { box.innerHTML = ""; box.hidden = true; gate.hidden = false; return; }
    gate.hidden = true; box.hidden = false;
    box.innerHTML = `<p class="vn-mc-who"><span>${esc(T("เข้าสู่ระบบในชื่อ", "Signed in as"))}</span> <b>${esc(m.name)}</b></p>
      <div class="vn-glance">
        <div class="vn-copy">
          <h2 class="h3">${esc(T("ภายในคลับเฮาส์สมาชิก", "Inside the members clubhouse"))}</h2>
          <dl class="vn-facts">
            ${row(T("ฟิตเนส", "Gym"), tbc, T("สมาคมยังไม่ได้แจ้งเวลาเปิด", "Opening hours not yet supplied by the club."))}
            <div><dt>${esc(T("ห้องล็อกเกอร์คลับเฮาส์สมาชิก", "Members clubhouse locker room"))}</dt><dd><a href="${link("facilities/lockers/building-1/")}">${esc(T("เวลาเปิด เบอร์โทร และรายละเอียด", "Hours, phone and details"))}</a><span class="vn-note">${esc(T("อาคาร 1 ตามเลขอาคารของสมาคม โทรต่อ 133", "Building 1 in the club's numbering, extension 133"))}</span></dd></div>
            ${row(T("วิธีเข้าใช้", "Getting in"), tbc, T("ระหว่างนี้สอบถามได้ที่สำนักงานสมาคม", "Until then, ask the association office."))}
          </dl>
          <p class="vn-actions"><a class="btn" href="${tel}">${esc(T("โทรหาสำนักงานสมาคม", "Call the association office"))}</a></p>
        </div>
        <aside class="vn-side">
          <h2 class="h3">${esc(T("ที่ตั้ง", "Where"))}</h2>
          <p>${esc(T("ทางทิศเหนือของกรีนซ้อม สมาชิกที่เข้าสู่ระบบจะเห็นตำแหน่งบนแผนผังสโมสร", "North of the practice green. Signed-in members see it on the facilities plan."))}</p>
          <p><a class="link-arrow" href="${link("facilities/")}">${esc(T("เปิดแผนผังสโมสร", "Open the facilities plan"))} <span class="arrow" aria-hidden="true">&rarr;</span></a></p>
          <h2 class="h3">${esc(T("ประกาศ", "Notices"))}</h2>
          <p class="muted">${esc(T("ยังไม่มีประกาศ", "No notices at the moment."))}</p>
        </aside>
      </div>`;
  };
  document.addEventListener("kk:member", draw);
  addEventListener("storage", (e) => { if (e.key === "kk.member") setTimeout(draw, 0); });
  draw();
}
