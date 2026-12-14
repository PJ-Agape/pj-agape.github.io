// Podcast Ágape: el espacio para los episodios (Spotify, YouTube u otra plataforma).
// Mientras no hay episodios ni programa se muestra como «Próximamente». Los administradores agregan
// episodios y el enlace del programa desde esta misma página (se guarda en content/podcast).
// Si en la nube no hay datos todavía, se usan los de DEF (el programa en Spotify).
import { esc, icon, toast } from "./util.js";
import { okUrl, ytId } from "./portada.js";

let ctx = null; // { actions, render, onAfterRender, cloud }
export function setup(c) { ctx = c; registerActions(); }
const $ = (s, r = document) => r.querySelector(s);
const st = () => ctx.cloud.state();

const CACHE = "agape_podcast_v1";
let data = null; // { name, intro, channel, episodes: [{ id, title, url, date, desc }] }
try { data = JSON.parse(localStorage.getItem(CACHE) || "null"); } catch { data = null; }
// Programa publicado en Spotify for Creators (dic 2026). Se usa mientras no exista content/podcast.
const DEF = {
  name: "Amor que conecta en historias que transforman",
  intro: "El programa de la Pastoral Juvenil Ágape. En cada episodio conversamos con un matrimonio católico sobre cómo se vive la fe en el día a día de una familia: sus historias, sus tradiciones y lo que han aprendido en el camino. Se emite primero en Radio San Miguel de Yungay.",
  channel: "https://open.spotify.com/show/4pQMl0dFJcSu8wU8EsKrM8", cover: "img/podcast/programa.webp",
  episodes: [
    { id: "ep2", hidden: true, title: "Adviento: preparar la Navidad en familia, con Sofía y Nelson", url: "https://open.spotify.com/episode/1JTCQOA7TrFqX2BTDiIkuJ", date: "2026-12-14", cover: "img/podcast/ep2-adviento.webp",
      desc: "¿Cómo se prepara una familia para la Navidad sin que se la lleve el apuro de diciembre? Sofía y Nelson nos cuentan qué significa para ellos esperar al Señor." },
    { id: "ep1", title: "Mes de María en familia, con Manuel y María Elena", url: "https://open.spotify.com/episode/5B8fuRAbjzkXrCSgBAWbMW", date: "2026-12-13", cover: "img/podcast/ep1-mes-de-maria.webp",
      desc: "Manuel y María Elena nos cuentan la historia de su familia, sus recuerdos del Mes de María desde niños y cómo lo viven hoy en su casa." },
  ],
};
// Sin documento en la nube, getPodcast devuelve {}: en ese caso (o sin episodios ni programa) se usa DEF.
const vacio = (d) => !d || (!(d.episodes || []).length && !d.channel);
const D = () => ({ name: "", intro: "", channel: "", episodes: [], ...(vacio(data) ? DEF : data) });
// Los episodios ocultos solo los ven los administradores (marcados «Oculto»).
const episodes = () => (D().episodes || []).filter((e) => e && e.title && okUrl(e.url) && (!e.hidden || st().isAdmin)).sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))); // del más antiguo al más reciente
// Spotify: open.spotify.com/show/ID o /episode/ID → { t, id } para el reproductor incrustado.
function sp(u) {
  try { const x = new URL(u); if (!/(^|\.)spotify\.com$/.test(x.hostname)) return null;
    const m = x.pathname.match(/\/(show|episode)\/([A-Za-z0-9]{10,})/); return m ? { t: m[1], id: m[2] } : null; } catch { return null; }
}
// El reproductor del programa completo solo se usa si no hay episodios cargados: con episodios, mandan las tarjetas
// (así un episodio ya subido a Spotify no se escucha antes de liberarlo aquí).
const spShow = () => { const s = sp(D().channel); return s && s.t === "show" && !(D().episodes || []).length ? s : null; };
export const hasEpisodes = () => episodes().length > 0 || !!spShow();

async function load() {
  if (!ctx.cloud.getPodcast) return false;
  const d = await ctx.cloud.getPodcast(); if (!d) return false;
  const changed = JSON.stringify(d) !== JSON.stringify(data || {});
  data = d; try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch { /* */ }
  return changed;
}
// Tarjeta de Hoy: el último episodio liberado (para todos), con una sola acción: escucharlo.
function homeHTML() {
  const eps = episodes().filter((e) => !e.hidden); if (!eps.length) return "";
  const e = eps[eps.length - 1], cover = /^img\/[\w/.-]+$/.test(e.cover || "") ? e.cover : "";
  return `<a class="pod-home" href="#/podcast?e=${esc(e.id)}">
    ${cover ? `<img src="${esc(cover)}" alt="" width="88" height="88" loading="lazy">` : `<span class="pod-mic" aria-hidden="true">${MIC}</span>`}
    <span class="pod-home-t"><span class="pod-kicker">${MIC} Podcast · ${eps.length > 1 ? "Nuevo episodio" : "Primer episodio"}</span>
      <strong>${esc(e.title)}</strong><span class="pod-home-go">Escuchar ▸</span></span></a>`;
}
export function paintHome() {
  const put = () => { const el = document.getElementById("podSlot"); if (el) el.innerHTML = homeHTML(); };
  put(); load().then((c) => { if (c) put(); }).catch(() => {});
}
// Para la franja de Inicio: refresca en silencio.
export function refreshQuiet(after) { load().then((c) => { if (c && after) after(); }).catch(() => {}); }

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fdate = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return ""; const [y, m, d] = s.split("-").map(Number); return `${d} ${MESES[m - 1]} ${y}`; };
const PLAT = { "spotify.com": "Spotify", "youtube.com": "YouTube", "youtu.be": "YouTube", "music.apple.com": "Apple Podcasts", "podcasts.apple.com": "Apple Podcasts", "ivoox.com": "iVoox", "soundcloud.com": "SoundCloud", "instagram.com": "Instagram", "facebook.com": "Facebook", "tiktok.com": "TikTok" };
const host = (u) => { try { const h = new URL(u).hostname.replace(/^www\.|^open\.|^m\./, ""); return PLAT[h] || PLAT[h.split(".").slice(-2).join(".")] || h; } catch { return ""; } };
export const MIC = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M8.5 21h7"/></svg>`;

// ---------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------
export function view(ep = "") {
  if (ep) { playing = ep; ctx.onAfterRender(() => document.getElementById("pod-" + ep)?.scrollIntoView({ block: "start", behavior: "smooth" })); }
  ctx.onAfterRender(() => load().then((c) => { if (c && location.hash.startsWith("#/podcast")) paint(); }));
  return `<div id="podRoot">${inner()}</div>`;
}
function paint() { const r = $("#podRoot"); if (r) r.innerHTML = inner(); }
function inner() {
  const d = D(), eps = episodes(), admin = st().isAdmin;
  const name = d.name || "Podcast Ágape", show = spShow(), live = eps.length || show;
  const cover = /^img\/[\w/.-]+$/.test(d.cover || "") ? d.cover : "";
  return `<header class="pod-hero">
      ${cover ? `<img class="pod-cover" src="${esc(cover)}" alt="" width="120" height="120">` : `<span class="pod-mic" aria-hidden="true">${MIC}</span>`}
      <div><span class="pod-kicker">${eps.length ? `Podcast Ágape · ${eps.length} episodio${eps.length > 1 ? "s" : ""}` : live ? "Podcast Ágape" : "Próximamente"}</span>
        <h1>${esc(name)}</h1>
        <p>${esc(d.intro || `Conversaciones de jóvenes para jóvenes: fe, vida, preguntas y lo que vivimos en comunidad.${live ? "" : " Muy pronto, el primer episodio."}`)}</p>
        ${okUrl(d.channel) && !sp(d.channel) ? `<a class="btn btn-gold" href="${esc(d.channel)}" target="_blank" rel="noopener">${icon("eye")} Ir al canal</a>` : ""}
      </div></header>
    ${admin ? `<div class="row-wrap pod-admin"><button class="btn btn-primary btn-sm" data-action="podEp">${icon("plus")} Agregar episodio</button>
      <button class="btn btn-soft btn-sm" data-action="podCfg">${icon("edit")} Datos del podcast</button></div>` : ""}
    ${eps.length ? `<div class="pod-list">${eps.map((e, i) => epHTML(e, i === eps.length - 1, admin, i === 0)).join("")}</div>
`
      : show ? `<div class="pod-show"><iframe src="https://open.spotify.com/embed/show/${show.id}?utm_source=generator" title="${esc(name)} en Spotify" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe></div>`
      : soonHTML()}`;
}
function soonHTML() {
  return `<section class="pod-soon">
    <h2>Estamos preparando el primer episodio</h2>
    <p>¿Tienes un tema que te gustaría escuchar, una pregunta o te animas a participar? Cuéntanos en el muro de la comunidad.</p>
    <a class="btn btn-soft" href="#/muro">${icon("chat")} Proponer un tema</a></section>`;
}
function epHTML(e, latest, admin, first) {
  const yt = ytId(e.url).replace(/[^\w-]/g, ""), s = sp(e.url);
  const open = (playing === e.id || (s && first && playing === null)) && (yt || s);
  const cover = /^img\/[\w/.-]+$/.test(e.cover || "") ? e.cover : "";
  if (s) return `<article class="pod-ep is-sp${latest ? " is-new" : ""}" id="pod-${esc(e.id)}">
    <button class="pod-thumb is-sq" data-action="podPlay" data-id="${esc(e.id)}" aria-label="Escuchar ${esc(e.title)}">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : MIC}<i class="car-link-play" aria-hidden="true"></i></button>
    <div class="pod-txt">
      ${e.hidden ? `<span class="pod-badge pod-off">Oculto: solo lo ven los administradores</span>` : latest ? `<span class="pod-badge">Último episodio</span>` : ""}
      <h3>${esc(e.title)}</h3>
      ${e.date ? `<small class="muted">${fdate(e.date)}</small>` : ""}
      ${e.desc ? `<p>${esc(e.desc)}</p>` : ""}
      <div class="row-wrap" style="gap:8px">${open ? "" : `<button class="btn btn-primary btn-sm" data-action="podPlay" data-id="${esc(e.id)}">Escuchar aquí</button>`}
        ${admin ? `<button class="pod-sw${e.hidden ? "" : " on"}" role="switch" aria-checked="${!e.hidden}" data-action="podToggle" data-id="${esc(e.id)}"><i aria-hidden="true"></i>${e.hidden ? "Oculto" : "Visible"}</button>` : ""}
        ${e.hidden ? "" : `<button class="btn btn-ghost btn-sm" data-action="podShare" data-id="${esc(e.id)}">Compartir</button>`}
        ${admin ? `<button class="btn btn-ghost btn-sm" data-action="podEp" data-id="${esc(e.id)}">${icon("edit")} Editar</button>` : ""}</div>
    </div>
    ${open ? `<div class="pod-sp"><iframe src="https://open.spotify.com/embed/${s.t}/${s.id}?utm_source=generator" title="${esc(e.title)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe></div>` : ""}</article>`;
  return `<article class="pod-ep${latest ? " is-new" : ""}">
    ${open ? `<div class="pod-frame"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0" title="${esc(e.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`
      : yt ? `<button class="pod-thumb" data-action="podPlay" data-id="${esc(e.id)}" aria-label="Reproducir ${esc(e.title)}"><img src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy"><i class="car-link-play" aria-hidden="true"></i></button>`
      : `<a class="pod-thumb is-link" href="${esc(e.url)}" target="_blank" rel="noopener" aria-label="Escuchar ${esc(e.title)}">${MIC}<small>${esc(host(e.url))}</small></a>`}
    <div class="pod-txt">
      ${latest ? `<span class="pod-badge">Último episodio</span>` : ""}
      <h3>${esc(e.title)}</h3>
      ${e.date ? `<small class="muted">${fdate(e.date)}</small>` : ""}
      ${e.desc ? `<p>${esc(e.desc)}</p>` : ""}
      <div class="row-wrap" style="gap:8px"><a class="btn btn-ghost btn-sm" href="${esc(e.url)}" target="_blank" rel="noopener">Abrir en ${esc(yt ? "YouTube" : host(e.url))} ↗</a>
        ${admin ? `<button class="btn btn-ghost btn-sm" data-action="podEp" data-id="${esc(e.id)}">${icon("edit")} Editar</button>` : ""}</div>
    </div></article>`;
}
let playing = null;
// Episodios con página de vista previa en /podcast/<id>/ (portada para WhatsApp). Al sumar uno, crear su carpeta e imagen.
const PAGINAS = ["ep1", "ep2"];

// ---------------------------------------------------------------------------
// Edición (administradores)
// ---------------------------------------------------------------------------
function dialog(html) {
  let d = document.getElementById("podDlg");
  if (!d) { d = document.createElement("dialog"); d.id = "podDlg"; d.className = "sheet"; document.body.appendChild(d); }
  d.innerHTML = html; d.showModal(); return d;
}
const foot = (del) => `<div class="sheet-foot">${del ? `<button type="button" class="btn btn-danger btn-sm" data-action="podDel" data-id="${esc(del)}">${icon("trash")} Borrar</button>` : ""}<span class="spacer"></span>
  <button type="button" class="btn btn-ghost" data-action="podClose">Cancelar</button><button class="btn btn-primary" type="submit">Guardar</button></div>`;
async function save(next, msg) {
  const prev = data; data = next;
  try { await ctx.cloud.savePodcast(next); try { localStorage.setItem(CACHE, JSON.stringify(next)); } catch { /* */ } toast(msg); }
  catch (e) { console.warn(e); data = prev; toast("No se pudo guardar. Revisa tu conexión.", ""); }
  document.getElementById("podDlg")?.close(); paint();
}
function registerActions() {
  const A = ctx.actions;
  A.podClose = () => document.getElementById("podDlg")?.close();
  A.podPlay = (el) => { playing = el.dataset.id; paint(); };
  // Interruptor de administradores: libera u oculta un episodio con un toque (p. ej., cuando la radio ya lo emitió).
  A.podToggle = (el) => {
    const d = D(), ep = (d.episodes || []).find((x) => x.id === el.dataset.id); if (!ep) return;
    const hidden = !ep.hidden;
    save({ ...d, episodes: d.episodes.map((x) => (x.id === ep.id ? { ...x, hidden } : x)) }, hidden ? "Episodio oculto" : "Episodio visible para todos");
  };
  // Compartir: el enlace lleva a agAPPe, al episodio con su reproductor abierto (se escucha en la app).
  A.podShare = async (el) => {
    const e = (D().episodes || []).find((x) => x.id === el.dataset.id); if (!e) return;
    // ep1, ep2…: página propia con la vista previa (portada) para WhatsApp; los demás, el enlace directo.
    const url = PAGINAS.includes(e.id) ? new URL(`podcast/${e.id}/`, location.href.split("#")[0]).href : `${location.origin}${location.pathname}#/podcast?e=${encodeURIComponent(e.id)}`;
    const text = `Escucha «${e.title}», del podcast «${D().name || "Podcast Ágape"}» de la Pastoral Juvenil Ágape.`;
    try { if (navigator.share) { await navigator.share({ title: e.title, text, url }); return; } } catch (x) { if (x && x.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Enlace copiado. Pégalo en WhatsApp o donde quieras."); } catch { toast(url); }
  };
  A.podCfg = () => {
    const d = D();
    dialog(`<form method="dialog" id="podCfgForm"><div class="sheet-head"><div style="flex:1"><span class="eyebrow">Podcast</span><h2>Datos del podcast</h2></div>
      <button type="button" class="icon-btn" data-action="podClose" aria-label="Cerrar">${icon("x")}</button></div>
      <div class="sheet-body stack" style="--gap:12px">
        <div class="field"><label>Nombre</label><input class="input" name="name" maxlength="60" value="${esc(d.name)}" placeholder="Podcast Ágape"></div>
        <div class="field"><label>De qué se trata</label><textarea class="textarea" name="intro" rows="3" maxlength="280" placeholder="Conversaciones de jóvenes para jóvenes…">${esc(d.intro)}</textarea></div>
        <div class="field"><label>Enlace del canal</label><input class="input" name="channel" type="url" maxlength="400" value="${esc(d.channel)}" placeholder="https://open.spotify.com/show/…">
          <span class="xs muted">El enlace del programa en Spotify (o del canal). Si es de Spotify, el programa completo se escucha aquí mismo.</span></div>
      </div>${foot()}</form>`);
  };
  A.podEp = (el) => {
    const e = (D().episodes || []).find((x) => x.id === el.dataset.id) || { date: new Date().toISOString().slice(0, 10), hidden: true };
    dialog(`<form method="dialog" id="podEpForm" data-id="${esc(e.id || "")}"><div class="sheet-head"><div style="flex:1"><span class="eyebrow">Podcast</span><h2>${e.id ? "Editar episodio" : "Nuevo episodio"}</h2></div>
      <button type="button" class="icon-btn" data-action="podClose" aria-label="Cerrar">${icon("x")}</button></div>
      <div class="sheet-body stack" style="--gap:12px">
        <div class="field"><label>Título</label><input class="input" name="title" required maxlength="100" value="${esc(e.title || "")}" placeholder="Ep. 1 · ¿Por qué seguir yendo a misa?"></div>
        <div class="field"><label>Enlace</label><input class="input" name="url" type="url" required maxlength="400" value="${esc(e.url || "")}" placeholder="https://open.spotify.com/episode/… o YouTube">
          <span class="xs muted">Si es de Spotify o YouTube, se escucha aquí mismo en la app.</span></div>
        <div class="field"><label>Fecha</label><input class="input" name="date" type="date" value="${esc(e.date || "")}"></div>
        <div class="field"><label>Descripción breve</label><textarea class="textarea" name="desc" rows="3" maxlength="400">${esc(e.desc || "")}</textarea>
          <span class="xs muted">Si participan jóvenes, solo nombre e inicial del apellido.</span></div>
        <label class="row" style="gap:8px;align-items:center"><input type="checkbox" name="hidden" ${e.hidden ? "checked" : ""}> Ocultar en la app (por ejemplo, si está en borrador)</label>
      </div>${foot(e.id)}</form>`);
  };
  A.podDel = (el) => {
    if (!confirm("¿Borrar este episodio de la app? (Sigue publicado en Spotify o YouTube.)")) return;
    const d = D(); save({ ...d, episodes: d.episodes.filter((x) => x.id !== el.dataset.id) }, "Episodio borrado");
  };
  document.addEventListener("submit", (ev) => {
    const f = ev.target;
    if (f.id === "podCfgForm") {
      ev.preventDefault(); const g = (k) => String(new FormData(f).get(k) || "").trim();
      if (g("channel") && !okUrl(g("channel"))) { toast("Revisa el enlace del canal (debe empezar con https://)", ""); return; }
      save({ ...D(), name: g("name"), intro: g("intro"), channel: g("channel") }, "Podcast actualizado");
    }
    if (f.id === "podEpForm") {
      ev.preventDefault(); const g = (k) => String(new FormData(f).get(k) || "").trim();
      if (!g("title") || !okUrl(g("url"))) { toast("Falta el título o el enlace no es válido", ""); return; }
      const d = D(), id = f.dataset.id || "e" + Date.now().toString(36);
      const prev = (d.episodes || []).find((x) => x.id === id) || {};
      const ep = { ...prev, id, title: g("title"), url: g("url"), date: g("date"), desc: g("desc"), hidden: new FormData(f).get("hidden") === "on" };
      const list = (d.episodes || []).filter((x) => x.id !== id).concat(ep);
      save({ ...d, episodes: list }, f.dataset.id ? "Episodio actualizado" : "Episodio agregado");
    }
  });
}
