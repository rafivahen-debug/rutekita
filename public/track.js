/* =========================================================
   Pelacakan sederhana RuteKita
   Event: view | click_pesan (kirim form / klik menuju form) | click_bayar (kirim bukti di checkout)
   Data  : waktu, event, halaman, paket, sid, utm_source/medium/campaign
   Dikirim ke CONFIG.trackEndpoint (fungsi Cloudflare di functions/api/track.js).
   Jika endpoint belum ada, event hanya disimpan di localStorage ("rk_log").
   ========================================================= */
(function () {
  var UTM = ["utm_source", "utm_medium", "utm_campaign"];
  var store = function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} };
  var load = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } };

  var utm = {};
  try { utm = JSON.parse(load("rk_utm") || "{}"); } catch (e) {}
  var q = new URLSearchParams(location.search);
  UTM.forEach(function (k) { if (q.get(k)) utm[k] = q.get(k); });
  store("rk_utm", JSON.stringify(utm));

  var sid = load("rk_sid");
  if (!sid) { sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store("rk_sid", sid); }

  window.track = function (event, extra) {
    var payload = { t: new Date().toISOString(), event: event, page: location.pathname, sid: sid };
    UTM.forEach(function (k) { if (utm[k]) payload[k] = utm[k]; });
    if (extra && extra.paket) payload.paket = extra.paket;
    try {
      var log = JSON.parse(localStorage.getItem("rk_log") || "[]");
      log.push(payload);
      localStorage.setItem("rk_log", JSON.stringify(log.slice(-200)));
    } catch (e) {}
    try {
      var url = (typeof CONFIG !== "undefined" && CONFIG.trackEndpoint) || "";
      if (!url) return;
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      else fetch(url, { method: "POST", body: body, headers: { "Content-Type": "application/json" }, keepalive: true });
    } catch (e) {}
  };

  track("view");

  /* Klik tombol menuju form pemesanan / pilih paket = click_pesan */
  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest('a[href$="#pesan"]') : null;
    if (a) track("click_pesan", { paket: a.dataset.pick || "" });
  });
})();
