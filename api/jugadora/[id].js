const { createClient } = require("@supabase/supabase-js");
const { countryFlag } = require("../_lib/countryFlags.js");

const FALLBACK_PHOTO = "https://static.flashscore.com/res/image/empty-face-woman-share.gif";

// Cliente Supabase reutilizado entre invocaciones (warm lambda)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function edadDesde(fechaNac, fechaRef) {
  if (!fechaNac) return null;
  const nac = new Date(fechaNac);
  const ref = fechaRef ? new Date(fechaRef) : new Date();
  if (isNaN(nac)) return null;
  let edad = ref.getFullYear() - nac.getFullYear();
  const m = ref.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < nac.getDate())) edad--;
  return edad >= 0 && edad < 120 ? edad : null;
}

module.exports = async (req, res) => {
  const { id } = req.query;

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
    res.status(500).send("Faltan variables de entorno de Supabase.");
    return;
  }

  const [jugadoraRes, trayectoriaRes] = await Promise.all([
    supabase
      .from("jugadoras")
      .select("nombre,posicion,posicion2,nacionalidad,nacionalidad2,foto,fecha_nac,fecha_fallecimiento,altura_cm")
      .eq("id_jugadora", id)
      .maybeSingle(),
    supabase
      .from("temporadas")
      .select("temporada,activa,equipos(id_equipo,nombre),ligas(id_liga,nombre,pais)")
      .eq("id_jugadora", id)
      .order("temporada", { ascending: false })
      .limit(30),
  ]);

  const jugadora = jugadoraRes.data;
  const trayectoria = trayectoriaRes.data || [];

  const pageUrl = `https://${req.headers.host}/jugadoras/${id}`;

  // 404 real si no existe: Google no debe indexar URLs falsas.
  if (!jugadora) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(404).send(`<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Jugadora no encontrada · La Basketneta</title><meta name="robots" content="noindex"></head>
<body><h1>Jugadora no encontrada</h1><p>La ficha solicitada no existe en La Basketneta.</p></body></html>`);
    return;
  }

  const nombre = jugadora.nombre || "Jugadora";
  const posiciones = [jugadora.posicion, jugadora.posicion2].filter(Boolean).join("/");
  const banderas = [countryFlag(jugadora.nacionalidad), countryFlag(jugadora.nacionalidad2)]
    .filter(Boolean).join(" ");
  const nacionalidades = [jugadora.nacionalidad, jugadora.nacionalidad2].filter(Boolean).join(" / ");
  const foto = jugadora.foto || FALLBACK_PHOTO;
  const edad = edadDesde(jugadora.fecha_nac, jugadora.fecha_fallecimiento);
  const alturaM = jugadora.altura_cm ? (jugadora.altura_cm / 100).toFixed(2).replace(/\.?0+$/, "") + " m" : null;

  const descParts = [posiciones, banderas].filter(Boolean);
  const descripcion = descParts.length
    ? `${descParts.join(" · ")} — La Basketneta`
    : "Ficha de jugadora en La Basketneta";

  // Equipo actual: primera fila activa de trayectoria, o la más reciente.
  const equipoActualRow = trayectoria.find(t => t.activa) || trayectoria[0];
  const equipoActual = equipoActualRow?.equipos
    ? { id: equipoActualRow.equipos.id_equipo, nombre: equipoActualRow.equipos.nombre, temporada: equipoActualRow.temporada }
    : null;

  // Bloque de metadatos inline.
  const bodyMeta = [
    posiciones && `Posición: ${escapeHtml(posiciones)}`,
    nacionalidades && `Nacionalidad: ${escapeHtml(nacionalidades)}`,
    edad != null && `${edad} años`,
    alturaM && `Altura: ${alturaM}`,
  ].filter(Boolean).join(" · ");

  // Trayectoria como tabla.
  let trayectoriaHtml = "";
  if (trayectoria.length) {
    const rows = trayectoria.map(t => {
      const eq = t.equipos?.nombre
        ? `<a href="https://${req.headers.host}/equipos/${encodeURIComponent(t.equipos.id_equipo)}">${escapeHtml(t.equipos.nombre)}</a>`
        : "—";
      const li = t.ligas?.nombre
        ? `<a href="https://${req.headers.host}/ligas/${encodeURIComponent(t.ligas.id_liga)}">${escapeHtml(t.ligas.nombre)}</a>${t.ligas.pais ? ` <small>(${escapeHtml(t.ligas.pais)})</small>` : ""}`
        : "—";
      return `<tr><td>${escapeHtml(t.temporada || "")}</td><td>${eq}</td><td>${li}</td></tr>`;
    }).join("");
    trayectoriaHtml = `<h2>Trayectoria</h2>
<table>
<thead><tr><th>Temporada</th><th>Equipo</th><th>Competición</th></tr></thead>
<tbody>${rows}</tbody>
</table>`;
  }

  // Resumen en prosa para inflar texto único por página (bueno para SEO).
  const prosaParts = [
    `${nombre} es una jugadora de baloncesto${nacionalidades ? ` de nacionalidad ${nacionalidades.toLowerCase()}` : ""}${posiciones ? ` que ocupa la posición de ${posiciones.toLowerCase()}` : ""}.`,
    equipoActual ? `Actualmente forma parte de ${equipoActual.nombre}${equipoActual.temporada ? ` en la temporada ${equipoActual.temporada}` : ""}.` : null,
    (edad != null || alturaM) ? `Datos físicos: ${[edad != null && `${edad} años`, alturaM && `${alturaM} de altura`].filter(Boolean).join(", ")}.` : null,
    trayectoria.length ? `Su trayectoria recopilada en La Basketneta incluye ${trayectoria.length} temporada${trayectoria.length === 1 ? "" : "s"} documentada${trayectoria.length === 1 ? "" : "s"}.` : null,
  ].filter(Boolean).join(" ");

  // JSON-LD schema.org/Person — rich snippets para atletas.
  const ldJson = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: nombre,
    url: pageUrl,
    ...(foto ? { image: foto } : {}),
    ...(nacionalidades ? { nationality: nacionalidades } : {}),
    ...(posiciones ? { jobTitle: `Jugadora de baloncesto — ${posiciones}` } : { jobTitle: "Jugadora de baloncesto" }),
    ...(jugadora.fecha_nac ? { birthDate: jugadora.fecha_nac } : {}),
    ...(jugadora.fecha_fallecimiento ? { deathDate: jugadora.fecha_fallecimiento } : {}),
    ...(jugadora.altura_cm ? { height: `${jugadora.altura_cm} cm` } : {}),
    ...(equipoActual ? {
      memberOf: {
        "@type": "SportsTeam",
        name: equipoActual.nombre,
        url: `https://${req.headers.host}/equipos/${encodeURIComponent(equipoActual.id)}`,
      }
    } : {}),
  };

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
<title>${escapeHtml(nombre)} · La Basketneta</title>
<meta name="description" content="${escapeHtml(descripcion)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${escapeHtml(pageUrl)}">
<meta property="og:type" content="profile">
<meta property="og:title" content="${escapeHtml(nombre)}">
<meta property="og:description" content="${escapeHtml(descripcion)}">
<meta property="og:image" content="${escapeHtml(foto)}">
<meta property="og:url" content="${escapeHtml(pageUrl)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(nombre)}">
<meta name="twitter:description" content="${escapeHtml(descripcion)}">
<meta name="twitter:image" content="${escapeHtml(foto)}">
<script type="application/ld+json">${JSON.stringify(ldJson)}</script>
</head>
<body>
<h1>${escapeHtml(nombre)}</h1>
${bodyMeta ? `<p>${bodyMeta}</p>` : ""}
<p>${escapeHtml(prosaParts)}</p>
${trayectoriaHtml}
<p>Ficha completa e historial en <a href="${escapeHtml(pageUrl)}">La Basketneta</a>.</p>
</body>
</html>`;

  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
};
