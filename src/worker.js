import { onRequestPost, onRequestAdmin } from "./bukti.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/bukti") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
      return onRequestPost({ request, env });
    }
    if (pathname === "/api/bukti-admin") {
      if (request.method !== "GET") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
      return onRequestAdmin({ request, env });
    }

    // Semua path lain: file statis dari folder public/
    return env.ASSETS.fetch(request);
  },
};
