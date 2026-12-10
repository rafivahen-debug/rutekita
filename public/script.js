const PRICES = { Basic: "Rp 5.000", Standar: "Rp 15.000", Premium: "Rp 20.000" };
const rupiah = (n) => "Rp " + Math.round(n).toLocaleString("id-ID");
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- Link WhatsApp umum (footer & tombol melayang) ---------- */
const generalMsg = encodeURIComponent("Halo, saya ingin bertanya tentang jasa pembuatan itinerary.");
const waReady = /^\d{8,15}$/.test(CONFIG.waNumber);
$$("[data-wa]").forEach((a) => {
  a.href = waReady ? `https://wa.me/${CONFIG.waNumber}?text=${generalMsg}` : "#";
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

  $("#f-durasi-hidden").value = dur ? `${dur.days} hari ${dur.nights} malam` : "";
  $("#f-bpoh-hidden").value = perDay ? Math.round(perDay) : "";
}
[fAkomodasi, fTransport, fLokal].forEach((el) => el.addEventListener("change", updateCalc));
[fAsal, fTujuan].forEach((el) => el.addEventListener("input", updateCalc));
updateCalc();

/* ---------- Isi otomatis dari link (?tujuan=...&paket=...) ---------- */
const qs = new URLSearchParams(location.search);
if (qs.get("tujuan")) fTujuan.value = qs.get("tujuan");
if (qs.get("paket") && [...fPaket.options].some((o) => o.value === qs.get("paket"))) fPaket.value = qs.get("paket");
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
  $$(".tab").forEach((t) => t.classList.remove("active"));
  $$(".tab-panel").forEach((p) => p.classList.remove("active"));
  tab.classList.add("active");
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
  return true;
}

/* ---------- Pesan WhatsApp ---------- */
function buildWaMessage() {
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
  return lines.join("\n");
}

/* ---------- Simpan pesanan -> halaman pembayaran (simulasi) ---------- */
form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validate()) return;
  const dur = getDuration();
  const people = Math.max(1, parseInt(fOrang.value, 10) || 1);
  const order = {
    kode: "RK-" + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase(),
    nama: fNama.value.trim(),
    asal: fAsal.value.trim(),
    tujuan: fTujuan.value.trim(),
    tanggal: fmtDate(fBerangkat.value) + " s/d " + fmtDate(fPulang.value),
    durasi: dur.days + " hari " + dur.nights + " malam",
    orang: String(people),
    budget: rupiah(Number(fBudget.value)),
    paket: fPaket.value,
    harga: (PRICES[fPaket.value] || ""),
    waMessage: buildWaMessage(),
    status: "baru"
  };
  try { sessionStorage.setItem("rk_order", JSON.stringify(order)); } catch (err) {}
  if (window.track) track("click_pesan", { paket: order.paket });
  window.location.href = "checkout.html";
});

/* Hapus tanda error saat pengguna mengetik ulang */
$$("input, select, textarea", form).forEach((el) => el.addEventListener("input", () => el.classList.remove("invalid")));
