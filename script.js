/* =========================================================
   JASA BIKIN ITINERARY – script.js
   ---------------------------------------------------------
   GANTI NOMOR WHATSAPP DI BAWAH INI (format: 62 + nomor tanpa 0)
   Contoh: 0812-3456-7890  ->  "6281234567890"
   ========================================================= */
const CONFIG = {
  waNumber: "6281234567890",
  brand: "RuteKita",
  // Isi dengan ID GA4 milik sendiri (format G-XXXXXXXXXX) untuk mengirim event ke Google Analytics.
  // Dibiarkan kosong = event tetap masuk dataLayer & console, tapi tidak dikirim ke mana pun.
  ga4Id: ""
};

// Harga paket untuk nominal QRIS. Samakan dengan bagian "Paket Harga" di index.html.
const PRICES = { Basic: 5000, Standar: 15000, Premium: 20000 };

const rupiah = (n) => "Rp " + Math.round(n).toLocaleString("id-ID");
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- UTM & pelacakan klik ---------- */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const UTM_STORE = "rutekita_utm";

// Baca UTM dari URL. Jika ada, simpan (last-touch); jika tidak, pakai yang tersimpan di sesi ini.
function loadUtm() {
  const fromUrl = {};
  try {
    const q = new URLSearchParams(window.location.search);
    UTM_KEYS.forEach((k) => { const v = (q.get(k) || "").trim().slice(0, 100); if (v) fromUrl[k] = v; });
  } catch (e) { /* abaikan */ }
  if (Object.keys(fromUrl).length) {
    fromUrl.landing = window.location.pathname;
    try { sessionStorage.setItem(UTM_STORE, JSON.stringify(fromUrl)); } catch (e) { /* storage bisa diblokir */ }
    return fromUrl;
  }
  try { return JSON.parse(sessionStorage.getItem(UTM_STORE)) || {}; } catch (e) { return {}; }
}
const UTM = loadUtm();
UTM_KEYS.forEach((k) => { const el = document.getElementById("f-" + k); if (el) el.value = UTM[k] || ""; });
const landingEl = document.getElementById("f-landing");
if (landingEl) landingEl.value = UTM.landing || "";

// Event dikirim ke dataLayer (GTM) dan gtag (jika ga4Id diisi). Selalu aman dipanggil.
window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
if (CONFIG.ga4Id) {
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CONFIG.ga4Id);
  document.head.appendChild(s);
  gtag("js", new Date());
  gtag("config", CONFIG.ga4Id);
}
function track(name, params = {}) {
  const payload = { ...params, ...Object.fromEntries(Object.entries(UTM).filter(([k]) => UTM_KEYS.includes(k))) };
  try { if (CONFIG.ga4Id) gtag("event", name, payload); else window.dataLayer.push({ event: name, ...payload }); } catch (e) { /* abaikan */ }
  console.debug("[track]", name, payload);
}
// Satu listener untuk semua elemen ber-atribut data-track (data-track-loc = lokasi tombol)
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-track]");
  if (el) track(el.dataset.track, { lokasi: el.dataset.trackLoc || "" });
});

/* ---------- Link WhatsApp umum (footer & tombol melayang) ---------- */
const generalMsg = encodeURIComponent("Halo, saya ingin bertanya tentang jasa pembuatan itinerary.");
$$("[data-wa]").forEach((a) => {
  a.href = `https://wa.me/${CONFIG.waNumber}?text=${generalMsg}`;
});
$("#year").textContent = new Date().getFullYear();

/* ---------- Navbar ---------- */
const navbar = $("#navbar");
const burger = $("#burger");
const navLinks = $("#navLinks");
window.addEventListener("scroll", () => navbar.classList.toggle("scrolled", window.scrollY > 10), { passive: true });
burger.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  burger.setAttribute("aria-expanded", open);
});
$$("a", navLinks).forEach((a) => a.addEventListener("click", () => {
  navLinks.classList.remove("open");
  burger.setAttribute("aria-expanded", "false");
}));

/* ---------- Animasi muncul saat scroll ---------- */
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));
} else {
  $$(".reveal").forEach((el) => el.classList.add("in"));
}

/* ---------- Elemen form ---------- */
const form = $("#orderForm");
const fNama = $("#nama"), fWa = $("#wa"), fTujuan = $("#tujuan"), fAsal = $("#asal");
const fBerangkat = $("#berangkat"), fPulang = $("#pulang");
const fOrang = $("#orang"), fBudget = $("#budgetNum"), fRange = $("#budgetRange");
const fAkomodasi = $("#akomodasi"), fTransport = $("#transport"), fLokal = $("#transportLokal"), fPaket = $("#paketPilih");
const errBox = $("#formError");

/* ---------- Tanggal ---------- */
const toISO = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
const todayISO = toISO(new Date());
fBerangkat.min = todayISO;
fPulang.min = todayISO;

fBerangkat.addEventListener("change", () => {
  if (fBerangkat.value) {
    fPulang.min = fBerangkat.value;
    if (fPulang.value && fPulang.value < fBerangkat.value) fPulang.value = fBerangkat.value;
  }
  updateCalc();
});
fPulang.addEventListener("change", updateCalc);

function getDuration() {
  if (!fBerangkat.value || !fPulang.value) return null;
  const a = new Date(fBerangkat.value), b = new Date(fPulang.value);
  const nights = Math.round((b - a) / 86400000);
  if (nights < 0) return null;
  return { days: nights + 1, nights };
}

const fmtDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

/* ---------- Jumlah orang ---------- */
const clampPeople = () => {
  let v = parseInt(fOrang.value, 10);
  if (isNaN(v) || v < 1) v = 1;
  if (v > 50) v = 50;
  fOrang.value = v;
};
$("#minus").addEventListener("click", () => { fOrang.value = (parseInt(fOrang.value, 10) || 1) - 1; clampPeople(); updateCalc(); });
$("#plus").addEventListener("click", () => { fOrang.value = (parseInt(fOrang.value, 10) || 1) + 1; clampPeople(); updateCalc(); });
fOrang.addEventListener("input", updateCalc);
fOrang.addEventListener("blur", () => { clampPeople(); updateCalc(); });

/* ---------- Budget: slider <-> angka ---------- */
fRange.addEventListener("input", () => { fBudget.value = fRange.value; updateCalc(); });
fBudget.addEventListener("input", () => {
  const v = Number(fBudget.value);
  if (v >= Number(fRange.min) && v <= Number(fRange.max)) fRange.value = v;
  updateCalc();
});

/* ---------- Kalkulator budget ---------- */
// Transportasi dipisah: ke tujuan (berangkat-pulang) dan lokal (selama di sana)
const SPLITS = {
  hemat:   [["🚆 Transportasi ke tujuan (PP)", 22], ["🛵 Transportasi selama di sana", 8], ["🏨 Penginapan", 20], ["🍜 Makan & minum", 25], ["🎟️ Tiket & aktivitas", 15], ["🛟 Dana cadangan", 10]],
  standar: [["🚆 Transportasi ke tujuan (PP)", 20], ["🛵 Transportasi selama di sana", 8], ["🏨 Penginapan", 30], ["🍜 Makan & minum", 20], ["🎟️ Tiket & aktivitas", 12], ["🛟 Dana cadangan", 10]],
  nyaman:  [["🚆 Transportasi ke tujuan (PP)", 17], ["🛵 Transportasi selama di sana", 8], ["🏨 Penginapan", 40], ["🍜 Makan & minum", 17], ["🎟️ Tiket & aktivitas", 10], ["🛟 Dana cadangan", 8]]
};
// Porsi budget transportasi lokal menyesuaikan pilihan kendaraan
const LOKAL_PCT = { motor: 6, mobil: 12, "mobil-sopir": 16, umum: 4, online: 9, pribadi: 3, sendiri: 0, saran: 8 };

// Batas hari tiap paket mengikuti yang tertulis di bagian Paket Harga
const paketFor = (days) => days <= 5 ? "Basic, Standar, atau Premium" : days <= 10 ? "Standar atau Premium" : "Premium";

function levelFor(perPersonPerDay) {
  if (perPersonPerDay < 250000) return { text: "⚠️ Budget sangat ketat. Itinerary tetap bisa dibuat dengan pilihan paling hemat.", warn: true };
  if (perPersonPerDay < 500000) return { text: "🎒 Level Backpacker: hemat, transportasi umum, wisata murah.", warn: false };
  if (perPersonPerDay < 1000000) return { text: "🧳 Level Standar: nyaman dengan biaya wajar.", warn: false };
  return { text: "🌴 Level Nyaman: fleksibel, bisa pilih hotel dan aktivitas premium.", warn: false };
}

function updateCalc() {
  const dur = getDuration();
  const people = Math.max(1, parseInt(fOrang.value, 10) || 1);
  const total = Number(fBudget.value) || 0;

  $("#c-total").textContent = total > 0 ? rupiah(total) : "–";
  $("#c-perorang").textContent = total > 0 ? rupiah(total / people) : "–";
  $("#c-durasi").textContent = dur ? `${dur.days} hari ${dur.nights} malam` : "–";

  const perDay = dur && total > 0 ? total / people / dur.days : null;
  $("#c-perhari").textContent = perDay ? rupiah(perDay) : "–";

  const levelEl = $("#c-level");
  if (perDay) {
    const lv = levelFor(perDay);
    levelEl.textContent = lv.text;
    levelEl.classList.toggle("warn", lv.warn);
  } else {
    levelEl.textContent = "Isi tanggal untuk melihat level budget";
    levelEl.classList.remove("warn");
  }

  // Atur porsi transportasi lokal, lalu sesuaikan kategori lain supaya total tetap 100%
  const base = (SPLITS[fAkomodasi.value] || SPLITS.standar).map(([l, p]) => [l, p]);
  const lokalPct = LOKAL_PCT[fLokal.value] ?? 8;
  const sisaLama = 100 - base[1][1], sisaBaru = 100 - lokalPct;
  const split = base.map(([l, p], i) => i === 1 ? [l, lokalPct] : [l, Math.round(p * sisaBaru / sisaLama)]);
  const selisih = 100 - split.reduce((a, [, p]) => a + p, 0);
  split[split.length - 1][1] += selisih; // pembulatan masuk ke dana cadangan

  $("#breakdown").innerHTML = split.map(([label, pct], i) => {
    const selfManaged = i === 1 && fLokal.value === "sendiri";
    return `
    <li>
      <div class="bd-row"><span>${label}${selfManaged ? "" : ` (${pct}%)`}</span><span>${selfManaged ? "Diatur sendiri" : (total > 0 ? rupiah(total * pct / 100) : "–")}</span></div>
      <div class="bd-bar"><i style="width:${pct * 2}%"></i></div>
    </li>`; }).join("");

  const asal = fAsal.value.trim(), tujuan = fTujuan.value.trim();
  $("#c-rute").textContent = asal && tujuan
    ? `Rute: ${asal} → ${tujuan} · ${fTransport.value} · selama di sana: ${fLokal.options[fLokal.selectedIndex].text.toLowerCase()}`
    : "Isi kota asal dan tujuan untuk melihat rutenya.";

  const hint = $("#paketHint");
  if (hint) hint.textContent = dur
    ? `Durasi ${dur.days} hari → paket yang sesuai: ${paketFor(dur.days)}.`
    : "Isi tanggal untuk melihat paket yang sesuai durasi.";

  $("#f-durasi-hidden").value = dur ? `${dur.days} hari ${dur.nights} malam` : "";
  $("#f-bpoh-hidden").value = perDay ? Math.round(perDay) : "";
}
[fAkomodasi, fTransport, fLokal].forEach((el) => el.addEventListener("change", updateCalc));
[fAsal, fTujuan].forEach((el) => el.addEventListener("input", updateCalc));
updateCalc();

/* ---------- Klik destinasi -> isi form ---------- */
$$(".dest-card").forEach((btn) => btn.addEventListener("click", () => {
  fTujuan.value = btn.dataset.dest || "";
  $("#pesan").scrollIntoView({ behavior: "smooth" });
  setTimeout(() => fTujuan.focus({ preventScroll: true }), 500);
}));

/* ---------- Klik pilih paket -> isi form ---------- */
$$("[data-pick]").forEach((a) => a.addEventListener("click", () => { fPaket.value = a.dataset.pick; }));

/* ---------- Tab contoh itinerary ---------- */
$$(".tab").forEach((tab) => tab.addEventListener("click", () => {
  $$(".tab").forEach((t) => { t.classList.remove("active"); t.setAttribute("aria-selected", "false"); });
  $$(".tab-panel").forEach((p) => p.classList.remove("active"));
  tab.classList.add("active");
  tab.setAttribute("aria-selected", "true");
  $("#" + tab.dataset.tab).classList.add("active");
}));

/* ---------- Validasi ---------- */
function showError(msg, field) {
  errBox.textContent = msg;
  errBox.hidden = false;
  if (field) { field.classList.add("invalid"); field.focus(); }
}

function validate() {
  $$(".invalid", form).forEach((el) => el.classList.remove("invalid"));
  errBox.hidden = true;

  if (!fNama.value.trim()) return showError("Nama lengkap wajib diisi.", fNama), false;
  const waDigits = fWa.value.replace(/\D/g, "");
  if (waDigits.length < 9 || waDigits.length > 15) return showError("Nomor WhatsApp tidak valid. Contoh: 08123456789.", fWa), false;
  if (!fAsal.value.trim()) return showError("Kota asal wajib diisi, supaya biaya perjalanan bisa dihitung.", fAsal), false;
  if (!fTujuan.value.trim()) return showError("Tujuan wisata wajib diisi.", fTujuan), false;
  if (!fBerangkat.value) return showError("Pilih tanggal berangkat.", fBerangkat), false;
  if (!fPulang.value) return showError("Pilih tanggal pulang.", fPulang), false;
  if (fBerangkat.value < todayISO) return showError("Tanggal berangkat tidak boleh sebelum hari ini.", fBerangkat), false;
  if (fPulang.value < fBerangkat.value) return showError("Tanggal pulang tidak boleh sebelum tanggal berangkat.", fPulang), false;
  if (!(Number(fBudget.value) >= 100000)) return showError("Budget minimal Rp 100.000.", fBudget), false;
  const d = getDuration();
  if (d && fPaket.value === "Basic" && d.days > 5) return showError(`Paket Basic untuk 1–5 hari, sedangkan perjalananmu ${d.days} hari. Pilih Standar atau Premium.`, fPaket), false;
  if (d && fPaket.value === "Standar" && d.days > 10) return showError(`Paket Standar untuk 1–10 hari, sedangkan perjalananmu ${d.days} hari. Pilih Premium.`, fPaket), false;
  return true;
}

/* ---------- Pesan WhatsApp ---------- */
function buildWaMessage(orderId = "", paid = false) {
  const dur = getDuration();
  const people = Math.max(1, parseInt(fOrang.value, 10) || 1);
  const total = Number(fBudget.value);
  const gaya = $$('input[name="gaya"]:checked').map((c) => c.value).join(", ") || "-";
  const akomText = fAkomodasi.options[fAkomodasi.selectedIndex].text;
  const catatan = $("#catatan").value.trim() || "-";

  const lines = [
    `Halo ${CONFIG.brand}, saya ingin memesan itinerary.`,
    "",
    `*Nama:* ${fNama.value.trim()}`,
    `*WhatsApp:* ${fWa.value.trim()}`,
    "",
    `*Kota asal:* ${fAsal.value.trim()}`,
    `*Tujuan:* ${fTujuan.value.trim()}`,
    `*Tanggal:* ${fmtDate(fBerangkat.value)} s/d ${fmtDate(fPulang.value)}`,
    `*Durasi:* ${dur.days} hari ${dur.nights} malam`,
    `*Jumlah orang:* ${people}`,
    `*Budget total:* ${rupiah(total)}`,
    `*Budget per orang/hari:* ${rupiah(total / people / dur.days)}`,
    "",
    `*Gaya liburan:* ${gaya}`,
    `*Penginapan:* ${akomText}`,
    `*Transportasi ke tujuan:* ${fTransport.value}`,
    `*Transportasi selama di sana:* ${fLokal.options[fLokal.selectedIndex].text}`,
    `*Paket:* ${fPaket.options[fPaket.selectedIndex].text}`,
    `*Catatan:* ${catatan}`
  ];
  if (orderId) lines.push("", `*Kode pesanan:* ${orderId}`, `*Pembayaran:* QRIS ${rupiah(PRICES[fPaket.value] || 0)} (${paid ? "bukti transfer sudah diunggah" : "bukti transfer menyusul"})`);
  if (UTM.utm_source || UTM.utm_campaign) lines.push("", `_Sumber: ${[UTM.utm_source, UTM.utm_medium, UTM.utm_campaign].filter(Boolean).join(" / ")}_`);
  return lines.join("\n");
}

/* ---------- Kirim pesanan -> pembayaran QRIS -> unggah bukti ---------- */
const submitBtn = $("#submitBtn");
const modal = $("#modal");
const proofForm = $("#proofForm"), proofFile = $("#proofFile"), proofBtn = $("#proofBtn");
const proofErr = $("#proofError"), proofOk = $("#proofOk"), proofPrev = $("#proofPreview");
const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const PROOF_MAX = 5 * 1024 * 1024;
let order = null;

function newOrderId() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint8Array(4));
  return `RK-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${[...r].map((b) => abc[b % abc.length]).join("")}`;
}
const waLink = (paid) => `https://wa.me/${CONFIG.waNumber}?text=${encodeURIComponent(buildWaMessage(order.id, paid))}`;

function clearPreview() {
  if (proofPrev.dataset.url) { URL.revokeObjectURL(proofPrev.dataset.url); delete proofPrev.dataset.url; }
  proofPrev.hidden = true;
  proofPrev.removeAttribute("src");
}
function proofProblem(f) {
  if (!f) return "Pilih file bukti transfer dulu.";
  if (!PROOF_TYPES.includes(f.type)) return "Format file harus JPG, PNG, WEBP, atau PDF.";
  if (f.size > PROOF_MAX) return "Ukuran file maksimal 5 MB.";
  return "";
}
function showPayment() {
  $("#payOrderId").textContent = order.id;
  $("#payAmount").textContent = rupiah(order.amount);
  $("#payPaket").textContent = `Paket ${fPaket.value}`;
  proofForm.reset(); clearPreview();
  proofErr.hidden = true; proofOk.hidden = true; proofBtn.hidden = false; proofBtn.disabled = false; proofFile.disabled = false;
  $("#waContinue").href = waLink(false);
  modal.hidden = false;
  $(".pay-box").scrollTop = 0;
  track("view_payment", { paket: fPaket.value });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validate()) return;
  track("submit_order", { paket: fPaket.value, tujuan: fTujuan.value.trim() });

  order = { id: newOrderId(), amount: PRICES[fPaket.value] || 0 };
  $("#f-kode").value = order.id;
  const originalText = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = "Menyimpan pesanan…";

  // Simpan data pesanan ke Netlify Forms (hanya jalan jika di-host di Netlify; di host lain diabaikan)
  try {
    const data = new URLSearchParams(new FormData(form)).toString();
    await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: data });
  } catch (err) {
    console.warn("Netlify Forms tidak terjangkau (normal jika bukan di Netlify):", err);
  }

  showPayment();
  submitBtn.disabled = false;
  submitBtn.textContent = originalText;
});

proofFile.addEventListener("change", () => {
  proofErr.hidden = true;
  clearPreview();
  const f = proofFile.files[0];
  if (!f) return;
  const prob = proofProblem(f);
  if (prob) { proofErr.textContent = prob; proofErr.hidden = false; return; }
  if (f.type.startsWith("image/")) {
    const url = URL.createObjectURL(f);
    proofPrev.dataset.url = url; proofPrev.src = url; proofPrev.hidden = false;
  }
});

proofForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = proofFile.files[0];
  const prob = proofProblem(f);
  if (prob) { proofErr.textContent = prob; proofErr.hidden = false; return; }

  proofErr.hidden = true;
  proofBtn.disabled = true;
  const label = proofBtn.textContent;
  proofBtn.textContent = "Mengunggah…";
  const fd = new FormData();
  fd.append("bukti", f);
  fd.append("kode_pesanan", order.id);
  fd.append("nama", fNama.value.trim());
  fd.append("whatsapp", fWa.value.trim());
  fd.append("paket", fPaket.value);
  fd.append("nominal", String(order.amount));
  try {
    const res = await fetch("/api/bukti", { method: "POST", body: fd });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(out.error || String(res.status));
    proofOk.hidden = false;
    proofBtn.hidden = true;
    proofFile.disabled = true;
    $("#waContinue").href = waLink(true);
    track("upload_bukti", { paket: fPaket.value });
  } catch (err) {
    const manual = `Kirim bukti transfermu lewat WhatsApp dan sebutkan kode pesanan ${order.id}.`;
    proofErr.textContent = err.message === "not_configured"
      ? `Fitur unggah belum aktif. ${manual}`
      : `Gagal mengunggah, coba lagi. Kalau tetap gagal: ${manual}`;
    proofErr.hidden = false;
    proofBtn.disabled = false;
    proofBtn.textContent = label;
    track("upload_gagal", { alasan: err.message });
  }
});

$("#closeModal").addEventListener("click", () => { modal.hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });

/* Hapus tanda error saat pengguna mengetik ulang */
$$("input, select, textarea", form).forEach((el) => el.addEventListener("input", () => el.classList.remove("invalid")));
