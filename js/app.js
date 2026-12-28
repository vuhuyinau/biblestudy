// Dữ liệu: data/nhan-vat.json (ai nói câu nào), data/sach/NN.json (lời Kinh Thánh, chỉ tải khi cần).
//   người.loi  = [[sách, chương, từ câu, đến câu, ghi chú], …]
//   người.sach = [[sách, từ chương, đến chương], …]
//   người.rieng["sách.chương.câu"] = [đầu, cuối, …]: phần in đậm riêng của người này trong câu có nhiều người nói
//   sách.loi[chương-1][câu-1] = 0 (chỉ lời kể) | 1 (cả câu là lời nói) | [đầu, cuối, …]
// Bản dịch khác: data/ban-dich/<bản>/NN.json, cùng dạng và đã xếp theo số câu của bản 1925.
//   sách.rieng["người|chương.câu"] thay cho người.rieng

const $ = (id) => document.getElementById(id);
const NOTES = ["", "có thể", "trích lại", "cùng nói"];
const PAGE = 400; // số câu hiện mỗi lần
const MAX_VERSIONS = 3;
const VERSIONS = [
  { id: "1925", ten: "Bản 1925", ngan: "1925", lang: "vi", note: "Bản truyền thống" },
  { id: "kthd", ten: "Kinh Thánh Hiện Đại", ngan: "Hiện Đại", lang: "vi", note: "Tiếng Việt ngày nay, 2015" },
  { id: "bsb", ten: "Berean Standard Bible", ngan: "BSB", lang: "en", note: "Tiếng Anh ngày nay" },
  { id: "web", ten: "World English Bible", ngan: "WEB", lang: "en", note: "Tiếng Anh, sát nguyên văn" },
  { id: "kjv", ten: "King James Version", ngan: "KJV", lang: "en", note: "Tiếng Anh cổ, 1769" },
];
const BASE = VERSIONS[0]; // số câu và danh sách đoạn luôn theo bản 1925
const DEFAULT_ID = "duc-chua-jesus";
// Các sách có lời kể xen lời nói: E-xơ-ra, Nê-hê-mi, Ê-sai đến Ma-la-chi, Khải-huyền.
const hasNarration = (book) => book === 14 || book === 15 || (book >= 22 && book <= 38) || book === 65;

let data;
let person;
let view; // { type: "loi" | "sach", book }
let fullChapters = false;
let passages = [];
let shown = 0;
let ticket = 0;

const stored = (() => {
  try { return JSON.parse(localStorage.getItem("chu")) || {}; } catch { return {}; }
})();
function store(change) {
  Object.assign(stored, change);
  try { localStorage.setItem("chu", JSON.stringify(stored)); } catch { /* trình duyệt không cho lưu */ }
}
let chosen = VERSIONS.filter((v) => Array.isArray(stored.ban) && stored.ban.includes(v.id)).slice(0, MAX_VERSIONS);
if (!chosen.length) chosen = [BASE];

/* ---------- Chữ ---------- */

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
const count = (n) => n.toLocaleString("vi");
const query = () => fold($("tim-loi").value.trim());

/* ---------- Tải dữ liệu ---------- */

const books = new Map(); // "bản/sách" -> nội dung
const pending = new Map();
const bookOf = (book, version = BASE) => books.get(`${version.id}/${book}`);

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function loadBook(book, version) {
  const key = `${version.id}/${book}`;
  if (books.has(key)) return books.get(key);
  if (!pending.has(key)) {
    const folder = version === BASE ? "data/sach" : `data/ban-dich/${version.id}`;
    const path = `${folder}/${String(book + 1).padStart(2, "0")}.json`;
    pending.set(key, getJson(path).then((b) => books.set(key, b)).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

const neededVersions = () => [...new Set([BASE, ...chosen])];
const loadBooks = (list) => Promise.all([...new Set(list)].flatMap((b) => neededVersions().map((v) => loadBook(b, v))));

/* ---------- Chọn đoạn ---------- */

const verseText = (book, chapter, verse, version) => bookOf(book, version).cau[chapter - 1][verse - 1] || "";
const passage = (book, chapter, from, to, note, source) => ({ book, chapter, from, to, note, source });

/** Các khoảng in đậm trong một câu. */
function boldSpans(p, verse, version) {
  if (p.source === "nguyen") return [];
  const own = p.source === "loi" && (version === BASE
    ? person.rieng[`${p.book}.${p.chapter}.${verse}`]
    : bookOf(p.book, version).rieng[`${person.id}|${p.chapter}.${verse}`]);
  const spans = own || bookOf(p.book, version).loi[p.chapter - 1][verse - 1];
  if (!spans) return [];
  if (spans === 1) return [[0, verseText(p.book, p.chapter, verse, version).length]];
  const pairs = [];
  for (let i = 0; i < spans.length; i += 2) pairs.push([spans[i], spans[i + 1]]);
  return pairs;
}

const wholeChapters = ([book, first, last], source) =>
  Array.from({ length: last - first + 1 }, (_, i) => passage(book, first + i, 1, bookOf(book).cau[first + i - 1].length, 0, source));

/** Gộp các câu có lời nói đứng liền nhau, bỏ câu chỉ có lời kể. */
function spokenOnly([book, first, last]) {
  const out = [];
  for (let chapter = first; chapter <= last; chapter++) {
    let open = null;
    bookOf(book).cau[chapter - 1].forEach((text, i) => {
      if (!text) return;
      if (!bookOf(book).loi[chapter - 1][i]) open = null;
      else if (open) open.to = i + 1;
      else out.push((open = passage(book, chapter, i + 1, i + 1, 0, "sach")));
    });
  }
  return out;
}

const readRange = (range, full) =>
  !hasNarration(range[0]) ? wholeChapters(range, "nguyen") : full ? wholeChapters(range, "sach") : spokenOnly(range);

const spokenPassages = () => person.loi.map(([b, c, from, to, note]) => passage(b, c, from, to, note, "loi"));

function search(q) {
  const seen = new Set();
  const out = [];
  for (const p of [...spokenPassages(), ...person.sach.flatMap((r) => readRange(r, false))]) {
    for (let v = p.from; v <= p.to; v++) {
      const key = `${p.book}.${p.chapter}.${v}`;
      if (seen.has(key)) continue;
      const found = chosen.some((version) => {
        const text = verseText(p.book, p.chapter, v, version);
        const parts = p.source === "nguyen" ? [[0, text.length]] : boldSpans(p, v, version);
        return parts.some(([a, z]) => fold(text.slice(a, z)).includes(q));
      });
      if (!found) continue;
      seen.add(key);
      out.push({ ...p, from: v, to: v });
    }
  }
  return out;
}

const viewPassages = () =>
  view.type === "loi"
    ? spokenPassages().filter((p) => p.book === view.book)
    : person.sach.filter((r) => r[0] === view.book).flatMap((r) => readRange(r, fullChapters));

/* ---------- Hiện ra ---------- */

const reference = (p) => `${data.sach[p.book].ten} ${p.chapter}:${p.from}${p.to > p.from ? `-${p.to}` : ""}`;

function findHits(text, q) {
  const folded = q ? [...text].map(fold).join("") : "";
  const hits = [];
  if (!q || folded.length !== text.length) return hits;
  for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, i + q.length)) hits.push([i, i + q.length]);
  return hits;
}

function paint(text, bold, hits) {
  const inside = (list, i) => list.some(([a, z]) => i >= a && i < z);
  const cuts = [...new Set([0, text.length, ...bold.flat(), ...hits.flat()])].sort((a, b) => a - b);
  let html = "";
  for (let i = 0; i < cuts.length - 1; i++) {
    let part = escapeHtml(text.slice(cuts[i], cuts[i + 1]));
    if (inside(hits, cuts[i])) part = `<mark>${part}</mark>`;
    if (inside(bold, cuts[i])) part = `<strong>${part}</strong>`;
    html += part;
  }
  return html;
}

const verseHtml = (p, v, version, q) => {
  const text = verseText(p.book, p.chapter, v, version);
  return paint(text, boldSpans(p, v, version), findHits(text, q));
};

/** Một bản dịch: các câu nối thành đoạn. */
function passageHtml(p, version, { numbers, q }) {
  const verses = [];
  for (let v = p.from; v <= p.to; v++) {
    const html = verseHtml(p, v, version, q);
    if (html) verses.push((numbers && p.to > p.from ? `<sup>${v}</sup>` : "") + html);
  }
  return verses.join(" ");
}

/** Nhiều bản dịch: mỗi câu một hàng, mỗi bản một cột (màn hình hẹp thì xếp chồng). */
function parallelHtml(p, q) {
  let rows = "";
  for (let v = p.from; v <= p.to; v++) {
    const cells = chosen.map((version) => [version, verseHtml(p, v, version, q)]);
    if (!cells.some(([, html]) => html)) continue;
    const number = p.to > p.from ? `<sup>${v}</sup>` : "";
    rows += `<div class="hang">${cells.map(([version, html]) =>
      `<p lang="${version.lang}"><small>${version.ngan}</small>${html ? number + html : '<span class="trong">Không có câu riêng ở bản này</span>'}</p>`).join("")}</div>`;
  }
  return rows;
}

function passageText(p, version) {
  const verses = [];
  for (let v = p.from; v <= p.to; v++) verses.push(verseText(p.book, p.chapter, v, version));
  return verses.filter(Boolean).join(" ");
}

function showMore() {
  const q = query();
  let verses = 0;
  let end = shown;
  while (end < passages.length && verses < PAGE) verses += passages[end].to - passages[end++].from + 1;
  const next = passages.slice(shown, end);
  shown = end;
  $("ket-qua").insertAdjacentHTML("beforeend", next.map((p) => {
    const note = p.note ? ` <span>(${NOTES[p.note]})</span>` : "";
    const body = chosen.length > 1 ? parallelHtml(p, q) : `<p lang="${chosen[0].lang}">${passageHtml(p, chosen[0], { numbers: true, q })}</p>`;
    return `<article><h3>${escapeHtml(reference(p))}${note}</h3>${body}</article>`;
  }).join(""));
  $("them").hidden = shown >= passages.length;
  $("them").textContent = `Xem thêm (còn ${count(passages.length - shown)} đoạn)`;
}

/** Các nút sách theo thứ tự, để biết sách trước và sách sau. */
const bookButtons = () => [...$("sach").querySelectorAll("button[data-book]")];

function renderHeading(q) {
  const buttons = bookButtons();
  const at = buttons.findIndex((b) => b.dataset.type === view.type && Number(b.dataset.book) === view.book);
  buttons.forEach((b, i) => b.setAttribute("aria-pressed", !q && i === at));
  const name = data.sach[view.book].ten;
  $("ten-sach").textContent = q ? "Kết quả tìm" : name;
  $("sach-nay").textContent = name;
  for (const [id, target, label] of [["truoc", buttons[at - 1], "Trước"], ["sau", buttons[at + 1], "Tiếp"]]) {
    $(id).hidden = Boolean(q) || !target;
    if (!target) continue;
    const book = Number(target.dataset.book);
    $(id).href = linkFor(target.dataset.type, book);
    $(id).innerHTML = `<small>${label}</small>${escapeHtml(data.sach[book].ten)}`;
  }
}

async function render() {
  const mine = ++ticket;
  const q = query();
  const needed = q ? [...person.loi, ...person.sach].map((r) => r[0]) : [view.book];
  const waiting = needed.some((b) => neededVersions().some((v) => !bookOf(b, v)));
  if (waiting) $("trang-thai").textContent = q ? "Đang tìm…" : "Đang tải…";
  try {
    await loadBooks(needed);
  } catch {
    if (mine === ticket) {
      passages = [];
      $("ket-qua").replaceChildren();
      $("them").hidden = true;
      $("trang-thai").textContent = "Không tải được sách này. Hãy kiểm tra mạng rồi mở lại trang.";
    }
    return;
  }
  if (mine !== ticket) return;
  passages = q ? search(q) : viewPassages();
  shown = 0;
  $("ket-qua").replaceChildren();
  $("trang-thai").textContent = !q ? "" : passages.length ? `${count(passages.length)} câu khớp` : "Không có câu nào khớp.";
  $("tron").hidden = Boolean(q) || view.type !== "sach" || !hasNarration(view.book);
  $("tron").textContent = fullChapters ? "Chỉ hiện lời nói" : "Hiện trọn chương";
  $("tron").setAttribute("aria-pressed", fullChapters);
  $("dau-cot").innerHTML = chosen.length > 1 ? chosen.map((v) => `<b>${v.ten}</b>`).join("") : "";
  $("cot").className = `c${chosen.length}`;
  renderHeading(q);
  showMore();
}

function renderNames() {
  const q = fold($("tim-ten").value.trim());
  const groups = data.nhom.map((name, i) => [name, data.nguoi.filter((p) => p.nhom === i && fold(p.ten).includes(q))]);
  $("danh-sach").innerHTML = groups.filter(([, list]) => list.length).map(([name, list]) =>
    `<h2>${escapeHtml(name)}</h2>` + list.map((p) =>
      `<a href="#${p.id}" data-gioi="${p.gioi}"${p === person ? ' aria-current="page"' : ""}>${escapeHtml(p.ten)}<small>${p.soCau ? count(p.soCau) : "sách"}</small></a>`).join("")).join("")
    || "<p>Không thấy tên này.</p>";
}

function renderPerson() {
  const spoken = [...new Set(person.loi.map((r) => r[0]))];
  const written = [...new Set(person.sach.map((r) => r[0]))];
  const chapters = person.sach.reduce((n, [, a, z]) => n + z - a + 1, 0);
  document.title = `${person.ten} · Lời từng nhân vật Kinh Thánh`;
  $("ten").textContent = person.ten;
  document.body.dataset.gioi = person.gioi;
  $("tom-tat").textContent = [
    spoken.length && `${count(person.soCau)} câu có lời nói, trong ${spoken.length} sách`,
    chapters && `${count(chapters)} chương sách, thơ hoặc thi-thiên`,
  ].filter(Boolean).join(" · ");
  const button = (type, book, extra = "") =>
    `<button type="button" data-type="${type}" data-book="${book}">${escapeHtml(data.sach[book].ten)}${extra}</button>`;
  $("ds-sach").innerHTML =
    (spoken.length ? "<h3>Lời nói</h3>" + spoken.map((b) => button("loi", b, `<small>${count(person.theoSach[b])}</small>`)).join("") : "") +
    (written.length ? "<h3>Sách, thơ và thi-thiên</h3>" + written.map((b) => button("sach", b)).join("") : "");
}

/* ---------- Đường dẫn: #nhan-vat, #nhan-vat/loi/sach, #nhan-vat/sach/sach ---------- */

const linkFor = (type, book) => `#${person.id}/${type}/${data.sach[book].id}`;

function route() {
  const [id, type, bookId] = decodeURIComponent(location.hash.slice(1)).split("/");
  const found = data.nguoi.find((p) => p.id === id);
  const next = found || data.nguoi.find((p) => p.id === DEFAULT_ID);
  const changed = next !== person;
  const from = view;
  document.body.classList.toggle("doc", Boolean(found));
  person = next;
  const first = person.loi.length ? { type: "loi", book: person.loi[0][0] } : { type: "sach", book: person.sach[0][0] };
  const book = data.sach.findIndex((b) => b.id === bookId);
  const ranges = type === "sach" ? person.sach : type === "loi" ? person.loi : [];
  view = ranges.some((r) => r[0] === book) ? { type, book } : first;
  fullChapters = false;
  $("tim-loi").value = "";
  if (changed) {
    renderNames();
    renderPerson();
  }
  if (changed || from.book !== view.book || from.type !== view.type) scrollTo(0, 0);
  render();
}

/* ---------- Cỡ chữ, kiểu chữ ---------- */

const SIZES = [16, 17, 18, 19, 21, 23, 26];
const reading = { size: SIZES.includes(stored.size) ? stored.size : 19, font: stored.font === "sans" ? "sans" : "serif" };

function applyReading() {
  const at = SIZES.indexOf(reading.size);
  document.documentElement.style.setProperty("--size", `${reading.size}px`);
  document.documentElement.dataset.font = reading.font;
  $("co-so").textContent = $("co-nay").textContent = reading.size;
  $("nho").disabled = at === 0;
  $("lon").disabled = at === SIZES.length - 1;
  for (const b of $("kieu").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.kieu === reading.font);
}

function changeReading(change) {
  Object.assign(reading, change);
  applyReading();
  store(reading);
}

/* ---------- Bản dịch ---------- */

function renderVersions() {
  $("ds-ban").innerHTML = VERSIONS.map((v) => {
    const on = chosen.includes(v);
    const off = on ? chosen.length === 1 : chosen.length === MAX_VERSIONS;
    return `<label><input type="checkbox" id="ban-${v.id}" value="${v.id}"${on ? " checked" : ""}${off ? " disabled" : ""}><span>${v.ten}<small>${v.note}</small></span></label>`;
  }).join("");
  $("ban-nay").textContent = chosen.map((v) => v.ngan).join(" · ");
}

function chooseVersion(id, on) {
  chosen = VERSIONS.filter((v) => (v.id === id ? on : chosen.includes(v)));
  store({ ban: chosen.map((v) => v.id) });
  renderVersions();
  $(`ban-${id}`).focus();
  render();
}

/* ---------- Sao chép ---------- */

async function copy() {
  const title = (p) => reference(p) + (p.note ? ` (${NOTES[p.note]})` : "");
  const many = chosen.length > 1;
  const names = chosen.map((v) => v.ten).join(", ");
  const label = (v) => (many ? `[${v.ngan}] ` : "");
  const plain = [`${person.ten} (${names})`, ...passages.map((p) =>
    [title(p), ...chosen.map((v) => label(v) + passageText(p, v))].join("\n"))].join("\n\n");
  const html = `<h2>${escapeHtml(person.ten)}</h2><p>${names}</p>` + passages.map((p) =>
    `<p>${[escapeHtml(title(p)), ...chosen.map((v) => label(v) + passageHtml(p, v, { numbers: false, q: "" }))].join("<br>")}</p>`).join("");
  const blob = (type, text) => new Blob([text], { type });
  let message = "Đã sao chép";
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob("text/plain", plain), "text/html": blob("text/html", html) })]);
  } catch {
    try { await navigator.clipboard.writeText(plain); } catch { message = "Không sao chép được"; }
  }
  $("chep").textContent = message;
  setTimeout(() => { $("chep").textContent = "Sao chép"; }, 2000);
}

/* ---------- Bảng chọn ---------- */

// iOS 16 và các trình duyệt cũ chưa có popover: tự mở và đóng bằng lớp "mo".
const hasPopover = "popover" in HTMLElement.prototype;
const openerOf = (panel) => document.querySelector(`.nut [popovertarget="${panel.id}"]`);

function closePanel(panel) {
  if (!hasPopover) panel.classList.remove("mo");
  else if (panel.matches(":popover-open")) panel.hidePopover();
}

function panelFallback() {
  const opened = () => document.querySelector("[popover].mo");
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[popovertarget]");
    const target = button && $(button.getAttribute("popovertarget"));
    const before = opened();
    if (before && !before.contains(e.target)) closePanel(before);
    if (!target) return;
    if (button.getAttribute("popovertargetaction") === "hide") {
      closePanel(target);
      openerOf(target).focus();
    } else if (target !== before) target.classList.add("mo");
  });
  document.addEventListener("keydown", (e) => {
    const panel = e.key === "Escape" && opened();
    if (!panel) return;
    closePanel(panel);
    openerOf(panel).focus();
  });
}

/* ---------- Khởi động ---------- */

let typing;
$("tim-ten").addEventListener("input", renderNames);
$("tim-loi").addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(render, 250); });
$("sach").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (!b.dataset.book) return;
  const link = linkFor(b.dataset.type, Number(b.dataset.book));
  closePanel($("sach"));
  if (location.hash === link) route();
  else location.hash = link;
});
$("tron").addEventListener("click", () => { fullChapters = !fullChapters; render(); });
$("them").addEventListener("click", showMore);
$("chep").addEventListener("click", copy);
$("ds-ban").addEventListener("change", (e) => chooseVersion(e.target.value, e.target.checked));
$("nho").addEventListener("click", () => changeReading({ size: SIZES[SIZES.indexOf(reading.size) - 1] }));
$("lon").addEventListener("click", () => changeReading({ size: SIZES[SIZES.indexOf(reading.size) + 1] }));
$("kieu").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) changeReading({ font: b.dataset.kieu }); });

if (!hasPopover) panelFallback();
applyReading();
renderVersions();
try {
  data = await getJson("data/nhan-vat.json");
  addEventListener("hashchange", route);
  route();
} catch (error) {
  console.error(error);
  $("danh-sach").innerHTML = "<p>Không tải được dữ liệu. Hãy mở lại trang.</p>";
}

if (document.querySelector('link[rel="manifest"]') && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* trang vẫn chạy, chỉ không đọc ngoại tuyến */ });
}
