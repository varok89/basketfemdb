// Genera card de jugadora en partido concreto.
// URL: /api/card?jugadora=J0123&partido=38717&estilo=dorada|doradoplus|especial
// Rediseño aprobado por Alvaro 2026-12-29 (ver tarjeta Notion "Tarjeta exportable por partido").

import { ImageResponse } from "@vercel/og";
import { createClient } from "@supabase/supabase-js";

export const config = { runtime: "edge" };

const SUPA_URL = process.env.SUPABASE_URL;
const SUPA_KEY = process.env.SUPABASE_KEY;

const UMBRAL_ESPECIAL = 25;

// Paleta del logo La Basketneta.
const COL = {
  azul: "#0f2e4f",
  azul2: "#1e3a5f",
  naranja: "#f97316",
  turquesa: "#22d3ee",
  morado: "#2d1b69",
  moradoMid: "#4c1d95",
  dorado: "#d97706",
  dorado2: "#f59e0b",
  dorado3: "#fde68a",
  blanco: "#ffffff",
  blancoApagado: "#e5e7eb",
};

const FONT_URLS = [
  ["https://cdn.jsdelivr.net/npm/@fontsource/montserrat/files/montserrat-latin-400-normal.woff", 400],
  ["https://cdn.jsdelivr.net/npm/@fontsource/montserrat/files/montserrat-latin-600-normal.woff", 600],
  ["https://cdn.jsdelivr.net/npm/@fontsource/montserrat/files/montserrat-latin-800-normal.woff", 800],
];
const FF = "Montserrat";

const PAIS_A_ISO2 = {
  "España":"es","Estados Unidos":"us","USA":"us","Francia":"fr","Alemania":"de","Italia":"it",
  "Reino Unido":"gb","Portugal":"pt","Bélgica":"be","Países Bajos":"nl","Holanda":"nl",
  "Suecia":"se","Noruega":"no","Finlandia":"fi","Dinamarca":"dk","Islandia":"is","Irlanda":"ie",
  "Suiza":"ch","Austria":"at","Polonia":"pl","República Checa":"cz","Chequia":"cz",
  "Eslovaquia":"sk","Hungría":"hu","Rumanía":"ro","Bulgaria":"bg","Grecia":"gr",
  "Croacia":"hr","Serbia":"rs","Eslovenia":"si","Bosnia y Herzegovina":"ba","Montenegro":"me",
  "Macedonia del Norte":"mk","Albania":"al","Kosovo":"xk","Turquía":"tr","Rusia":"ru",
  "Ucrania":"ua","Bielorrusia":"by","Lituania":"lt","Letonia":"lv","Estonia":"ee",
  "Canadá":"ca","México":"mx","Brasil":"br","Argentina":"ar","Chile":"cl","Colombia":"co",
  "Venezuela":"ve","Uruguay":"uy","Paraguay":"py","Perú":"pe","Ecuador":"ec",
  "República Dominicana":"do","Puerto Rico":"pr","Cuba":"cu",
  "Australia":"au","Nueva Zelanda":"nz","Japón":"jp","China":"cn","Corea del Sur":"kr",
  "Filipinas":"ph","Taiwán":"tw","India":"in","Israel":"il",
  "Nigeria":"ng","Senegal":"sn","Mali":"ml","Malí":"ml","Camerún":"cm","Costa de Marfil":"ci",
  "Egipto":"eg","Marruecos":"ma","Túnez":"tn","Angola":"ao","Mozambique":"mz","Sudáfrica":"za",
  "República Democrática del Congo":"cd",
};

function el(type, style, children) {
  const props = { style };
  if (children !== undefined) props.children = children;
  return { type, props };
}
function img(src, w, h, style = {}) {
  return { type: "img", props: { src, width: w, height: h, style: { objectFit: "contain", ...style } } };
}

function pct(a, i) { const A = Number(a) || 0, I = Number(i) || 0; return I ? Math.round(A / I * 1000) / 10 : 0; }
function parseMin(m) {
  if (m == null) return 0;
  const s = String(m);
  if (s.includes(":")) { const [a] = s.split(":"); return parseInt(a, 10) || 0; }
  return Math.floor(Number(s) || 0);
}

// Fix bug Caitlin Bickle (foto "/img/player-fallback.svg" devolvía PNG 0 bytes).
function resolverFoto(foto, baseUrl) {
  if (!foto) return null;
  if (foto.startsWith("/img/player-fallback")) return null;
  if (foto.startsWith("/")) return `${baseUrl}${foto}`;
  if (foto.includes("assets.fiba.basketball/image/upload/")) {
    return foto.replace("/image/upload/", "/image/upload/e_bgremoval,w_700,h_700,c_fit/");
  }
  return foto;
}
// Satori no procesa .gif; lo tratamos como no-escudo.
function resolverEscudo(url) {
  if (!url) return null;
  if (/\.gif($|\?)/i.test(url)) return null;
  return url;
}

function fmtFecha(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const dia = String(d.getUTCDate()).padStart(2, "0");
    const meses = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];
    return `${dia} ${meses[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  } catch { return ""; }
}

function nombreCorto(n) {
  if (!n) return "";
  const limpio = n.replace(/\s+/g, " ").trim();
  const partes = limpio.split(" ");
  let w = partes[0] || limpio;
  if (/^(the|university|college|club|basketball|bc|cb)$/i.test(w) && partes[1]) w = partes[1];
  return w.toUpperCase().slice(0, 12);
}

async function datos(jugadora, partido) {
  const supa = createClient(SUPA_URL, SUPA_KEY);
  const [j, p, bx] = await Promise.all([
    supa.from("jugadoras").select("nombre,foto,nacionalidad").eq("id_jugadora", jugadora).maybeSingle(),
    supa.from("partidos").select("id,fecha_hora,resultado_local,resultado_visitante,id_equipo_local,id_equipo_visitante,id_liga").eq("id", partido).maybeSingle(),
    supa.from("partido_boxscore").select("*").eq("id_partido", partido).eq("id_jugadora", jugadora).maybeSingle(),
  ]);
  if (!j.data || !p.data || !bx.data) return null;
  const [eqs, liga] = await Promise.all([
    supa.from("equipos").select("id_equipo,nombre,escudo").in("id_equipo", [p.data.id_equipo_local, p.data.id_equipo_visitante]),
    supa.from("ligas").select("nombre,logo").eq("id_liga", p.data.id_liga).maybeSingle(),
  ]);
  const eqL = (eqs.data || []).find(e => e.id_equipo === p.data.id_equipo_local) || {};
  const eqV = (eqs.data || []).find(e => e.id_equipo === p.data.id_equipo_visitante) || {};
  return { jug: j.data, par: p.data, box: bx.data, eqL, eqV, liga: liga.data?.nombre || "", ligaLogo: liga.data?.logo || null };
}

function statStrip(stats, { numColor, labelColor, numSize = 60, labelSize = 18 }) {
  return el("div", { display: "flex", width: "100%", justifyContent: "space-between", alignItems: "flex-start" },
    stats.map(([label, val]) => el("div", {
      display: "flex", flexDirection: "column", alignItems: "center", flex: 1,
    }, [
      el("div", { display: "flex", fontSize: `${numSize}px`, fontWeight: 800, color: numColor, lineHeight: 1, fontFamily: FF }, String(val)),
      el("div", { display: "flex", fontSize: `${labelSize}px`, fontWeight: 600, color: labelColor, marginTop: "6px", letterSpacing: "2px", fontFamily: FF }, label),
    ]))
  );
}

function lineaTiros(d) {
  const t3m = d.box.t3_anotados || 0, t3i = d.box.t3_intentados || 0;
  const t2m = (d.box.tc_anotados || 0) - t3m;
  const t2i = (d.box.tc_intentados || 0) - t3i;
  const tlm = d.box.tl_anotados || 0, tli = d.box.tl_intentados || 0;
  return `T2 ${t2m}/${t2i} (${pct(t2m,t2i)}%)  ·  T3 ${t3m}/${t3i} (${pct(t3m,t3i)}%)  ·  TL ${tlm}/${tli} (${pct(tlm,tli)}%)`;
}

function statsArr(d) {
  return [
    ["PTS", d.box.puntos || 0],
    ["MIN", parseMin(d.box.minutos)],
    ["REB", d.box.reb_totales || 0],
    ["AST", d.box.asistencias || 0],
    ["ROB", d.box.robos || 0],
    ["TAP", d.box.tapones || 0],
  ];
}

function iniciales(nombre, size, bgColor, textColor) {
  const n = (nombre || "?").trim();
  const partes = n.split(/\s+/);
  const ini = ((partes[0]?.[0] || "") + (partes[partes.length - 1]?.[0] || "")).toUpperCase() || "?";
  return el("div", {
    display: "flex", width: `${size}px`, height: `${size}px`, borderRadius: "50%",
    background: bgColor, color: textColor, justifyContent: "center", alignItems: "center",
    fontSize: `${Math.floor(size * 0.42)}px`, fontWeight: 800, fontFamily: FF, letterSpacing: "4px",
    border: `4px solid ${textColor}`,
  }, ini);
}

function fontSizeNombre(nombre, base, chars, factor = 0.9) {
  const n = (nombre || "").length;
  if (n <= chars) return base;
  return Math.max(28, Math.floor(base * Math.pow(factor, Math.ceil((n - chars) / 3))));
}

function marcadorLinea(d) {
  const nL = nombreCorto(d.eqL.nombre), nV = nombreCorto(d.eqV.nombre);
  const rL = d.par.resultado_local ?? "-", rV = d.par.resultado_visitante ?? "-";
  return `${nL} ${rL} - ${rV} ${nV}`;
}

// Clásica 1:1 — fondo azul marino degradado, VAL protagonista.
function cardClasica(d, baseUrl) {
  const LOGO = `${baseUrl}/share-card/logo.png`;
  const foto = resolverFoto(d.jug.foto, baseUrl);
  const escudoJug = resolverEscudo(d.box.id_equipo === d.par.id_equipo_local ? d.eqL.escudo : d.eqV.escudo);
  const val = d.box.valoracion || 0;
  const nombre = (d.jug.nombre || "").toUpperCase();

  return el("div", {
    width: "100%", height: "100%", display: "flex", position: "relative",
    background: "#0a2340",
    fontFamily: FF, color: COL.blanco,
  }, [
    // Fondo Clásica aprobado (SVG completo con bandas turquesa + líneas finas + destellos)
    el("div", { display: "flex", position: "absolute", top: 0, left: 0, width: "1080px", height: "1080px" }, [
      img(fondoClasicaSVG(), 1080, 1080, { objectFit: "fill" }),
    ]),

    el("div", { display: "flex", position: "absolute", top: "30px", left: "490px", width: "100px", height: "100px" }, [
      img(LOGO, 100, 100),
    ]),

    el("div", { display: "flex", flexDirection: "column", position: "absolute", top: "40px", right: "40px", width: "480px", alignItems: "flex-end" }, [
      d.liga ? el("div", { display: "flex", fontSize: "20px", fontWeight: 600, color: COL.turquesa, letterSpacing: "2px", marginBottom: "6px" }, d.liga.toUpperCase().slice(0, 32)) : null,
      el("div", { display: "flex", fontSize: "24px", fontWeight: 800, color: COL.blanco, letterSpacing: "1px", whiteSpace: "nowrap" }, marcadorLinea(d)),
      el("div", { display: "flex", fontSize: "18px", fontWeight: 600, color: COL.blancoApagado, marginTop: "6px", letterSpacing: "1px" }, fmtFecha(d.par.fecha_hora)),
    ].filter(Boolean)),

    // Contenedor foto (position:relative, tamaño fijo). Foto <img> absoluta dentro + overlay absoluto encima.
    el("div", { display: "flex", position: "absolute", top: "130px", left: "40px", width: "480px", height: "700px" }, [
      el("div", { display: "flex", position: "relative", width: "480px", height: "700px" }, [
        foto ? { type: "img", props: { src: foto, width: 480, height: 700, style: { position: "absolute", top: 0, left: 0, width: "480px", height: "700px", objectFit: "cover", objectPosition: "top" } } } :
          (escudoJug ? { type: "img", props: { src: escudoJug, width: 400, height: 400, style: { position: "absolute", top: "80px", left: "40px", width: "400px", height: "400px", objectFit: "contain" } } } :
            el("div", { display: "flex", position: "absolute", top: "150px", left: "80px" }, [iniciales(d.jug.nombre, 320, COL.azul, COL.turquesa)])),
        // 4 overlays al color local (patrón Muse)
        el("div", { display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, height: "42%", backgroundImage: `linear-gradient(to bottom, rgba(14,40,74,0) 0%, rgba(14,40,74,0.85) 70%, rgba(14,40,74,1) 100%)` }, []),
        el("div", { display: "flex", position: "absolute", left: 0, right: 0, top: 0, height: "14%", backgroundImage: `linear-gradient(to top, rgba(14,40,74,0) 0%, rgba(14,40,74,1) 100%)` }, []),
        el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, left: 0, width: "16%", backgroundImage: `linear-gradient(to right, rgba(14,40,74,1) 0%, rgba(14,40,74,0) 100%)` }, []),
        el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, right: 0, width: "16%", backgroundImage: `linear-gradient(to left, rgba(14,40,74,1) 0%, rgba(14,40,74,0) 100%)` }, []),
      ]),
    ]),

    el("div", { display: "flex", flexDirection: "column", position: "absolute", top: "200px", right: "40px", width: "480px", alignItems: "center" }, [
      el("div", { display: "flex", fontSize: "220px", fontWeight: 800, color: COL.blanco, lineHeight: 0.9, letterSpacing: "-6px" }, String(val)),
      el("div", { display: "flex", fontSize: "32px", fontWeight: 600, color: COL.naranja, letterSpacing: "6px", marginTop: "4px" }, "VALORACIÓN"),
    ]),

    el("div", { display: "flex", position: "absolute", top: "530px", right: "40px", width: "480px" }, [
      statStrip(statsArr(d), { numColor: COL.blanco, labelColor: COL.turquesa, numSize: 52, labelSize: 18 }),
    ]),

    el("div", { display: "flex", position: "absolute", left: "40px", right: "40px", top: "850px", height: "2px", background: `linear-gradient(to right, ${COL.naranja}, ${COL.turquesa})` }, []),

    el("div", { display: "flex", position: "absolute", left: "40px", top: "870px", right: "40px", fontSize: `${fontSizeNombre(nombre, 54, 18)}px`, fontWeight: 800, color: COL.blanco, letterSpacing: "2px", lineHeight: 1, whiteSpace: "nowrap", overflow: "hidden" }, nombre),

    el("div", { display: "flex", position: "absolute", left: "40px", top: "935px", right: "40px", fontSize: "22px", fontWeight: 600, color: COL.blancoApagado, letterSpacing: "1px" }, lineaTiros(d)),

    el("div", { display: "flex", position: "absolute", left: 0, right: 0, bottom: "30px", justifyContent: "center", fontSize: "22px", fontWeight: 600, color: COL.turquesa, letterSpacing: "3px" }, "labasketneta.app"),
  ]);
}

function svgDataUri(svg) { return "data:image/svg+xml;utf8," + encodeURIComponent(svg); }

// ponytail: LCG determinista para que los destellos no bailen entre renders
function destellosSVG(n, seed, colors, sizes, w, h, opMin = 0.5, opMax = 0.95) {
  let s = seed >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
  let out = "";
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(rand() * w);
    const cy = Math.floor(rand() * h);
    const r = sizes[Math.floor(rand() * sizes.length)];
    const color = colors[Math.floor(rand() * colors.length)];
    const op = (opMin + rand() * (opMax - opMin)).toFixed(2);
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="${op}"/>`;
  }
  return out;
}

const ESCUDO_PATH = "M 100 60 Q 100 20 140 20 L 940 20 Q 980 20 980 60 L 980 920 Q 980 1080 540 1320 Q 100 1080 100 920 Z";

function fondoClasicaSVG() {
  const defs = `
    <linearGradient id="base" x1="0" y1="0" x2="0.5" y2="0.87">
      <stop offset="0" stop-color="#081c33"/>
      <stop offset="0.55" stop-color="#0f2e4f"/>
      <stop offset="1" stop-color="#0a2340"/>
    </linearGradient>
    <linearGradient id="b1" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2dd4bf" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#2dd4bf" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#2dd4bf" stop-opacity="0.05"/>
    </linearGradient>
    <linearGradient id="b2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2dd4bf" stop-opacity="0"/>
      <stop offset="0.6" stop-color="#2dd4bf" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#2dd4bf" stop-opacity="0.04"/>
    </linearGradient>
  `;
  const destellos = destellosSVG(30, 11, ["#ffffff", "#2dd4bf"], [1, 2, 2], 1080, 1080, 0.35, 0.8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080"><defs>${defs}</defs>
    <rect width="1080" height="1080" fill="url(#base)"/>
    <rect x="920" y="-80" width="520" height="900" fill="url(#b1)" transform="rotate(24 1180 370)"/>
    <rect x="860" y="820" width="560" height="700" fill="url(#b2)" transform="rotate(24 1140 1170)"/>
    <rect x="-100" y="300" width="700" height="3" fill="#f97316" opacity="0.9" transform="rotate(-24 250 301.5)"/>
    <rect x="-100" y="330" width="700" height="3" fill="#2dd4bf" opacity="0.9" transform="rotate(-24 250 331.5)"/>
    ${destellos}
  </svg>`;
  return svgDataUri(svg);
}

function fondoEscudo(variante) {
  if (variante === "dorado") {
    const defs = `
      <clipPath id="clip"><path d="${ESCUDO_PATH}"/></clipPath>
      <linearGradient id="base" x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stop-color="#7a4d0e"/>
        <stop offset="0.25" stop-color="#b97e1e"/>
        <stop offset="0.52" stop-color="#f3d27a"/>
        <stop offset="0.78" stop-color="#c9932b"/>
        <stop offset="1" stop-color="#6e450c"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="36%" r="46%">
        <stop offset="0" stop-color="#fff2c4" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#fff2c4" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="band1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffe4a0" stop-opacity="0"/>
        <stop offset="0.5" stop-color="#ffe4a0" stop-opacity="0.6"/>
        <stop offset="1" stop-color="#ffe4a0" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="band2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffd678" stop-opacity="0"/>
        <stop offset="0.5" stop-color="#ffd678" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#ffd678" stop-opacity="0"/>
      </linearGradient>
    `;
    const destellos = destellosSVG(55, 42, ["#fff4cd"], [2, 2, 3, 4], 1080, 1350, 0.55, 0.9);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350"><defs>${defs}</defs>
      <g clip-path="url(#clip)">
        <rect width="1080" height="1350" fill="url(#base)"/>
        <rect width="1080" height="1350" fill="url(#glow)"/>
        <rect x="-240" y="560" width="1560" height="200" fill="url(#band1)" transform="rotate(-11 540 660)"/>
        <rect x="-240" y="820" width="1560" height="140" fill="url(#band2)" transform="rotate(-11 540 890)"/>
        ${destellos}
      </g>
      <path d="${ESCUDO_PATH}" fill="none" stroke="#fbbf24" stroke-width="5"/>
    </svg>`;
    return svgDataUri(svg);
  }
  // Especial
  const defs = `
    <clipPath id="clip"><path d="${ESCUDO_PATH}"/></clipPath>
    <linearGradient id="base" x1="0" y1="0" x2="0.17" y2="0.98">
      <stop offset="0" stop-color="#3b0a6e"/>
      <stop offset="0.4" stop-color="#2a0a5e"/>
      <stop offset="1" stop-color="#0f2e4f"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="34%" r="48%">
      <stop offset="0" stop-color="#a78bfa" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#a78bfa" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="line1" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f97316" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#f97316" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#2dd4bf" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="line2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f97316" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#2dd4bf" stop-opacity="0.9"/>
    </linearGradient>
    <linearGradient id="s" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f97316"/>
      <stop offset="1" stop-color="#22d3ee"/>
    </linearGradient>
  `;
  const destellos = destellosSVG(45, 73, ["#ffffff", "#2dd4bf", "#f97316"], [2, 2, 3], 1080, 1350, 0.5, 0.9);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350"><defs>${defs}</defs>
    <g clip-path="url(#clip)">
      <rect width="1080" height="1350" fill="url(#base)"/>
      <rect width="1080" height="1350" fill="url(#glow)"/>
      <rect x="-120" y="420" width="900" height="3" fill="url(#line1)" transform="rotate(-18 330 421.5)"/>
      <rect x="-120" y="880" width="1000" height="3" fill="url(#line2)" transform="rotate(-6 380 881.5)"/>
      ${destellos}
    </g>
    <path d="${ESCUDO_PATH}" fill="none" stroke="url(#s)" stroke-width="5"/>
  </svg>`;
  return svgDataUri(svg);
}

function cardEscudo(d, baseUrl, variante) {
  const dorado = variante === "dorado";
  const LOGO = `${baseUrl}/share-card/logo.png`;
  const foto = resolverFoto(d.jug.foto, baseUrl);
  const escudoJug = resolverEscudo(d.box.id_equipo === d.par.id_equipo_local ? d.eqL.escudo : d.eqV.escudo);
  const val = d.box.valoracion || 0;
  const nombre = (d.jug.nombre || "").toUpperCase();
  const iso = PAIS_A_ISO2[d.jug.nacionalidad] || null;
  const banderaUrl = iso ? `https://flagcdn.com/w80/${iso}.png` : null;

  // Siempre texto blanco (ahora que el dorado es oscuro).
  const colText = COL.blanco;
  const colLabel = dorado ? "#fbbf24" : COL.turquesa;
  const colAccent = dorado ? "#fbbf24" : COL.naranja;
  const maskFoto = "linear-gradient(to bottom, black 65%, transparent 100%)";

  return el("div", {
    width: "100%", height: "100%", display: "flex", position: "relative",
    background: "transparent", fontFamily: FF,
  }, [
    el("div", { display: "flex", position: "absolute", top: 0, left: 0, width: "1080px", height: "1350px" }, [
      img(fondoEscudo(variante), 1080, 1350, { objectFit: "fill" }),
    ]),

    el("div", { display: "flex", position: "absolute", top: "50px", left: "490px", width: "100px", height: "100px" }, [
      img(LOGO, 100, 100),
    ]),

    // Liga arriba izquierda
    d.liga ? el("div", { display: "flex", position: "absolute", top: "170px", left: "140px", width: "320px", fontSize: "20px", fontWeight: 600, color: colLabel, letterSpacing: "2px" }, d.liga.toUpperCase().slice(0, 26)) : null,

    // Contenedor foto: position:relative, tamaño fijo. Foto absoluta + overlay absoluto.
    // Desplazado a la derecha para no tapar la liga (x=140-460) ni el VAL (x=140-360).
    el("div", { display: "flex", position: "absolute", top: "170px", left: "470px", width: "490px", height: "680px" }, [
      el("div", { display: "flex", position: "relative", width: "490px", height: "680px" }, [
        foto ? { type: "img", props: { src: foto, width: 490, height: 680, style: { position: "absolute", top: 0, left: 0, width: "490px", height: "680px", objectFit: "cover", objectPosition: "top" } } } :
          (escudoJug ? { type: "img", props: { src: escudoJug, width: 400, height: 400, style: { position: "absolute", top: "90px", left: "45px", width: "400px", height: "400px", objectFit: "contain" } } } :
            el("div", { display: "flex", position: "absolute", top: "160px", left: "65px" }, [iniciales(d.jug.nombre, 360, dorado ? "#78350f" : COL.morado, dorado ? "#fbbf24" : COL.turquesa)])),
        // 4 overlays al color local (patrón Muse). c = color local del fondo en esa altura.
        ...(dorado
          ? [
              el("div", { display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, height: "42%", backgroundImage: `linear-gradient(to bottom, rgba(201,147,43,0) 0%, rgba(201,147,43,0.85) 70%, rgba(201,147,43,1) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", left: 0, right: 0, top: 0, height: "14%", backgroundImage: `linear-gradient(to top, rgba(201,147,43,0) 0%, rgba(201,147,43,1) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, left: 0, width: "16%", backgroundImage: `linear-gradient(to right, rgba(201,147,43,1) 0%, rgba(201,147,43,0) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, right: 0, width: "16%", backgroundImage: `linear-gradient(to left, rgba(201,147,43,1) 0%, rgba(201,147,43,0) 100%)` }, []),
            ]
          : [
              el("div", { display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, height: "42%", backgroundImage: `linear-gradient(to bottom, rgba(32,32,92,0) 0%, rgba(32,32,92,0.85) 70%, rgba(32,32,92,1) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", left: 0, right: 0, top: 0, height: "14%", backgroundImage: `linear-gradient(to top, rgba(32,32,92,0) 0%, rgba(32,32,92,1) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, left: 0, width: "16%", backgroundImage: `linear-gradient(to right, rgba(32,32,92,1) 0%, rgba(32,32,92,0) 100%)` }, []),
              el("div", { display: "flex", position: "absolute", top: 0, bottom: 0, right: 0, width: "16%", backgroundImage: `linear-gradient(to left, rgba(32,32,92,1) 0%, rgba(32,32,92,0) 100%)` }, []),
            ]
        ),
      ]),
    ]),

    // VAL grande izquierda
    el("div", { display: "flex", flexDirection: "column", position: "absolute", top: "220px", left: "140px", width: "220px", alignItems: "flex-start" }, [
      el("div", { display: "flex", fontSize: "150px", fontWeight: 800, color: colText, lineHeight: 0.9, letterSpacing: "-4px" }, String(val)),
      el("div", { display: "flex", fontSize: "38px", fontWeight: 600, color: colAccent, letterSpacing: "6px", marginTop: "4px" }, "VAL"),
    ]),

    // Nombre
    el("div", { display: "flex", position: "absolute", top: "820px", left: "80px", right: "80px", justifyContent: "center", fontSize: `${fontSizeNombre(nombre, 54, 20)}px`, fontWeight: 800, color: colText, letterSpacing: "3px", lineHeight: 1, whiteSpace: "nowrap", overflow: "hidden" }, nombre),

    // Marcador + fecha
    el("div", { display: "flex", position: "absolute", top: "895px", left: "140px", right: "140px", justifyContent: "center", fontSize: "22px", fontWeight: 600, color: dorado ? "#fde68a" : COL.blancoApagado, letterSpacing: "1px", whiteSpace: "nowrap" }, `${marcadorLinea(d)}  ·  ${fmtFecha(d.par.fecha_hora)}`),

    // Línea
    el("div", { display: "flex", position: "absolute", top: "945px", left: "200px", width: "680px", height: "2px", background: colAccent }, []),

    // Stats dentro de la zona ancha (y<1000)
    el("div", { display: "flex", position: "absolute", top: "965px", left: "180px", width: "720px" }, [
      statStrip(statsArr(d), { numColor: colText, labelColor: colLabel, numSize: 56, labelSize: 18 }),
    ]),

    // Línea
    el("div", { display: "flex", position: "absolute", top: "1075px", left: "230px", width: "620px", height: "2px", background: colAccent }, []),

    // Bandera + escudo (centrados, zona que ya estrecha)
    el("div", { display: "flex", position: "absolute", top: "1095px", left: 0, right: 0, justifyContent: "center", alignItems: "center", gap: "28px" }, [
      banderaUrl ? img(banderaUrl, 50, 34) : null,
      d.ligaLogo ? img(d.ligaLogo, 44, 44) : null,
      escudoJug ? img(escudoJug, 50, 50) : null,
    ].filter(Boolean)),

    // Firma (en la punta, centrada)
    el("div", { display: "flex", position: "absolute", top: "1180px", left: 0, right: 0, justifyContent: "center", fontSize: "18px", fontWeight: 600, color: dorado ? "#fbbf24" : COL.turquesa, letterSpacing: "3px" }, "labasketneta.app"),
  ].filter(Boolean));
}

async function loadFont(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`font ${url} ${r.status}`);
  return await r.arrayBuffer();
}

export default async function handler(req) {
  const url = new URL(req.url);
  const jugadora = url.searchParams.get("jugadora");
  const partido = url.searchParams.get("partido");
  if (!jugadora || !partido) return new Response("missing jugadora/partido", { status: 400 });

  const baseUrl = `${url.protocol}//${url.host}`;
  try {
    const [d, ...fonts] = await Promise.all([
      datos(jugadora, parseInt(partido, 10)),
      ...FONT_URLS.map(([u]) => loadFont(u)),
    ]);
    if (!d) return new Response(JSON.stringify({ error: "sin datos (jugadora, partido o boxscore no existe)" }), { status: 404, headers: { "Content-Type": "application/json" } });

    const isPreview = url.searchParams.get("preview") === "1";
    const forzar = url.searchParams.get("estilo");
    const val = d.box.valoracion || 0;
    let modo;
    if (forzar === "dorada") modo = "clasica";
    else if (forzar === "doradoplus") modo = "escudo_dorado";
    else if (forzar === "especial") modo = val >= UMBRAL_ESPECIAL ? "escudo_especial" : "escudo_dorado";
    else modo = val >= UMBRAL_ESPECIAL ? "escudo_especial" : "clasica";

    let tree, w, h;
    if (modo === "clasica") {
      tree = cardClasica(d, baseUrl);
      [w, h] = [1080, 1080];
    } else {
      tree = cardEscudo(d, baseUrl, modo === "escudo_dorado" ? "dorado" : "especial");
      [w, h] = [1080, 1350];
    }

    return new ImageResponse(tree, {
      width: w, height: h,
      fonts: fonts.map((data, i) => ({ name: FF, data, weight: FONT_URLS[i][1], style: "normal" })),
      headers: { "cache-control": isPreview ? "no-store" : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (e) {
    console.error("[card]", e.message);
    return new Response(JSON.stringify({ error: e.message, stack: e.stack }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
}
