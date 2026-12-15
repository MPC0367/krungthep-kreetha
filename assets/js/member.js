// Member preview: sign in with a Member ID and password, the header avatar, members-only content and
// the member account (next round, range trays, rounds, scorecards, handicap status).
// The accounts are fictional (assets/data/demo-members.json); the session and anything a member adds
// stay in this browser. A real launch replaces this with SPINE's member service.
//
//   window.kk.member()  ->  null, or { id, name, initials, tier } in the page's language
//   document event "kk:member" (detail: the same value) whenever it changes
//   [data-members-only] shows only when signed in (html.is-member, see site.css)
const html = document.documentElement;
const th = html.lang === "th";
const T = (a, b) => (th ? a : b);
const root = html.dataset.root || "./";
const route = ["th", "en", "zh", "ja"].includes(html.lang) ? html.lang : "en";
const explicit = html.dataset.target === "artifact";
const link = (p) => `${root}${route}/${p}${explicit && p.endsWith("/") ? "index.html" : ""}`;
const KEY = "kk.member", RETURN = "kk.memberReturn", CARDS = (id) => `kk.member.cards.${id}`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const toast = (m) => window.kk?.toast?.(m);
let data = null;
const loadData = () => (data ||= fetch(`${root}assets/data/demo-members.json`).then((r) => r.json()));

// ---- Session ----
const SESSION_DAYS = 30;
function session() {
  const s = store.get(KEY);
  if (!s?.id) return null;
  if (s.at && Date.now() - s.at > SESSION_DAYS * 864e5) { store.del(KEY); return null; }
  return s;
}
function publicView(s) {
  if (!s) return null;
  const pick = (o) => (o && typeof o === "object" ? (th ? o.th : o.en) || o.en : o);
  return { id: s.id, name: pick(s.name), initials: s.initials, tier: pick(s.tier) };
}
function apply() {
  const s = session(), v = publicView(s);
  html.classList.toggle("is-member", !!s);
  document.querySelectorAll("[data-member-initials]").forEach((el) => { el.textContent = v?.initials || ""; });
  document.querySelectorAll("[data-member-name]").forEach((el) => { el.textContent = v ? T(`บัญชีของฉัน ${v.name}`, `Your account, ${v.name}`) : T("บัญชีของฉัน", "Your account"); });
  document.querySelectorAll("[data-member-name-visible]").forEach((el) => { el.textContent = v ? v.name : T("บัญชีของฉัน", "Your account"); });
  document.querySelectorAll("[data-member-avatar]").forEach((a) => a.setAttribute("title", v ? v.name : ""));
  return v;
}
function announce() { document.dispatchEvent(new CustomEvent("kk:member", { detail: publicView(session()) })); }
function signIn(m) {
  store.set(KEY, { id: m.id, name: m.name, initials: m.initials, tier: m.tier, since: m.since, at: Date.now() });
  apply(); announce();
}
function signOut() {
  store.del(KEY);
  // Private views go with the session: the account sections are emptied, not just hidden.
  document.querySelectorAll("[data-member-private] [data-acct-next], [data-member-private] [data-acct-hcp], [data-member-private] [data-acct-trays], [data-member-private] [data-acct-cards], [data-member-private] [data-acct-rounds], [data-acct-who]").forEach((el) => { el.textContent = ""; });
  editor?.reset(true);
  apply(); announce();
  toast(T("ออกจากระบบแล้ว", "You have signed out."));
}

window.kk = window.kk || {};
window.kk.member = () => publicView(session());
window.kk.memberSignOut = signOut;
apply();
announce();
addEventListener("storage", (e) => { if (e.key === KEY) { apply(); announce(); if (account) renderAccount(); } });
document.addEventListener("click", (e) => {
  const login = e.target.closest("a[data-member-login]");
  if (login && !document.querySelector("[data-member-form]")) { try { sessionStorage.setItem(RETURN, location.pathname + location.search + location.hash); } catch {} }
  if (e.target.closest("[data-member-signout]")) { e.preventDefault(); signOut(); if (loginPage) renderLogin(); }
});

// ---- Dates ----
const LOCALE = { th: "th-TH", en: "en-GB", zh: "zh-CN", ja: "ja-JP" }[html.lang] || "en-GB";
const asDate = (iso) => new Date(`${iso}T12:00:00+07:00`);
const fmtDay = (iso, o = { weekday: "short", day: "numeric", month: "short", year: "numeric" }) => new Intl.DateTimeFormat(LOCALE, { ...o, timeZone: "Asia/Bangkok" }).format(asDate(iso));
const fmtTime = (hhmm) => (th ? `${hhmm.replace(":", ".")} น.` : hhmm);
const startTee = (s) => (s === "10" ? T("แท่นที 10", "10th tee") : T("แท่นที 1", "1st tee"));
const yearOf = (y) => (th ? String(Number(y) + 543) : String(y));
const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

// ---- Login page ----
const loginPage = document.querySelector("[data-member-form]");
function renderLogin() {
  const v = publicView(session());
  const form = loginPage, signed = document.querySelector("[data-member-signed]");
  form.hidden = !!v;
  signed.hidden = !v;
  if (v) signed.querySelector("[data-member-signed-name]").textContent = `${v.name} (${v.id})`;
}
if (loginPage) {
  renderLogin();
  const form = loginPage;
  const idIn = form.querySelector("#m-id"), pwIn = form.querySelector("#m-pw"), err = form.querySelector("[data-member-error]");
  const fieldErr = (input, msg) => {
    const p = form.querySelector(`[data-err-for="${input.id}"]`);
    input.closest(".field").classList.toggle("has-error", !!msg);
    input.setAttribute("aria-invalid", String(!!msg));
    if (msg) { p.textContent = msg; p.hidden = false; input.setAttribute("aria-describedby", [input.id === "m-id" ? "m-id-hint" : "", p.id].filter(Boolean).join(" ")); }
    else { p.hidden = true; p.textContent = ""; if (input.id === "m-id") input.setAttribute("aria-describedby", "m-id-hint"); else input.removeAttribute("aria-describedby"); }
  };
  form.querySelector("[data-pw-toggle]").addEventListener("click", (e) => {
    const b = e.currentTarget, show = pwIn.type === "password";
    pwIn.type = show ? "text" : "password";
    b.setAttribute("aria-pressed", String(show));
    b.textContent = show ? b.dataset.on : b.dataset.off;
  });
  [idIn, pwIn].forEach((i) => i.addEventListener("input", () => { fieldErr(i, ""); err.hidden = true; }));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    const id = idIn.value.trim().toUpperCase().replace(/\s+/g, ""), pw = pwIn.value;
    fieldErr(idIn, id ? "" : T("กรุณากรอกหมายเลขสมาชิก", "Enter your Member ID."));
    fieldErr(pwIn, pw ? "" : T("กรุณากรอกรหัสผ่าน", "Enter your password."));
    if (!id) return idIn.focus();
    if (!pw) return pwIn.focus();
    const submit = form.querySelector("[data-member-submit]");
    submit.disabled = true;
    let list = [];
    try { list = (await loadData()).members; } catch {
      submit.disabled = false;
      err.textContent = T("ตอนนี้ยังตรวจสอบบัญชีไม่ได้ ลองอีกครั้ง", "We cannot check your account right now. Please try again.");
      err.hidden = false; return;
    }
    const m = list.find((x) => x.id === id && x.password === pw);
    submit.disabled = false;
    if (!m) {
      err.textContent = T("หมายเลขสมาชิกหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบแล้วลองอีกครั้ง", "That Member ID and password do not match. Check both and try again.");
      err.hidden = false; pwIn.value = ""; pwIn.focus(); return;
    }
    signIn(m);
    let back = null; try { back = sessionStorage.getItem(RETURN); sessionStorage.removeItem(RETURN); } catch {}
    const safe = back && back.startsWith("/") && !back.startsWith("//") && !/\/member\/login\//.test(back);
    location.href = safe ? back : link("member/account/");
  });
}

// ---- Account page ----
const account = document.querySelector("[data-acct-body]");
let editor = null;
const statusText = (s) => ({ draft: T("ฉบับร่าง", "Draft"), pending: T("รอตรวจสอบ", "Pending review"), accepted: T("รับรองแล้ว", "Accepted"), correction: T("ขอให้แก้ไข", "Correction requested") })[s] || s;
const sourceText = (s) => ({ clubhouse: T("ส่งที่เคาน์เตอร์คลับเฮาส์", "Handed in at the clubhouse"), photo: T("ส่งพร้อมภาพการ์ด", "Sent with a photo"), typed: T("กรอกเอง", "Typed in") })[s] || "";
const sum = (a) => (a.every((x) => Number.isInteger(x)) ? a.reduce((s, x) => s + x, 0) : null);
const card9 = (scores) => ({ out: sum(scores.slice(0, 9)), in: sum(scores.slice(9)), total: sum(scores) });

function memberRecord(d, s) { return d.members.find((m) => m.id === s.id) || null; }
/** The member's cards: the fixture overlaid with what this browser added for this member only. */
function cardsOf(m) {
  const local = store.get(CARDS(m.id), []);
  const byRound = new Map(m.cards.map((c) => [c.round, { ...c }]));
  for (const c of local) byRound.set(c.round, { ...byRound.get(c.round), ...c });
  return [...byRound.values()];
}
function saveCard(m, card) {
  const local = store.get(CARDS(m.id), []).filter((c) => c.round !== card.round);
  local.push(card);
  return store.set(CARDS(m.id), local);
}

async function renderNext(el) {
  const none = `<div class="next-empty"><p class="nr-day">${T("ยังไม่มีรอบที่จองไว้", "No round booked yet.")}</p><p class="small muted">${T("เมื่อจองเวลาออกรอบแล้ว รอบถัดไปจะแสดงที่นี่ พร้อมวันที่ แท่นที และหมายเลขการจอง", "Once you book, your next round shows here with its date, tee and booking reference.")}</p><a class="btn small" href="${link("tee-times/")}">${T("จองเวลาออกรอบ", "Book a tee time")} <span class="arrow" aria-hidden="true">&rarr;</span></a></div>`;
  el.innerHTML = none;
  // The booking made in this tab, read through the same booking service the booking pages use.
  let f = null; try { f = JSON.parse(sessionStorage.getItem("kk.flow") || "null"); } catch {}
  if (!f?.bookingId || !f?.token) return;
  try {
    const { getApi } = await import("./api.js");
    const st = await (await getApi()).getBookingStatus({ bookingId: f.bookingId, token: f.token });
    const b = st.booking;
    if (!session() || b.status !== "CONFIRMED" || !(b.startMs > Date.now())) return;
    el.innerHTML = `<div class="next-round"><p class="nr-day">${esc(fmtDay(b.date, { weekday: "long", day: "numeric", month: "long" }))}</p><p class="nr-time num">${esc(fmtTime(b.time))}</p><dl class="nr-meta"><div><dt>${T("แท่นที", "Tee")}</dt><dd>${startTee(b.tee)}</dd></div><div><dt>${T("ผู้เล่น", "Golfers")}</dt><dd class="num">${b.partySize}</dd></div><div><dt>${T("หมายเลขการจอง", "Booking reference")}</dt><dd class="num" data-no-i18n>${esc(b.ref)}</dd></div></dl><p><a class="link-arrow" href="${link("booking/manage/")}">${T("จัดการการจอง", "Manage a booking")} <span class="arrow" aria-hidden="true">&rarr;</span></a></p></div>`;
  } catch { el.innerHTML = none; }
}

function renderHandicap(el, d, cards) {
  const need = d.settings.handicapCardsRequired, ok = cards.filter((c) => c.status === "accepted").length;
  const n = Math.min(ok, need);
  el.innerHTML = `<p class="hcp-state">${T("รอประเมิน", "Pending")}</p>
    <div class="hcp-bar" role="img" aria-label="${th ? `สกอร์การ์ดที่รับรองแล้ว ${n} จาก ${need} ใบ` : `${n} of ${need} accepted cards`}">${Array.from({ length: need }, (_, i) => `<span${i < n ? ' class="on"' : ""}></span>`).join("")}</div>
    <p class="hcp-count">${th ? `สกอร์การ์ดที่รับรองแล้ว ${n} จาก ${need} ใบ` : `${n} of ${need} accepted cards`}</p>
    <p class="small muted">${th ? `แฮนดิแคปจะแสดงที่นี่เมื่อสมาคมรับรองสกอร์การ์ดของคุณครบ ${need} ใบ` : `A handicap shows here once the club has accepted ${need} of your cards.`}</p>
    ${d.settings.handicapSettingStatus === "draft" ? `<p class="small muted">${T("จำนวนใบนี้เป็นค่าร่าง สมาคมยังไม่ได้ยืนยัน", "That number is a draft setting the club has not confirmed.")}</p>` : ""}
    <p class="small muted">${T("ตัวเลขแฮนดิแคปทางการมาจากสมาคมเท่านั้น ไม่ได้คำนวณจากค่าเฉลี่ยคะแนน", "The official figure always comes from the club, never from an average of your scores.")}</p>`;
}

function renderTrays(el, m) {
  // Trays ordered at a range bay in this browser (src/client/range.js) join the member's history, so the
  // balance here always matches the one the range shows.
  let ordered = [];
  try { ordered = JSON.parse(localStorage.getItem(`kk.range.ledger.${m.id}`) || "[]"); } catch {}
  const fromRange = (Array.isArray(ordered) ? ordered : []).filter((r) => r && Number.isFinite(r.qty)).map((r) => ({
    date: String(r.date || "").slice(0, 10), kind: r.kind || "redemption", qty: r.qty,
    note: { th: `สั่งที่ช่อง ${r.bay} ออร์เดอร์ ${r.order}`, en: `Ordered at bay ${r.bay}, order ${r.order}` },
  }));
  const rows = [...m.trays, ...fromRange].sort((a, b) => a.date.localeCompare(b.date));
  let bal = 0;
  const withBal = rows.map((r) => ({ ...r, bal: (bal += r.qty) }));
  const kind = (k) => ({ credit: T("เติมสิทธิ์", "Credit"), purchase: T("ซื้อเพิ่ม", "Purchase"), redemption: T("ใช้ที่สนามฝึกซ้อม", "Used at the range") })[k] || k;
  const pick = (o) => (th ? o.th : o.en);
  // A dated ledger, newest first: what happened, the change and the balance after it.
  el.innerHTML = `<p class="tray-bal"><span class="num" data-tray-balance>${bal}</span><span>${T("ถาดคงเหลือ", "trays left")}</span></p>
    <h3 class="tray-h">${T("ประวัติถาดลูก", "Tray history")}</h3>
    <div class="tray-cols" aria-hidden="true"><span>${T("วันที่", "Date")}</span><span>${T("รายการ", "Detail")}</span><span>${T("จำนวน", "Change")}</span><span>${T("คงเหลือ", "Balance")}</span></div>
    <ul class="tray-list">${withBal.reverse().map((r) => `<li><span class="tl-date">${esc(fmtDay(r.date, { day: "numeric", month: "short" }))}</span><span class="tl-what"><span class="tray-kind">${kind(r.kind)}</span><span class="tray-note">${esc(pick(r.note))}</span></span><span class="tl-qty num ${r.qty > 0 ? "plus" : "minus"}"><span class="sr-only">${T("จำนวน", "Change")} </span>${r.qty > 0 ? "+" : "−"}${Math.abs(r.qty)}</span><span class="tl-bal num"><span class="sr-only">${T("คงเหลือ", "Balance")} </span>${r.bal}</span></li>`).join("")}</ul>`;
}

function roundLine(r) { return `${fmtDay(r.date)}, ${fmtTime(r.time)}, ${startTee(r.start)}`; }
function teeName(id) { const t = { blue: T("น้ำเงิน", "Blue"), white: T("ขาว", "White"), yellow: T("เหลือง", "Yellow"), red: T("แดง", "Red") }; return t[id] || id; }
const TEE_COLOR = { blue: "#1F5FC4", white: "#FFFFFF", yellow: "#F2CF2E", red: "#D2352B" };
// Separate text pieces, so Chinese and Japanese pages translate each one.
const teeLine = (set, start) => `<span class="t-set">${teeName(set)}</span><span class="t-start">${startTee(start)}</span>`;

function renderCards(el, m, cards) {
  const rounds = new Map(m.rounds.map((r) => [r.id, r]));
  const list = cards.filter((c) => rounds.has(c.round)).sort((a, b) => rounds.get(b.round).date.localeCompare(rounds.get(a.round).date));
  if (!list.length) { el.innerHTML = `<p class="acct-empty">${T("ยังไม่มีสกอร์การ์ด ส่งการ์ดจากรอบที่เล่นแล้วได้ หรือส่งที่เคาน์เตอร์คลับเฮาส์", "No scorecards yet. Add one for a round you have played, or hand your card in at the clubhouse desk.")}</p>`; return; }
  el.innerHTML = `<ul class="card-list">${list.map((c) => {
    const r = rounds.get(c.round), t = card9(c.scores || []);
    const filled = (c.scores || []).filter((x) => Number.isInteger(x)).length;
    const scoreLine = t.total != null ? `<span class="cl-total num">${t.total}</span><span class="cl-split">${th ? `เก้าหลุมแรก ${t.out} เก้าหลุมหลัง ${t.in}` : `Front ${t.out}, back ${t.in}`}</span>` : `<span class="cl-split">${th ? `กรอกแล้ว ${filled} จาก 18 หลุม` : `${filled} of 18 holes entered`}</span>`;
    const action = c.status === "draft" ? `<button class="btn small secondary" type="button" data-card-open="${esc(c.round)}">${T("ทำต่อ", "Continue")}</button>` : c.status === "correction" ? `<button class="btn small secondary" type="button" data-card-open="${esc(c.round)}">${T("แก้ไขการ์ดใบนี้", "Correct this card")}</button>` : "";
    return `<li class="cl-row st-${c.status}">
      <div class="cl-when"><b>${esc(fmtDay(r.date))}</b><span><i class="tee-dot" style="--tee:${TEE_COLOR[c.tee || r.tee] || "#ccc"}" aria-hidden="true"></i>${teeLine(c.tee || r.tee, r.start)}</span></div>
      <div class="cl-score">${scoreLine}</div>
      <div class="cl-status"><span class="st">${statusText(c.status)}</span><span class="cl-src">${sourceText(c.source)}</span>${c.revisions ? `<span class="cl-src">${th ? `แก้ไขแล้ว ${c.revisions} ครั้ง` : c.revisions === 1 ? "Corrected once" : `Corrected ${c.revisions} times`}</span>` : ""}</div>
      ${c.status === "correction" && c.clubNote ? `<p class="cl-note">${esc(th ? c.clubNote.th : c.clubNote.en)}</p>` : ""}
      ${action ? `<div class="cl-act">${action}</div>` : ""}
    </li>`;
  }).join("")}</ul>`;
}

function renderRounds(el, m, cards) {
  const byRound = new Map(cards.map((c) => [c.round, c]));
  el.innerHTML = `<ul class="round-list">${[...m.rounds].sort((a, b) => b.date.localeCompare(a.date)).map((r) => {
    const c = byRound.get(r.id), t = c ? card9(c.scores || []) : null;
    const state = !c ? `<span class="sr-only">${T("ยังไม่มีสกอร์การ์ด", "No scorecard yet")}</span><button class="link-btn" type="button" data-card-open="${esc(r.id)}">${T("ส่งการ์ด", "Add a card")}</button>` : `<span class="st st-${c.status}">${statusText(c.status)}</span>`;
    return `<li><span class="rl-day">${esc(fmtDay(r.date))}</span><span class="rl-time num">${esc(fmtTime(r.time))}</span><span class="rl-tee"><i class="tee-dot" style="--tee:${TEE_COLOR[r.tee]}" aria-hidden="true"></i>${teeLine(r.tee, r.start)}</span><span class="rl-gross num">${t?.total ?? ""}</span><span class="rl-state">${state}</span></li>`;
  }).join("")}</ul>`;
}

async function renderAccount() {
  const s = session();
  const who = document.querySelector("[data-acct-who]");
  if (!s) { editor?.reset(true); return; }
  let d; try { d = await loadData(); } catch { who.textContent = T("โหลดข้อมูลบัญชีไม่ได้ ลองรีเฟรชหน้านี้", "Your account could not load. Please refresh the page."); return; }
  const m = memberRecord(d, s);
  if (!m) { signOut(); return; }
  const v = publicView(s);
  who.innerHTML = `<span class="acct-name">${esc(v.name)}</span><span class="acct-id num" data-no-i18n>${esc(m.id)}</span><span class="acct-tier">${th ? `${esc(v.tier)} ตั้งแต่ปี ${yearOf(m.since)}` : `${esc(v.tier)} since ${m.since}`}</span>`;
  const cards = cardsOf(m);
  renderNext(account.querySelector("[data-acct-next]"));
  renderHandicap(account.querySelector("[data-acct-hcp]"), d, cards);
  renderTrays(account.querySelector("[data-acct-trays]"), m);
  renderCards(account.querySelector("[data-acct-cards]"), m, cards);
  renderRounds(account.querySelector("[data-acct-rounds]"), m, cards);
  editor ||= makeEditor();
  editor.setMember(m, d);
}

// ---- Scorecard editor: photo (optional), typed scores with checks, draft or submit for review ----
function makeEditor() {
  const form = document.querySelector("[data-card-editor]");
  const addBtn = document.querySelector("[data-card-add]");
  const roundSel = form.querySelector("[data-ce-round]"), teeSel = form.querySelector("[data-ce-tee]");
  const inputs = [...form.querySelectorAll(".ce-in")];
  const written = Object.fromEntries([...form.querySelectorAll("[data-written]")].map((i) => [i.dataset.written, i]));
  const checks = form.querySelector("[data-ce-checks]"), err = form.querySelector("[data-ce-error]"), own = form.querySelector("[data-ce-own]");
  const photo = form.querySelector("[data-ce-photo]"), img = form.querySelector("[data-ce-img]");
  let m = null, objectUrl = null, rot = 0, hadPhoto = false;

  const scores = () => inputs.map((i) => (i.value === "" ? null : Number(i.value)));
  const n = (v) => (v === "" || v == null ? null : Number(v));
  function evaluate() {
    const s = scores(), t = card9(s.map((x) => (Number.isInteger(x) && x > 0 ? x : null)));
    // A nine with nothing entered shows no total (a blank, never a zero).
    const part = (a) => (a.some((x) => Number.isInteger(x) && x > 0) ? a.reduce((acc, x) => acc + (Number.isInteger(x) && x > 0 ? x : 0), 0) : "");
    form.querySelector('[data-sum="out"]').textContent = part(s.slice(0, 9));
    form.querySelector('[data-sum="in"]').textContent = part(s.slice(9));
    form.querySelector('[data-sum="total"]').textContent = part(s);
    const out = [];
    const blank = s.filter((x) => x == null).length;
    const bad = s.map((x, i) => [x, i + 1]).filter(([x]) => x != null && (x < 1 || x > 15));
    inputs.forEach((i, k) => i.classList.toggle("is-bad", s[k] != null && (s[k] < 1 || s[k] > 15)));
    for (const [x, h] of bad) out.push(["bad", th ? `หลุม ${h}: คะแนน ${x} ดูไม่ถูกต้อง กรุณาตรวจกับการ์ด` : `Hole ${h}: a score of ${x} does not look right. Check it against the card.`]);
    if (blank) out.push(["warn", th ? `ยังว่างอยู่ ${blank} หลุม` : blank === 1 ? "1 hole is still blank." : `${blank} holes are still blank.`]);
    const w = { out: n(written.out.value), in: n(written.in.value), total: n(written.total.value) };
    const label = { out: T("เก้าหลุมแรก", "Front nine"), in: T("เก้าหลุมหลัง", "Back nine"), total: T("รวม 18 หลุม", "The total") };
    for (const k of ["out", "in", "total"]) {
      written[k].classList.toggle("is-bad", false);
      if (w[k] == null || t[k] == null) continue;
      if (w[k] !== t[k]) { written[k].classList.add("is-bad"); out.push(["bad", th ? `${label[k]}รวมได้ ${t[k]} แต่บนการ์ดเขียนไว้ ${w[k]}` : `${label[k]} adds up to ${t[k]}, but the card says ${w[k]}.`]); }
    }
    if (!blank && !bad.length && !out.some(([k]) => k === "bad")) out.push(["ok", th ? `ครบ 18 หลุม เก้าหลุมแรก ${t.out} เก้าหลุมหลัง ${t.in} รวม ${t.total}` : `All 18 holes entered. Front nine ${t.out}, back nine ${t.in}, total ${t.total}.`]);
    checks.innerHTML = out.map(([k, msg]) => `<li class="ck-${k}">${esc(msg)}</li>`).join("");
    return { s, blank, bad: out.some(([k]) => k === "bad"), written: w };
  }
  inputs.forEach((i, k) => {
    i.setAttribute("aria-describedby", "ce-checks-live");
    i.addEventListener("input", () => {
      i.value = i.value.replace(/\D/g, "").slice(0, 2);
      evaluate();
      // Two digits, or one digit that cannot start a two-digit score, moves on to the next hole.
      if ((i.value.length === 2 || /^[2-9]$/.test(i.value)) && inputs[k + 1]) inputs[k + 1].focus();
    });
    i.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !i.value && inputs[k - 1]) { e.preventDefault(); inputs[k - 1].focus(); }
      if (e.key === "ArrowRight" && i.selectionStart === i.value.length && inputs[k + 1]) { e.preventDefault(); inputs[k + 1].focus(); }
      if (e.key === "ArrowLeft" && i.selectionStart === 0 && inputs[k - 1]) { e.preventDefault(); inputs[k - 1].focus(); }
    });
  });
  checks.id = "ce-checks-live";
  Object.values(written).forEach((i) => i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 3); evaluate(); }));

  function clearPhoto() { if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = null; rot = 0; hadPhoto = false; img.removeAttribute("src"); img.style.transform = ""; photo.hidden = true; photo.classList.remove("is-turned"); }
  form.querySelectorAll("[data-ce-file]").forEach((f) => f.addEventListener("change", () => {
    const file = f.files?.[0]; f.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) { err.textContent = T("ไฟล์นี้ไม่ใช่รูปภาพ", "That file is not a picture."); err.hidden = false; return; }
    clearPhoto();
    objectUrl = URL.createObjectURL(file); hadPhoto = true;
    img.src = objectUrl; photo.hidden = false; err.hidden = true;
  }));
  form.querySelectorAll("[data-ce-rot]").forEach((b) => b.addEventListener("click", () => {
    rot = (rot + Number(b.dataset.ceRot) + 360) % 360;
    img.style.transform = `rotate(${rot}deg)`;
    photo.classList.toggle("is-turned", rot % 180 !== 0);
  }));
  form.querySelector("[data-ce-remove]").addEventListener("click", clearPhoto);

  function roundsOpen() {
    const cards = cardsOf(m), by = new Map(cards.map((c) => [c.round, c]));
    return [...m.rounds].sort((a, b) => b.date.localeCompare(a.date)).filter((r) => { const c = by.get(r.id); return !c || c.status === "draft" || c.status === "correction"; });
  }
  function fillRounds(selected) {
    const list = roundsOpen();
    roundSel.innerHTML = list.map((r) => `<option value="${esc(r.id)}">${esc(roundLine(r))}</option>`).join("");
    if (selected && list.some((r) => r.id === selected)) roundSel.value = selected;
    return list.length;
  }
  function load(roundId) {
    const r = m.rounds.find((x) => x.id === roundId);
    const c = cardsOf(m).find((x) => x.round === roundId);
    teeSel.value = c?.tee || r?.tee || "white";
    inputs.forEach((i, k) => { const v = c?.scores?.[k]; i.value = Number.isInteger(v) ? String(v) : ""; });
    for (const k of ["out", "in", "total"]) written[k].value = c?.written?.[k] != null ? String(c.written[k]) : "";
    own.checked = false;
    form.querySelector("[data-ce-title]").textContent = c?.status === "correction" ? T("แก้ไขสกอร์การ์ด", "Correct a scorecard") : c?.status === "draft" ? T("ทำสกอร์การ์ดฉบับร่างต่อ", "Continue a draft scorecard") : T("ส่งสกอร์การ์ด", "Add a scorecard");
    err.hidden = true;
    evaluate();
  }
  function openEditor(roundId) {
    if (!fillRounds(roundId)) { toast(T("ทุกรอบที่บันทึกไว้มีสกอร์การ์ดแล้ว รอบอื่นส่งที่เคาน์เตอร์คลับเฮาส์ได้", "Every recorded round already has a scorecard. Hand in a card for any other round at the clubhouse desk.")); return; }
    form.hidden = false; addBtn.setAttribute("aria-expanded", "true");
    load(roundSel.value);
    form.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    form.querySelector("[data-ce-title]").setAttribute("tabindex", "-1");
    form.querySelector("[data-ce-title]").focus({ preventScroll: true });
  }
  function close() { form.hidden = true; addBtn.setAttribute("aria-expanded", "false"); clearPhoto(); err.hidden = true; }
  roundSel.addEventListener("change", () => load(roundSel.value));
  addBtn.addEventListener("click", () => (form.hidden ? openEditor() : (close(), addBtn.focus())));
  form.querySelector("[data-ce-cancel]").addEventListener("click", () => { close(); addBtn.focus(); });
  document.querySelector("[data-acct-body]").addEventListener("click", (e) => { const b = e.target.closest("[data-card-open]"); if (b) openEditor(b.dataset.cardOpen); });

  function persist(status) {
    const roundId = roundSel.value;
    const prev = cardsOf(m).find((c) => c.round === roundId);
    if (prev && (prev.status === "pending" || prev.status === "accepted")) { err.textContent = T("รอบนี้มีสกอร์การ์ดที่รอตรวจสอบหรือรับรองแล้ว", "This round already has a scorecard waiting for review or accepted."); err.hidden = false; return false; }
    const e = evaluate();
    const card = { round: roundId, tee: teeSel.value, source: hadPhoto ? "photo" : prev?.source || "typed", status, scores: e.s.map((x) => (Number.isInteger(x) && x >= 1 && x <= 15 ? x : null)), written: e.written, updated: Date.now(), submitted: status === "pending" ? todayISO() : prev?.submitted || null, revisions: (prev?.revisions || 0) + (prev?.status === "correction" && status === "pending" ? 1 : 0) };
    if (!saveCard(m, card)) { err.textContent = T("บันทึกในเบราว์เซอร์นี้ไม่ได้", "This browser would not save it."); err.hidden = false; return false; }
    return true;
  }
  form.querySelector("[data-ce-draft]").addEventListener("click", () => {
    if (!roundSel.value) return;
    if (persist("draft")) { toast(T("บันทึกฉบับร่างในเครื่องนี้แล้ว", "Draft saved on this device.")); close(); renderAccount(); addBtn.focus(); }
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const e = evaluate();
    const problems = [];
    if (e.blank) problems.push(T("กรอกคะแนนให้ครบทุกหลุมก่อนส่ง หรือบันทึกเป็นฉบับร่างไว้ก่อน", "Fill in every hole before you submit, or save a draft for now."));
    if (e.bad) problems.push(T("แก้รายการที่ไม่ตรงกันด้านบนก่อนส่ง", "Fix the mismatches above before you submit."));
    if (!own.checked) problems.push(T("ยืนยันว่าเป็นคะแนนของคุณเอง", "Confirm these are your own scores."));
    if (problems.length) { err.innerHTML = problems.map((p) => `<span>${esc(p)}</span>`).join(" "); err.hidden = false; (e.blank ? inputs.find((i) => !i.value) : !own.checked ? own : inputs[0])?.focus(); return; }
    if (persist("pending")) { toast(T("ส่งตรวจสอบแล้ว สมาคมจะตรวจทุกใบก่อนนับรวม", "Sent for review. The club checks every card before it counts.")); close(); renderAccount(); addBtn.focus(); }
  });
  return {
    setMember(member) { m = member; addBtn.hidden = false; },
    reset(hard) { close(); if (hard) { roundSel.innerHTML = ""; inputs.forEach((i) => { i.value = ""; }); Object.values(written).forEach((i) => { i.value = ""; }); checks.innerHTML = ""; m = null; } },
  };
}

if (account) {
  if (!document.querySelector("[data-card-editor]")) { /* markup missing: nothing to wire */ }
  renderAccount();
  document.addEventListener("kk:member", () => renderAccount());
}
