// Tarjeta exportable por partido. Rediseño 2026-12-29 (ver Notion):
// nada de satori. HTML/CSS del mock final de Muse renderizado como componente React
// y exportado con html-to-image (toPng) a 1080px desde el navegador.
import { useState, useEffect, useMemo, useRef } from "react";
import { toPng } from "html-to-image";
import { supabase } from "../lib/supabaseClient";
import { resolveTeamName } from "../lib/ui";
// Autoalojar Montserrat para que html-to-image embeba la fuente en el PNG (si no, falla con fuente de sistema).
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/800.css";

const UMBRAL_ESPECIAL = 25;

const MESES = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];
function fmtFecha(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2,"0")} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function parseMin(m) {
  if (m == null) return 0;
  const s = String(m);
  if (s.includes(":")) return parseInt(s.split(":")[0], 10) || 0;
  return Math.floor(Number(s) || 0);
}
function nombreCorto(n) {
  if (!n) return "";
  const limpio = n.replace(/\s+/g, " ").trim();
  const partes = limpio.split(" ");
  let w = partes[0] || limpio;
  if (/^(the|university|college|club|basketball|bc|cb)$/i.test(w) && partes[1]) w = partes[1];
  return w.toUpperCase().slice(0, 12);
}
let logoDataUrlCache = null;
async function cargarLogoDataUrl() {
  if (logoDataUrlCache) return logoDataUrlCache;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const res = await fetch(`${origin}/share-card/logo.png`, { cache: "force-cache" });
  const blob = await res.blob();
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
  logoDataUrlCache = url;
  return url;
}

function resolverFotoProxy(foto) {
  if (!foto) return null;
  if (foto.startsWith("/img/player-fallback")) return null;
  let url = foto;
  if (foto.includes("assets.fiba.basketball/image/upload/")) {
    url = foto.replace("/image/upload/", "/image/upload/e_bgremoval,w_700,h_700,c_fit/");
  }
  if (foto.startsWith("/")) return foto;
  return `/api/foto-proxy?url=${encodeURIComponent(url)}`;
}

// === Markup HTML/CSS final aprobado por Muse 2026-12-29. Copiado tal cual. ===
function Tarjeta({ data, estilo, refNode, logoSrc }) {
  const { jug, par, box, eqL, eqV, liga } = data;
  const dorado = estilo === "doradoplus";
  const especial = estilo === "especial";
  const clasica = estilo === "dorada";
  const val = box.valoracion || 0;
  const foto = resolverFotoProxy(jug.foto);
  const w = 1080;
  const h = clasica ? 1080 : 1350;

  const nombre = (jug.nombre || "").toUpperCase();
  const marcadorStr = `${nombreCorto(eqL.nombre)} ${par.resultado_local ?? "-"} - ${par.resultado_visitante ?? "-"} ${nombreCorto(eqV.nombre)}`;
  const fecha = fmtFecha(par.fecha_hora);
  const ligaUpper = (liga || "").toUpperCase().slice(0, 28);

  const escudoClip = {
    clipPath: "path('M72 0 H1008 Q1080 0 1080 72 V980 Q1080 1250 540 1350 Q0 1250 0 980 V72 Q0 0 72 0 Z')",
    WebkitClipPath: "path('M72 0 H1008 Q1080 0 1080 72 V980 Q1080 1250 540 1350 Q0 1250 0 980 V72 Q0 0 72 0 Z')",
  };
  const style = {
    position: "relative", overflow: "hidden", color: "#fff", flex: "none",
    isolation: "isolate", width: `${w}px`, height: `${h}px`,
    fontFamily: "Montserrat, Arial, sans-serif",
    ...(clasica ? { borderRadius: "24px" } : {}),
    background: dorado
      ? "linear-gradient(160deg,#7a4d0e 0%,#b97e1e 25%,#f3d27a 52%,#c9932b 78%,#6e450c 100%)"
      : especial
        ? "linear-gradient(170deg,#3b0a6e 0%,#2a0a5e 40%,#0f2e4f 100%)"
        : "linear-gradient(150deg,#081c33 0%,#0f2e4f 55%,#0a2340 100%)",
  };
  // Dorado/Especial: el refNode queda rectangular opaco con el degradado, y una capa interna
  // aplica el clip-path del escudo sobre las decorativas/foto. Así el PNG no tiene esquinas
  // transparentes (que Instagram pinta de negro en Historias) y la silueta del escudo sigue
  // viéndose por contraste con las decorativas interiores.
  const shapeWrap = clasica ? null : { position: "absolute", inset: 0, overflow: "hidden", ...escudoClip };

  const layerBase = { position: "absolute", inset: 0, zIndex: 1 };
  // Máscara compuesta: radial para bordes + linear to bottom para fundir la camiseta.
  const fotoMask = "radial-gradient(ellipse 92% 88% at 50% 42%, black 62%, transparent 98%), linear-gradient(to bottom, black 70%, transparent 99%)";
  const fotoStyle = {
    position: "absolute", zIndex: 2,
    backgroundImage: foto ? `url(${foto})` : "none",
    backgroundSize: "cover", backgroundPosition: "top center", backgroundRepeat: "no-repeat",
    WebkitMaskImage: fotoMask,
    maskImage: fotoMask,
    WebkitMaskComposite: "source-in",
    maskComposite: "intersect",
    ...(clasica
      ? { left: "-10px", top: "170px", width: "560px", height: "740px" }
      : { right: "20px", top: "150px", width: "660px", height: "760px" }),
  };

  const txtBase = { position: "absolute", zIndex: 3 };
  const colLiga = clasica ? "#2dd4bf" : (dorado ? "#fff3cf" : "#2dd4bf");
  const colMarcador = clasica ? "#e5e7eb" : (dorado ? "#fff3cf" : "#e5e7eb");
  const colVallab = clasica ? "#f97316" : (dorado ? "#fff3cf" : "#f97316");
  const colFirma = clasica ? "#2dd4bf" : (dorado ? "#fff3cf" : "#2dd4bf");
  const colStatSpan = clasica ? "#2dd4bf" : (dorado ? "#fff3cf" : "#2dd4bf");

  const Wrap = shapeWrap ? ({ children }) => <div style={shapeWrap}>{children}</div> : ({ children }) => <>{children}</>;
  return (
    <div ref={refNode} style={style}>
      <Wrap>
      {dorado && <>
        <div style={{ ...layerBase, background: "radial-gradient(circle at 58% 34%, rgba(255,242,196,.85) 0%, rgba(255,242,196,0) 46%)" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto -240px auto -240px", top: "560px", height: "200px", transform: "rotate(-11deg)", background: "linear-gradient(to bottom, rgba(255,228,160,0), rgba(255,228,160,.55), rgba(255,228,160,0))" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto -240px auto -240px", top: "820px", height: "140px", transform: "rotate(-11deg)", background: "linear-gradient(to bottom, rgba(255,228,160,0), rgba(255,228,160,.55), rgba(255,228,160,0))" }} />
      </>}
      {especial && <>
        <div style={{ ...layerBase, background: "radial-gradient(circle at 58% 32%, rgba(167,139,250,.5) 0%, rgba(167,139,250,0) 48%)" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto auto auto -120px", top: "420px", width: "820px", height: "4px", transform: "rotate(-18deg)", background: "linear-gradient(to right, rgba(249,115,22,0), rgba(249,115,22,.95) 55%, rgba(45,212,191,.95))" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto auto auto -120px", top: "1240px", width: "820px", height: "4px", transform: "rotate(-6deg)", background: "linear-gradient(to right, rgba(249,115,22,0), rgba(249,115,22,.95) 55%, rgba(45,212,191,.95))" }} />
      </>}
      {clasica && <>
        <div style={{ position: "absolute", zIndex: 1, inset: "-80px -160px auto auto", width: "520px", height: "900px", transform: "rotate(24deg)", background: "linear-gradient(to right, rgba(45,212,191,0), rgba(45,212,191,.28) 55%, rgba(45,212,191,.05))" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto auto auto -100px", top: "300px", width: "640px", height: "4px", transform: "rotate(-24deg)", background: "rgba(249,115,22,.9)" }} />
        <div style={{ position: "absolute", zIndex: 1, inset: "auto auto auto -100px", top: "330px", width: "640px", height: "4px", transform: "rotate(-24deg)", background: "rgba(45,212,191,.9)" }} />
      </>}

      {foto && <div style={fotoStyle} />}

      {/* Clase card-logo: excepción del selector global de dark mode que fuerza background:#fff a las img. */}
      {logoSrc && <img src={logoSrc} className="card-logo" alt="" style={{ position: "absolute", zIndex: 3, top: "24px", left: "50%", transform: "translateX(-50%)", height: "72px", width: "auto" }} />}

      {clasica ? (
        <>
          <div style={{ ...txtBase, top: "126px", right: "68px", textAlign: "right", color: colLiga, fontSize: "24px", fontWeight: 600, letterSpacing: "4px", lineHeight: 1.7 }}>
            {ligaUpper}<br/>{marcadorStr}<br/>{fecha}
          </div>
          <div style={{ ...txtBase, right: "64px", top: "300px", fontSize: "172px", fontWeight: 800, lineHeight: 0.95, letterSpacing: "-2px" }}>{val}</div>
          <div style={{ ...txtBase, right: "72px", top: "488px", color: "#f97316", fontSize: "36px", fontWeight: 600, letterSpacing: "6px" }}>VALORACIÓN</div>
          <div style={{ ...txtBase, left: "560px", right: "40px", bottom: "300px", display: "flex", justifyContent: "space-between", textAlign: "center" }}>
            {statCells(box, colStatSpan, true)}
          </div>
          <div style={{ ...txtBase, left: "48px", bottom: "120px", textAlign: "left", fontSize: "50px", fontWeight: 800, letterSpacing: "2px", lineHeight: 1.08, whiteSpace: "nowrap", overflow: "hidden" }}>{nombre}</div>
          <div style={{ ...txtBase, right: "48px", bottom: "40px", textAlign: "right", fontSize: "24px", fontWeight: 600, letterSpacing: "2px", color: colFirma }}>labasketneta.app</div>
        </>
      ) : (
        <>
          <div style={{ ...txtBase, top: "126px", left: "68px", color: colLiga, fontSize: "24px", fontWeight: 600, letterSpacing: "4px" }}>{ligaUpper}</div>
          <div style={{ ...txtBase, top: "182px", left: "64px", fontSize: "172px", fontWeight: 800, lineHeight: 0.95, letterSpacing: "-2px" }}>{val}</div>
          <div style={{ ...txtBase, top: "368px", left: "72px", color: colVallab, fontSize: "36px", fontWeight: 600, letterSpacing: "10px" }}>VAL</div>
          <div style={{ ...txtBase, left: "48px", right: "48px", bottom: "428px", textAlign: "center", fontSize: "50px", fontWeight: 800, letterSpacing: "2px", lineHeight: 1.08, whiteSpace: "nowrap", overflow: "hidden" }}>{nombre}</div>
          <div style={{ ...txtBase, left: "48px", right: "48px", bottom: "372px", textAlign: "center", color: colMarcador, fontSize: "26px", fontWeight: 600, letterSpacing: "2px", whiteSpace: "nowrap" }}>{marcadorStr} · {fecha}</div>
          <div style={{ ...txtBase, left: "110px", right: "110px", bottom: "196px", display: "flex", justifyContent: "space-between", textAlign: "center", borderTop: "2px solid rgba(255,255,255,.55)", paddingTop: "24px" }}>
            {statCells(box, colStatSpan)}
          </div>
          <div style={{ ...txtBase, left: 0, right: 0, bottom: "42px", textAlign: "center", fontSize: "24px", fontWeight: 600, letterSpacing: "2px", color: colFirma }}>labasketneta.app</div>
        </>
      )}
      </Wrap>
    </div>
  );
}

function statCells(box, labelColor, compact = false) {
  const stats = [
    ["PTS", box.puntos || 0],
    ["MIN", parseMin(box.minutos)],
    ["REB", box.reb_totales || 0],
    ["AST", box.asistencias || 0],
    ["ROB", box.robos || 0],
    ["TAP", box.tapones || 0],
  ];
  const numSize = compact ? "42px" : "48px";
  const labelSize = compact ? "16px" : "20px";
  const labelLetter = compact ? "2px" : "4px";
  const minW = compact ? "64px" : "110px";
  return stats.map(([lab, v]) => (
    <div key={lab} style={{ minWidth: minW, textAlign: "center" }}>
      <b style={{ display: "block", fontSize: numSize, fontWeight: 800, lineHeight: 1 }}>{v}</b>
      <span style={{ display: "block", marginTop: "6px", fontSize: labelSize, fontWeight: 600, letterSpacing: labelLetter, color: labelColor }}>{lab}</span>
    </div>
  ));
}

async function esperarRecursos(node) {
  if (document.fonts) {
    try {
      // Carga explícita de los pesos exactos antes de rasterizar.
      await Promise.all([
        document.fonts.load("800 172px Montserrat"),
        document.fonts.load("800 50px Montserrat"),
        document.fonts.load("800 48px Montserrat"),
        document.fonts.load("600 26px Montserrat"),
        document.fonts.load("600 24px Montserrat"),
        document.fonts.load("600 20px Montserrat"),
      ]);
      await document.fonts.ready;
    } catch (_) {}
  }
  const imgs = node.querySelectorAll("img");
  const promesas = [];
  for (const img of imgs) {
    if (!img.complete) promesas.push(new Promise(r => { img.onload = r; img.onerror = r; }));
  }
  await Promise.all(promesas);
  await new Promise(r => setTimeout(r, 400));
}

export function PlayerCardModal({ jugadora, equipos, equiposNombres, onClose }) {
  const equipoMap = useMemo(() => { const m = {}; (equipos || []).forEach(e => { m[e.id_equipo] = e; }); return m; }, [equipos]);
  const [rows, setRows] = useState(null);
  const [elegido, setElegido] = useState(null);
  const [estilo, setEstilo] = useState("dorada");
  const [loading, setLoading] = useState(false);
  const cardRef = useRef(null);
  const [data, setData] = useState(null);
  const [logoSrc, setLogoSrc] = useState(null);
  useEffect(() => { cargarLogoDataUrl().then(setLogoSrc).catch(() => {}); }, []);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const { data } = await supabase.from("partido_boxscore")
        .select("id_partido,minutos,puntos,valoracion,reb_totales,asistencias,robos,tapones,id_equipo,partidos!inner(id,temporada,fecha_hora,id_equipo_local,id_equipo_visitante,resultado_local,resultado_visitante,id_liga)")
        .eq("id_jugadora", jugadora.id_jugadora);
      if (cancel) return;
      const flat = (data || []).map(x => ({ ...x, ...(x.partidos || {}) })).filter(x => x.resultado_local != null);
      const temps = [...new Set(flat.map(x => x.temporada))].sort((a, b) => String(b).localeCompare(String(a)));
      const tempActual = temps[0] || null;
      const soloActual = flat.filter(x => x.temporada === tempActual).sort((a, b) => (b.fecha_hora || "").localeCompare(a.fecha_hora || ""));
      setRows(soloActual);
      if (soloActual.length > 0) setElegido(soloActual[0].id_partido);
    })();
    return () => { cancel = true; };
  }, [jugadora.id_jugadora]);

  const partido = useMemo(() => (rows || []).find(x => x.id_partido === elegido), [rows, elegido]);
  const valElegido = partido?.valoracion || 0;
  const puedeEspecial = valElegido >= UMBRAL_ESPECIAL;
  const estiloFinal = (!puedeEspecial && estilo === "especial") ? "dorada" : estilo;

  useEffect(() => {
    if (!partido) { setData(null); return; }
    let cancel = false;
    (async () => {
      const [eqs, liga] = await Promise.all([
        supabase.from("equipos").select("id_equipo,nombre,escudo").in("id_equipo", [partido.id_equipo_local, partido.id_equipo_visitante]),
        supabase.from("ligas").select("nombre").eq("id_liga", partido.id_liga).maybeSingle(),
      ]);
      if (cancel) return;
      const eqL = (eqs.data || []).find(e => e.id_equipo === partido.id_equipo_local) || {};
      const eqV = (eqs.data || []).find(e => e.id_equipo === partido.id_equipo_visitante) || {};
      setData({ jug: jugadora, par: partido, box: partido, eqL, eqV, liga: liga.data?.nombre || "" });
    })();
    return () => { cancel = true; };
  }, [partido?.id_partido]);

  const aspect = estiloFinal === "dorada" ? "1/1" : "1080/1350";
  const previewScale = estiloFinal === "dorada" ? 0.46 : 0.37;
  const previewSize = estiloFinal === "dorada"
    ? { width: 1080 * previewScale, height: 1080 * previewScale }
    : { width: 1080 * previewScale, height: 1350 * previewScale };

  async function descargar() {
    if (!cardRef.current || !data) return;
    setLoading(true);
    try {
      await esperarRecursos(cardRef.current);
      const h = estiloFinal === "dorada" ? 1080 : 1350;
      const dataUrl = await toPng(cardRef.current, {
        width: 1080, height: h, pixelRatio: 1, cacheBust: true,
        backgroundColor: undefined, // la tarjeta ya pinta su propio gradient; evita fondo blanco bajo PNGs transparentes
        style: { transform: "scale(1)", transformOrigin: "top left" },
      });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `${jugadora.nombre || "jugadora"}-${elegido}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: jugadora.nombre }); return; } catch (_) {}
      }
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      alert("Error al generar: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  const nombreEq = (id, temp) => resolveTeamName(id, temp, equiposNombres, equipoMap);

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--fx-card)", borderRadius: "18px", padding: "20px", maxWidth: "560px", width: "100%", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 10px 40px rgba(0,0,0,0.3)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--fx-text)" }}>📸 Crear card · {jugadora.nombre}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "24px", cursor: "pointer", color: "var(--fx-muted2)", lineHeight: 1 }}>×</button>
        </div>
        {rows === null ? (
          <div style={{ padding: "30px", textAlign: "center", color: "var(--fx-muted2)" }}>Cargando partidos…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: "30px", textAlign: "center", color: "var(--fx-muted2)", fontSize: "14px" }}>Sin partidos jugados en la temporada actual.</div>
        ) : (<>
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--fx-muted2)", marginBottom: "6px" }}>Partido</label>
            <select value={elegido || ""} onChange={e => setElegido(parseInt(e.target.value, 10))} style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid var(--fx-border)", background: "var(--fx-card)", color: "var(--fx-text)", fontSize: "13px" }}>
              {rows.map(r => {
                const dt = r.fecha_hora ? new Date(r.fecha_hora).toLocaleDateString("es-ES", { day: "2-digit", month: "short" }) : "";
                const lab = `${dt} · ${nombreEq(r.id_equipo_local, r.temporada)} ${r.resultado_local}-${r.resultado_visitante} ${nombreEq(r.id_equipo_visitante, r.temporada)} (${r.puntos || 0}p)`;
                return <option key={r.id_partido} value={r.id_partido}>{lab}</option>;
              })}
            </select>
          </div>
          <div style={{ display: "flex", gap: "6px", marginBottom: "14px", flexWrap: "wrap" }}>
            {[
              { id: "dorada", label: "🟡 Clásica" },
              { id: "doradoplus", label: "✨ Dorada escudo" },
              ...(puedeEspecial ? [{ id: "especial", label: `🔵 Especial (VAL ${valElegido})` }] : []),
            ].map(op => (
              <button key={op.id} onClick={() => setEstilo(op.id)} style={{ flex: "1 1 auto", padding: "8px 10px", borderRadius: "8px", border: estiloFinal === op.id ? "2px solid #f97316" : "1px solid var(--fx-border)", background: estiloFinal === op.id ? "var(--fx-amber-bg)" : "var(--fx-card)", color: "var(--fx-text)", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                {op.label}
              </button>
            ))}
          </div>
          <div style={{ marginBottom: "14px", background: "#000", borderRadius: "12px", overflow: "hidden", aspectRatio: aspect, display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
            {data ? (
              <div style={{ width: previewSize.width, height: previewSize.height, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: 0, left: 0, transform: `scale(${previewScale})`, transformOrigin: "top left" }}>
                  <Tarjeta data={data} estilo={estiloFinal} refNode={cardRef} logoSrc={logoSrc} />
                </div>
              </div>
            ) : (
              <div style={{ color: "#888", fontSize: "13px" }}>Cargando…</div>
            )}
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={descargar} disabled={loading || !data} style={{ flex: 1, background: loading ? "#9ca3af" : "#f97316", color: "#fff", border: "none", borderRadius: "10px", padding: "11px", fontWeight: 700, fontSize: "14px", cursor: loading ? "wait" : "pointer" }}>
              {loading ? "Generando…" : (typeof navigator !== "undefined" && navigator.canShare ? "📤 Compartir / Descargar" : "⬇️ Descargar")}
            </button>
          </div>
        </>)}
      </div>
    </div>
  );
}
