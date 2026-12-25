// What a text changed in SPINE may not say on this website: prices, figures, hours, who may play, booking, green speed and
// addresses. They stand in four languages and in the booking, so O2 changes them everywhere at once. Checked before anything is
// published; SPINE shows the reason.
// The words are first made plain, so another way of typing them is no way around: wide and small letters and figures, accents, marks
// nobody sees, the Thai sara am in its two pieces, any kind of dash or space. What a list cannot catch ("sixty-five bays") is for a
// person's eyes.
export const plain = (s) => String(s).normalize("NFKC").normalize("NFD").replace(/(?<=\p{Script=Latin}\p{M}*)\p{M}/gu, "").normalize("NFC")
  .replace(/[\p{Default_Ignorable_Code_Point}\u200b]/gu, "").replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/g, "$1\u0e33").replace(/[\p{Pd}\u2212]/gu, "-").replace(/\s+/g, " ");
const rule = (list, say) => { const re = new RegExp(list.join("|"), "iu"); return { re: { exec: (v) => re.exec(plain(v)) }, say }; };
const ALL = "O2 changes it, in all four languages at once", NUMBER = `a number, a time or a date is not typed here. ${ALL}`;

export const NEVER = [
  // any figure of any script, as typed (a Roman numeral made plain is only letters) and made plain
  { re: { exec: (v) => /\p{N}/u.exec(v) ?? /\p{N}/u.exec(plain(v)) }, say: NUMBER },
  rule([
    "\\b(?:half|dozen|hundreds?|thousands?|million|percent|per cent)\\b", "ร้อย(?!เรียง|กรอง|แก้ว|ยิ้ม)", "(?<!ผูก)พัน(?!ธ)", "หมื่น", "แสน(?!สบาย|สวย|ดี|อบอุ่น|พิเศษ)", "ครึ่ง",
  ], NUMBER),
  rule([
    "\\p{Sc}", "\\b(?:thb|usd|bahts?|dollars?)\\b", "\\bpric(?:e|es|ed|ey|ing|elist)\\b", "(?<!\\bfeel )\\bfree\\b", "\\bdiscount(?:s|ed)?\\b", "\\brates?\\b", "\\bfees?\\b", "\\bdeposits?\\b", "\\bcharge(?:s|d)?\\b",
    "บาท", "ราคา", "ฟรี", "แถม", "ลด(?!เลี้ยว|หลั่น)", "กรีน ?ฟี", "มัดจำ", "อัตราค่า", "ค่า(?:บริการ|ธรรมเนียม|เช่า|เข้า|สมัคร|สนาม|กรีน|แคดดี้|รถ)", "泰铢", "バーツ",
  ], `a price, a rate or an offer is not typed here. ${ALL}`),
  rule([
    "\\bopen(?:s|ing)? (?:from|at|until|till|to|on|every|daily|all|hours?|times?)\\b", "\\bclos(?:es|ed|ing) (?:from|at|on|every|daily|all|hours?|times?)\\b", "\\bevery ?day\\b", "\\bdaily\\b", "\\bweek(?:day|end)s?\\b", "\\bhours?\\b",
    "\\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\\b", "\\bo['’ ]?clock\\b", "\\bmidnight\\b", "\\bnoon\\b", "\\ba\\.m\\b", "\\bp\\.?m\\b",
    "(?:เปิด|ปิด) ?(?:ทุกวัน|ตั้งแต่|ถึง|ให้บริการ|บริการ|เวลา|ทำการ)", "ทุกวัน", "เวลา(?:เปิด|ปิด|ทำการ)", "ทุ่ม(?!เท)", "(?<!อุ)โมง", "เที่ยงคืน", "นาฬิกา", "วัน(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์|หยุด)",
  ], `opening hours and days are not typed here. ${ALL}`),
  rule(["\\bmembers?\\b", "\\bmembership\\b", "สมาชิก"], `who may play or come in is not typed here. ${ALL}`),
  rule(["\\b(?:book(?:ed|ing|ings)?|reserv(?:e|ed|ation|ations)) (?:a|an|your|now|here|at|by|on|online|early|ahead|in advance|needed|required)\\b", "จอง"], `how a booking is made is not typed here. ${ALL}`),
  rule(["greens?[ -]*speeds?", "speeds? (?:of|on) (?:the |our )?greens?", "\\bstimp", "(?:ความเร็ว|สปีด) ?(?:ของ|บน)? ?(?:ผิว|ลูก|พื้น)? ?(?:บน)? ?กรีน", "กรีน ?สปีด"], "green speed is never typed here"),
  rule([
    "https?:", "\\bwww\\.", "@", "\\b(?:line|tel|mailto|fb|ig|whatsapp|wechat) ?:", "\\bline id\\b", "ไลน์ ?(?:ไอดี|:)", "ไอดีไลน์",
    "[a-z0-9]\\.(?:com|co|net|org|th|info|io|app|me|ly|gl|ee|shop|site|online|asia|club|golf|link|page|xyz|biz|tv|cc)(?![a-z])",
  ], "an address of a website, an email or an account is not typed here. O2 changes it"),
  rule(["[^\\s\\u0e00-\\u0e7f-]{25,}"], "one word is too long for a phone; put a space in it"),
];
