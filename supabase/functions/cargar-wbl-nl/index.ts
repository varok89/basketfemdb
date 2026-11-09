// cargar-wbl-nl v1
// Scraper Women's Basketball League (L050, Países Bajos) desde basketball.nl.
// Extrae {teamA, teamB, scoreA, scoreB, gameId NBB} de los partidos jugados.
// Pobla id_ext_fibalive + resultado en partidos L050; el cron existente
// actualizar-resultados-genius (ligas.fuente_live='genius') se encarga de
// parciales y boxscore vía livestats.dcd.shared.geniussports.com.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" };
const URL_WBL = "https://basketball.nl/basketball/competities/wbl/";

const norm = (s: string) => (s || "")
  .toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

interface MatchWeb { gameId: string; local: string; visitante: string; sl: number; sv: number; }

function parseMatches(html: string): MatchWeb[] {
  // Ancla: /NBB/{gameId}/. Para cada ocurrencia, miramos los 400 chars
  // anteriores, limpiamos tags HTML y buscamos el ÚLTIMO patrón
  // "LOCAL – VISITANTE, SL-SV" (evita backtracking catastrófico).
  const out: MatchWeb[] = [];
  const seen = new Set<string>();
  const nbbRe = /\/NBB\/(\d+)\//g;
  for (const m of html.matchAll(nbbRe)) {
    const gameId = m[1];
    if (seen.has(gameId)) continue;
    const idx = m.index!;
    const start = Math.max(0, idx - 400);
    const chunk = html.substring(start, idx);
    const text = chunk
      .replace(/<[^>]+>/g, " ")
      .replace(/&#8211;/g, "–")
      .replace(/&#x2013;/g, "–")
      .replace(/&ndash;/g, "–")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ");
    const pairRe = /([^–\n()]+?)\s*–\s*([^,\n()]+?),\s*(\d{1,3})\s*[-–]\s*(\d{1,3})/g;
    const pairs = [...text.matchAll(pairRe)];
    if (!pairs.length) continue;
    const last = pairs[pairs.length - 1];
    const local = last[1].trim().replace(/\s+/g, " ");
    const visitante = last[2].trim().replace(/\s+/g, " ");
    const sl = parseInt(last[3], 10);
    const sv = parseInt(last[4], 10);
    if (!local || !visitante || isNaN(sl) || isNaN(sv)) continue;
    seen.add(gameId);
    out.push({ gameId, local, visitante, sl, sv });
  }
  return out;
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
  const rep: any = { ok: true, scraped: 0, resueltos: 0, actualizados: 0, ya_tenian_id_fibalive: 0, sin_match: [] as any[], sin_equipo: [] as any[], errores: [] as string[] };

  const html = await fetchText(URL_WBL);
  if (!html) return jr({ ok: false, error: "no HTML WBL" }, 502);
  const matches = parseMatches(html);
  rep.scraped = matches.length;

  const { data: aliases, error: errAlias } = await sb.from("equipos_alias").select("id_equipo, alias_normalizado").eq("source", "wbl");
  if (errAlias) return jr({ ok: false, error: `alias: ${errAlias.message}` }, 500);
  const aliasMap = new Map<string, string>();
  (aliases || []).forEach(a => aliasMap.set(a.alias_normalizado.trim(), a.id_equipo));
  const resolveEquipo = (nombre: string): string | null => aliasMap.get(norm(nombre)) || null;

  // Pre-cargar partidos L050 2026-27
  const { data: enBD } = await sb.from("partidos")
    .select("id, id_equipo_local, id_equipo_visitante, fecha_hora, resultado_local, id_ext_fibalive")
    .eq("id_liga", "L050").eq("temporada", temporada)
    .order("fecha_hora", { ascending: true });

  const usadosIds = new Set<number>(); // evitar matchear 2 scrapeds al mismo BD row

  for (const m of matches) {
    const idLoc = resolveEquipo(m.local);
    const idVis = resolveEquipo(m.visitante);
    if (!idLoc || !idVis) {
      rep.sin_equipo.push({ gameId: m.gameId, local: m.local, visitante: m.visitante, idLoc, idVis });
      continue;
    }
    rep.resueltos++;

    // Match: primer BD partido con mismo pairing sin id_ext_fibalive y no usado aún
    const row = (enBD || []).find(r =>
      r.id_equipo_local === idLoc &&
      r.id_equipo_visitante === idVis &&
      !r.id_ext_fibalive &&
      !usadosIds.has(r.id)
    );
    if (!row) {
      // Si ya tiene id_ext_fibalive con otro gameId, lo marcamos; si no hay fila libre, sin_match
      const yaMarcado = (enBD || []).some(r =>
        r.id_equipo_local === idLoc && r.id_equipo_visitante === idVis && r.id_ext_fibalive === m.gameId);
      if (yaMarcado) { rep.ya_tenian_id_fibalive++; continue; }
      rep.sin_match.push({ gameId: m.gameId, local: m.local, visitante: m.visitante });
      continue;
    }
    usadosIds.add(row.id);

    const update: any = { id_ext_fibalive: m.gameId };
    if (row.resultado_local === null) {
      update.resultado_local = m.sl;
      update.resultado_visitante = m.sv;
    }
    const { error } = await sb.from("partidos").update(update).eq("id", row.id);
    if (error) rep.errores.push(`${m.gameId}: ${error.message}`);
    else rep.actualizados++;
  }

  rep.sin_match = rep.sin_match.slice(0, 20);
  rep.sin_equipo = rep.sin_equipo.slice(0, 20);
  return jr(rep);
});
