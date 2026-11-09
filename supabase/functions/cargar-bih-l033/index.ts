// cargar-bih-l033 v2
// v2: tolerancia fecha match ±48h (BD tiene fechas placeholder que no cuadran
// con las reales de sportdc.net; 4 partidos quedaban sin_match en v1).
// v1: Scraper Prvenstvo BiH Žene (L033, Bosnia) desde sportdc.net.
// Itera rondas 1..22 (early-stop 2 vacías), parsea HTML SSR, match equipos
// via equipos_alias source='bih'. UPDATE idempotente por (equipos+fecha ±48h).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" };
const BASE = "https://sportdc.net/league/6624-prvenstvo-bih/round/";
const TZ = "Europe/Sarajevo";

const norm = (s: string) => (s || "")
  .toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

interface MatchWeb { gameId: string; fechaISO: string; local: string; visitante: string; sl: number; sv: number; }

function fechaSarajevoToUTC(dmy: string, hhmm: string): string | null {
  const dm = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(dmy);
  const hm = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!dm || !hm) return null;
  const D = +dm[1], M = +dm[2], Y = +dm[3], h = +hm[1], mn = +hm[2];
  const asUTC = new Date(Date.UTC(Y, M - 1, D, h, mn, 0));
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(asUTC);
  const get = (t: string) => parseInt(parts.find(p => p.type === t)?.value || "0", 10);
  const tzMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return new Date(asUTC.getTime() - (tzMs - asUTC.getTime())).toISOString();
}

function parseRound(html: string): MatchWeb[] {
  const out: MatchWeb[] = [];
  const seen = new Set<string>();
  const gameRe = /href=['"]\/game\/(\d+)-[^'"]+['"]/g;
  for (const m of html.matchAll(gameRe)) {
    const gameId = m[1];
    if (seen.has(gameId)) continue;
    const idx = m.index!;
    const start = Math.max(0, idx - 2500);
    const chunk = html.substring(start, idx + 50);
    const fechaM = /(\d{2}\.\d{2}\.\d{4})[\s\S]{0,300}?(\d{1,2}:\d{2})/.exec(chunk);
    const localM = /team-host[^>]*>\s*([^<]+?)\s*</.exec(chunk);
    const visM = /team-guest[^>]*>\s*([^<]+?)\s*</.exec(chunk);
    const slM = /res-host[\s\S]*?<div[^>]*>\s*(\d{1,3})\s*</.exec(chunk);
    const svM = /res-guest[\s\S]*?<div[^>]*>\s*(\d{1,3})\s*</.exec(chunk);
    if (!fechaM || !localM || !visM || !slM || !svM) continue;
    const fechaISO = fechaSarajevoToUTC(fechaM[1], fechaM[2]);
    if (!fechaISO) continue;
    seen.add(gameId);
    out.push({
      gameId, fechaISO,
      local: localM[1].trim(), visitante: visM[1].trim(),
      sl: parseInt(slM[1], 10), sv: parseInt(svM[1], 10),
    });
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
  const rep: any = { ok: true, rondas: 0, scraped: 0, matched: 0, actualizados: 0, sin_match: [] as any[], sin_equipo: [] as any[], errores: [] as string[] };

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
