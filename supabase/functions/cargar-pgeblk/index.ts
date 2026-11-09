// cargar-pgeblk v6
// v6: tolerancia fecha match ±4h (antes ±2h estricto perdía partidos adelantados).
// v5: norm() traduce ł/Ł→l antes de NFD (NFD no descompone ł, lo tragaba la regex).
// v1: Scraper PGE Basket Liga Kobiet (L025, Polonia) desde basketligakobiet.pl.
// Patrón: fetch terminarz-i-wyniki/2/ (jugados con data-game/data-date/scores) +
// fetch /mecz/{data-game}/ para parciales por cuarto. Match equipos via
// equipos_alias source='pgeblk'. UPDATE idempotente por (equipos+fecha ±2h).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Accept-Charset": "utf-8",
  "Accept-Encoding": "identity",
};
const BASE = "https://basketligakobiet.pl";
const TZ = "Europe/Warsaw";

// ł/Ł no se descomponen en NFD; traducir manualmente antes de normalizar
const norm = (s: string) => (s || "")
  .replace(/[łŁ]/g, "l")
  .toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

function fechaWarsawToUTC(yyyyMMddHHmm: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(yyyyMMddHHmm);
  if (!m) return null;
  const Y = +m[1], M = +m[2], D = +m[3], h = +m[4], mn = +m[5];
  const asUTC = new Date(Date.UTC(Y, M - 1, D, h, mn, 0));
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(asUTC);
  const get = (t: string) => parseInt(parts.find(p => p.type === t)?.value || "0", 10);
  const tzMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return new Date(asUTC.getTime() - (tzMs - asUTC.getTime())).toISOString();
}

interface PartidoWeb { gameId: string; fechaISO: string; local: string; visitante: string; sl: number; sv: number; koniec: boolean; }

function parseTerminarz(html: string): PartidoWeb[] {
  const re = /<div data-game="(\d+)" data-date="([^"]+)"([^>]*)>[\s\S]*?<div class="teams">([\s\S]*?)<div class="info">/g;
  const out: PartidoWeb[] = [];
  for (const m of html.matchAll(re)) {
    const gameId = m[1];
    const dateRaw = m[2];
    const koniec = /data-koniec="1"/.test(m[3]);
    const block = m[4];
    const inner = [...block.matchAll(/<div>\s*<div>\s*([^<]+?)\s*<\/div>\s*<div>\s*(\d+)\s*<\/div>/g)];
    if (inner.length < 2) continue;
    const local = inner[0][1].trim();
    const sl = parseInt(inner[0][2], 10);
    const visitante = inner[1][1].trim();
    const sv = parseInt(inner[1][2], 10);
    const fechaISO = fechaWarsawToUTC(dateRaw);
    if (!fechaISO) continue;
    out.push({ gameId, fechaISO, local, visitante, sl, sv, koniec });
  }
  return out;
}

function parseParciales(html: string): { local: number[]; visitante: number[] } | null {
  // "13:18 | 8:12 | 14:20 | 27:17" (y opcional 5º cuarto si prórroga)
  const m = /(\d+):(\d+)\s*\|\s*(\d+):(\d+)\s*\|\s*(\d+):(\d+)\s*\|\s*(\d+):(\d+)(\s*\|\s*(\d+):(\d+))?/.exec(html);
  if (!m) return null;
  const local: number[] = [+m[1], +m[3], +m[5], +m[7]];
  const visitante: number[] = [+m[2], +m[4], +m[6], +m[8]];
  if (m[10]) { local.push(+m[10]); visitante.push(+m[11]); }
  return { local, visitante };
}

async function fetchText(url: string, timeoutMs = 15000): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return await r.text();
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const jr = (b: unknown, s = 200) => new Response(JSON.stringify(b, null, 2), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

  const temporada = "2026-27";
  const rep = { ok: true, scraped: 0, con_koniec: 0, matched: 0, actualizados: 0, parciales_poblados: 0, sin_match: [] as any[], errores: [] as string[] };

  const htmlTerm = await fetchText(`${BASE}/terminarz-i-wyniki/2/`);
  if (!htmlTerm) return jr({ ok: false, error: "no HTML terminarz" }, 502);
  const partidos = parseTerminarz(htmlTerm);
  rep.scraped = partidos.length;

  const { data: aliases, error: errAlias } = await sb.from("equipos_alias").select("id_equipo, alias_normalizado").eq("source", "pgeblk");
  if (errAlias) return jr({ ok: false, error: `alias: ${errAlias.message}` }, 500);
  const aliasMap = new Map<string, string>();
  (aliases || []).forEach(a => aliasMap.set(a.alias_normalizado.trim(), a.id_equipo));

  const resolveEquipo = (nombre: string): string | null => aliasMap.get(norm(nombre)) || null;

  const { data: enBD } = await sb.from("partidos")
    .select("id, id_equipo_local, id_equipo_visitante, fecha_hora, resultado_local, parciales, id_ext")
    .eq("id_liga", "L025").eq("temporada", temporada);

  for (const p of partidos) {
    if (!p.koniec) continue;
    rep.con_koniec++;
    const idLoc = resolveEquipo(p.local);
    const idVis = resolveEquipo(p.visitante);
    if (!idLoc || !idVis) {
      rep.sin_match.push({ gameId: p.gameId, local: p.local, visitante: p.visitante, idLoc, idVis });
      continue;
    }
    const tMs = Date.parse(p.fechaISO);
    const row = (enBD || []).find(r =>
      r.id_equipo_local === idLoc &&
      r.id_equipo_visitante === idVis &&
      Math.abs(Date.parse(r.fecha_hora) - tMs) <= 4 * 3600 * 1000
    );
    if (!row) {
      rep.sin_match.push({ gameId: p.gameId, local: p.local, visitante: p.visitante, fecha: p.fechaISO });
      continue;
    }
    rep.matched++;

    const needsResultado = row.resultado_local === null;
    const needsParciales = !row.parciales || !(row.parciales as any).local;
    const needsIdExt = !row.id_ext;
    if (!needsResultado && !needsParciales && !needsIdExt) continue;

    let parciales: { local: number[]; visitante: number[] } | null = (row.parciales as any) || null;
    if (needsParciales) {
      const htmlM = await fetchText(`${BASE}/mecz/${p.gameId}/`);
      if (htmlM) parciales = parseParciales(htmlM) || null;
    }

    const update: any = {};
    if (needsResultado) { update.resultado_local = p.sl; update.resultado_visitante = p.sv; }
    if (needsIdExt) update.id_ext = p.gameId;
    if (needsParciales && parciales) { update.parciales = parciales; rep.parciales_poblados++; }

    const { error } = await sb.from("partidos").update(update).eq("id", row.id);
    if (error) rep.errores.push(`${p.gameId}: ${error.message}`);
    else rep.actualizados++;
  }
  rep.sin_match = rep.sin_match.slice(0, 20);
  return jr(rep);
});
