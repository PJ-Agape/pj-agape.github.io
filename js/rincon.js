// Tu rincón (#/rincon): oración diaria para quien coordina y acompaña. Solo lo ve el administrador.
// El texto del día viene de data/rincon.json; el Evangelio, de data/evangelio.json.
// Las notas personales se guardan solo en este teléfono (no se suben a ningún lado) y se pueden descargar.

import { esc, icon, toast, fetchJSON } from "./util.js";

let ctx = null; // { actions, onAfterRender, cloud }
export function setup(c) { ctx = c; registerActions(); }

const NOTAS = "agape_rincon_notas";
const notas = () => { try { return JSON.parse(localStorage.getItem(NOTAS) || "{}"); } catch { return {}; } };
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fechaLarga = (iso) => { const s = new Date(iso + "T12:00:00").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" }); return s.charAt(0).toUpperCase() + s.slice(1); };
export const esAdmin = () => !!(ctx && ctx.cloud.enabled && ctx.cloud.state().isAdmin);

export function view() {
  if (!esAdmin()) return `<div class="note">Este es un espacio personal del coordinador.</div><p><a class="btn btn-ghost btn-sm" href="#/oracion">${icon("left")} Capilla</a></p>`;
  ctx.onAfterRender(pintar);
  return `<nav class="ent-backs is-top" aria-label="Volver"><a class="ent-back" href="#/oracion">${icon("left")} Capilla</a></nav>
    <header class="page-head rin-head"><span class="eyebrow">solo para ti</span><h1>Tu <em>rincón</em></h1>
      <p>Un momento al día para el que acompaña: la Palabra, una pregunta y un lugar para anotar lo que Dios te va diciendo. Nadie más ve esta página ni tus notas.</p></header>
    <div id="rinBody"><p class="muted small">Cargando…</p></div>`;
}

async function pintar() {
  const box = document.getElementById("rinBody"); if (!box) return;
  const [r, ev] = await Promise.all([fetchJSON("data/rincon.json", 30 * 60 * 1000).catch(() => null), fetchJSON("data/evangelio.json", 60 * 1000).catch(() => null)]);
  if (!box.isConnected) return;
  const hoy = hoyISO(), dias = (r && r.dias) || {};
  const claves = Object.keys(dias).sort();
  // El texto de hoy; si no hay, el último anterior (y si el tiempo aún no empieza, el primero)
  const k = dias[hoy] ? hoy : claves.filter((x) => x <= hoy).pop() || claves[0];
  const d = k && dias[k], g = ev && ev.days && ev.days[hoy];
  const n = notas();
  const pasadas = Object.keys(n).filter((x) => x !== hoy && n[x]).sort().reverse();
  box.innerHTML = `
    <p class="rin-fecha">${esc(fechaLarga(hoy))}${r && r.tiempo ? ` · ${esc(r.tiempo)}` : ""}</p>
    ${g ? `<a class="rin-ev" href="#/lampara/hoy"><span class="lam-card-ref">${esc(g.cita)}</span>${g.frase ? `<span class="rin-frase">«${esc(g.frase)}»</span>` : ""}<span class="xs muted">Estudiarlo en Lámpara ${icon("arrowR")}</span></a>` : ""}
    ${d ? `<article class="rin-dia">
      <h2>${esc(d.titulo)}</h2>
      <p>${esc(d.para_ti)}</p>
      <p class="rin-preg">${esc(d.pregunta)}</p>
      <p class="rin-orar">${esc(d.oracion)}</p>
    </article>` : `<div class="note">Este tiempo terminó. Pronto vendrá el siguiente.</div>`}
    <section class="rin-notas">
      <label for="rinNota"><b>Lo que Dios me dice hoy</b> <span class="xs muted">Se guarda solo en este teléfono</span></label>
      <textarea id="rinNota" class="input" rows="5" placeholder="Escribe con libertad. Nadie más lo va a leer.">${esc(n[hoy] || "")}</textarea>
      <div class="row-wrap" style="gap:8px"><span id="rinOk" class="xs muted"></span><button class="btn btn-ghost btn-sm" data-action="rinBajar">${icon("dl")} Descargar mis notas</button></div>
    </section>
    ${pasadas.length ? `<details class="rin-pasadas"><summary>Mis notas anteriores (${pasadas.length})</summary>
      ${pasadas.map((x) => `<div class="rin-pas"><b>${esc(fechaLarga(x))}</b>${dias[x] ? ` · <span class="muted">${esc(dias[x].titulo)}</span>` : ""}<p>${esc(n[x]).replace(/\n/g, "<br>")}</p></div>`).join("")}</details>` : ""}`;
}

function registerActions() {
  let t = 0;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "rinNota") return;
    clearTimeout(t);
    t = setTimeout(() => {
      const n = notas(), v = e.target.value.trim();
      if (v) n[hoyISO()] = e.target.value; else delete n[hoyISO()];
      try { localStorage.setItem(NOTAS, JSON.stringify(n)); const ok = document.getElementById("rinOk"); if (ok) ok.textContent = "Guardado"; }
      catch { toast("No se pudo guardar en este teléfono.", ""); }
    }, 500);
  });
  ctx.actions.rinBajar = () => {
    const n = notas(), ks = Object.keys(n).sort();
    if (!ks.length) return toast("Aún no tienes notas.", "");
    const txt = ks.map((k) => `${fechaLarga(k)}\n${n[k]}\n`).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
    a.download = `mi-rincon-${hoyISO()}.txt`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
}

// Acceso desde la Capilla (solo administrador)
export function capillaCard() {
  if (!esAdmin()) return "";
  return `<a class="rin-acceso" href="#/rincon"><span class="lam-hand">solo para ti</span><strong>Tu rincón</strong><span class="xs muted">Un momento de oración para el que acompaña</span></a>`;
}
