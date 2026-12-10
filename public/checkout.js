/* =========================================================
   Checkout RuteKita (QRIS + unggah bukti transfer)
   Alur: ringkasan pesanan -> bayar lewat QRIS -> unggah bukti
         -> "menunggu konfirmasi admin" + tombol WhatsApp.
   Bukti diunggah ke /api/bukti (Cloudflare Worker + KV, lihat src/).
   Jika unggah gagal, pelanggan tetap bisa kirim bukti lewat WhatsApp.
   Status akhir selalu "menunggu konfirmasi admin"; tidak pernah "lunas".
   ========================================================= */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var read = function () { try { return JSON.parse(sessionStorage.getItem("rk_order") || "null"); } catch (e) { return null; } };
  var write = function (o) { try { sessionStorage.setItem("rk_order", JSON.stringify(o)); } catch (e) {} };

  var order = read();
  var root = $("#checkoutRoot");
  if (!order) { $("#noOrder").hidden = false; return; }
  root.hidden = false;

  var rows = [["Kode pesanan", order.kode], ["Nama", order.nama], ["Tujuan", order.asal + " → " + order.tujuan],
    ["Tanggal", order.tanggal], ["Durasi", order.durasi], ["Jumlah orang", order.orang], ["Budget perjalanan", order.budget],
    ["Paket", order.paket], ["Harga paket", order.harga || "-"]];
  var sum = $("#summary");
  rows.forEach(function (r) {
    var dt = document.createElement("dt"); dt.textContent = r[0];
    var dd = document.createElement("dd"); dd.textContent = r[1];
    sum.appendChild(dt); sum.appendChild(dd);
  });
  $("#payAmount").textContent = order.harga || "";

  function setStep(n) {
    [].forEach.call(document.querySelectorAll(".stepper li"), function (li, i) {
      li.classList.toggle("done", i + 1 < n); li.classList.toggle("now", i + 1 === n);
    });
    $("#stepPay").hidden = n !== 1;
    $("#stepProof").hidden = n !== 2;
    $("#stepDone").hidden = n !== 3;
  }

  /* ---- Langkah 1 -> 2 ---- */
  $("#toProof").addEventListener("click", function () { setStep(2); });
  $("#backPay").addEventListener("click", function () { setStep(1); });

  /* ---- Pilih file bukti ---- */
  var MAX = 5 * 1024 * 1024;
  var TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  var fileInput = $("#proofFile"), preview = $("#proofPreview"), errEl = $("#proofErr"), btn = $("#proofBtn");
  var previewUrl = null;
  function showErr(m) { errEl.textContent = m; errEl.hidden = !m; }

  fileInput.addEventListener("change", function () {
    showErr("");
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    preview.hidden = true;
    var f = fileInput.files && fileInput.files[0];
    if (!f) return;
    if (TYPES.indexOf(f.type) === -1) { showErr("Format file harus JPG, PNG, WEBP, atau PDF."); fileInput.value = ""; return; }
    if (f.size > MAX) { showErr("Ukuran file maksimal 5 MB."); fileInput.value = ""; return; }
    if (f.type.indexOf("image/") === 0) { previewUrl = URL.createObjectURL(f); preview.src = previewUrl; preview.hidden = false; }
  });

  /* ---- Pesan WhatsApp ---- */
  function waLink(uploaded) {
    var msg = "Halo " + CONFIG.brand + ", saya mengirim konfirmasi pembayaran untuk pesanan " + order.kode + ".\n" +
      "Metode: QRIS\n" +
      "Paket: " + order.paket + (order.harga ? " (" + order.harga + ")" : "") + "\n\n" +
      (order.waMessage || "") + "\n\n" +
      (uploaded ? "Bukti pembayaran sudah saya unggah di website." : "Bukti pembayaran saya lampirkan di chat ini.");
    return "https://wa.me/" + CONFIG.waNumber + "?text=" + encodeURIComponent(msg);
  }

  function showDone(uploaded) {
    order.status = "menunggu-konfirmasi"; order.bukti = uploaded ? "terunggah" : "via-whatsapp"; write(order);
    $("#doneTitle").textContent = uploaded ? "Bukti pembayaran diterima" : "Kirim bukti pembayaran";
    $("#doneText").textContent = uploaded
      ? "Terima kasih, buktimu sudah kami terima. Pesanan baru dianggap lunas setelah admin mengonfirmasi, lalu itinerary dikerjakan. Kamu juga bisa memberi tahu admin lewat WhatsApp."
      : "Kirim bukti pembayaran lewat WhatsApp. Pesanan baru dianggap lunas setelah admin mengonfirmasi, lalu itinerary dikerjakan.";
    $("#sendProof").dataset.uploaded = uploaded ? "1" : "";
    setStep(3);
  }

  /* ---- Unggah bukti ---- */
  btn.addEventListener("click", function () {
    var f = fileInput.files && fileInput.files[0];
    if (!f) { showErr("Pilih file bukti pembayaran dulu."); return; }
    showErr("");
    btn.disabled = true; btn.textContent = "Mengunggah...";
    var m = /\*WhatsApp:\* (.+)/.exec(order.waMessage || "");
    var fd = new FormData();
    fd.append("bukti", f);
    fd.append("kode_pesanan", order.kode);
    fd.append("nama", order.nama || "");
    fd.append("whatsapp", m ? m[1] : "");
    fd.append("paket", order.paket || "");
    fd.append("nominal", order.harga || "");
    fetch("/api/bukti", { method: "POST", body: fd })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok && j.ok, err: j.error }; }); })
      .then(function (res) {
        if (res.ok) { if (window.track) track("upload_bukti", { paket: order.paket }); showDone(true); return; }
        var msg = {
          not_configured: "Fitur unggah belum aktif. Kirim bukti lewat WhatsApp saja.",
          file_terlalu_besar: "Ukuran file maksimal 5 MB.",
          format_tidak_didukung: "Format file harus JPG, PNG, WEBP, atau PDF.",
          kode_pesanan_tidak_valid: "Kode pesanan tidak dikenali. Kirim bukti lewat WhatsApp saja."
        }[res.err] || "Gagal mengunggah. Coba lagi, atau kirim bukti lewat WhatsApp.";
        showErr(msg);
      })
      .catch(function () { showErr("Gagal mengunggah (koneksi bermasalah). Coba lagi, atau kirim bukti lewat WhatsApp."); })
      .then(function () { btn.disabled = false; btn.textContent = "Unggah bukti"; });
  });

  $("#skipUpload").addEventListener("click", function (e) { e.preventDefault(); showDone(false); });

  /* ---- Tombol WhatsApp ---- */
  $("#sendProof").addEventListener("click", function (e) {
    if (!/^\d{8,15}$/.test(CONFIG.waNumber)) { e.preventDefault(); $("#waErr").hidden = false; return; }
    this.href = waLink(this.dataset.uploaded === "1");
    if (window.track) track("click_bayar", { paket: order.paket });
  });

  $("#codeView").textContent = order.kode;
  if (order.status === "menunggu-konfirmasi") showDone(order.bukti === "terunggah"); else setStep(1);
})();
