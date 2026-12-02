import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";

// Clasificación en directo de los 32 clasificados a Play-Off Round 1 de EuroCup Women 2026-27.
// Lee las vistas de Supabase mantenidas en BD (una sola fuente de verdad, se refresca sola):
//   - clasif_32_playoff_eurocup_2026_27  (32 filas con puesto, bloque, j, v, d, dif, distinto_j, pendientes, actualizado)
//   - cruces_playoff_r1_eurocup_2026_27  (16 cruces 1-32 … 16-17)

const BLOQUE_CORTO = { 1: "EL 4º", 2: "1º grupo", 3: "2º grupo", 4: "mejor 3º" };
const COL_BG = { 1: "#fecaca", 2: "#bbf7d0", 3: "#bfdbfe", 4: "#fde68a" };
const COL_TX = { 1: "#991b1b", 2: "#166534", 3: "#1e40af", 4: "#92400e" };

export default function ClasificacionEuroCup26({ equipos, onBack }) {
  const [ranking, setRanking] = useState([]);
  const [cruces, setCruces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      const [{ data: r, error: er }, { data: c, error: ec }] = await Promise.all([
        supabase.from("clasif_32_playoff_eurocup_2026_27").select("*").order("puesto"),
        supabase.from("cruces_playoff_r1_eurocup_2026_27").select("*").order("cruce"),
      ]);
      if (cancel) return;
      if (er || ec) setError(er || ec);
      setRanking(r || []);
      setCruces(c || []);
      setLoading(false);
    })();
    return () => { cancel = true; };
  }, []);

  const eqMap = useMemo(() => {
    const m = {};
    (equipos || []).forEach(e => { m[e.id_equipo] = e; });
    return m;
  }, [equipos]);

  const escudo = id => eqMap[id]?.escudo;
  const pendientes = ranking[0]?.pendientes ?? 0;
  const actualizado = ranking[0]?.actualizado
    ? new Date(ranking[0].actualizado).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })
    : "—";

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 16, fontFamily: "system-ui,sans-serif" }}>
      <button onClick={onBack} style={{ background: "none", border: "none", color: "#9333ea", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "0 0 16px" }}>← Volver</button>
      <h1 style={{ fontWeight: 800, fontSize: 22, color: "var(--fx-text)", margin: "0 0 4px" }}>🏆 Clasificados Play-Off Round 1 — EuroCup Women 2026-27</h1>
      <p style={{ color: "var(--fx-muted2)", fontSize: 13, margin: "0 0 14px" }}>
        Los 32 equipos ordenados según reglamento FIBA. Se recalcula con cada resultado nuevo en la base de datos.
      </p>

      {loading && <p style={{ color: "var(--fx-muted2)", textAlign: "center", paddingTop: 40 }}>Cargando clasificación…</p>}
      {error && <div style={{ background: "var(--fx-red-bg)", border: "1px solid var(--fx-red-border)", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "var(--fx-red-text)", marginBottom: 14 }}>⚠️ Error cargando datos: {error.message}</div>}

      {!loading && !error && (
        <>
          <div style={{ background: "var(--fx-amber-bg)", border: "1px solid var(--fx-amber-border)", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "var(--fx-amber-text)", marginBottom: 14 }}>
            ⚠️ {pendientes > 0 ? <b>Clasificación provisional</b> : <b>Fase regular cerrada</b>}. Orden por V → Dif. El desempate oficial FIBA es cara a cara: puede diferir en empates estrechos. {pendientes > 0 ? `Quedan ${pendientes} partidos de fase de grupos.` : ""} Última actualización: {actualizado}.
          </div>

          <div style={{ background: "var(--fx-card)", borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.07)", marginBottom: 20 }}>
            <div style={{ background: "var(--fx-lila-bg)", padding: "10px 16px", borderBottom: "1px solid var(--fx-lila-border)" }}>
              <span style={{ fontWeight: 800, fontSize: 14, color: "var(--fx-lila-text)" }}>Tabla de 32</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "var(--fx-hover)", color: "var(--fx-muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>#</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Equipo</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Bloque</th>
                    <th style={{ padding: "8px 6px", textAlign: "center" }}>J</th>
                    <th style={{ padding: "8px 6px", textAlign: "center" }}>V-D</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Dif.</th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.map(r => (
                    <tr key={r.puesto} style={{ borderTop: "1px solid var(--fx-border)" }}>
                      <td style={{ padding: "8px 10px", fontWeight: 800, color: "var(--fx-muted)" }}>{r.puesto}</td>
                      <td style={{ padding: "8px 10px", color: "var(--fx-text)", fontWeight: 600 }}>
                        {escudo(r.id_equipo) && <img src={escudo(r.id_equipo)} alt="" style={{ width: 20, height: 20, verticalAlign: "middle", marginRight: 6, objectFit: "contain" }} />}
                        {r.equipo}{r.pais === "España" ? " 🇪🇸" : ""}
                      </td>
                      <td style={{ padding: "8px 10px" }}>
                        <span style={{ background: COL_BG[r.bloque], color: COL_TX[r.bloque], fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10 }}>{BLOQUE_CORTO[r.bloque]}</span>
                      </td>
                      <td style={{ padding: "8px 6px", textAlign: "center", color: r.distinto_j ? "#b45309" : "var(--fx-muted)", fontWeight: r.distinto_j ? 700 : 500 }} title={r.distinto_j ? "Distinto nº de partidos jugados" : undefined}>
                        {r.j}{r.distinto_j ? " ⚠️" : ""}
                      </td>
                      <td style={{ padding: "8px 6px", textAlign: "center", color: "var(--fx-muted)" }}>{r.v}-{r.d}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, color: r.dif > 0 ? "#166534" : r.dif < 0 ? "#991b1b" : "var(--fx-muted)" }}>{r.dif > 0 ? "+" : ""}{r.dif}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ background: "var(--fx-card)", borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
            <div style={{ background: "var(--fx-lila-bg)", padding: "10px 16px", borderBottom: "1px solid var(--fx-lila-border)" }}>
              <span style={{ fontWeight: 800, fontSize: 14, color: "var(--fx-lila-text)" }}>Cruces Play-Off Round 1 (ida y vuelta)</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10, padding: 14 }}>
              {cruces.map(c => (
                <div key={c.cruce} style={{ border: "1px solid var(--fx-border)", borderRadius: 10, padding: "10px 12px", background: "var(--fx-hover)" }}>
                  <div style={{ fontSize: 10, color: "var(--fx-muted2)", fontWeight: 700, marginBottom: 6 }}>CRUCE {c.cruce} · {c.seeds}</div>
                  <div style={{ fontSize: 13, color: "var(--fx-text)", fontWeight: 600 }}>{c.local_nombre || "—"}</div>
                  <div style={{ fontSize: 10, color: "var(--fx-muted2)", margin: "4px 0", textAlign: "center" }}>vs</div>
                  <div style={{ fontSize: 13, color: "var(--fx-text)", fontWeight: 600 }}>{c.visitante_nombre || "—"}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16, fontSize: 11, color: "var(--fx-muted2)", textAlign: "center" }}>
            Fuente oficial: <a href="https://www.fiba.basketball/en/events/eurocup-women-26-27/standings" target="_blank" rel="noreferrer" style={{ color: "#9333ea" }}>FIBA standings</a> · <a href="https://assets.fiba.basketball/image/upload/eurocup-women-209128-competition-system.pdf" target="_blank" rel="noreferrer" style={{ color: "#9333ea" }}>competition system (PDF)</a>
          </div>
        </>
      )}
    </div>
  );
}
