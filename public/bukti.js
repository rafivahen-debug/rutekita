// Penanganan bukti transfer QRIS. Dipanggil dari src/worker.js.
//
//  POST /api/bukti        : pelanggan mengunggah bukti -> disimpan di Workers KV (binding BUKTI)
//  GET  /api/bukti-admin  : daftar bukti yang masuk + lihat file (login password = secret ADMIN_TOKEN)
//
// Workers KV tersedia di paket gratis tanpa kartu (batas gratis: 1.000 penulisan per hari).

const MAX_BYTES = 5 * 1024 * 1024;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

// Jenis file ditentukan dari isi file (magic bytes), bukan dari nama atau Content-Type kiriman klien.
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

const clean = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------------- Unggah dari pelanggan ---------------- */
export async function onRequestPost({ request, env }) {
  if (!env.BUKTI) return json({ ok: false, error: "not_configured" }, 503);

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BYTES + 200 * 1024) return json({ ok: false, error: "file_terlalu_besar" }, 413);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: "permintaan_tidak_valid" }, 400);
  }

  const file = form.get("bukti");
  if (!file || typeof file === "string" || !file.size) return json({ ok: false, error: "file_kosong" }, 400);
  if (file.size > MAX_BYTES) return json({ ok: false, error: "file_terlalu_besar" }, 413);

  const kode = clean(form.get("kode_pesanan"));
  if (!/^RK-[A-Z0-9]{6,12}(-[A-Z0-9]{4})?$/.test(kode)) return json({ ok: false, error: "kode_pesanan_tidak_valid" }, 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) return json({ ok: false, error: "format_tidak_didukung" }, 415);

  const ts = Date.now();
  await env.BUKTI.put(`bukti:${kode}:${ts}.${EXT[type]}`, bytes, {
    // Data di bawah ini dikirim klien dan belum diverifikasi; cocokkan dengan mutasi QRIS secara manual.
    metadata: {
      kode, ts, type, size: bytes.length,
      nama: clean(form.get("nama")),
      whatsapp: clean(form.get("whatsapp")),
      paket: clean(form.get("paket")),
      nominal: clean(form.get("nominal")),
    },
  });

  return json({ ok: true, kode_pesanan: kode });
}

/* ---------------- Halaman admin (hanya untuk pemilik) ---------------- */
async function sameSecret(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const ax = new Uint8Array(x), by = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < ax.length; i++) diff |= ax[i] ^ by[i];
  return diff === 0;
}

async function authorized(request, env) {
  const h = request.headers.get("Authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  let pass;
  try { pass = atob(h.slice(6)).split(":").slice(1).join(":"); } catch { return false; }
  return sameSecret(pass, env.ADMIN_TOKEN);
}

export async function onRequestAdmin({ request, env }) {
  if (!env.BUKTI || !env.ADMIN_TOKEN) {
    return new Response("Halaman admin belum aktif: pastikan binding BUKTI dan secret ADMIN_TOKEN sudah diatur.", { status: 503 });
  }
  if (!(await authorized(request, env))) {
    return new Response("Login diperlukan.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="RuteKita admin", charset="UTF-8"' } });
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key");

  // Lihat satu file bukti
  if (key) {
    if (!key.startsWith("bukti:")) return new Response("Bad request", { status: 400 });
    const { value, metadata } = await env.BUKTI.getWithMetadata(key, { type: "arrayBuffer" });
    if (!value) return new Response("Tidak ditemukan", { status: 404 });
    return new Response(value, {
      headers: {
        "Content-Type": metadata?.type || "application/octet-stream",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  }

  // Daftar semua bukti, terbaru di atas
  const items = [];
  let cursor;
  do {
    const r = await env.BUKTI.list({ prefix: "bukti:", cursor });
    items.push(...r.keys);
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  items.sort((a, b) => (b.metadata?.ts || 0) - (a.metadata?.ts || 0));

  const rows = items.map((k) => {
    const m = k.metadata || {};
    const waktu = m.ts ? new Date(m.ts).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "-";
    return `<tr><td>${esc(waktu)}</td><td><b>${esc(m.kode)}</b></td><td>${esc(m.nama)}</td><td>${esc(m.whatsapp)}</td><td>${esc(m.paket)}</td><td>${esc(m.nominal)}</td><td><a href="?key=${encodeURIComponent(k.name)}" target="_blank" rel="noopener">Buka</a></td></tr>`;
  }).join("");

  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Bukti transfer RuteKita</title>
<style>body{font:15px system-ui,sans-serif;margin:24px;color:#16313a}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #dde;padding:8px 10px;text-align:left}th{background:#e6f6f7}a{color:#0e7c86;font-weight:700}.w{overflow-x:auto}</style></head>
<body><h1>Bukti transfer masuk (${items.length})</h1><p>Cocokkan nominal dan kode pesanan dengan mutasi QRIS-mu. Data nama/nominal berasal dari form pelanggan dan belum diverifikasi.</p>
<div class="w"><table><thead><tr><th>Waktu (WIB)</th><th>Kode</th><th>Nama</th><th>WhatsApp</th><th>Paket</th><th>Nominal</th><th>File</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Belum ada bukti.</td></tr>'}</tbody></table></div></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
