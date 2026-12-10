/* =========================================================
   KONFIGURASI RUTEKITA - ganti nilai di bawah ini
   ---------------------------------------------------------
   waNumber : format 62 + nomor tanpa 0. Contoh 0812-3456-7890 -> "6281234567890"
              Selama masih "[NOMOR_WA]", form pemesanan menampilkan pesan
              bahwa nomor belum diatur (tidak mengarah ke nomor palsu).
   trackEndpoint : alamat endpoint pelacakan (lihat README, bagian Pelacakan).
   ========================================================= */
const CONFIG = {
  brand: "RuteKita",
  waNumber: "6281213146701",
  trackEndpoint: "/api/track"
};
