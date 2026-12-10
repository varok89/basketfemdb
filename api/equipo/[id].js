const { createClient } = require("@supabase/supabase-js");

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

module.exports = async (req, res) => {
  const { id } = req.query;

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
    res.status(500).send("Faltan variables de entorno de Supabase.");
    return;
  }

  const [equipoRes, plantillaRes, palmaresRes] = await Promise.all([
    supabase
      .from("equipos")
      .select("nombre,ciudad,pais,escudo,año_fundacion,pabellon")
      .eq("id_equipo", id)
      .maybeSingle(),
    supabase
      .from("temporadas")
      .select("temporada,jugadoras(id_jugadora,nombre,posicion,nacionalidad)")
      .eq("id_equipo", id)
      .eq("activa", true)
      .limit(40),
    supabase
      .from("palmares")
      .select("temporada,ligas(id_liga,nombre)")
      .eq("id_equipo", id)
      .order("temporada", { ascending: false })
      .limit(50),
  ]);

  const equipo = equipoRes.data;
  const plantilla = (plantillaRes.data || []).filter(t => t.jugadoras);
  const palmares = (palmaresRes.data || []).filter(p => p.ligas);

  const pageUrl = `https://${req.headers.host}/equipos/${id}`;

  if (!equipo) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(404).send(`<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Equipo no encontrado · La Basketneta</title><meta name="robots" content="noindex"></head>
<body><h1>Equipo no encontrado</h1><p>La ficha solicitada no existe en La Basketneta.</p></body></html>`);
    return;
  }

  const nombre = equipo.nombre || "Equipo";
  const escudo = equipo.escudo;
  const ubicParts = [equipo.ciudad, equipo.pais].filter(Boolean);
  const descripcion = ubicParts.length
    ? `${ubicParts.join(", ")} — La Basketneta`
    : "Ficha de equipo en La Basketneta";

  const temporadaActual = plantilla[0]?.temporada || null;

  const datosInline = [
    ubicParts.length && escapeHtml(ubicParts.join(", ")),
    equipo.año_fundacion && `Fundado en ${equipo.año_fundacion}`,
    equipo.pabellon && `Pabellón: ${escapeHtml(equipo.pabellon)}`,
    temporadaActual && `Temporada ${escapeHtml(temporadaActual)}`,
  ].filter(Boolean).join(" · ");

  let plantillaHtml = "";
  if (plantilla.length) {
    const rows = plantilla.map(t => {
      const j = t.jugadoras;
      const link = `<a href="https://${req.headers.host}/jugadoras/${encodeURIComponent(j.id_jugadora)}">${escapeHtml(j.nombre || "")}</a>`;
      return `<tr><td>${link}</td><td>${escapeHtml(j.posicion || "—")}</td><td>${escapeHtml(j.nacionalidad || "—")}</td></tr>`;
    }).join("");
    plantillaHtml = `<h2>Plantilla ${temporadaActual ? escapeHtml(temporadaActual) : "actual"} (${plantilla.length})</h2>
<table>
<thead><tr><th>Jugadora</th><th>Posición</th><th>Nacionalidad</th></tr></thead>
<tbody>${rows}</tbody>
</table>`;
  }

  let palmaresHtml = "";
  if (palmares.length) {
    const porLiga = new Map();
    for (const p of palmares) {
      const key = p.ligas.id_liga;
      if (!porLiga.has(key)) porLiga.set(key, { nombre: p.ligas.nombre, id: key, temporadas: [] });
      porLiga.get(key).temporadas.push(p.temporada);
    }
    const items = Array.from(porLiga.values())
      .sort((a, b) => b.temporadas.length - a.temporadas.length)
      .map(l => {
        const link = `<a href="https://${req.headers.host}/ligas/${encodeURIComponent(l.id)}">${escapeHtml(l.nombre)}</a>`;
        return `<li>${link}: <strong>${l.temporadas.length}</strong> (${l.temporadas.map(escapeHtml).join(", ")})</li>`;
      }).join("");
    palmaresHtml = `<h2>Palmarés (${palmares.length} título${palmares.length === 1 ? "" : "s"})</h2>
<ul>${items}</ul>`;
  }

  const prosaParts = [
    `${nombre} es un equipo de baloncesto${equipo.ciudad ? ` con sede en ${equipo.ciudad}` : ""}${equipo.pais ? `, ${equipo.pais}` : ""}.`,
    equipo.año_fundacion ? `Fue fundado en ${equipo.año_fundacion}.` : null,
    equipo.pabellon ? `Disputa sus partidos como local en ${equipo.pabellon}.` : null,
    plantilla.length ? `La plantilla actual registrada en La Basketneta cuenta con ${plantilla.length} jugadora${plantilla.length === 1 ? "" : "s"}${temporadaActual ? ` para la temporada ${temporadaActual}` : ""}.` : null,
    palmares.length ? `A lo largo de su historia ha conquistado ${palmares.length} título${palmares.length === 1 ? "" : "s"} documentado${palmares.length === 1 ? "" : "s"}.` : null,
  ].filter(Boolean).join(" ");

  const imageTag = escudo
    ? `<meta property="og:image" content="${escapeHtml(escudo)}">
<meta name="twitter:image" content="${escapeHtml(escudo)}">`
    : "";

  const ldJson = {
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    name: nombre,
    url: pageUrl,
    sport: "Basketball",
    ...(escudo ? { logo: escudo, image: escudo } : {}),
    ...(equipo.año_fundacion ? { foundingDate: String(equipo.año_fundacion) } : {}),
    ...((equipo.ciudad || equipo.pais) ? {
      location: {
        "@type": "Place",
        ...(equipo.pabellon ? { name: equipo.pabellon } : {}),
        address: {
          "@type": "PostalAddress",
          ...(equipo.ciudad ? { addressLocality: equipo.ciudad } : {}),
          ...(equipo.pais ? { addressCountry: equipo.pais } : {}),
        },
      },
    } : {}),
    ...(plantilla.length ? {
      numberOfEmployees: plantilla.length,
      athlete: plantilla.slice(0, 30).map(t => ({
        "@type": "Person",
        name: t.jugadoras.nombre,
        url: `https://${req.headers.host}/jugadoras/${encodeURIComponent(t.jugadoras.id_jugadora)}`,
      })),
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
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(nombre)}">
<meta property="og:description" content="${escapeHtml(descripcion)}">
${imageTag}
<meta property="og:url" content="${escapeHtml(pageUrl)}">
<meta name="twitter:card" content="${escudo ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${escapeHtml(nombre)}">
<meta name="twitter:description" content="${escapeHtml(descripcion)}">
<script type="application/ld+json">${JSON.stringify(ldJson)}</script>
</head>
<body>
<h1>${escapeHtml(nombre)}</h1>
${datosInline ? `<p>${datosInline}</p>` : ""}
<p>${escapeHtml(prosaParts)}</p>
${plantillaHtml}
${palmaresHtml}
<p>Plantilla, calendario y estadísticas en <a href="${escapeHtml(pageUrl)}">La Basketneta</a>.</p>
</body>
</html>`;

  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
};
