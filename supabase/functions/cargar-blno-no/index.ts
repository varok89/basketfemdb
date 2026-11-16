// cargar-blno-no v1
// Scraper BLNO Kvinner Grunnserie (L049, Noruega) desde API JSON del
// terminlister NIF (sf14-terminlister-prod-app.azurewebsites.net).
// Match equipos via equipos_alias source='blno'. UPDATE idempotente por
// (equipos+fecha ±4h). BLNO tiene su propio sistema (no Genius).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Accept": "application/json",
  "Origin": "https://kamper.basket.no",
  "Referer": "https://kamper.basket.no/",
};
const TOURNAMENT_ID = 449376;
const API = `https://sf14-terminlister-prod-app.azurewebsites.net/ta/TournamentMatches/?tournamentId=${TOURNAMENT_ID}`;
const TZ = "Europe/Oslo";

const norm = (s: string) => (s || "")
  .replace(/[æÆ]/g, "ae").replace(/[øØ]/g, "o").replace(/[åÅ]/g, "a")
  .toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

function fechaOsloToUTC(dateISO: string, hhmm: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateISO);
  if (!m) return null;
  const Y = +m[1], M = +m[2], D = +m[3];
  const h = Math.floor(hhmm / 100), mn = hhmm % 100;
  const asUTC = new Date(Date.UTC(Y, M - 1, D, h, mn, 0));
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(asUTC);
  const get = (t: string) => parseInt(parts.find(p => p.type === t)?.value || "0", 10);
  const tzMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return new Date(asUTC.getTime() - (tzMs - asUTC.getTime())).toISOString();
}

function cleanTeam(name: string | null | undefined): string {
  return (name || "").replace(/\s*-\s*KVI\s*\d+\s*$/i, "").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const jr = (b: unknown, s = 200) => new Response(JSON.stringify(b, null, 2), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

  const temporada = "2026-27";
  const rep: any = { ok: true, scraped: 0, con_resultado: 0, matched: 0, actualizados: 0, sin_match: [] as any[], sin_equipo: [] as any[], sin_resultado_pasados: [] as any[], errores: [] as string[] };

  let json: any;
  try {
    const r = await fetch(API, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return jr({ ok: false, error: `HTTP ${r.status}` }, 502);
    json = await r.json();
  } catch (e) { return jr({ ok: false, error: String(e) }, 502); }

  const matches = json?.matches || [];
  rep.scraped = matches.length;

  const { data: aliases, error: errAlias } = await sb.from("equipos_alias").select("id_equipo, alias_normalizado").eq("source", "blno");
  if (errAlias) return jr({ ok: false, error: `alias: ${errAlias.message}` }, 500);
  const aliasMap = new Map<string, string>();
  (aliases || []).forEach(a => aliasMap.set(a.alias_normalizado.trim(), a.id_equipo));
  const resolveEquipo = (nombre: string): string | null => aliasMap.get(norm(nombre)) || null;

  const { data: enBD } = await sb.from("partidos")
    .select("id, id_equipo_local, id_equipo_visitante, fecha_hora, resultado_local, id_ext")
    .eq("id_liga", "L049").eq("temporada", temporada);

  const nowMs = Date.now();
  for (const m of matches) {
    if (!m.matchResult || m.matchResult.homeGoals == null) {
      // Debug: listar los pasados sin resultado para detectar aplazados/cancelados.
      const fIso = fechaOsloToUTC(m.matchDate, m.matchStartTime || 0);
      if (fIso && Date.parse(fIso) < nowMs) {
        rep.sin_resultado_pasados.push({
          matchId: m.matchId, fecha: fIso,
          local: cleanTeam(m.hometeamOverriddenName || m.hometeam),
          visitante: cleanTeam(m.awayteamOverriddenName || m.awayteam),
          status: m.status || null,
        });
      }
      continue;
    }
    rep.con_resultado++;
    const localName = cleanTeam(m.hometeamOverriddenName || m.hometeam);
    const visName = cleanTeam(m.awayteamOverriddenName || m.awayteam);
    const idLoc = resolveEquipo(localName);
    const idVis = resolveEquipo(visName);
    if (!idLoc || !idVis) {
      rep.sin_equipo.push({ matchId: m.matchId, local: localName, visitante: visName, idLoc, idVis });
      continue;
    }
    const fechaISO = fechaOsloToUTC(m.matchDate, m.matchStartTime || 0);
    if (!fechaISO) continue;
    const tMs = Date.parse(fechaISO);
    const row = (enBD || []).find(r =>
      r.id_equipo_local === idLoc && r.id_equipo_visitante === idVis &&
      Math.abs(Date.parse(r.fecha_hora) - tMs) <= 4 * 3600 * 1000
    );
    if (!row) {
      rep.sin_match.push({ matchId: m.matchId, local: localName, visitante: visName, fecha: fechaISO });
      continue;
    }
    rep.matched++;

    const needsResultado = row.resultado_local === null;
    const needsIdExt = !row.id_ext;
    if (!needsResultado && !needsIdExt) continue;

    const update: any = {};
    if (needsResultado) {
      update.resultado_local = m.matchResult.homeGoals;
      update.resultado_visitante = m.matchResult.awayGoals;
    }
    if (needsIdExt) update.id_ext = String(m.matchId);

    const { error } = await sb.from("partidos").update(update).eq("id", row.id);
    if (error) rep.errores.push(`${m.matchId}: ${error.message}`);
    else rep.actualizados++;
  }

  rep.sin_match = rep.sin_match.slice(0, 20);
  rep.sin_equipo = rep.sin_equipo.slice(0, 20);
  rep.sin_resultado_pasados = rep.sin_resultado_pasados.slice(0, 20);
  return jr(rep);
});
