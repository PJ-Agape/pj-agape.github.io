// Lámpara: estudio bíblico de bolsillo (nombre por el Salmo 119,105).
// Fichas de los 73 libros y de pasajes, con índices de personas y lugares. Todo es JSON estático en data/lampara/:
//   libros.json (73 libros), indice.json (lista liviana para buscar; la arma scripts/lampara-indice.mjs)
//   y pasajes/<id>.json (la ficha completa). El service worker guarda lo que ya se abrió, para leerlo sin conexión.
// Cada ficha tiene «estado»: borrador o revisado. Solo se muestran las revisadas; el administrador ve también
// los borradores, con su marca, y puede aprobarlos desde aquí (content/lampara guarda las aprobaciones).
// Cada sección dice de qué tipo es: lo que dice el texto, lo que enseña la Iglesia o una invitación personal.

import { esc, icon, toast, fetchJSON } from "./util.js";

let ctx = null; // { actions, render, onAfterRender, cloud }
export function setup(c) { ctx = c; registerActions(); }

const APP = "https://pj-agape.github.io/";
const BIBLIA = { n: "El Libro del Pueblo de Dios", url: "https://www.vatican.va/archive/ESL0506/_INDEX.HTM" };
// Capítulo 1 de cada libro en la Biblia de vatican.va (IntraText numera los capítulos seguidos, en base 36).
// Solo los comprobados; para los demás, el enlace lleva al índice de la Biblia.
const CAP1 = { mt: "UB", mc: "V3", lc: "VJ", jn: "W7" };
const capUrl = (libro, cap) => {
  const c = CAP1[libro]; if (!c || !cap) return BIBLIA.url;
  return `https://www.vatican.va/archive/ESL0506/__P${(parseInt(c, 36) + cap - 1).toString(36).toUpperCase()}.HTM`;
};

// ---------------------------------------------------------------------------
// Datos
let libros = null, indice = null, cfg = null, vida = null;
const pasajes = new Map();
const st = () => ctx.cloud.state();
const admin = () => !!(ctx.cloud.enabled && st().isAdmin);
try { cfg = JSON.parse(localStorage.getItem("agape_lampara_cfg") || "null"); } catch {}

async function cargar() {
  const [l, i, c, v] = await Promise.all([
    libros || fetchJSON("data/lampara/libros.json", 30 * 60 * 1000).catch(() => null),
    indice || fetchJSON("data/lampara/indice.json", 30 * 60 * 1000).catch(() => null),
    ctx.cloud.enabled ? ctx.cloud.getLamparaCfg().catch(() => null) : null,
    vida || fetchJSON("data/lampara/situaciones.json", 30 * 60 * 1000).catch(() => null),
  ]);
  if (l) libros = l; if (i) indice = i; if (v) vida = v;
  if (c) { cfg = c; try { localStorage.setItem("agape_lampara_cfg", JSON.stringify(c)); } catch {} }
  return !!(libros && indice);
}
async function pasaje(id) {
  if (pasajes.has(id)) return pasajes.get(id);
  const p = await fetchJSON(`data/lampara/pasajes/${encodeURIComponent(id)}.json`, 30 * 60 * 1000).catch(() => null);
  if (p) pasajes.set(id, p);
  return p;
}
// Revisada: lo dice el archivo o la aprobó el administrador en la app.
const revisada = (tipo, x) => x.estado === "revisado" || !!(cfg && cfg.revisados && cfg.revisados[`${tipo}:${x.id}`]);
const visible = (tipo, x) => !!x && (revisada(tipo, x) || admin());
const libroDe = (id) => (libros ? libros.libros.find((l) => l.id === id) : null);
const borradorChip = (tipo, x) => (revisada(tipo, x) ? "" : `<span class="chip warn">Borrador</span>`);

// ---------------------------------------------------------------------------
// Buscador: entiende citas escritas de muchas formas («Jn 3,16», «Juan 3:16», «jn3 16», «1 cor 13»)
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
let ALIAS = null;
function alias() {
  if (ALIAS || !libros) return ALIAS;
  ALIAS = new Map();
  for (const l of libros.libros) for (const a of [l.id, l.n, ...l.abr]) ALIAS.set(norm(a).replace(/[\s.]/g, ""), l.id);
  return ALIAS;
}
const ROMANO = { i: "1", ii: "2", iii: "3" };
export function parseCita(q) {
  const m = norm(q).match(/^(?:(i{1,3}|[1-3])\s*)?([a-zñ]+(?: [a-zñ]+)*?)\.?\s*(\d{1,3})(?:\s*[,:.\s]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?(.*)$/);
  if (!m || !alias()) return null;
  const n = m[1] ? ROMANO[m[1]] || m[1] : "";
  const libro = ALIAS.get(n + m[2].replace(/\s/g, ""));
  if (!libro) return null;
  const cap = +m[3], v1 = m[4] ? +m[4] : 0, v2 = m[5] ? +m[5] : v1;
  return { libro, cap, v1, v2, resto: m[6] || "" };
}
// Rangos de versículos de una cita litúrgica («Jn 1,6-8.19-28»): solo el primer capítulo.
function rangos(c) {
  const p = parseCita(c); if (!p) return null;
  const vv = [[p.v1, p.v2]];
  for (const r of p.resto.split(".").slice(1)) { const m = r.match(/^(\d+)(?:-(\d+))?$/); if (!m) break; vv.push([+m[1], +(m[2] || m[1])]); }
  return { ...p, vv };
}
const contiene = (x, c) => x.libro === c.libro && x.cap === c.cap && (!c.v1 || x.vv.some(([a, b]) => c.v1 <= b && c.v2 >= a));

function buscar(q) {
  const out = { cita: null, pasajes: [], libros: [], personas: [], lugares: [], vida: [] };
  const t = norm(q); if (t.length < 2) return out;
  const c = parseCita(q);
  const ps = indice.pasajes.filter((p) => visible("pasaje", p));
  if (c && libroDe(c.libro)) {
    out.cita = c;
    out.pasajes = ps.filter((p) => contiene(p, c));
    const l = libroDe(c.libro); if (visible("libro", l)) out.libros = [l];
    return out;
  }
  const has = (s) => norm(s).includes(t);
  if (vida) out.vida = vida.situaciones.filter((x) => sitVisible(x) && (has(x.t) || has(x.gancho) || x.palabras.some((w) => has(w) || norm(w).split(" ").some((y) => y.length > 3 && t.includes(y)))));
  out.libros = libros.libros.filter((l) => visible("libro", l) && (has(l.n) || l.abr.some((a) => norm(a) === t) || has(l.g)));
  const nombres = (ids, lista) => ids.map((id) => (lista.find((x) => x.id === id) || {}).n || "");
  out.pasajes = ps.filter((p) => has(p.titulo) || has(p.ref) || p.temas.some(has) || p.liturgia.some(has) || (p.frase && has(p.frase.txt))
    || nombres(p.personas, indice.personas).some(has) || nombres(p.lugares, indice.lugares).some(has));
  const conVisibles = (x) => x.pasajes.some((id) => ps.some((p) => p.id === id));
  out.personas = indice.personas.filter((x) => has(x.n) && conVisibles(x));
  out.lugares = indice.lugares.filter((x) => has(x.n) && conVisibles(x));
  return out;
}

// ---------------------------------------------------------------------------
// Guardados (en este dispositivo)
const FAV = "agape_lampara_fav";
const favs = () => { try { return JSON.parse(localStorage.getItem(FAV) || "[]"); } catch { return []; } };
const esFav = (k) => favs().includes(k);
function toggleFav(k) {
  const f = favs(), i = f.indexOf(k);
  if (i >= 0) f.splice(i, 1); else f.unshift(k);
  try { localStorage.setItem(FAV, JSON.stringify(f.slice(0, 200))); } catch {}
  return i < 0;
}

// ---------------------------------------------------------------------------
// Piezas de la interfaz
const TIPO = {
  texto: ["Lo que dice el texto", "lam-t-texto"],
  iglesia: ["Lo que enseña la Iglesia", "lam-t-iglesia"],
  invita: ["Invitación personal", "lam-t-invita"],
};
const sec = (tipo, titulo, cuerpo, extra = "") => `<section class="lam-sec ${TIPO[tipo][1]}"${extra}>
    <span class="lam-tipo">${TIPO[tipo][0]}</span><h2>${titulo}</h2>${cuerpo}</section>`;
const parrafos = (s) => String(s || "").split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join("");

function tarjetaPasaje(p) {
  return `<a class="card lam-card" href="#/lampara/${esc(p.id)}">
    <span class="lam-card-ref">${esc(p.ref)} ${borradorChip("pasaje", p)}</span>
    <strong>${esc(p.titulo)}</strong>
    ${p.frase ? `<span class="lam-card-f">«${esc(p.frase.txt)}»</span>` : ""}
    ${p.liturgia && p.liturgia[0] ? `<span class="xs muted">${esc(p.liturgia[0])}</span>` : ""}</a>`;
}
const filaLibro = (l) => `<a class="lam-libro" href="#/lampara/libro/${esc(l.id)}"><b>${esc(l.n)}</b><span class="xs muted">${esc(l.abr[0])} · ${l.cap} cap.</span>${borradorChip("libro", l)}</a>`;

const PESTANAS = [["pasajes", "Pasajes"], ["libros", "Libros"], ["personas", "Personas"], ["lugares", "Lugares"], ["guardados", "Guardados"]];
let pest = "pasajes", consulta = "";

// ---------------------------------------------------------------------------
// Portada (#/lampara)
export function view(q) {
  if (q != null && q !== "") { consulta = decodeURIComponent(q); }
  ctx.onAfterRender(async () => {
    const ok = await cargar();
    const box = document.getElementById("lamBody"); if (!box) return;
    if (!ok) { box.innerHTML = `<div class="note">No se pudo abrir Lámpara. Revisa tu conexión e inténtalo de nuevo.</div>`; return; }
    pintarHoy(); pintarRevision(); pintar();
    const inp = document.getElementById("lamQ"); if (inp && consulta) inp.value = consulta;
  });
  return `<header class="page-head lam-head"><span class="eyebrow">estudio bíblico de bolsillo</span>
      <h1>Lám<em>para</em></h1>
      <p>Para entender un pasaje y rezarlo: quién lo escribió, qué quiere decir, qué enseña la Iglesia y cómo llevarlo a la vida.</p>
      <p class="lam-lema">«Tu palabra es una lámpara para mis pasos» <span>Sal 119,105</span></p></header>
    <form class="lam-search" id="lamSearch" role="search">
      <span aria-hidden="true">${icon("search")}</span>
      <input class="input" id="lamQ" type="search" autocomplete="off" enterkeyhint="search" placeholder="Busca una cita (Jn 3,16), un tema, una persona o un lugar" aria-label="Buscar en Lámpara">
    </form>
    <div id="lamHoy"></div>
    <div id="lamRev"></div>
    <div id="lamBody"><p class="muted small">Cargando…</p></div>`;
}

function pintar() {
  const box = document.getElementById("lamBody"); if (!box || !indice) return;
  if (consulta.trim().length >= 2) { box.innerHTML = resultados(consulta); return; }
  const tabs = `<div class="not-tabs lam-tabs" role="tablist" aria-label="Secciones">${PESTANAS.map(([k, l]) => `<button class="chip ${pest === k ? "accent" : ""}" role="tab" aria-selected="${pest === k}" data-action="lamPest" data-p="${k}">${l}</button>`).join("")}</div>`;
  box.innerHTML = paraTuVida() + tabs + `<div class="lam-list">${lista(pest)}</div>`;
}
// «Para tu vida»: entrar por lo que uno siente o vive
const sitVisible = (x) => x.pasajes.some((id) => { const p = indice.pasajes.find((y) => y.id === id); return p && visible("pasaje", p); });
const tarjetaSit = (x) => `<a class="lam-sit" href="#/lampara/vida/${esc(x.id)}"><strong>${esc(x.t)}</strong><span>${esc(x.gancho)}</span></a>`;
function paraTuVida() {
  if (!vida) return "";
  const gs = vida.grupos.map((g) => [g, vida.situaciones.filter((x) => x.grupo === g.id && sitVisible(x))]).filter(([, xs]) => xs.length);
  if (!gs.length) return "";
  return `<section class="lam-vida"><span class="lam-hand">para tu vida</span><h2>¿Qué están viviendo hoy?</h2>
    ${gs.map(([g, xs]) => `<h3 class="lam-grupo">${esc(g.t)}</h3><div class="lam-sits">${xs.map(tarjetaSit).join("")}</div>`).join("")}</section>`;
}
const vacio = (t, s) => `<div class="not-vacio"><strong>${t}</strong>${s ? `<p class="muted small">${s}</p>` : ""}</div>`;
function lista(k) {
  const ps = indice.pasajes.filter((p) => visible("pasaje", p));
  if (k === "pasajes") return ps.length ? `<div class="lam-grid">${ps.map(tarjetaPasaje).join("")}</div>`
    : vacio("Estamos preparando las primeras fichas", "Muy pronto vas a encontrar aquí los Evangelios de Adviento y Navidad.");
  if (k === "libros") {
    const ls = libros.libros.filter((l) => visible("libro", l));
    if (!ls.length) return vacio("Las fichas de los libros vienen en camino", "Estamos revisándolas una por una.");
    const grupos = [];
    for (const l of ls) { const key = `${l.t} · ${l.g}`; let g = grupos.find((x) => x.k === key); if (!g) grupos.push((g = { k: key, t: l.t, g: l.g, ls: [] })); g.ls.push(l); }
    let tAnt = "";
    return grupos.map((g) => { const h = g.t !== tAnt ? `<h2 class="lam-test">${esc(g.t)}</h2>` : ""; tAnt = g.t;
      return `${h}<h3 class="lam-grupo">${esc(g.g)}</h3><div class="lam-libros">${g.ls.map(filaLibro).join("")}</div>`; }).join("");
  }
  if (k === "personas" || k === "lugares") {
    const xs = indice[k].filter((x) => x.pasajes.some((id) => ps.some((p) => p.id === id)));
    if (!xs.length) return vacio(k === "personas" ? "Todavía no hay personas en el índice" : "Todavía no hay lugares en el índice", "Aparecen a medida que se publican las fichas.");
    return `<div class="lam-nombres">${xs.map((x) => `<a class="lam-nombre" href="#/lampara/${k === "personas" ? "persona" : "lugar"}/${esc(x.id)}"><b>${esc(x.n)}</b><span class="xs muted">${x.pasajes.length} ${x.pasajes.length === 1 ? "pasaje" : "pasajes"}</span></a>`).join("")}</div>`;
  }
  // guardados
  const f = favs().map((key) => { const [t, id] = key.split(":"); return t === "l" ? ["l", libroDe(id)] : ["p", indice.pasajes.find((p) => p.id === id)]; })
    .filter(([t, x]) => visible(t === "l" ? "libro" : "pasaje", x));
  if (!f.length) return vacio("Aún no guardas nada", "Toca «Guardar» en una ficha y quedará aquí, en este teléfono, también sin conexión.");
  return `<div class="lam-grid">${f.map(([t, x]) => (t === "l" ? `<a class="card lam-card" href="#/lampara/libro/${esc(x.id)}"><span class="lam-card-ref">Libro</span><strong>${esc(x.n)}</strong><span class="lam-card-f">${esc(x.resumen)}</span></a>` : tarjetaPasaje(x))).join("")}</div>`;
}

function resultados(q) {
  const r = buscar(q);
  let h = "";
  if (r.cita) {
    const l = libroDe(r.cita.libro);
    const ab = (/^\d/.test(l.id) ? l.abr.find((x) => / /.test(x)) : "") || l.abr[0];
    const ref = `${ab.replace(/[a-zñ]/, (c) => c.toUpperCase())} ${r.cita.cap}${r.cita.v1 ? "," + r.cita.v1 + (r.cita.v2 !== r.cita.v1 ? "-" + r.cita.v2 : "") : ""}`;
    h += `<div class="card lam-cita"><span class="lam-card-ref">${esc(l.n)}</span><strong>${esc(ref)}</strong>
      ${r.cita.cap > l.cap ? `<p class="small muted">${esc(l.n)} tiene ${l.cap} capítulos.</p>` : `<a class="btn btn-soft btn-sm" href="${esc(capUrl(l.id, r.cita.cap))}" target="_blank" rel="noopener">Leer en ${esc(BIBLIA.n)} ${icon("arrowR")}</a>`}</div>`;
  }
  if (r.cita && !r.pasajes.length && r.cita.cap <= libroDe(r.cita.libro).cap)
    h += `<a class="btn btn-primary btn-sm lam-estudiar" href="#/lampara/cita/${encodeURIComponent(q.trim())}">${LAMP} Estudiar esta cita</a>`;
  if (r.vida.length) h = `<h2 class="lam-res-h">Para tu vida</h2><div class="lam-sits">${r.vida.map(tarjetaSit).join("")}</div>` + h;
  if (r.pasajes.length) h += `<h2 class="lam-res-h">Fichas de pasaje</h2><div class="lam-grid">${r.pasajes.map(tarjetaPasaje).join("")}</div>`;
  else if (r.cita) h += `<p class="small muted">Este pasaje todavía no tiene ficha completa; el estudio breve les ayuda a rezarlo igual.</p>`;
  if (r.libros.length) h += `<h2 class="lam-res-h">Libros</h2><div class="lam-libros">${r.libros.map(filaLibro).join("")}</div>`;
  for (const [k, t] of [["personas", "Personas"], ["lugares", "Lugares"]]) if (r[k].length)
    h += `<h2 class="lam-res-h">${t}</h2><div class="lam-nombres">${r[k].map((x) => `<a class="lam-nombre" href="#/lampara/${k === "personas" ? "persona" : "lugar"}/${esc(x.id)}"><b>${esc(x.n)}</b></a>`).join("")}</div>`;
  return h || vacio("No encontramos nada con esa búsqueda", "Prueba con una cita (por ejemplo, Lc 1,38), un tema como «conversión» o un nombre como «María».");
}

// Ficha (visible) que corresponde a una cita litúrgica, o null.
function fichaDe(cita) {
  const c = rangos(cita); if (!c || !indice) return null;
  const p = indice.pasajes.find((x) => x.libro === c.libro && x.cap === c.cap && x.vv[0][0] === c.vv[0][0]);
  return p && visible("pasaje", p) ? p : null;
}
// Lectio divina para cualquier Evangelio sin ficha completa: se guía con la frase del día.
function lectioDelDia(dia) {
  const f = dia.frase ? `«${dia.frase}»` : "la frase que más les llame la atención";
  return {
    leer: `Lean el Evangelio completo, despacio. Después vuelvan a esta frase: ${f}. Léanla dos o tres veces.`,
    meditar: "¿Qué palabra o gesto de Jesús me llama la atención hoy? ¿Qué tiene que ver con lo que estoy viviendo?",
    orar: "Díganle a Jesús, con sus propias palabras, lo que despertó en ustedes este Evangelio: gracias, perdón o una petición.",
    contemplar: "Quédense un minuto en silencio, repitiendo la frase al ritmo de la respiración.",
    actuar: "Elijan un gesto pequeño y concreto para hoy que nazca de esta Palabra.",
  };
}
const PASOS = [["leer", "Leer", "¿Qué dice el texto?"], ["meditar", "Meditar", "¿Qué me dice a mí?"], ["orar", "Orar", "¿Qué le digo a Dios?"], ["contemplar", "Contemplar", "Quedarse con Él"], ["actuar", "Actuar", "¿Qué voy a hacer?"]];
const lectioHTML = (o) => `<ol class="lam-lectio">${PASOS.filter(([k]) => o[k]).map(([k, t, s]) => `<li><b>${t}</b> <span class="xs muted">${s}</span><p>${esc(o[k])}</p></li>`).join("")}</ol>`;

// Estudio del día (#/lampara/hoy): la ficha completa si existe; si no, un estudio armado con piezas ya publicadas.
export function viewHoy() {
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    const { cita, dia, p } = await fichaDeHoy();
    if (!el.isConnected) return;
    if (!cita) { el.innerHTML = noDisponible("No encontramos el Evangelio de hoy. Revisa tu conexión."); return; }
    if (p) { const f = await pasaje(p.id); if (f && el.isConnected) { el.innerHTML = fichaPasaje(f); return; } }
    el.innerHTML = estudioDelDia(dia);
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}
function estudioDelDia(dia) {
  const c = parseCita(dia.cita), l = c && libroDe(c.libro);
  return `<article class="lam-ficha">
    <header class="lam-f-head"><span class="eyebrow">Lámpara · estudio del día</span>
      <h1><span class="lam-ref">${esc(dia.cita)}</span> ${esc(dia.titulo || "El Evangelio de hoy")}</h1></header>
    ${dia.frase ? `<blockquote class="lam-frase"><p>«${esc(dia.frase)}»</p><cite>${esc(dia.cita)} · ${esc(BIBLIA.n)}</cite></blockquote>` : ""}
    <div class="row-wrap lam-acc no-print">
      <a class="btn btn-soft btn-sm" href="${esc(c ? capUrl(c.libro, c.cap) : BIBLIA.url)}" target="_blank" rel="noopener">${icon("book")} Leer el Evangelio completo</a>
      <button class="btn btn-ghost btn-sm" data-action="lamPdf">${icon("dl")} PDF</button>
    </div>
    <p class="xs muted lam-biblia">Este pasaje todavía no tiene ficha completa. Aquí tienen lo esencial para rezarlo hoy.</p>
    ${l ? sec("texto", `El libro: ${esc(l.n)}`, `<p>${esc(l.resumen)}</p><dl class="lam-datos"><div class="lam-dato"><dt>Autor</dt><dd>${esc(l.autor)}</dd></div><div class="lam-dato"><dt>Para quiénes escribió</dt><dd>${esc(l.dest)}</dd></div><div class="lam-dato"><dt>Contexto</dt><dd>${esc(l.contexto)}</dd></div></dl>
      <p class="no-print"><a href="#/lampara/libro/${esc(l.id)}">Ver la ficha del libro ${icon("arrowR")}</a></p>`) : ""}
    ${sec("invita", "Para orar", `<p class="xs muted">Con los pasos de la lectio divina.</p>${lectioHTML(lectioDelDia(dia))}`)}
    ${sec("invita", "Para compartir en grupo", `<p class="lam-preg">¿Qué nos dice hoy este Evangelio como grupo, y qué podríamos hacer juntos con él?</p>`)}
  </article>`;
}

// La Palabra de hoy: si el Evangelio del día tiene ficha, arriba y con enlace a la Capilla.
async function fichaDeHoy() {
  const g = await fetchJSON("data/evangelio.json", 60 * 1000).catch(() => null);
  const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dia = (g && g.days && g.days[k]) || null, cita = dia && dia.cita;
  if (!cita || !(await cargar())) return { cita: cita || "", dia };
  return { cita, dia, p: fichaDe(cita) };
}
async function pintarHoy() {
  const box = document.getElementById("lamHoy"); if (!box) return;
  const { cita, dia, p } = await fichaDeHoy();
  if (!box.isConnected || !cita) return;
  box.innerHTML = p ? `<section class="lam-hoy"><span class="lam-hand">la Palabra de hoy</span>
      <a class="lam-hoy-ficha" href="#/lampara/${esc(p.id)}"><span class="lam-card-ref">${esc(p.ref)} ${borradorChip("pasaje", p)}</span><strong>${esc(p.titulo)}</strong>
      ${p.frase ? `<span class="lam-card-f">«${esc(p.frase.txt)}»</span>` : ""}</a>
      <div class="row-wrap" style="gap:8px"><a class="btn btn-primary btn-sm" href="#/lampara/${esc(p.id)}">Estudiar este Evangelio</a><a class="btn btn-ghost btn-sm" href="#/oracion">${icon("flame")} Ir a la Capilla</a></div></section>`
    : `<section class="lam-hoy"><span class="lam-hand">la Palabra de hoy</span>
      <a class="lam-hoy-ficha" href="#/lampara/hoy"><span class="lam-card-ref">${esc(cita)}</span><strong>${esc((dia && dia.titulo) || "El Evangelio de hoy")}</strong>
      ${dia && dia.frase ? `<span class="lam-card-f">«${esc(dia.frase)}»</span>` : ""}</a>
      <div class="row-wrap" style="gap:8px"><a class="btn btn-primary btn-sm" href="#/lampara/hoy">Estudiar este Evangelio</a><a class="btn btn-ghost btn-sm" href="#/oracion">${icon("flame")} Ir a la Capilla</a></div></section>`;
}
// Para la Capilla: ¿se muestra Lámpara? Sí, si hay alguna ficha revisada o si es el administrador.
export async function mostrar() {
  if (!(await cargar())) return false;
  return admin() || indice.pasajes.some((p) => revisada("pasaje", p)) || libros.libros.some((l) => revisada("libro", l));
}
// Para la Capilla: estudiar el Evangelio del día ahí mismo (lectio divina y lo esencial), con enlace a la ficha.
export async function capillaStudy(dia) {
  if (!dia || !dia.cita || !(await cargar())) return "";
  const p = fichaDe(dia.cita), f = p ? await pasaje(p.id) : null;
  const c = parseCita(dia.cita), l = c && libroDe(c.libro);
  const cuerpo = f
    ? `<p class="lam-cs-t"><b>${esc(f.titulo)}</b></p><p>${esc(f.resena)}</p>
       ${((f.exegesis && f.exegesis.palabras) || []).slice(0, 2).map((x) => `<p class="small"><b>${esc(x.p)}.</b> ${esc(x.nota)}</p>`).join("")}
       <h3>Para orar</h3>${lectioHTML(f.orar || lectioDelDia(dia))}
       ${f.pregunta ? `<p class="lam-preg small">${esc(f.pregunta)}</p>` : ""}
       <a class="btn btn-soft btn-sm" href="#/lampara/${esc(f.id)}">${LAMP} Ver la ficha completa</a>`
    : `${l ? `<p class="small"><b>${esc(l.n)}.</b> ${esc(l.resumen)}</p>` : ""}
       <h3>Para orar</h3>${lectioHTML(lectioDelDia(dia))}
       <a class="btn btn-soft btn-sm" href="#/lampara/hoy">${LAMP} Abrir el estudio del día</a>`;
  return `<details class="lam-capst"><summary>${LAMP} <span>Estudiar este Evangelio</span> <span class="xs muted">${f ? "con Lámpara" : "lectio divina"}</span></summary><div class="lam-capst-b">${cuerpo}</div></details>`;
}
export const LAMP = `<svg class="lam-ico" viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14.5c0-1.6 4-2.5 9-2.5s9 .9 9 2.5-3.2 4.5-9 4.5-9-2.9-9-4.5z"/><path d="M21 14.5 23 13"/><path d="M12 12V9.5"/><path d="M12 3.5c1.3 1.5 2 2.7 2 3.7a2 2 0 0 1-4 0c0-1 .7-2.2 2-3.7z"/></svg>`;

// Revisión (solo administrador): lo que falta revisar
function pintarRevision() {
  const box = document.getElementById("lamRev"); if (!box || !admin() || !indice) return;
  const bp = indice.pasajes.filter((p) => !revisada("pasaje", p)), bl = libros.libros.filter((l) => !revisada("libro", l));
  if (!bp.length && !bl.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<details class="card lam-rev"><summary><b>Para revisar</b> <span class="chip warn">${bp.length + bl.length} borradores</span></summary>
    <p class="small muted">Solo tú ves los borradores. Ábrelos, revísalos y toca «Aprobar» al final de cada ficha: desde ese momento la ven todos.</p>
    <h3 class="lam-grupo">Pasajes (${bp.length})</h3><div class="lam-libros">${bp.map((p) => `<a class="lam-libro" href="#/lampara/${esc(p.id)}"><b>${esc(p.ref)}</b><span class="xs muted">${esc(p.titulo)}</span></a>`).join("")}</div>
    <h3 class="lam-grupo">Libros (${bl.length})</h3><div class="lam-libros">${bl.map((l) => `<a class="lam-libro" href="#/lampara/libro/${esc(l.id)}"><b>${esc(l.n)}</b></a>`).join("")}</div></details>`;
}
function aprobarHTML(tipo, x) {
  if (!admin()) return "";
  const ok = revisada(tipo, x), fijo = x.estado === "revisado";
  return `<div class="card lam-aprobar no-print">${ok
    ? `<p class="small"><span class="chip ok">Revisada</span> ${fijo ? "Marcada como revisada en el archivo." : "La aprobaste en la app: ya la ven todos."}</p>${fijo ? "" : `<button class="btn btn-ghost btn-sm" data-action="lamAprobar" data-k="${tipo}:${esc(x.id)}" data-on="0">Volver a borrador</button>`}`
    : `<p class="small"><span class="chip warn">Borrador</span> Solo tú la ves. Si está bien, apruébala y la verán todos. Para corregir algo, anótalo y se cambia en el archivo.</p>
       <button class="btn btn-primary btn-sm" data-action="lamAprobar" data-k="${tipo}:${esc(x.id)}" data-on="1">${icon("check")} Aprobar</button>`}</div>`;
}

// ---------------------------------------------------------------------------
// Ficha de pasaje (#/lampara/<id>)
const noDisponible = (t) => `<div class="note">${t}</div><p><a class="btn btn-ghost btn-sm" href="#/lampara">${icon("left")} Lámpara</a></p>`;
const volver = `<nav class="ent-backs no-print is-top" aria-label="Volver"><a class="ent-back" href="#/lampara">${icon("left")} Lámpara</a><a class="ent-back is-sec" href="#/oracion">${icon("flame")} Capilla</a></nav>`;

export function viewPasaje(id) {
  if (id === "hoy") return viewHoy();
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    await cargar();
    const p = await pasaje(id);
    if (!el.isConnected) return;
    if (!p) { el.innerHTML = noDisponible("No pudimos abrir esta ficha. Si no tienes conexión, solo se pueden ver las que ya abriste antes."); return; }
    if (!visible("pasaje", p)) { el.innerHTML = noDisponible("Esta ficha todavía se está preparando."); return; }
    el.innerHTML = fichaPasaje(p);
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}

function fichaPasaje(p) {
  const l = libroDe(p.libro);
  const fav = esFav("p:" + p.id);
  const nom = (tipo, xs) => xs.map((x) => `<li><a href="#/lampara/${tipo}/${esc(x.id)}"><b>${esc(x.n)}</b></a> ${esc(x.nota)}</li>`).join("");
  const ex = p.exegesis || {};
  return `<article class="lam-ficha" data-id="${esc(p.id)}">
    <header class="lam-f-head">
      <span class="eyebrow">Lámpara · ficha de pasaje</span>
      <h1><span class="lam-ref">${esc(p.ref)}</span> ${esc(p.titulo)}</h1>
      <div class="row-wrap lam-chips">${borradorChip("pasaje", p)}${(p.liturgia || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
    </header>
    ${p.frase ? `<blockquote class="lam-frase"><p>«${esc(p.frase.txt)}»</p><cite>${esc(p.frase.ref)}${p.frase.aprox ? "" : ` · ${esc(BIBLIA.n)}`}</cite></blockquote>` : ""}
    <div class="row-wrap lam-acc no-print">
      <a class="btn btn-soft btn-sm" href="${esc(p.enlace || capUrl(p.libro, p.cap))}" target="_blank" rel="noopener">${icon("book")} Leer el pasaje completo</a>
      <button class="btn ${fav ? "btn-gold" : "btn-ghost"} btn-sm" data-action="lamFav" data-k="p:${esc(p.id)}" aria-pressed="${fav}">${icon("award")} ${fav ? "Guardada" : "Guardar"}</button>
      <button class="btn btn-ghost btn-sm" data-action="lamShare" data-id="${esc(p.id)}">${icon("send")} Compartir imagen</button>
      <button class="btn btn-ghost btn-sm" data-action="lamPdf">${icon("dl")} PDF</button>
    </div>
    <p class="xs muted lam-biblia">El texto bíblico se lee en ${esc(BIBLIA.n)}, la traducción en español publicada en vatican.va.</p>

    ${sec("texto", "Reseña", parrafos(p.resena))}
    ${(p.personas || []).length || (p.lugares || []).length ? sec("texto", "Personas y lugares", `
      ${(p.personas || []).length ? `<h3>Personas</h3><ul class="lam-ul">${nom("persona", p.personas)}</ul>` : ""}
      ${(p.lugares || []).length ? `<h3>Lugares</h3><ul class="lam-ul">${nom("lugar", p.lugares)}</ul>` : ""}`) : ""}
    ${sec("texto", "Para entender el texto", `
      ${(ex.palabras || []).length ? `<h3>Palabras clave</h3><dl class="lam-dl">${ex.palabras.map((x) => `<dt>${esc(x.p)}</dt><dd>${esc(x.nota)}</dd>`).join("")}</dl>` : ""}
      ${(ex.estructura || []).length ? `<h3>Cómo está armado</h3><ol class="lam-est">${ex.estructura.map((x) => `<li><span class="lam-vv">v. ${esc(x.vv)}</span> ${esc(x.t)}</li>`).join("")}</ol>` : ""}`)}
    ${p.teologico ? sec("iglesia", "Sentido teológico", `${parrafos(p.teologico.txt)}
      ${(p.teologico.ccc || []).length ? `<h3>En el Catecismo</h3><ul class="lam-ccc">${p.teologico.ccc.map((x) => `<li><b>CEC ${esc(x.n)}</b> ${esc(x.t)}</li>`).join("")}</ul>` : ""}`) : ""}
    ${p.espiritual ? sec("iglesia", "Sentido espiritual", `<p class="xs muted">Así lo ha leído la tradición de la Iglesia (Catecismo 115-118).</p>${parrafos(p.espiritual)}`) : ""}
    ${p.orar ? sec("invita", "Para orar", `<p class="xs muted">Con los pasos de la lectio divina.</p><ol class="lam-lectio">
      ${[["leer", "Leer", "¿Qué dice el texto?"], ["meditar", "Meditar", "¿Qué me dice a mí?"], ["orar", "Orar", "¿Qué le digo a Dios?"], ["contemplar", "Contemplar", "Quedarse con Él"], ["actuar", "Actuar", "¿Qué voy a hacer?"]]
        .filter(([k]) => p.orar[k]).map(([k, t, s]) => `<li><b>${t}</b> <span class="xs muted">${s}</span><p>${esc(p.orar[k])}</p></li>`).join("")}</ol>`) : ""}
    ${p.pregunta ? sec("invita", "Para compartir en grupo", `<p class="lam-preg">${esc(p.pregunta)}</p>`) : ""}
    <section class="lam-fuentes"><h2>Fuentes</h2><ul>${(p.fuentes || []).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
      <p class="xs muted">Cada ficha distingue lo que dice el texto, lo que enseña la Iglesia y lo que es una invitación personal. Se apoya en Dei Verbum 12 y en el Catecismo 109-119.</p></section>
    ${vida ? (() => { const xs = vida.situaciones.filter((x) => x.pasajes.includes(p.id)); return xs.length ? `<div class="no-print lam-en-vida"><span class="xs muted">También en «Para tu vida»:</span> ${xs.map((x) => `<a class="chip" href="#/lampara/vida/${esc(x.id)}">${esc(x.t)}</a>`).join(" ")}</div>` : ""; })() : ""}
    ${l && visible("libro", l) ? `<a class="card lam-card no-print" href="#/lampara/libro/${esc(l.id)}"><span class="lam-card-ref">Sobre el libro</span><strong>${esc(l.n)}</strong><span class="lam-card-f">${esc(l.resumen)}</span></a>` : ""}
    ${admin() && (p.revisar || []).length ? `<div class="note warn no-print"><b>Para revisar:</b><ul>${p.revisar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    ${aprobarHTML("pasaje", p)}
  </article>`;
}

// ---------------------------------------------------------------------------
// Situación de «Para tu vida» (#/lampara/vida/<id>)
function ayudaHTML() {
  const a = vida && vida.ayuda; if (!a) return "";
  return `<aside class="lam-ayuda"><strong>${esc(a.titulo)}</strong><p>${esc(a.texto)}</p>
    <ul>${a.lineas.map((x) => `<li><a href="tel:${esc(x.tel.replace(/\s/g, ""))}"><b>${esc(x.tel)}</b></a> ${esc(x.n)} <span class="xs muted">(${esc(x.nota)})</span></li>`).join("")}</ul></aside>`;
}
export function viewVida(id) {
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    await cargar();
    const x = vida && vida.situaciones.find((y) => y.id === id);
    if (!el.isConnected) return;
    if (!x || !sitVisible(x)) { el.innerHTML = noDisponible("No encontramos esta página."); return; }
    const ps = x.pasajes.map((pid) => indice.pasajes.find((p) => p.id === pid)).filter((p) => p && visible("pasaje", p));
    const otras = vida.situaciones.filter((y) => y.id !== x.id && y.grupo === x.grupo && sitVisible(y));
    el.innerHTML = `<article class="lam-ficha lam-vida-one">
      <header class="lam-f-head"><span class="eyebrow">Lámpara · para tu vida</span><h1>${esc(x.t)}</h1><p class="lam-gancho">${esc(x.gancho)}</p></header>
      <p class="lam-resumen">${esc(x.intro)}</p>
      ${x.ayuda ? ayudaHTML() : ""}
      <h2 class="lam-res-h">La Palabra para este momento</h2><div class="lam-grid">${ps.map(tarjetaPasaje).join("")}</div>
      ${sec("invita", "Para rezar", `<p class="lam-preg">${esc(x.oracion)}</p>`)}
      ${sec("invita", "Un paso para hoy", `<p>${esc(x.paso)}</p>`)}
      ${sec("invita", "Para compartir en grupo", `<p class="lam-preg">${esc(x.pregunta)}</p>`)}
      ${otras.length ? `<div class="no-print"><h3 class="lam-grupo">Otras situaciones</h3><div class="lam-sits">${otras.map(tarjetaSit).join("")}</div></div>` : ""}
    </article>`;
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}
// Estudio breve de cualquier cita (#/lampara/cita/<texto>)
export function viewCita(q) {
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    await cargar();
    let txt = q || ""; try { txt = decodeURIComponent(txt); } catch {}
    const c = parseCita(txt), l = c && libroDe(c.libro);
    if (!el.isConnected) return;
    if (!c || !l || c.cap > l.cap) { el.innerHTML = noDisponible("No reconocimos esa cita. Prueba, por ejemplo, con «Rom 8,28»."); return; }
    const p = indice.pasajes.find((x) => contiene(x, c) && visible("pasaje", x));
    if (p) { const f = await pasaje(p.id); if (f && el.isConnected) { el.innerHTML = fichaPasaje(f); return; } }
    const ab = (/^\d/.test(l.id) ? l.abr.find((x) => / /.test(x)) : "") || l.abr[0];
    const ref = `${ab.replace(/[a-zñ]/, (m) => m.toUpperCase())} ${c.cap}${c.v1 ? "," + c.v1 + (c.v2 !== c.v1 ? "-" + c.v2 : "") : ""}`;
    el.innerHTML = estudioDelDia({ cita: ref, titulo: `${l.n}, capítulo ${c.cap}`, frase: "" }).replace("estudio del día", "estudio breve")
      .replace("Leer el Evangelio completo", "Leer el capítulo completo").replace("para rezarlo hoy", "para rezarlo").replace("Lean el Evangelio completo", "Lean el pasaje completo").replaceAll("este Evangelio", "esta Palabra");
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}

// ---------------------------------------------------------------------------
// Ficha de libro (#/lampara/libro/<id>)
export function viewLibro(id) {
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    await cargar();
    const l = libroDe(id);
    if (!el.isConnected) return;
    if (!l) { el.innerHTML = noDisponible("No pudimos abrir esta ficha. Revisa tu conexión."); return; }
    if (!visible("libro", l)) { el.innerHTML = noDisponible("Esta ficha todavía se está preparando."); return; }
    const fav = esFav("l:" + l.id);
    const ps = indice.pasajes.filter((p) => p.libro === l.id && visible("pasaje", p));
    const dato = (t, v) => `<div class="lam-dato"><dt>${t}</dt><dd>${esc(v)}</dd></div>`;
    el.innerHTML = `<article class="lam-ficha" data-id="${esc(l.id)}">
      <header class="lam-f-head"><span class="eyebrow">Lámpara · ${esc(l.t)}</span>
        <h1>${esc(l.n)}</h1>
        <div class="row-wrap lam-chips">${borradorChip("libro", l)}<span class="chip">${esc(l.g)}</span><span class="chip">${l.cap} ${l.cap === 1 ? "capítulo" : "capítulos"}</span><span class="chip">Abreviatura: ${esc(l.abr[0])}</span></div></header>
      <p class="lam-resumen">${esc(l.resumen)}</p>
      <div class="row-wrap lam-acc no-print">
        <a class="btn btn-soft btn-sm" href="${esc(capUrl(l.id, 1))}" target="_blank" rel="noopener">${icon("book")} Leer en ${esc(BIBLIA.n)}</a>
        <button class="btn ${fav ? "btn-gold" : "btn-ghost"} btn-sm" data-action="lamFav" data-k="l:${esc(l.id)}" aria-pressed="${fav}">${icon("award")} ${fav ? "Guardado" : "Guardar"}</button>
        <button class="btn btn-ghost btn-sm" data-action="lamPdf">${icon("dl")} PDF</button>
      </div>
      ${sec("texto", "El libro", `<dl class="lam-datos">${dato("Autor", l.autor)}${dato("Fecha aproximada", l.fecha)}${dato("Destinatarios", l.dest)}${dato("Género literario", l.genero)}${dato("Contexto histórico", l.contexto)}</dl>
        <p class="xs muted">Conocer el género literario ayuda a entender lo que el autor quiso decir y lo que Dios quiso comunicar por medio de él (Dei Verbum 12).</p>`)}
      ${ps.length ? `<h2 class="lam-res-h">Fichas de pasaje de ${esc(l.n)}</h2><div class="lam-grid">${ps.map(tarjetaPasaje).join("")}</div>` : ""}
      <section class="lam-fuentes"><h2>Fuentes</h2><ul>${(l.fuentes || []).map((f) => `<li>${esc(f)}</li>`).join("")}</ul></section>
      ${aprobarHTML("libro", l)}
    </article>`;
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}

// ---------------------------------------------------------------------------
// Persona o lugar (#/lampara/persona/<id>, #/lampara/lugar/<id>)
export function viewNombre(tipo, id) {
  ctx.onAfterRender(async () => {
    const el = document.getElementById("lamOne"); if (!el) return;
    await cargar();
    const x = indice && indice[tipo === "persona" ? "personas" : "lugares"].find((y) => y.id === id);
    const ps = x ? indice.pasajes.filter((p) => x.pasajes.includes(p.id) && visible("pasaje", p)) : [];
    if (!el.isConnected) return;
    if (!x || !ps.length) { el.innerHTML = noDisponible("No encontramos esta ficha."); return; }
    el.innerHTML = `<header class="lam-f-head"><span class="eyebrow">Lámpara · ${tipo === "persona" ? "persona" : "lugar"}</span><h1>${esc(x.n)}</h1></header>
      <p class="lam-resumen">${esc(x.nota)}</p>
      <h2 class="lam-res-h">Aparece en</h2><div class="lam-grid">${ps.map(tarjetaPasaje).join("")}</div>`;
  });
  return `${volver}<div id="lamOne" class="lam-one"><p class="muted small">Cargando…</p></div>`;
}

// ---------------------------------------------------------------------------
// Imagen vertical para estados de WhatsApp e Instagram
async function imagen(p) {
  const E = await import("./estudio.js");
  await E.ready();
  const d = { kicker: "Lámpara", hand: p.frase.ref, title: marcar(p.frase.txt), sub: p.frase.aprox ? p.ref : `${p.ref} · ${BIBLIA.n}`, ill: "biblia",
    qr: `${APP}#/lampara/${p.id}`, qrLabel: "estúdialo en agAPPe" };
  await E.preload(E.illsFor("noche", d));
  const cv = document.createElement("canvas"); cv.width = 1080; cv.height = 1920;
  E.piece(cv.getContext("2d"), 1080, 1920, "noche", d);
  return new Promise((ok) => cv.toBlob(ok, "image/png"));
}
// Resalta la palabra más larga de la frase (el motor de piezas marca lo que va entre asteriscos).
function marcar(t) {
  const ws = t.replace(/[«»"".,:;]/g, "").split(/\s+/);
  const w = ws.reduce((a, b) => (b.length > a.length ? b : a), "");
  return w ? t.replace(w, `*${w}*`) : t;
}

function registerActions() {
  const A = ctx.actions;
  A.lamPest = (el) => { pest = el.dataset.p; pintar(); };
  A.lamFav = (el) => {
    const on = toggleFav(el.dataset.k), lib = el.dataset.k.startsWith("l:");
    el.classList.toggle("btn-gold", on); el.classList.toggle("btn-ghost", !on); el.setAttribute("aria-pressed", on);
    el.innerHTML = `${icon("award")} ${on ? (lib ? "Guardado" : "Guardada") : "Guardar"}`;
    toast(on ? "Guardado en este teléfono. Lo encuentras en Lámpara → Guardados." : "Quitado de tus guardados.", "ok");
  };
  A.lamShare = async (el) => {
    const p = await pasaje(el.dataset.id); if (!p || !p.frase) return;
    el.disabled = true;
    const blob = await imagen(p).catch(() => null);
    el.disabled = false;
    if (!blob) return toast("No se pudo crear la imagen.", "");
    const name = `agAPPe-lampara-${p.id}.png`, text = `«${p.frase.txt}» (${p.frase.ref})\n\nEstúdialo y rézalo en Lámpara, de agAPPe 👉 ${APP}#/lampara/${p.id}`;
    try {
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(text); } catch {}
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Imagen guardada y texto copiado. Súbela a tu estado.", "ok", 5000);
  };
  // PDF: la ficha sola, con la hoja de impresión (en el teléfono, «Guardar como PDF»)
  A.lamPdf = () => {
    const f = document.querySelector(".lam-ficha"); if (!f) return;
    const h = f.querySelector("h1"), t = document.title;
    document.title = `Lámpara - ${h ? h.textContent.trim() : "ficha"}`;
    document.body.classList.add("lam-print");
    const fin = () => { document.body.classList.remove("lam-print"); document.title = t; window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin);
    setTimeout(() => { window.print(); setTimeout(fin, 1500); }, 50);
  };
  A.lamAprobar = async (el) => {
    const k = el.dataset.k, on = el.dataset.on === "1";
    const next = { ...(cfg || {}), revisados: { ...((cfg && cfg.revisados) || {}) } };
    if (on) next.revisados[k] = new Date().toISOString().slice(0, 10); else delete next.revisados[k];
    el.disabled = true;
    try { await ctx.cloud.saveLamparaCfg(next); cfg = next; try { localStorage.setItem("agape_lampara_cfg", JSON.stringify(next)); } catch {}
      toast(on ? "Aprobada: ya la ven todos." : "Volvió a borrador.", "ok"); ctx.render(); }
    catch { el.disabled = false; toast("No se pudo guardar. Revisa tu conexión.", ""); }
  };
  let tq = 0;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "lamQ") return;
    clearTimeout(tq); tq = setTimeout(() => { consulta = e.target.value; pintar(); }, 180);
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "lamSearch") return;
    e.preventDefault(); consulta = document.getElementById("lamQ").value; pintar();
    document.getElementById("lamQ").blur();
  });
}
