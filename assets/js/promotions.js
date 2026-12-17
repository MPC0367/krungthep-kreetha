// Promotions pages.
//   Rates and offers: the offer countdown runs from an exact Bangkok end time, so a refresh never restarts
//   it; at the end it stops, removes the action and opens the standard rates. "Find eligible times" gets
//   the next eligible play date. Member rates are fetched only while a member is signed in.
//   QA only: ?offerPreview=1 gives the offer a sample end 3 days ahead for this tab (sessionStorage);
//   ?offerPreview=0 clears it. Never linked from any page.
//   Service fees: the 2026 course-hire figures are marked as ended once Bangkok's calendar passes them.
//   Tournaments and events: an enquiry with a Check details step, kept in this browser and answered with
//   a reference marked as awaiting the club's reply. It never books anything.
// Chinese and Japanese pages: messages are written in English and translated by i18n-runtime.js.
const html = document.documentElement;
const lang = html.lang;
const th = lang === "th";
const T = (a, b) => (th ? a : b);
const root = html.dataset.root || "./";
const LOC = { th: "th-TH-u-ca-buddhist", en: "en-GB", zh: "zh-CN", ja: "ja-JP" }[lang] || "en-GB";
const BKK = 7 * 3600e3;
const bkkIso = (t = Date.now()) => new Date(t + BKK).toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const pad = (n) => String(n).padStart(2, "0");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const store = (area) => ({ get(k) { try { return area().getItem(k); } catch { return null; } }, set(k, v) { try { area().setItem(k, v); return true; } catch { return false; } }, del(k) { try { area().removeItem(k); } catch {} } });
const local = store(() => localStorage), session = store(() => sessionStorage);

function fmtDay(iso, opts = {}) {
  const s = new Intl.DateTimeFormat(LOC, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok", ...opts }).format(new Date(iso.length === 10 ? `${iso}T12:00:00+07:00` : iso));
  return s.replace(/พ\.ศ\.\s*/g, "").replace(/^([A-Za-z]+),\s/, "$1 ");
}
function fmtEnd(iso) {
  const d = fmtDay(iso, { weekday: "long" });
  const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }).format(new Date(iso));
  return th ? `${d} เวลา ${t.replace(":", ".")} น.` : lang === "en" ? `${d}, ${t}` : `${d} ${t}`;
}
const show = (el, on) => { if (el) el.hidden = !on; };

// ---------------------------------------------------------------- Offer
const offerEl = document.querySelector("[data-offer]");
if (offerEl) initOffer(offerEl);

function initOffer(el) {
  let data;
  try { data = JSON.parse(el.querySelector("[data-offer-data]").textContent); } catch { return; }
  const $ = (s) => el.querySelector(s);
  const q = new URLSearchParams(location.search);
  const PK = "kk.offerPreview";
  const pv = q.get("offerPreview");
  if (pv === "0") session.del(PK);
  if (pv === "1") {
    // A sample end for checking the countdown, kept for this tab so a refresh does not restart it.
    let end = session.get(PK);
    if (!end || !Number.isFinite(Date.parse(end))) { end = new Date(Date.now() + (data.previewDays || 3) * 864e5).toISOString(); session.set(PK, end); }
    data.endsAt = end;
    show($("[data-cd-preview]"), true);
  }
  const endsAt = data.endsAt ? Date.parse(data.endsAt) : null;
  let timer = 0;

  if (endsAt) {
    const t = $("[data-end-time]");
    t.dateTime = new Date(endsAt).toISOString(); t.textContent = fmtEnd(data.endsAt);
    show($("[data-end-set]"), true); show($("[data-end-none]"), false); show($("[data-cd]"), true);
  }

  function ended() {
    clearInterval(timer); timer = 0;
    el.classList.add("is-ended");
    show($("[data-cd]"), false); show($("[data-end-set]"), false); show($("[data-end-none]"), false);
    const over = $("[data-end-over]"); const ot = over?.querySelector("time");
    if (ot) { ot.dateTime = new Date(endsAt).toISOString(); ot.textContent = fmtEnd(data.endsAt); }
    show(over, true);
    show($("[data-offer-label]"), false); show($("[data-offer-ended-label]"), true);
    $("[data-offer-actions]")?.remove(); // the action goes with the offer
    show($("[data-offer-ended-note]"), true);
    document.querySelectorAll("[data-offer-dup]").forEach((x) => { x.hidden = true; });
    const std = document.querySelector("[data-std-rates]"); if (std) std.open = true;
  }

  function tick() {
    const left = endsAt - Date.now();
    if (left <= 0) return ended();
    const d = Math.floor(left / 864e5), h = Math.floor((left % 864e5) / 36e5), m = Math.floor((left % 36e5) / 6e4);
    const set = (k, v) => { const b = $(`[data-cd-${k}]`); if (b && b.textContent !== v) b.textContent = v; };
    set("d", pad(d)); set("h", pad(h)); set("m", pad(m));
    eligible();
  }

  // The next date the offer can be played: inside the play dates, after today's window has passed, on a
  // day the tee sheet is open, and before the offer ends.
  // With an offer calendar (from SPINE): only days it runs, its left-out dates and public holiday rule
  // applied, and only while its booking window is open today.
  const runs = (d) => {
    const c = data.calendar; if (!c) return true;
    if ((c.excludedDates || []).includes(d)) return false;
    if ((data.holidays || []).includes(d)) { if (c.holidays === "exclude") return false; if (c.holidays === "add") return true; }
    return (c.weekdays || []).includes(dow(d) || 7);
  };
  function nextEligible(now = Date.now()) {
    const nowMin = Math.floor(((now + BKK) % 864e5) / 6e4);
    let d = bkkIso(now);
    if (data.booking && ((data.booking.from && d < data.booking.from) || (data.booking.to && d > data.booking.to))) return null;
    if (data.window && nowMin > hm(data.window.to)) d = addDays(d, 1);
    if (data.play?.from && d < data.play.from) d = data.play.from;
    for (let i = 0; i < 90; i++, d = addDays(d, 1)) {
      if (data.play?.to && d > data.play.to) return null;
      if ((data.closed || []).includes(dow(d)) || !runs(d)) continue;
      if (endsAt && Date.parse(`${d}T${data.window?.from || "00:00"}:00+07:00`) >= endsAt) return null;
      return d;
    }
    return null;
  }
  let lastDate = null;
  function eligible() {
    const a = $("[data-offer-cta]"); if (!a) return;
    const d = nextEligible();
    if (d === lastDate) return;
    lastDate = d;
    if (!d) { $("[data-offer-actions]")?.remove(); return; }
    const u = new URL(a.getAttribute("href"), location.href);
    u.searchParams.set("date", d); u.searchParams.set("golfers", String(data.golfers || 2)); u.searchParams.set("offer", data.id);
    a.href = u.href;
    const nx = $("[data-offer-next]"); const tt = nx?.querySelector("time");
    if (tt) { tt.dateTime = d; tt.textContent = fmtDay(d, { weekday: "long" }); show(nx, true); }
  }

  if (endsAt) { tick(); if (endsAt > Date.now()) timer = setInterval(tick, 1000); }
  else { eligible(); setInterval(eligible, 60e3); }
}

// ---------------------------------------------------------------- Member rates
const mr = document.querySelector("[data-member-rates]");
if (mr) {
  const body = mr.querySelector("[data-member-rates-body]");
  const guest = mr.querySelector(".mr-guest");
  let seq = 0;
  const cell = (m) => (m == null ? `<td class="rt-v is-ask">${T("รอสมาคมยืนยัน", "To be confirmed")}</td>` : `<td class="rt-v"><span class="amt">${th ? `${(m / 100).toLocaleString("th-TH")} บาท` : `THB ${(m / 100).toLocaleString("en-US")}`}</span></td>`);
  const render = async (member) => {
    const my = ++seq;
    if (!member) { body.innerHTML = ""; show(guest, true); return; } // signing out empties the private view
    show(guest, false);
    try {
      const r = await fetch(`${root}assets/data/member-rates.json`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      if (my !== seq || !window.kk?.member?.()) return;
      const pick = (o) => (th ? o.th : o.en);
      body.innerHTML = `<p class="quiet">${T("แสดงเพราะคุณเข้าสู่ระบบสมาชิกแล้ว", "Shown because you are signed in as a member.")}</p>
        <div class="rt-wrap"><table class="rt"><caption class="sr-only">${T("อัตราสมาชิก", "Member rates")}</caption>
        <thead><tr><td class="rt-corner"></td><th scope="col">${T("วันธรรมดา", "Weekday")}</th><th scope="col">${T("เสาร์ และอาทิตย์", "Weekend")}</th></tr></thead>
        <tbody>${d.rows.map((x) => `<tr><th scope="row">${esc(pick(x.label))}</th>${cell(x.weekday)}${cell(x.weekend)}</tr>`).join("")}</tbody></table></div>
        <p class="quiet">${esc(pick(d.billing))}</p>`;
    } catch {
      if (my !== seq) return;
      body.innerHTML = `<p class="quiet">${T("โหลดอัตราสมาชิกไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง", "Member rates could not be loaded. Try refreshing the page.")}</p>`;
    }
  };
  render(window.kk?.member?.() || null);
  document.addEventListener("kk:member", (e) => render(e.detail || null));
}

// ---------------------------------------------------------------- Service fees: 2026 figures
document.querySelectorAll("[data-fee-validity]").forEach((sec) => {
  if (bkkIso() <= sec.dataset.validTo) return;
  sec.classList.add("is-historical");
  show(sec.querySelector("[data-when-valid]"), false); show(sec.querySelector("[data-when-ended]"), true);
});

// ---------------------------------------------------------------- Event enquiry
const form = document.querySelector("[data-ev-form]");
if (form) initEnquiry(form);

function initEnquiry(form) {
  const $ = (s) => form.querySelector(s);
  const steps = Object.fromEntries([...form.querySelectorAll("[data-ev-step]")].map((s) => [s.dataset.evStep, s]));
  const go = (name, focusEl) => { for (const [k, s] of Object.entries(steps)) s.hidden = k !== name; form.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); focusEl?.focus({ preventScroll: true }); };
  const radios = (name) => [...form.querySelectorAll(`input[name="${name}"]`)];
  const checked = (name) => radios(name).find((r) => r.checked) || null;
  const labelOf = (input) => input?.closest("label")?.textContent.trim() || "";
  const optText = (sel) => sel.options[sel.selectedIndex]?.textContent.trim() || "";

  // Mondays from today in Bangkok (course hire is on Mondays only), in the page's own language.
  const sel = $("[data-ev-mondays]");
  const keep = sel.value;
  const first = (() => { const t = bkkIso(); return addDays(t, ((8 - dow(t)) % 7) || 7); })();
  [...sel.options].slice(1).forEach((o) => o.remove());
  for (let i = 0; i < 26; i++) { const d = addDays(first, i * 7); const o = document.createElement("option"); o.value = d; o.textContent = fmtDay(d, { weekday: "long" }); sel.append(o); }
  if (keep && [...sel.options].some((o) => o.value === keep)) sel.value = keep;

  const sessionBox = $("[data-ev-session]");
  const reachBox = $("[data-ev-reach]");
  const reach = $("#ev-reach");
  const picks = [...document.querySelectorAll("[data-pick]")];
  function sync() {
    const pk = checked("package")?.value;
    show(sessionBox, pk === "half-day");
    picks.forEach((a) => a.classList.toggle("is-picked", a.dataset.pick === pk));
    const ch = checked("channel")?.value;
    show(reachBox, !!ch);
    reachBox.querySelectorAll("[data-reach-label]").forEach((s) => { s.hidden = s.dataset.reachLabel !== (ch || "phone"); });
    const kind = { phone: ["tel", "tel", "tel"], line: ["text", "off", "text"], email: ["email", "email", "email"] }[ch || "phone"];
    reach.type = kind[0]; reach.autocomplete = kind[1]; reach.inputMode = kind[2];
  }
  form.addEventListener("change", (e) => { sync(); if (e.target.closest("[aria-invalid], .has-error")) check(e.target); });
  form.addEventListener("input", (e) => { if (e.target.getAttribute("aria-invalid") === "true") check(e.target); });

  // Prefill from the fee rows (?package=half-day|full-day, optional ?session and ?date).
  const q = new URLSearchParams(location.search);
  const setRadio = (name, v) => { const r = radios(name).find((x) => x.value === v); if (r) r.checked = true; return !!r; };
  if (q.get("package")) setRadio("package", q.get("package"));
  if (q.get("session")) setRadio("session", q.get("session"));
  if (q.get("date") && [...sel.options].some((o) => o.value === q.get("date"))) sel.value = q.get("date");
  picks.forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    setRadio("package", a.dataset.pick); sync();
    try { const u = new URL(location.href); u.searchParams.set("package", a.dataset.pick); u.hash = "enquiry"; history.replaceState(null, "", u); } catch {}
    if (!steps.edit.hidden) { form.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); checked("package")?.focus({ preventScroll: true }); }
  }));
  sync();

  // ---- Validation: each problem shows next to its field; nothing typed is ever cleared.
  const MSG = {
    package: T("เลือกครึ่งวัน เต็มวัน หรือยังไม่แน่ใจ", "Choose half day, full day or not sure yet."),
    session: T("เลือกรอบเช้า รอบบ่าย หรือรอบไหนก็ได้", "Choose the morning, the afternoon or either."),
    date: T("เลือกวันจันทร์ที่ต้องการ", "Choose a Monday."),
    golfers: T("กรอกจำนวนนักกอล์ฟเป็นตัวเลข ตั้งแต่ 4 ถึง 600 คน", "Enter the number of golfers, from 4 to 600."),
    name: T("กรอกชื่อผู้ติดต่อ", "Enter the name of the person we should reply to."),
    channel: T("เลือกช่องทางให้สมาคมตอบกลับ", "Choose how the club should reply."),
    phone: T("ตรวจสอบเบอร์โทร ตัวเลข 8 ถึง 15 หลัก ใส่รหัสประเทศได้", "Check the phone number: 8 to 15 digits, a country code is fine."),
    line: T("ตรวจสอบ LINE ID", "Check the LINE ID."),
    email: T("ตรวจสอบรูปแบบอีเมล", "Check the email address."),
  };
  function problem(key) {
    const v = (n) => String(form.elements[n]?.value ?? "").trim();
    switch (key) {
      case "package": return checked("package") ? "" : MSG.package;
      case "session": return checked("package")?.value !== "half-day" || checked("session") ? "" : MSG.session;
      case "date": return v("date") ? "" : MSG.date;
      case "golfers": { const g = v("golfers").replace(/[,\s]/g, ""); return /^\d+$/.test(g) && +g >= 4 && +g <= 600 ? "" : MSG.golfers; }
      case "name": return v("name").length >= 2 ? "" : MSG.name;
      case "channel": return checked("channel") ? "" : MSG.channel;
      case "reach": {
        const ch = checked("channel")?.value; if (!ch) return "";
        const r = v("reach");
        if (ch === "phone") return /^\+?\d{8,15}$/.test(r.replace(/[\s().-]/g, "")) ? "" : MSG.phone;
        if (ch === "line") return /^@?[A-Za-z0-9._-]{2,40}$/.test(r) ? "" : MSG.line;
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r) ? "" : MSG.email;
      }
    }
    return "";
  }
  const KEYS = ["package", "session", "date", "golfers", "name", "channel", "reach"];
  const hostOf = (key) => (["package", "session", "channel"].includes(key) ? (key === "session" ? sessionBox : form.querySelector(`[data-ev-field="${key}"]`)) : form.elements[key]?.closest(".field"));
  const controlOf = (key) => (["package", "session", "channel"].includes(key) ? radios(key)[0] : form.elements[key]);
  function mark(key, msg) {
    const host = hostOf(key); if (!host) return;
    let p = host.querySelector(":scope > .field-error");
    if (!p) { p = document.createElement("p"); p.className = "field-error"; p.id = `ev-err-${key}`; p.hidden = true; host.append(p); }
    p.textContent = msg; p.hidden = !msg;
    host.classList.toggle("has-error", !!msg);
    const ctl = ["package", "session", "channel"].includes(key) ? radios(key) : [form.elements[key]];
    ctl.forEach((c) => { if (!c) return; if (msg) { c.setAttribute("aria-invalid", "true"); const ids = new Set((c.getAttribute("aria-describedby") || "").split(" ").filter(Boolean)); ids.add(p.id); c.setAttribute("aria-describedby", [...ids].join(" ")); } else c.removeAttribute("aria-invalid"); });
  }
  function check(target) {
    const key = target.name === "reach" ? "reach" : KEYS.find((k) => k === target.name);
    if (key) mark(key, problem(key));
    if (key === "channel") mark("reach", form.elements.reach.value ? problem("reach") : "");
  }
  const errBox = $("[data-ev-errors]");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const bad = KEYS.map((k) => [k, problem(k)]);
    bad.forEach(([k, m]) => mark(k, m));
    const list = bad.filter(([, m]) => m);
    if (list.length) {
      errBox.textContent = list.length === 1 ? T("มี 1 ช่องที่ต้องแก้ไข", "1 field needs a look.") : T(`มี ${list.length} ช่องที่ต้องแก้ไข`, `${list.length} fields need a look.`);
      errBox.hidden = false;
      controlOf(list[0][0])?.focus();
      return;
    }
    errBox.hidden = true;
    summary();
    go("check", $("[data-ev-check-h]"));
  });

  // ---- Check details
  const rows = () => {
    const pk = checked("package"), ss = checked("session"), ch = checked("channel");
    const after = [form.elements.banquet.checked && labelOf(form.elements.banquet), form.elements.catering.checked && labelOf(form.elements.catering)].filter(Boolean);
    const v = (n) => String(form.elements[n].value || "").trim();
    return [
      [T("รูปแบบการปิดสนาม", "Course hire"), [labelOf(pk), pk?.value === "half-day" ? labelOf(ss) : ""].filter(Boolean).join("\n")],
      [T("วันจันทร์ที่ต้องการ", "Preferred Monday"), optText(sel)],
      [T("ความยืดหยุ่นของวัน", "How flexible is the date?"), optText(form.elements.flex)],
      [T("จำนวนนักกอล์ฟ", "Golfers"), v("golfers").replace(/[,\s]/g, "")],
      [T("รูปแบบการแข่งขัน", "Format"), optText(form.elements.format)],
      [T("หลังจบการแข่งขัน", "After golf"), after.length ? after.join("\n") : T("ไม่ต้องการ", "Nothing added"), !after.length],
      [T("ชื่อผู้ติดต่อ", "Contact person"), [v("name"), v("org")].filter(Boolean).join("\n")],
      [T("ให้ตอบกลับทาง", "Reply by"), `${labelOf(ch)}\n${v("reach")}`],
      [T("หมายเหตุ", "Notes"), v("notes") || T("ไม่มี", "None"), !v("notes")],
    ];
  };
  // Labels are translated (on zh and ja pages) by the runtime; what the visitor typed is never touched.
  function summary() { $("[data-ev-summary]").innerHTML = rows().map(([k, val, ours]) => `<div><dt>${esc(k)}</dt><dd${ours ? "" : " data-no-i18n"}>${esc(val)}</dd></div>`).join(""); }
  $("[data-ev-edit]").addEventListener("click", () => go("edit", checked("package") || radios("package")[0]));
  const KEY = "kk.demo.eventEnquiries";
  const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const ref = () => `EV-${bkkIso().slice(2).replace(/-/g, "")}-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ALPHA[b % ALPHA.length]).join("")}`;
  $("[data-ev-send]").addEventListener("click", () => {
    const err = $("[data-ev-send-error]");
    const r = ref();
    const record = { ref: r, at: new Date().toISOString(), status: "awaiting_reply", kind: "event-enquiry", lang, page: html.dataset.page, ...Object.fromEntries(new FormData(form)) };
    let saved = false;
    try {
      const list = JSON.parse(local.get(KEY) || "[]");
      list.push(record);
      saved = local.set(KEY, JSON.stringify(list.slice(-20))) && JSON.parse(local.get(KEY) || "[]").some((x) => x.ref === r);
    } catch { saved = false; }
    if (!saved) { show(err, true); err.focus?.(); return; } // nothing stored, so nothing is claimed
    show(err, false);
    $("[data-ev-ref]").textContent = r;
    go("done", $("[data-ev-done-h]"));
    window.kk?.toast?.(T("บันทึกคำขอแล้ว รอสมาคมตอบกลับ", "Enquiry saved. Awaiting the club's reply."));
  });
  $("[data-ev-new]").addEventListener("click", () => {
    form.reset(); KEYS.forEach((k) => mark(k, "")); errBox.hidden = true; sync();
    go("edit", radios("package")[0]);
  });
}
