// Dữ liệu: data/nhan-vat.json (ai nói câu nào), data/sach/NN.json (lời Kinh Thánh, chỉ tải khi cần).
//   người.loi  = [[sách, chương, từ câu, đến câu, ghi chú], …]
//   người.sach = [[sách, từ chương, đến chương], …]
//   người.rieng["sách.chương.câu"] = [đầu, cuối, …]: phần in đậm riêng của người này trong câu có nhiều người nói
//   sách.loi[chương-1][câu-1] = 0 (chỉ lời kể) | 1 (cả câu là lời nói) | [đầu, cuối, …]

const $ = (id) => document.getElementById(id);
const NOTES = ["", "có thể", "trích lại", "cùng nói"];
const PAGE = 120;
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

/* ---------- Chữ ---------- */

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
const count = (n) => n.toLocaleString("vi");
const query = () => fold($("tim-loi").value.trim());

/* ---------- Tải dữ liệu ---------- */

const books = new Map(); // số sách -> nội dung
const pending = new Map();

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function loadBook(book) {
  if (books.has(book)) return books.get(book);
  if (!pending.has(book)) {
    const path = `data/sach/${String(book + 1).padStart(2, "0")}.json`;
    pending.set(book, getJson(path).then((b) => books.set(book, b)).finally(() => pending.delete(book)));
  }
  return pending.get(book);
}

const loadBooks = (list) => Promise.all([...new Set(list)].map(loadBook));

/* ---------- Chọn đoạn ---------- */

const verseText = (book, chapter, verse) => books.get(book).cau[chapter - 1][verse - 1] || "";
const passage = (book, chapter, from, to, note, source) => ({ book, chapter, from, to, note, source });

/** Các khoảng in đậm trong một câu. */
function boldSpans(p, verse) {
  if (p.source === "nguyen") return [];
  const own = p.source === "loi" && person.rieng[`${p.book}.${p.chapter}.${verse}`];
  const spans = own || books.get(p.book).loi[p.chapter - 1][verse - 1];
  if (!spans) return [];
  if (spans === 1) return [[0, verseText(p.book, p.chapter, verse).length]];
  const pairs = [];
  for (let i = 0; i < spans.length; i += 2) pairs.push([spans[i], spans[i + 1]]);
  return pairs;
}

const wholeChapters = ([book, first, last], source) =>
  Array.from({ length: last - first + 1 }, (_, i) => passage(book, first + i, 1, books.get(book).cau[first + i - 1].length, 0, source));

/** Gộp các câu có lời nói đứng liền nhau, bỏ câu chỉ có lời kể. */
function spokenOnly([book, first, last]) {
  const out = [];
  for (let chapter = first; chapter <= last; chapter++) {
    let open = null;
    books.get(book).cau[chapter - 1].forEach((text, i) => {
      if (!text) return;
      if (!books.get(book).loi[chapter - 1][i]) open = null;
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
      const text = verseText(p.book, p.chapter, v);
      const parts = p.source === "nguyen" ? [[0, text.length]] : boldSpans(p, v);
      if (!parts.some(([a, z]) => fold(text.slice(a, z)).includes(q))) continue;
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

function passageHtml(p, { numbers, q }) {
  const verses = [];
  for (let v = p.from; v <= p.to; v++) {
    const text = verseText(p.book, p.chapter, v);
    if (text) verses.push((numbers && p.to > p.from ? `<sup>${v}</sup>` : "") + paint(text, boldSpans(p, v), findHits(text, q)));
  }
  return verses.join(" ");
}

function passageText(p) {
  const verses = [];
  for (let v = p.from; v <= p.to; v++) verses.push(verseText(p.book, p.chapter, v));
  return verses.filter(Boolean).join(" ");
}

function showMore() {
  const q = query();
  const next = passages.slice(shown, shown + PAGE);
  shown += next.length;
  $("ket-qua").insertAdjacentHTML("beforeend", next.map((p) => {
    const note = p.note ? ` <span>(${NOTES[p.note]})</span>` : "";
    return `<article><h3>${escapeHtml(reference(p))}${note}</h3>${passageHtml(p, { numbers: true, q })}</article>`;
  }).join(""));
  $("them").hidden = shown >= passages.length;
  $("them").textContent = `Xem thêm (còn ${count(passages.length - shown)} đoạn)`;
}

async function render() {
  const mine = ++ticket;
  const q = query();
  const needed = q ? [...person.loi, ...person.sach].map((r) => r[0]) : [view.book];
  const waiting = needed.some((b) => !books.has(b));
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
  for (const b of $("sach").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", !q && b.dataset.type === view.type && Number(b.dataset.book) === view.book);
  }
  showMore();
}

function renderNames() {
  const q = fold($("tim-ten").value.trim());
  const groups = data.nhom.map((name, i) => [name, data.nguoi.filter((p) => p.nhom === i && fold(p.ten).includes(q))]);
  $("danh-sach").innerHTML = groups.filter(([, list]) => list.length).map(([name, list]) =>
    `<h2>${escapeHtml(name)}</h2>` + list.map((p) =>
      `<a href="#${p.id}"${p === person ? ' aria-current="page"' : ""}>${escapeHtml(p.ten)}<small>${p.soCau ? count(p.soCau) : "sách"}</small></a>`).join("")).join("")
    || "<p>Không thấy tên này.</p>";
}

function renderPerson() {
  const spoken = [...new Set(person.loi.map((r) => r[0]))];
  const written = [...new Set(person.sach.map((r) => r[0]))];
  const chapters = person.sach.reduce((n, [, a, z]) => n + z - a + 1, 0);
  document.title = `${person.ten} · Lời từng nhân vật Kinh Thánh`;
  $("ten").textContent = person.ten;
  $("tom-tat").textContent = [
    spoken.length && `${count(person.soCau)} câu có lời nói, trong ${spoken.length} sách`,
    chapters && `${count(chapters)} chương sách, thơ hoặc thi-thiên`,
  ].filter(Boolean).join(" · ");
  const button = (type, book, extra = "") =>
    `<button type="button" data-type="${type}" data-book="${book}">${escapeHtml(data.sach[book].ten)}${extra}</button>`;
  $("sach").innerHTML =
    (spoken.length ? "<h2>Lời nói</h2>" + spoken.map((b) => button("loi", b, ` (${count(person.theoSach[b])})`)).join("") : "") +
    (written.length ? "<h2>Sách, thơ và thi-thiên</h2>" + written.map((b) => button("sach", b)).join("") : "");
}

/* ---------- Đường dẫn: #nhan-vat, #nhan-vat/loi/sach, #nhan-vat/sach/sach ---------- */

const linkFor = (type, book) => `#${person.id}/${type}/${data.sach[book].id}`;

function route() {
  const [id, type, bookId] = decodeURIComponent(location.hash.slice(1)).split("/");
  const found = data.nguoi.find((p) => p.id === id);
  const next = found || data.nguoi.find((p) => p.id === DEFAULT_ID);
  const changed = next !== person;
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
    if (found) scrollTo(0, 0);
  }
  render();
}

/* ---------- Cỡ chữ, kiểu chữ ---------- */

const SIZES = [16, 17, 18, 19, 21, 23, 26];
const saved = (() => {
  try { return JSON.parse(localStorage.getItem("chu")) || {}; } catch { return {}; }
})();
const reading = { size: SIZES.includes(saved.size) ? saved.size : 19, font: saved.font === "sans" ? "sans" : "serif" };

function applyReading() {
  const at = SIZES.indexOf(reading.size);
  document.documentElement.style.setProperty("--size", `${reading.size}px`);
  document.documentElement.dataset.font = reading.font;
  $("co-so").textContent = reading.size;
  $("nho").disabled = at === 0;
  $("lon").disabled = at === SIZES.length - 1;
  for (const b of $("kieu").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.kieu === reading.font);
}

function changeReading(change) {
  Object.assign(reading, change);
  applyReading();
  try { localStorage.setItem("chu", JSON.stringify(reading)); } catch { /* trình duyệt không cho lưu */ }
}

/* ---------- Sao chép ---------- */

async function copy() {
  const title = (p) => reference(p) + (p.note ? ` (${NOTES[p.note]})` : "");
  const plain = [person.ten, ...passages.map((p) => `${title(p)}\n${passageText(p)}`)].join("\n\n");
  const html = `<h2>${escapeHtml(person.ten)}</h2>` +
    passages.map((p) => `<p>${escapeHtml(title(p))}<br>${passageHtml(p, { numbers: false, q: "" })}</p>`).join("");
  const blob = (type, text) => new Blob([text], { type });
  let message = "Đã sao chép";
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob("text/plain", plain), "text/html": blob("text/html", html) })]);
  } catch {
    try { await navigator.clipboard.writeText(plain); } catch { message = "Không sao chép được"; }
  }
  $("chep").textContent = message;
  setTimeout(() => { $("chep").textContent = "Sao chép phần đang xem"; }, 2000);
}

/* ---------- Khởi động ---------- */

let typing;
$("tim-ten").addEventListener("input", renderNames);
$("tim-loi").addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(render, 250); });
$("sach").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const link = linkFor(b.dataset.type, Number(b.dataset.book));
  if (location.hash === link) route();
  else location.hash = link;
});
$("tron").addEventListener("click", () => { fullChapters = !fullChapters; render(); });
$("them").addEventListener("click", showMore);
$("chep").addEventListener("click", copy);
$("mo-chu").addEventListener("click", () => {
  $("chu").hidden = !$("chu").hidden;
  $("mo-chu").setAttribute("aria-expanded", !$("chu").hidden);
});
$("nho").addEventListener("click", () => changeReading({ size: SIZES[SIZES.indexOf(reading.size) - 1] }));
$("lon").addEventListener("click", () => changeReading({ size: SIZES[SIZES.indexOf(reading.size) + 1] }));
$("kieu").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) changeReading({ font: b.dataset.kieu }); });

applyReading();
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
