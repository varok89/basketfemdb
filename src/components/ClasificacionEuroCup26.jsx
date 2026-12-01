import { useMemo } from "react";

// Clasificación en directo de los 32 clasificados a Play-Off Round 1 de EuroCup Women 2026-27.
// 1-4  : 4ºs de EuroLeague Women (grupos A, B, C, D)  [notas like 'Primera Ronda%']
// 5-16 : 1ºs de los 12 grupos de EuroCup Women
// 17-28: 2ºs de los 12 grupos
// 29-32: 4 mejores 3ºs
// Grupos EuroCup deducidos por componentes conexos (quién juega contra quién).
// EuroLeague: grupo detectado por regex sobre notas.
// Orden dentro de cada bloque: V (pg) → Dif → PF. (Desempate oficial = cara a cara; nota en UI.)

const ES = ["España","ESP","Spain"];
const esES = eq => eq && ES.includes(eq.pais);

const regularL005 = p => (p.notas || "").toLowerCase().includes("temporada regular");
const grupoL004 = p => {
  const m = /grupo\s+([A-D])/i.exec(p.notas || "");
  return m ? m[1].toUpperCase() : null;
};

function unionFind(partidos) {
  const parent = {};
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const add = x => { if (parent[x] === undefined) parent[x] = x; };
  partidos.forEach(p => {
    const a = p.id_equipo_local, b = p.id_equipo_visitante;
    if (!a || !b) return;
    add(a); add(b);
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  });
  const groups = {};
  Object.keys(parent).forEach(id => {
    const r = find(id);
    (groups[r] = groups[r] || []).push(id);
  });
  return Object.values(groups);
}

function statsFor(partidos, teamIds) {
  const set = new Set(teamIds);
  const s = {};
  teamIds.forEach(id => s[id] = { id, pj: 0, pg: 0, pp: 0, pf: 0, pc: 0, dif: 0 });
  partidos.forEach(p => {
    const l = p.id_equipo_local, v = p.id_equipo_visitante;
    if (!set.has(l) || !set.has(v)) return;
    if (p.resultado_local == null || p.resultado_visitante == null) return;
    if (p.es_live) return;
    const sl = p.resultado_local, sv = p.resultado_visitante;
    s[l].pj++; s[v].pj++;
    s[l].pf += sl; s[l].pc += sv;
    s[v].pf += sv; s[v].pc += sl;
    if (sl > sv) { s[l].pg++; s[v].pp++; } else { s[v].pg++; s[l].pp++; }
  });
  Object.values(s).forEach(e => e.dif = e.pf - e.pc);
  return Object.values(s);
}

const sortRank = (a, b) => b.pg - a.pg || b.dif - a.dif || b.pf - a.pf;

export default function ClasificacionEuroCup26({ partidos, equipos, onBack }) {
  const eqMap = useMemo(() => {
    const m = {};
    (equipos || []).forEach(e => { m[e.id_equipo] = e; });
    return m;
  }, [equipos]);

  const { ranking, maxPJ, warnings, lastUpdate } = useMemo(() => {
    const allL005 = (partidos || []).filter(p => p.id_liga === "L005" && (p.temporada || "") === "2026-27" && regularL005(p));
    const allL004 = (partidos || []).filter(p => p.id_liga === "L004" && (p.temporada || "") === "2026-27" && grupoL004(p));

    // EuroCup: 12 grupos deducidos por componentes conexos
    const ecGroups = unionFind(allL005);
    const ecGroupStats = ecGroups.map(ids => statsFor(allL005, ids).sort(sortRank));

    const firsts = ecGroupStats.map(g => g[0]).filter(Boolean);
    const seconds = ecGroupStats.map(g => g[1]).filter(Boolean);
    const thirdsAll = ecGroupStats.map(g => g[2]).filter(Boolean);
    const bestThirds = thirdsAll.slice().sort(sortRank).slice(0, 4);

    firsts.sort(sortRank);
    seconds.sort(sortRank);

    // EuroLeague: grupos A-D → 4º de cada grupo
    const elByGroup = {};
    allL004.forEach(p => {
      const g = grupoL004(p);
      if (!g) return;
      (elByGroup[g] = elByGroup[g] || []).push(p);
    });
    const elLast = [];
    ["A", "B", "C", "D"].forEach(letter => {
      const ps = elByGroup[letter] || [];
      const ids = new Set();
      ps.forEach(p => { ids.add(p.id_equipo_local); ids.add(p.id_equipo_visitante); });
      const st = statsFor(ps, Array.from(ids)).sort(sortRank);
      if (st.length) elLast.push(st[st.length - 1]);
    });

    const rows = [];
    elLast.forEach((r, i) => rows.push({ pos: i + 1, bloque: "EL 4º", id: r.id, pj: r.pj, pg: r.pg, pp: r.pp, dif: r.dif, pf: r.pf, pc: r.pc, liga: "L004" }));
    firsts.forEach((r, i) => rows.push({ pos: 5 + i, bloque: "1º grupo", id: r.id, pj: r.pj, pg: r.pg, pp: r.pp, dif: r.dif, pf: r.pf, pc: r.pc, liga: "L005" }));
    seconds.forEach((r, i) => rows.push({ pos: 17 + i, bloque: "2º grupo", id: r.id, pj: r.pj, pg: r.pg, pp: r.pp, dif: r.dif, pf: r.pf, pc: r.pc, liga: "L005" }));
    bestThirds.forEach((r, i) => rows.push({ pos: 29 + i, bloque: "mejor 3º", id: r.id, pj: r.pj, pg: r.pg, pp: r.pp, dif: r.dif, pf: r.pf, pc: r.pc, liga: "L005" }));

    const allEcPjs = ecGroupStats.flat().map(e => e.pj);
    const maxPJ = allEcPjs.length ? Math.max(...allEcPjs) : 0;

    const warnings = [];
    if (ecGroups.length !== 12) warnings.push(`Detectados ${ecGroups.length} grupos en EuroCup (esperado 12). Revisa que estén todos los partidos.`);
    if (elLast.length !== 4) warnings.push(`Detectados ${elLast.length} grupos en EuroLeague (esperado 4).`);
    if (rows.length < 32) warnings.push(`Solo ${rows.length}/32 clasificados. Faltan datos.`);

    return { ranking: rows, maxPJ, warnings, lastUpdate: new Date().toLocaleString("es-ES") };
  }, [partidos]);

  const bracketR1 = useMemo(() => {
    const byPos = {};
    ranking.forEach(r => { byPos[r.pos] = r; });
    const pairs = [];
    for (let i = 1; i <= 16; i++) pairs.push([byPos[i], byPos[33 - i]]);
    return pairs;
  }, [ranking]);

  const nombre = id => eqMap[id]?.nombre || id || "—";
  const escudo = id => eqMap[id]?.escudo;
  const flag = id => esES(eqMap[id]) ? " 🇪🇸" : "";

  const colBloque = {
    "EL 4º": "#fecaca",
    "1º grupo": "#bbf7d0",
    "2º grupo": "#bfdbfe",
    "mejor 3º": "#fde68a",
  };
  const txtBloque = {
    "EL 4º": "#991b1b",
    "1º grupo": "#166534",
    "2º grupo": "#1e40af",
    "mejor 3º": "#92400e",
  };

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 16, fontFamily: "system-ui,sans-serif" }}>
      <button onClick={onBack} style={{ background: "none", border: "none", color: "#9333ea", fontWeight: 700, fontSize: 15, cursor: "pointer", padding: "0 0 16px" }}>← Volver</button>
      <h1 style={{ fontWeight: 800, fontSize: 22, color: "var(--fx-text)", margin: "0 0 4px" }}>🏆 Clasificados Play-Off Round 1 — EuroCup Women 2026-27</h1>
      <p style={{ color: "var(--fx-muted2)", fontSize: 13, margin: "0 0 14px" }}>
        Los 32 equipos ordenados según reglamento FIBA. Se recalcula con cada resultado nuevo en la base de datos.
      </p>

      <div style={{ background: "var(--fx-amber-bg)", border: "1px solid var(--fx-amber-border)", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "var(--fx-amber-text)", marginBottom: 14 }}>
        ⚠️ <b>Clasificación provisional</b>. Orden aproximado (V → Dif → PF). El desempate oficial FIBA es cara a cara: puede diferir en empates estrechos. Última actualización: {lastUpdate}.
      </div>

      {warnings.map((w, i) => (
        <div key={i} style={{ background: "var(--fx-red-bg)", border: "1px solid var(--fx-red-border)", borderRadius: 10, padding: "8px 12px", fontSize: 12, color: "var(--fx-red-text)", marginBottom: 8 }}>⚠️ {w}</div>
      ))}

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
              {ranking.map(r => {
                const pjAlert = r.liga === "L005" && maxPJ > 0 && r.pj !== maxPJ;
                return (
                  <tr key={r.pos} style={{ borderTop: "1px solid var(--fx-border)" }}>
                    <td style={{ padding: "8px 10px", fontWeight: 800, color: "var(--fx-muted)" }}>{r.pos}</td>
                    <td style={{ padding: "8px 10px", color: "var(--fx-text)", fontWeight: 600 }}>
                      {escudo(r.id) && <img src={escudo(r.id)} alt="" style={{ width: 20, height: 20, verticalAlign: "middle", marginRight: 6, objectFit: "contain" }} />}
                      {nombre(r.id)}{flag(r.id)}
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <span style={{ background: colBloque[r.bloque], color: txtBloque[r.bloque], fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10 }}>{r.bloque}</span>
                    </td>
                    <td style={{ padding: "8px 6px", textAlign: "center", color: pjAlert ? "#b45309" : "var(--fx-muted)", fontWeight: pjAlert ? 700 : 500 }}>
                      {r.pj}{pjAlert ? " ⚠️" : ""}
                    </td>
                    <td style={{ padding: "8px 6px", textAlign: "center", color: "var(--fx-muted)" }}>{r.pg}-{r.pp}</td>
                    <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, color: r.dif > 0 ? "#166534" : r.dif < 0 ? "#991b1b" : "var(--fx-muted)" }}>{r.dif > 0 ? "+" : ""}{r.dif}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ background: "var(--fx-card)", borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
        <div style={{ background: "var(--fx-lila-bg)", padding: "10px 16px", borderBottom: "1px solid var(--fx-lila-border)" }}>
          <span style={{ fontWeight: 800, fontSize: 14, color: "var(--fx-lila-text)" }}>Cruces Play-Off Round 1 (ida y vuelta)</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10, padding: 14 }}>
          {bracketR1.map(([a, b], i) => (
            <div key={i} style={{ border: "1px solid var(--fx-border)", borderRadius: 10, padding: "10px 12px", background: "var(--fx-hover)" }}>
              <div style={{ fontSize: 10, color: "var(--fx-muted2)", fontWeight: 700, marginBottom: 6 }}>CRUCE {i + 1}</div>
              <div style={{ fontSize: 13, color: "var(--fx-text)", fontWeight: 600 }}>{a ? `${a.pos}. ${nombre(a.id)}${flag(a.id)}` : "—"}</div>
              <div style={{ fontSize: 10, color: "var(--fx-muted2)", margin: "4px 0", textAlign: "center" }}>vs</div>
              <div style={{ fontSize: 13, color: "var(--fx-text)", fontWeight: 600 }}>{b ? `${b.pos}. ${nombre(b.id)}${flag(b.id)}` : "—"}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 16, fontSize: 11, color: "var(--fx-muted2)", textAlign: "center" }}>
        Fuente oficial: <a href="https://www.fiba.basketball/en/events/eurocup-women-26-27/standings" target="_blank" rel="noreferrer" style={{ color: "#9333ea" }}>FIBA standings</a> · <a href="https://assets.fiba.basketball/image/upload/eurocup-women-209128-competition-system.pdf" target="_blank" rel="noreferrer" style={{ color: "#9333ea" }}>competition system (PDF)</a>
      </div>
    </div>
  );
}
