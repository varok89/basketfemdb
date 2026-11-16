// cargar-bih-l033 v3
// v3: parser JSON-LD en vez de chunk HTML. v2 reportaba matched/scraped>0 pero
//     actualizados=0 porque el chunk de 2500 chars capturaba selectors del
//     partido vecino (gameId siguiente asignado al partido actual: off-by-one
//     en id_ext). sportdc.net embebe 1 <script type="application/ld+json">
//     SportsEvent por partido con url/homeTeam/awayTeam/startDate (ISO con tz)
//     y description="Local – Visitante SL:SV". 1 bloque = 1 partido, imposible
//     el cruce. Añade scraped_detalle/matched_detalle al reporte para debug.
//     Elimina fechaSarajevoToUTC.
// v2: tolerancia fecha match ±48h (BD tiene fechas placeholder que no cuadran
// con las reales de sportdc.net; 4 partidos quedaban sin_match en v1).
// v1: Scraper Prvenstvo BiH Žene (L033, Bosnia) desde sportdc.net.
// Itera rondas 1..22 (early-stop 2 vacías), match equipos via equipos_alias
// source='bih'. UPDATE idempotente por (equipos+fecha ±48h).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" };
const BASE = "https://sportdc.net/league/6624-prvenstvo-bih/round/";

const norm = (s: string) => (s || "")
  .toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

interface MatchWeb { gameId: string; fechaISO: string; local: string; visitante: string; sl: number; sv: number; }

function parseRound(html: string): MatchWeb[] {
  const out: MatchWeb[] = [];
  const seen = new Set<string>();
  const scriptRe = /<script\s+type=["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/g;
  for (const m of html.matchAll(scriptRe)) {
    const raw = m[1].trim();
    if (!raw.includes('"SportsEvent"')) continue;
    try {
      const data = JSON.parse(raw);
      const url = data.url || "";
      const gameM = /\/game\/(\d+)/.exec(url);
      if (!gameM) continue;
      const gameId = gameM[1];
      if (seen.has(gameId)) continue;
      const local = String(data.homeTeam?.name || "").trim();
      const visitante = String(data.awayTeam?.name || "").trim();
      const desc = String(data.description || "");
      const scoreM = /(\d{1,3}):(\d{1,3})\s*$/.exec(desc);
      if (!local || !visitante || !data.startDate || !scoreM) continue;
      const dt = new Date(data.startDate);
      if (isNaN(dt.getTime())) continue;
      seen.add(gameId);
      out.push({
        gameId,
        fechaISO: dt.toISOString(),
        local, visitante,
        sl: parseInt(scoreM[1], 10), sv: parseInt(scoreM[2], 10),
      });
    } catch { continue; }
  }
  return out;
}

async function fetchText(url: string, timeoutMs = 20000): Promise<string | null> {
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
  const rep: any = { ok: true, rondas: 0, scraped: 0, matched: 0, actualizados: 0, sin_match: [] as any[], sin_equipo: [] as any[], scraped_detalle: [] as any[], matched_detalle: [] as any[], errores: [] as string[] };

  const { data: aliases, error: errAlias } = await sb.from("equipos_alias").select("id_equipo, alias_normalizado").eq("source", "bih");
  if (errAlias) return jr({ ok: false, error: `alias: ${errAlias.message}` }, 500);
  const aliasMap = new Map<string, string>();
  (aliases || []).forEach(a => aliasMap.set(a.alias_normalizado.trim(), a.id_equipo));
  const resolveEquipo = (nombre: string): string | null => aliasMap.get(norm(nombre)) || null;

  const { data: enBD } = await sb.from("partidos")
    .select("id, id_equipo_local, id_equipo_visitante, fecha_hora, resultado_local, id_ext")
    .eq("id_liga", "L033").eq("temporada", temporada);

  const todos: MatchWeb[] = [];
  let vacios = 0;
  for (let rn = 1; rn <= 22; rn++) {
    const html = await fetchText(`${BASE}${rn}`);
    if (!html) continue;
    const parsed = parseRound(html);
    rep.rondas++;
    if (parsed.length === 0) {
      vacios++;
      if (vacios >= 2) break;
    } else {
      vacios = 0;
      todos.push(...parsed);
    }
  }
  rep.scraped = todos.length;
  rep.scraped_detalle = todos.map(p => ({ gameId: p.gameId, local: p.local, visitante: p.visitante, fecha: p.fechaISO, sl: p.sl, sv: p.sv }));

  const usadosIds = new Set<number>();
  for (const p of todos) {
    const idLoc = resolveEquipo(p.local);
    const idVis = resolveEquipo(p.visitante);
    if (!idLoc || !idVis) {
      rep.sin_equipo.push({ gameId: p.gameId, local: p.local, visitante: p.visitante, idLoc, idVis });
      continue;
    }
    const tMs = Date.parse(p.fechaISO);
    const row = (enBD || []).find(r =>
      r.id_equipo_local === idLoc && r.id_equipo_visitante === idVis &&
      Math.abs(Date.parse(r.fecha_hora) - tMs) <= 48 * 3600 * 1000 &&
      !usadosIds.has(r.id)
    );
    if (!row) {
      rep.sin_match.push({ gameId: p.gameId, local: p.local, visitante: p.visitante, fecha: p.fechaISO });
      continue;
    }
    usadosIds.add(row.id);
    rep.matched++;
    rep.matched_detalle.push({ gameId: p.gameId, rowId: row.id, needsRes: row.resultado_local === null, needsIdExt: !row.id_ext });

    const needsResultado = row.resultado_local === null;
    const needsIdExt = !row.id_ext;
    if (!needsResultado && !needsIdExt) continue;

    const update: any = {};
    if (needsResultado) { update.resultado_local = p.sl; update.resultado_visitante = p.sv; }
    if (needsIdExt) update.id_ext = p.gameId;

    const { error } = await sb.from("partidos").update(update).eq("id", row.id);
    if (error) rep.errores.push(`${p.gameId}: ${error.message}`);
    else rep.actualizados++;
  }

  rep.sin_match = rep.sin_match.slice(0, 20);
  rep.sin_equipo = rep.sin_equipo.slice(0, 20);
  return jr(rep);
});
