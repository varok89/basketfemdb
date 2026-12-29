// Proxy de fotos de jugadoras para html-to-image (evita CORS al exportar card).
// Uso: /api/foto-proxy?url=https%3A%2F%2Fassets.fiba.basketball%2F...
// Consumido por src/views/PlayerCardModal.jsx cuando pinta el background de la foto.
export const config = { runtime: "edge" };

const PERMITIDOS = [
  "assets.fiba.basketball",
  "feb.es",
  "img.lfb.feb.es",
  "img.lfendesa.feb.es",
  "img.lf2.feb.es",
  "a.espncdn.com",
  "secure.espncdn.com",
  "labasketneta.app",
];

export default async function handler(req) {
  const u = new URL(req.url);
  const target = u.searchParams.get("url");
  if (!target) return new Response("missing url", { status: 400 });
  try {
    const t = new URL(target);
    if (!PERMITIDOS.some(h => t.hostname === h || t.hostname.endsWith("." + h))) {
      return new Response("dominio no permitido", { status: 403 });
    }
    const r = await fetch(target, { headers: { "user-agent": "labasketneta-foto-proxy" } });
    if (!r.ok) return new Response("fetch " + r.status, { status: 502 });
    const buf = await r.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: {
        "content-type": r.headers.get("content-type") || "image/jpeg",
        "cache-control": "public, max-age=86400, s-maxage=86400",
        "access-control-allow-origin": "*",
      },
    });
  } catch (e) {
    return new Response("error: " + e.message, { status: 500 });
  }
}
