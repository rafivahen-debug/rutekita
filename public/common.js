/* Skrip bersama untuk halaman selain beranda (pricing, itinerary, tips) */
(function () {
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var ready = /^\d{8,15}$/.test(CONFIG.waNumber);
  var msg = encodeURIComponent("Halo, saya ingin bertanya tentang jasa pembuatan itinerary.");
  $$("[data-wa]").forEach(function (a) { a.href = ready ? "https://wa.me/" + CONFIG.waNumber + "?text=" + msg : "#"; });
  var y = $("#year"); if (y) y.textContent = new Date().getFullYear();

  var navbar = $("#navbar"), burger = $("#burger"), links = $("#navLinks");
  window.addEventListener("scroll", function () { navbar.classList.toggle("scrolled", window.scrollY > 10); }, { passive: true });
  burger.addEventListener("click", function () {
    var open = links.classList.toggle("open");
    burger.setAttribute("aria-expanded", open);
  });
  $$("a", links).forEach(function (a) { a.addEventListener("click", function () {
    links.classList.remove("open"); burger.setAttribute("aria-expanded", "false");
  }); });

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else { $$(".reveal").forEach(function (el) { el.classList.add("in"); }); }
})();
