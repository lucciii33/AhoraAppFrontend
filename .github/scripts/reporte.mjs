// Arma el reporte de la corrida diaria y lo manda por email.
//
// Lee lo que dejaron los otros trabajos del CI en la carpeta de resultados:
//   backend.json   tests del backend (Jest --json)
//   app.json       tests de la app   (Jest --json)
//   maestro.xml    tests en el simulador (Maestro --format junit)
//   maestro-out/   capturas y videos de Maestro
//
// Copia a media/ la captura de cada flujo que falló y el video de cada flujo,
// convertido a GIF (los correos no reproducen mp4, los GIF sí). El CI sube
// media/ a la rama pública ci-media y pasa su dirección en MEDIA_URL: así el
// email muestra capturas y videos sin descargar nada. Sin MEDIA_URL (en
// local) el HTML apunta a media/ y las capturas van como adjuntos.
//
// Si falta alguno, ese bloque sale como "no llegó a correr".
//
// Variables de entorno:
//   RESULTADOS       carpeta con los resultados (por defecto ./resultados)
//   BREVO_API_KEY    sin ella no se manda nada; solo se escribe reporte.html
//   REPORT_TO        destinatarios, separados por coma
//   REPORT_FROM      remitente verificado en Brevo
//   RUN_URL          enlace a la corrida en GitHub
//   ENVIAR_EMAIL     "false" para no mandar (p. ej. en una prueba manual)
//   MEDIA_URL        dirección pública de media/, terminada en /
//
//   node .github/scripts/reporte.mjs

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const DIR = process.env.RESULTADOS || "resultados";
const RUN_URL = process.env.RUN_URL || "";
const MEDIA_URL = process.env.MEDIA_URL || "";

// ── Lectura ──────────────────────────────────────────────────────────────

const leer = (f) => {
  try {
    return fs.readFileSync(path.join(DIR, f), "utf8");
  } catch {
    return null;
  }
};

const sinAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, "");

// Jest --json → bloques agrupados por el primer `describe` (o por archivo).
function desdeJest(texto) {
  if (!texto) return null;
  const j = JSON.parse(texto);
  const grupos = new Map();
  const fallos = [];
  for (const archivo of j.testResults) {
    const nombreArchivo = path.basename(archivo.name).replace(/\.test\.[jt]sx?$/, "");
    // Un archivo que no compila no tiene assertionResults: cuenta como fallo.
    if (archivo.status === "failed" && !archivo.assertionResults.length) {
      fallos.push({ titulo: nombreArchivo, detalle: sinAnsi(archivo.message || "") });
    }
    for (const t of archivo.assertionResults) {
      const grupo = t.ancestorTitles[0] || nombreArchivo;
      const g = grupos.get(grupo) || { nombre: grupo, total: 0, fallidos: 0 };
      g.total += 1;
      if (t.status === "failed") {
        g.fallidos += 1;
        fallos.push({
          titulo: [...t.ancestorTitles, t.title].join(" › "),
          detalle: sinAnsi(t.failureMessages.join("\n")),
        });
      }
      grupos.set(grupo, g);
    }
  }
  return {
    total: j.numTotalTests,
    pasaron: j.numPassedTests,
    grupos: [...grupos.values()],
    fallos,
  };
}

// JUnit de Maestro → un renglón por flujo.
function desdeMaestro(xml) {
  if (!xml) return null;
  const flujos = [];
  const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
  for (const m of xml.matchAll(re)) {
    const attr = (n) => (m[1].match(new RegExp(`${n}="([^"]*)"`)) || [])[1];
    const fallo = (m[3] || "").match(/<failure[^>]*>([\s\S]*?)<\/failure>/);
    flujos.push({
      nombre: attr("name"),
      segundos: Number(attr("time") || 0),
      ok: !fallo,
      error: fallo ? desescapar(fallo[1]) : null,
    });
  }
  return {
    total: flujos.length,
    pasaron: flujos.filter((f) => f.ok).length,
    flujos,
  };
}

const desescapar = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Todos los archivos con esa extensión dentro de maestro-out.
function archivosMaestro(ext) {
  const base = path.join(DIR, "maestro-out");
  const todas = [];
  const recorrer = (d) => {
    let items = [];
    try {
      items = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const it of items) {
      const p = path.join(d, it.name);
      if (it.isDirectory()) recorrer(p);
      else if (it.name.endsWith(ext)) todas.push(p);
    }
  };
  recorrer(base);
  return todas;
}

// Capturas de los flujos que fallaron: la última de cada uno. Maestro las
// guarda en maestro-out/<fecha>/<flujo>/screenshots/step-NNN-….png.
function capturas(flujosFallidos) {
  const todas = archivosMaestro(".png");
  return flujosFallidos
    .map((f) => {
      const suyas = todas.filter((p) => p.split(path.sep).includes(f)).sort();
      return suyas.length ? { flujo: f, archivo: suyas[suyas.length - 1] } : null;
    })
    .filter(Boolean);
}

// Video de cada flujo: <flujo>.mp4 (startRecording en cada flujo).
function videos(flujos) {
  const todos = archivosMaestro(".mp4");
  return flujos
    .map((f) => {
      const suyo = todos.find((p) => path.basename(p, ".mp4") === f);
      return suyo ? { flujo: f, archivo: suyo } : null;
    })
    .filter(Boolean);
}

// ── Datos ────────────────────────────────────────────────────────────────

const backend = desdeJest(leer("backend.json"));
const app = desdeJest(leer("app.json"));
const maestro = desdeMaestro(leer("maestro.xml"));

const bloques = [
  { nombre: "Backend · lógica", datos: backend },
  { nombre: "App · pantallas", datos: app },
  { nombre: "En el simulador", datos: maestro },
];

const total = bloques.reduce((n, b) => n + (b.datos?.total || 0), 0);
const pasaron = bloques.reduce((n, b) => n + (b.datos?.pasaron || 0), 0);
const fallaron = total - pasaron;
const noCorrieron = bloques.filter((b) => !b.datos).map((b) => b.nombre);
const todoBien = fallaron === 0 && noCorrieron.length === 0;

const fallosMaestro = (maestro?.flujos || []).filter((f) => !f.ok);
const capturasFallos = capturas(fallosMaestro.map((f) => f.nombre));
const adjuntos = capturasFallos.slice(0, 3);
const videosFlujos = videos((maestro?.flujos || []).map((f) => f.nombre));

// Copia las capturas y videos a media/, junto a reporte.html.
const MEDIA = path.join(DIR, "media");
fs.mkdirSync(MEDIA, { recursive: true });
for (const c of capturasFallos) fs.copyFileSync(c.archivo, path.join(MEDIA, `${c.flujo}.png`));
for (const v of videosFlujos) {
  fs.copyFileSync(v.archivo, path.join(MEDIA, `${v.flujo}.mp4`));
  // GIF chico y al doble de velocidad, para que el email no pese demasiado.
  try {
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", v.archivo,
      "-vf", "setpts=0.5*PTS,fps=5,scale=200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse",
      path.join(MEDIA, `${v.flujo}.gif`),
    ]);
    v.gif = true;
  } catch (e) {
    console.log(`No se pudo pasar a GIF el video de ${v.flujo}: ${e.message}`);
  }
}
const enLinea = Boolean(MEDIA_URL); // capturas y videos dentro del email
// A ci-media solo suben los GIF: en el email, el video sin GIF no se muestra.
const videosVisibles = enLinea ? videosFlujos.filter((v) => v.gif) : videosFlujos;
const urlMedia = (archivo) => (MEDIA_URL || "media/") + archivo;

// ── HTML (estilos en línea y tablas: así lo respetan los clientes de correo) ──

const C = {
  fondo: "#eef0f4", tarjeta: "#ffffff", texto: "#1b1f2a", suave: "#5d6475", linea: "#dde1ea",
  ok: "#1f7a4d", okFondo: "#e6f4ec", mal: "#b42318", malFondo: "#fdecea", aviso: "#9a6700", avisoFondo: "#fff4d6",
  acento: "#3b4cca",
};
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fuente = "font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
const mono = "font-family:Menlo,Consolas,monospace";

const ahora = new Date();
const fecha = new Intl.DateTimeFormat("es", {
  timeZone: "America/New_York", weekday: "long", day: "numeric", month: "long",
}).format(ahora);
const hora = new Intl.DateTimeFormat("es", {
  timeZone: "America/New_York", hour: "numeric", minute: "2-digit",
}).format(ahora);

const duracion = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);

const nombreFlujo = {
  "daily-path": "Camino del día: oración y tarea",
  navigation: "Navegación entre todas las pantallas",
  settings: "Ajustes: nombre e idioma inglés",
  "login-logout": "Sesión: se mantiene y se cierra",
  companion: "Compañero: conversar con la IA",
  register: "Registro de una cuenta nueva",
  "delete-account": "Borrar la cuenta",
};

let estado;
if (todoBien) estado = { fondo: C.okFondo, color: C.ok, texto: `Todo bien: pasaron los ${total} tests.` };
else if (fallaron > 0)
  estado = { fondo: C.malFondo, color: C.mal, texto: `${fallaron} de ${total} tests ${fallaron === 1 ? "falló" : "fallaron"}.` };
else estado = { fondo: C.avisoFondo, color: C.aviso, texto: `No llegó a correr: ${noCorrieron.join(", ")}.` };
if (fallaron > 0 && noCorrieron.length) estado.texto += ` Además no llegó a correr: ${noCorrieron.join(", ")}.`;

const seccion = (titulo, cuerpo) => `
  <tr><td style="padding:20px 24px;border-top:1px solid ${C.linea}">
    <div style="${fuente};font-size:15px;font-weight:600;margin-bottom:10px;color:${C.texto}">${titulo}</div>
    ${cuerpo}
  </td></tr>`;

const resumen = `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  ${bloques
    .map((b) => {
      const d = b.datos;
      const bien = d && d.pasaron === d.total;
      const pill = !d
        ? `<span style="background:${C.avisoFondo};color:${C.aviso};padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600">No corrió</span>`
        : bien
        ? `<span style="background:${C.okFondo};color:${C.ok};padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600">Todo bien</span>`
        : `<span style="background:${C.malFondo};color:${C.mal};padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600">${d.total - d.pasaron} ${d.total - d.pasaron === 1 ? "falló" : "fallaron"}</span>`;
      return `<td width="33%" valign="top" style="padding:4px">
        <div style="border:1px solid ${C.linea};border-radius:8px;padding:12px;${fuente}">
          <div style="font-size:12px;color:${C.suave}">${b.nombre}</div>
          <div style="font-size:22px;font-weight:600;color:${C.texto};margin:2px 0">${d ? `${d.pasaron} / ${d.total}` : "—"}</div>
          ${pill}
        </div></td>`;
    })
    .join("")}
  </tr></table>`;

const renglon = (ok, texto, derecha) => `
  <tr>
    <td style="${fuente};font-size:13px;padding:7px 0;border-bottom:1px solid ${C.linea};color:${C.texto}">
      <span style="color:${ok ? C.ok : C.mal};font-weight:600">${ok ? "✓" : "✗"}</span>&nbsp; ${esc(texto)}
    </td>
    <td align="right" style="${fuente};font-size:13px;padding:7px 0 7px 12px;border-bottom:1px solid ${C.linea};color:${C.suave};white-space:nowrap">${esc(derecha)}</td>
  </tr>`;

const tabla = (filas) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table>`;

const recortar = (s, n = 600) => (s.length > n ? s.slice(0, n) + "…" : s);

// conMedia: con capturas y videos dentro; sin él, el email sin MEDIA_URL.
function armarHtml(conMedia) {
const queFallo = [
  ...fallosMaestro.map((f) => ({
    titulo: `En el simulador · ${nombreFlujo[f.nombre] || f.nombre}`,
    detalle: f.error,
    flujo: f.nombre,
    captura: conMedia
      ? capturasFallos.some((c) => c.flujo === f.nombre)
      : adjuntos.some((a) => a.flujo === f.nombre),
  })),
  ...(backend?.fallos || []).map((f) => ({ titulo: `Backend · ${f.titulo}`, detalle: f.detalle })),
  ...(app?.fallos || []).map((f) => ({ titulo: `App · ${f.titulo}`, detalle: f.detalle })),
]
  .slice(0, 10)
  .map(
    (f) => `
    <div style="border:1px solid ${C.mal};border-radius:8px;padding:12px;margin-bottom:10px;${fuente}">
      <div style="font-size:14px;font-weight:600;color:${C.texto};margin-bottom:6px">${esc(f.titulo)}</div>
      <div style="${mono};font-size:12px;background:${C.fondo};border-radius:6px;padding:8px 10px;white-space:pre-wrap;color:${C.texto}">${esc(recortar(f.detalle || ""))}</div>
      ${
        !f.captura
          ? ""
          : conMedia
          ? `<div style="font-size:12px;color:${C.suave};margin:8px 0 4px">Pantalla en el momento del fallo:</div>
             <img src="${esc(urlMedia(`${f.flujo}.png`))}" alt="Captura de ${esc(f.flujo)}" style="max-width:240px;width:100%;border:1px solid ${C.linea};border-radius:6px">`
          : `<div style="font-size:12px;color:${C.suave};margin-top:6px">Va adjunta la captura de la pantalla en el momento del fallo.</div>`
      }
    </div>`
  )
  .join("");

const seccionVideos = !videosVisibles.length
  ? ""
  : conMedia
  ? seccion(
      "Videos del simulador",
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${videosVisibles
        .map((v, i) => (i && i % 4 === 0 ? "</tr><tr>" : "") + celdaVideo(v))
        .join("")}</tr></table>`
    )
  : seccion(
      "Videos del simulador",
      `<div style="${fuente};font-size:13px;color:${C.suave}">Hay ${videosFlujos.length} ${videosFlujos.length === 1 ? "video" : "videos"} de los flujos en el artifact <b>reporte</b> de la corrida (abrir reporte.html).</div>`
    );

function celdaVideo(v) {
  return `<td valign="top" style="padding:4px;${fuente};font-size:12px;color:${C.suave}">
            <div style="margin-bottom:4px">${esc(nombreFlujo[v.flujo] || v.flujo)}</div>
            ${
              v.gif
                ? `<a href="${esc(urlMedia(`${v.flujo}.gif`))}"><img src="${esc(urlMedia(`${v.flujo}.gif`))}" alt="Video de ${esc(v.flujo)}" width="150" style="width:150px;border:1px solid ${C.linea};border-radius:6px"></a>`
                : `<video src="${esc(urlMedia(`${v.flujo}.mp4`))}" controls preload="metadata" style="width:150px;border:1px solid ${C.linea};border-radius:6px"></video>`
            }
          </td>`;
}

return `<!doctype html><html><body style="margin:0;background:${C.fondo};padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:${C.tarjeta};border:1px solid ${C.linea};border-radius:10px">
  <tr><td style="padding:24px;${fuente}">
    <div style="font-size:12px;font-weight:600;letter-spacing:.08em;color:${C.acento};text-transform:uppercase">AHORA · Tests automáticos</div>
    <div style="font-size:22px;font-weight:600;color:${C.texto};margin:6px 0">Reporte del ${esc(fecha)}</div>
    <div style="font-size:13px;color:${C.suave}">Corrida de las ${esc(hora)} (Nueva York)${process.env.GITHUB_SHA ? ` · versión ${esc(process.env.GITHUB_SHA.slice(0, 7))}` : ""}</div>
  </td></tr>
  <tr><td style="padding:14px 24px;background:${estado.fondo};color:${estado.color};font-weight:600;${fuente};font-size:14px">${esc(estado.texto)}</td></tr>
  ${seccion("Resumen", resumen)}
  ${queFallo ? seccion("Qué falló", queFallo) : ""}
  ${seccionVideos}
  ${maestro ? seccion("En el simulador (iPhone)", tabla(maestro.flujos.map((f) => renglon(f.ok, nombreFlujo[f.nombre] || f.nombre, duracion(f.segundos))).join(""))) : ""}
  ${backend ? seccion("Backend", tabla(backend.grupos.map((g) => renglon(!g.fallidos, g.nombre, `${g.total} tests`)).join(""))) : ""}
  ${app ? seccion("App", tabla(app.grupos.map((g) => renglon(!g.fallidos, g.nombre, `${g.total} tests`)).join(""))) : ""}
  ${seccion(
    "",
    `${RUN_URL ? `<a href="${esc(RUN_URL)}" style="display:inline-block;background:${C.acento};color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:9px 14px;border-radius:6px;${fuente}">Ver la corrida completa</a>` : ""}
     <div style="font-size:12px;color:${C.suave};margin-top:10px;${fuente}">Enviado automáticamente cada mañana por el CI de AHORA.</div>`
  )}
</table></td></tr></table></body></html>`;
}

const html = armarHtml(true);
const htmlEmail = enLinea ? html : armarHtml(false);

const asunto = todoBien
  ? `✅ AHORA · tests del ${fecha}: todo bien (${pasaron}/${total})`
  : `❌ AHORA · tests del ${fecha}: ${estado.texto}`;

fs.writeFileSync(path.join(DIR, "reporte.html"), html);
console.log(
  `${asunto}\nReporte escrito en ${path.join(DIR, "reporte.html")} (${capturasFallos.length} capturas, ${videosFlujos.length} videos)`
);

// Resumen visible en la página de la corrida de GitHub.
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${asunto}\n\n${htmlEmail}\n`);
}

// ── Envío ────────────────────────────────────────────────────────────────

const destinatarios = (process.env.REPORT_TO || "").split(",").map((s) => s.trim()).filter(Boolean);

if (process.env.ENVIAR_EMAIL === "false") {
  console.log("Email desactivado en esta corrida.");
} else if (!process.env.BREVO_API_KEY || !destinatarios.length || !process.env.REPORT_FROM) {
  console.log("Falta BREVO_API_KEY, REPORT_TO o REPORT_FROM: no se manda el email.");
} else {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: process.env.REPORT_FROM, name: "AHORA · Tests" },
      to: destinatarios.map((email) => ({ email })),
      subject: asunto,
      htmlContent: htmlEmail,
      ...(!enLinea && adjuntos.length && {
        attachment: adjuntos.map((a) => ({
          name: `${a.flujo}.png`,
          content: fs.readFileSync(a.archivo).toString("base64"),
        })),
      }),
    }),
  });
  if (!res.ok) {
    console.error(`Brevo respondió ${res.status}: ${await res.text()}`);
    process.exit(1);
  }
  console.log(`Email enviado a ${destinatarios.length} destinatario(s).`);
}
