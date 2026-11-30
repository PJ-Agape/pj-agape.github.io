// Los Mandamientos, un regalo para la vida (#/mandamientos), en Recursos → Oración.
// No como lista de prohibiciones, sino como camino de libertad (Ex 20,2; Catecismo 2052-2557).
// Texto en data/mandamientos.json; la infografía para compartir es img/mandamientos/infografia.jpg.

import { esc, icon, toast, fetchJSON } from "./util.js";

let ctx = null;
export function setup(c) { ctx = c; registerActions(); }

const IMG = "img/mandamientos/infografia.jpg";
const COLORES = ["#f4562a", "#3d6bf0", "#ffc93c", "#1e1f3b"];

export function view() {
  ctx.onAfterRender(async () => {
    const box = document.getElementById("manBody"); if (!box) return;
    const d = await fetchJSON("data/mandamientos.json", 60 * 60 * 1000).catch(() => null);
    if (!box.isConnected) return;
    if (!d) { box.innerHTML = `<div class="note">No se pudo abrir. Revisa tu conexión.</div>`; return; }
    box.innerHTML = `
      <p class="man-intro">${esc(d.intro)}</p>
      <div class="row-wrap man-acc">
        <button class="btn btn-primary btn-sm" data-action="manShare">${icon("send")} Compartir la infografía</button>
        <a class="btn btn-ghost btn-sm" href="${IMG}" download="Los-Diez-Mandamientos-agAPPe.jpg">${icon("dl")} Descargarla</a>
      </div>
      <ol class="man-list">${d.lista.map((x, i) => `
        <li class="man-it" style="--mc:${COLORES[i % 4]}">
          <span class="man-n" aria-hidden="true">${x.n}</span>
          <div><h2>${esc(x.regalo)}</h2><p class="man-m">${esc(x.m)}</p>
          <p>${esc(x.texto)}</p><p class="man-preg">${esc(x.pregunta)}</p></div>
        </li>`).join("")}</ol>
      <section class="man-cierre"><p>${esc(d.cierre)}</p></section>
      <p class="xs muted">Fuentes: ${d.fuentes.map(esc).join(" · ")}.</p>
      <a class="card man-img" href="${IMG}" target="_blank" rel="noopener"><img src="${IMG}" alt="Infografía: Los Diez Mandamientos, un regalo para la vida" loading="lazy"></a>`;
  });
  return `<nav class="ent-backs is-top" aria-label="Volver"><a class="ent-back" href="#/recursos?f=oracion">${icon("left")} Recursos</a></nav>
    <header class="page-head man-head"><span class="eyebrow">un regalo para la vida</span><h1>Los Diez <em>Mandamientos</em></h1>
      <p>Diez caminos de libertad, explicados en simple y con una pregunta para la vida.</p></header>
    <div id="manBody"><p class="muted small">Cargando…</p></div>`;
}

function registerActions() {
  ctx.actions.manShare = async (el) => {
    el.disabled = true;
    try {
      const blob = await fetch(IMG).then((r) => r.blob());
      const file = new File([blob], "Los-Diez-Mandamientos-agAPPe.jpg", { type: "image/jpeg" });
      const text = "Los Diez Mandamientos, un regalo para la vida. Míralos en agAPPe 👉 https://pj-agape.github.io/#/mandamientos";
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text });
      else {
        const a = document.createElement("a"); a.href = IMG; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        try { await navigator.clipboard.writeText(text); } catch {}
        toast("Imagen descargada y texto copiado. Compártela donde quieras.", "ok", 5000);
      }
    } catch (e) { if (!e || e.name !== "AbortError") toast("No se pudo compartir la imagen.", ""); }
    el.disabled = false;
  };
}
