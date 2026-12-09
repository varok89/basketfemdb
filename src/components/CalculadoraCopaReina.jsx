import { useMemo, useState, useEffect } from "react";

// Calculadora interactiva Copa de la Reina: top 8 de L001 al final de la 1ª vuelta (jornada 15).
// Jugados: fijos. Pendientes: botones Local/Visit + input de diferencia (default 10).
// Desempates FEB Art.84.1 (1ª vuelta): V → dif general → cociente general → particular → ...
const JORNADA_CORTE = 15;
const TOP_COPA = 8;
const BASE_L = 70, DIF_DEFAULT = 10;

const jornadaDe = p => {
  const m = /(?:^|·\s*)jornada\s+(\d+)/i.exec(p.notas || "");
  return m ? parseInt(m[1], 10) : null;
};

function aplicarPredicciones(partidos, preds, predsDif) {
  const out = [];
  for (const p of partidos) {
    const yaJugado = p.resultado_local != null && p.resultado_visitante != null;
    if (yaJugado) { out.push(p); continue; }
    const pred = preds[p.id];
    if (!pred) continue;
    const dif = Math.max(1, Math.min(60, predsDif[p.id] ?? DIF_DEFAULT));
    const win = BASE_L + dif;
    const l = pred === "L" ? win : BASE_L;
    const v = pred === "L" ? BASE_L : win;
    out.push({ ...p, resultado_local: l, resultado_visitante: v, _simulado: true });
  }
  return out;
}

// Sistema W/L 2026-27 (no puntos). Orden: W → hth W → diff hth → diff → PF.
function calcTabla(partidos) {
  const stats = {};
  const init = id => { if (id && !stats[id]) stats[id] = { id, pj: 0, pg: 0, pp: 0, pf: 0, pc: 0, dif: 0 }; };
  partidos.forEach(p => {
    init(p.id_equipo_local); init(p.id_equipo_visitante);
    if (p.resultado_local == null || p.resultado_visitante == null) return;
    const sl = p.resultado_local, sv = p.resultado_visitante;
    stats[p.id_equipo_local].pj++;   stats[p.id_equipo_visitante].pj++;
    stats[p.id_equipo_local].pf += sl; stats[p.id_equipo_local].pc += sv;
    stats[p.id_equipo_visitante].pf += sv; stats[p.id_equipo_visitante].pc += sl;
    if (sl > sv) { stats[p.id_equipo_local].pg++; stats[p.id_equipo_visitante].pp++; }
    else         { stats[p.id_equipo_visitante].pg++; stats[p.id_equipo_local].pp++; }
  });
  Object.values(stats).forEach(e => { e.dif = e.pf - e.pc; });

  const jugadoEntre = {};
  partidos.forEach(p => {
    if (p.resultado_local == null || p.resultado_visitante == null) return;
    const k = [p.id_equipo_local, p.id_equipo_visitante].sort().join("|");
    jugadoEntre[k] = (jugadoEntre[k] || 0) + 1;
  });
  const arr = Object.values(stats);
  arr.sort((a, b) => {
    if (b.pg !== a.pg) return b.pg - a.pg;
    const tied = arr.filter(x => x.pg === a.pg).map(x => x.id);
    let rr = tied.length >= 2;
    for (let i = 0; i < tied.length && rr; i++) {
      for (let j = i + 1; j < tied.length; j++) {
        const k = [tied[i], tied[j]].sort().join("|");
        if (!jugadoEntre[k]) { rr = false; break; }
      }
    }
    if (rr) {
      const h = {};
      tied.forEach(id => { h[id] = { pg: 0, pf: 0, pc: 0 }; });
      partidos.forEach(p => {
        if (p.resultado_local == null || p.resultado_visitante == null) return;
        if (!tied.includes(p.id_equipo_local) || !tied.includes(p.id_equipo_visitante)) return;
        const sl = p.resultado_local, sv = p.resultado_visitante;
        h[p.id_equipo_local].pf += sl; h[p.id_equipo_local].pc += sv;
        h[p.id_equipo_visitante].pf += sv; h[p.id_equipo_visitante].pc += sl;
        if (sl > sv) h[p.id_equipo_local].pg++; else h[p.id_equipo_visitante].pg++;
      });
      const hA = h[a.id] || { pg: 0, pf: 0, pc: 0 };
      const hB = h[b.id] || { pg: 0, pf: 0, pc: 0 };
      if (hB.pg !== hA.pg) return hB.pg - hA.pg;
      const dA = hA.pf - hA.pc, dB = hB.pf - hB.pc;
      if (dB !== dA) return dB - dA;
    }
    if (b.dif !== a.dif) return b.dif - a.dif;
    return b.pf - a.pf;
  });
  return arr;
}

export default function CalculadoraCopaReina({ partidos, equipos, onBack }) {
  const [preds, setPreds] = useState({});
  const [predsDif, setPredsDif] = useState({});

  const partidosL001 = useMemo(() => {
    return (partidos || []).filter(p => {
      if (p.id_liga !== "L001") return false;
      if ((p.temporada || "") !== "2026-27") return false;
      const j = jornadaDe(p);
      return j != null && j <= JORNADA_CORTE;
    });
  }, [partidos]);

  const equipoMap = useMemo(() => {
    const m = {};
    (equipos || []).forEach(e => { m[e.id_equipo] = e; });
    return m;
  }, [equipos]);

  const partidosConPred = useMemo(() => aplicarPredicciones(partidosL001, preds, predsDif), [partidosL001, preds, predsDif]);
  const tabla = useMemo(() => calcTabla(partidosConPred), [partidosConPred]);

  // Zona de corte "delicada": puestos 6-10 tras la clasificación actual
  const idsEnZona = useMemo(() => {
    const ids = new Set();
    for (let i = 5; i < Math.min(tabla.length, 10); i++) ids.add(tabla[i].id);
    return ids;
  }, [tabla]);

  const partidosPorJornada = useMemo(() => {
    const mp = {};
    partidosL001.forEach(p => {
      const j = jornadaDe(p);
      if (j == null) return;
      if (!mp[j]) mp[j] = [];
      mp[j].push(p);
    });
    Object.values(mp).forEach(arr => arr.sort((a, b) => (a.fecha_hora || "").localeCompare(b.fecha_hora || "")));
    return Object.entries(mp).map(([j, ps]) => [parseInt(j, 10), ps]).sort((a, b) => a[0] - b[0]);
  }, [partidosL001]);

  const primeraConPendientes = useMemo(() => {
    const idx = partidosPorJornada.findIndex(([, ps]) => ps.some(p => p.resultado_local == null));
    return idx === -1 ? 0 : idx;
  }, [partidosPorJornada]);

  const [jornadaIdx, setJornadaIdx] = useState(primeraConPendientes);
  useEffect(() => { setJornadaIdx(primeraConPendientes); }, [primeraConPendientes]);
  const [jornadaNum, jornadaPs] = partidosPorJornada[jornadaIdx] || [0, []];

  const totalJugados = partidosL001.filter(p => p.resultado_local != null && p.resultado_visitante != null).length;
  const totalPendientes = partidosL001.length - totalJugados;
  const totalPredichos = Object.values(preds).filter(Boolean).length;

  const setPred = (id, val) => setPreds(prev => {
    const n = { ...prev };
    if (prev[id] === val) delete n[id]; else n[id] = val;
    return n;
  });
  const resetPreds = () => { setPreds({}); setPredsDif({}); };
  const setDif = (id, val) => setPredsDif(prev => {
    const n = { ...prev };
    const num = parseInt(val, 10);
    if (!Number.isFinite(num) || num <= 0) delete n[id]; else n[id] = Math.min(60, num);
    return n;
  });
  const todosLocales = () => {
    const n = {};
    partidosL001.forEach(p => { if (p.resultado_local == null) n[p.id] = "L"; });
    setPreds(n);
  };

  const nombreEq = id => equipoMap[id]?.nombre || id;
  const escudoEq = id => equipoMap[id]?.escudo || null;

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 16, fontFamily: "system-ui,sans-serif" }}>
      <button onClick={onBack} style={{ background: "none", border: "none", color: "#9333ea", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "0 0 16px" }}>← Volver</button>
      <h1 style={{ fontWeight: 800, fontSize: 22, color: "var(--fx-text)", margin: "0 0 4px" }}>📊 Calculadora Copa de la Reina</h1>
      <p style={{ color: "var(--fx-muted2)", fontSize: 13, margin: "0 0 18px" }}>
        Simula los resultados de la 1ª vuelta (hasta jornada {JORNADA_CORTE}) y mira cómo quedaría el top {TOP_COPA} que se clasifica para la Copa.
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14, fontSize: 12, color: "var(--fx-muted)", alignItems: "center" }}>
        <span><b>{totalJugados}</b> jugados</span>
        <span>·</span>
        <span><b>{totalPendientes}</b> pendientes</span>
        <span>·</span>
        <span><b>{totalPredichos}</b> predichos</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <button onClick={todosLocales} style={{ background: "var(--fx-hover)", border: "1px solid var(--fx-border)", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer", color: "var(--fx-muted)" }}>Locales ganan todo</button>
          <button onClick={resetPreds} disabled={!totalPredichos} style={{ background: "var(--fx-hover)", border: "1px solid var(--fx-border)", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 700, cursor: totalPredichos ? "pointer" : "default", color: totalPredichos ? "var(--fx-muted)" : "var(--fx-muted2)", opacity: totalPredichos ? 1 : 0.5 }}>Reset predicciones</button>
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, alignItems: "start" }}>
      <div style={{ background: "var(--fx-card)", borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
        <div style={{ background: "var(--fx-lila-bg)", padding: "10px 16px", borderBottom: "1px solid var(--fx-lila-border)" }}>
          <span style={{ fontWeight: 800, fontSize: 14, color: "var(--fx-lila-text)" }}>Clasificación proyectada (hasta J{JORNADA_CORTE})</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "var(--fx-lila-bg)", color: "var(--fx-muted)" }}>
                <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 700, width: 30 }}>#</th>
                <th style={{ padding: "8px 10px", textAlign: "left", fontWeight: 700 }}>Equipo</th>
                <th style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700 }}>PJ</th>
                <th style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700, color: "#16a34a" }}>V</th>
                <th style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700, color: "#ef4444" }}>D</th>
                <th style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700 }} title="Diferencia general de puntos (criterio 1 de desempate en 1ª vuelta)">Dif</th>
              </tr>
            </thead>
            <tbody>
              {tabla.map((e, i) => {
                const pos = i + 1;
                const dentro = pos <= TOP_COPA;
                const esc = escudoEq(e.id);
                return (
                  <tr key={e.id} style={{ borderTop: "1px solid var(--fx-border2)", background: dentro ? "rgba(34,197,94,0.07)" : "transparent" }}>
                    <td style={{ padding: "8px 10px", borderLeft: "4px solid " + (dentro ? "#16a34a" : "transparent"), fontWeight: 700, color: "var(--fx-label)" }}>{pos}</td>
                    <td style={{ padding: "8px 10px" }}>
                      {esc
                        ? <img src={esc} alt={nombreEq(e.id)} title={nombreEq(e.id)} width={28} height={28} style={{ objectFit: "contain", verticalAlign: "middle" }} loading="lazy" />
                        : <span style={{ color: "var(--fx-text)", fontWeight: 600 }}>{nombreEq(e.id)}</span>}
                    </td>
                    <td style={{ padding: "8px 6px", textAlign: "center", color: "var(--fx-muted)" }}>{e.pj}</td>
                    <td style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700, color: "#16a34a" }}>{e.pg}</td>
                    <td style={{ padding: "8px 6px", textAlign: "center", color: "#ef4444" }}>{e.pp}</td>
                    <td style={{ padding: "8px 6px", textAlign: "center", fontWeight: 700, color: e.dif > 0 ? "#16a34a" : e.dif < 0 ? "#ef4444" : "var(--fx-muted)" }}>{e.dif > 0 ? "+" : ""}{e.dif}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div style={{ padding: "8px 14px", fontSize: 11, color: "var(--fx-muted2)", borderTop: "1px solid var(--fx-border2)" }}>
            Verde: top {TOP_COPA} que iría a Copa de la Reina.
          </div>
        </div>
      </div>

      <div style={{ background: "var(--fx-card)", borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
        <div style={{ background: "var(--fx-lila-bg)", padding: "8px 10px", borderBottom: "1px solid var(--fx-lila-border)", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => setJornadaIdx(i => Math.max(0, i - 1))} disabled={jornadaIdx === 0}
            style={{ background: "transparent", border: "none", color: jornadaIdx === 0 ? "var(--fx-muted2)" : "var(--fx-lila-text)", fontSize: 20, fontWeight: 800, cursor: jornadaIdx === 0 ? "default" : "pointer", padding: "0 10px", opacity: jornadaIdx === 0 ? 0.3 : 1 }}>‹</button>
          <span style={{ flex: 1, textAlign: "center", fontWeight: 800, fontSize: 14, color: "var(--fx-lila-text)" }}>Jornada {jornadaNum || "—"}</span>
          <button onClick={() => setJornadaIdx(i => Math.min(partidosPorJornada.length - 1, i + 1))} disabled={jornadaIdx >= partidosPorJornada.length - 1}
            style={{ background: "transparent", border: "none", color: jornadaIdx >= partidosPorJornada.length - 1 ? "var(--fx-muted2)" : "var(--fx-lila-text)", fontSize: 20, fontWeight: 800, cursor: jornadaIdx >= partidosPorJornada.length - 1 ? "default" : "pointer", padding: "0 10px", opacity: jornadaIdx >= partidosPorJornada.length - 1 ? 0.3 : 1 }}>›</button>
        </div>
        {!jornadaPs.length && <div style={{ padding: 20, textAlign: "center", color: "var(--fx-muted2)", fontSize: 13 }}>No hay partidos en esta jornada.</div>}
        {jornadaPs.map(p => {
          const clave = idsEnZona.has(p.id_equipo_local) && idsEnZona.has(p.id_equipo_visitante);
          const pred = preds[p.id];
          const escL = escudoEq(p.id_equipo_local);
          const escV = escudoEq(p.id_equipo_visitante);
          const jugado = p.resultado_local != null && p.resultado_visitante != null;
          const ganaLocalReal = jugado && p.resultado_local > p.resultado_visitante;
          const escudoBtn = (lado, esc, idEq) => {
            const elegido = !jugado && pred === lado;
            const ganaReal = jugado && ((lado === "L" && ganaLocalReal) || (lado === "V" && !ganaLocalReal));
            const otroElegido = !jugado && pred && !elegido;
            return (
              <button onClick={() => !jugado && setPred(p.id, lado)} title={nombreEq(idEq)}
                disabled={jugado}
                style={{
                  background: elegido ? "#dcfce7" : ganaReal ? "#f0fdf4" : "var(--fx-card)",
                  border: "2.5px solid " + (elegido || ganaReal ? "#16a34a" : "var(--fx-border)"),
                  borderRadius: 12, padding: 6, cursor: jugado ? "default" : "pointer",
                  width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center",
                  opacity: otroElegido || (jugado && !ganaReal) ? 0.45 : 1, transition: "all .12s"
                }}>
                {esc
                  ? <img src={esc} alt={nombreEq(idEq)} width={40} height={40} style={{ objectFit: "contain" }} loading="lazy" />
                  : <span style={{ fontSize: 10, fontWeight: 700, color: "var(--fx-muted)" }}>{nombreEq(idEq).slice(0, 3).toUpperCase()}</span>}
              </button>
            );
          };
          return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", padding: "12px 14px", borderBottom: "1px solid var(--fx-border2)", background: clave && !jugado ? "rgba(234,179,8,0.06)" : "transparent" }}>
              <span style={{ width: 22, fontSize: 16, textAlign: "center" }}>{clave && !jugado ? <span title="Partido clave: ambos equipos en zona de corte">🔑</span> : null}</span>
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
                {escudoBtn("L", escL, p.id_equipo_local)}
                {jugado ? (
                  <span style={{ fontSize: 13, color: "var(--fx-muted2)", fontWeight: 700, minWidth: 56, textAlign: "center" }}>
                    {p.resultado_local}–{p.resultado_visitante}
                  </span>
                ) : pred ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, minWidth: 56 }}>
                    <span style={{ fontSize: 9, color: "var(--fx-muted2)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>por</span>
                    <input type="number" min={1} max={60} value={predsDif[p.id] ?? ""} onChange={e => setDif(p.id, e.target.value)}
                      placeholder={String(DIF_DEFAULT)}
                      style={{ width: 44, textAlign: "center", fontSize: 13, fontWeight: 700, border: "1.5px solid var(--fx-border)", borderRadius: 6, padding: "2px 4px", background: "var(--fx-card)", color: "var(--fx-text)" }} />
                  </div>
                ) : (
                  <span style={{ fontSize: 11, color: "var(--fx-muted2)", fontWeight: 700, minWidth: 56, textAlign: "center" }}>vs</span>
                )}
                {escudoBtn("V", escV, p.id_equipo_visitante)}
              </div>
              <span style={{ width: 22 }} />
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
