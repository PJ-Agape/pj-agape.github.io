// La Rueda (#/rueda), en Recursos → Oración: cinco principios y veinte ideas para vivir en la semana.
// Girar da una idea al azar; tocar una idea abre su cita, «Nos pasa» y un consejo; tocar un principio muestra sus cuatro ideas.
// La idea elegida y las ya vividas (que se pintan) quedan solo en este teléfono.
// Textos en rueda-ideas.js; el dibujo, en rueda-dibujo.js.
import { icon } from "./util.js";
import { IDEAS } from "./rueda-ideas.js";
import { DISCO, EJE } from "./rueda-dibujo.js";

let ctx = null; // { onAfterRender, onLeave }
export function setup(c) { ctx = c; }

const P = [["Reza", "#FFD83A", "#FFF1A8"], ["Respeta", "#8DCFF5", "#D3ECFC"], ["Escucha", "#F0591C", "#FFD2BD"], ["Cuídate", "#FFD83A", "#FFF1A8"], ["Comparte", "#8DCFF5", "#D3ECFC"]];
const N = 20, KEY = "agape_rueda";
const de = (n) => Math.floor(n / 4), idea = (n) => IDEAS[de(n)].ideas[n % 4];
const ang = (n) => de(n) * 72 - 27 + (n % 4) * 18; // grados desde arriba, en el sentido del reloj

const valida = (n) => Number.isInteger(n) && n >= 0 && n < N;
let est = { tuya: null, vividas: [] };
try {
  const g = JSON.parse(localStorage.getItem(KEY) || "null");
  if (g) est = { tuya: valida(g.tuya) ? g.tuya : null, vividas: [...new Set((g.vividas || []).filter(valida))] };
} catch { /* sin almacenamiento */ }
const guarda = () => { try { localStorage.setItem(KEY, JSON.stringify(est)); } catch { /* sin almacenamiento */ } };

let rot = 0, ultima = null; // se conservan si la pantalla se redibuja

export function view() {
  ctx.onAfterRender(montar);
  return `<nav class="ent-backs is-top" aria-label="Volver"><a class="ent-back" href="#/recursos?f=oracion">${icon("left")} Recursos</a></nav>
    <section class="rd">
      <header><h1>¿Qué vivimos esta semana?</h1><p>Con Jesús al centro, cuidándonos entre todos</p></header>
      <div class="rd-rueda"></div>
      <button type="button" class="rd-btn is-p rd-girar">Girar la rueda</button>
      <button type="button" class="rd-btn rd-tuya" hidden><span>Tu idea de la semana<b></b></span>${icon("right")}</button>
      <p class="rd-cuenta" aria-live="polite"></p>
      <dialog class="rd-hoja" aria-labelledby="rdTit"></dialog>
    </section>`;
}

function montar() {
  const raiz = document.querySelector(".rd"); if (!raiz) return;
  const $ = (s) => raiz.querySelector(s), caja = $(".rd-rueda"), hoja = $(".rd-hoja"), bGirar = $(".rd-girar"), bTuya = $(".rd-tuya");
  caja.innerHTML = DISCO + EJE;
  const disco = $(".rd-disco"), marca = $(".rd-marca"), cunas = [...raiz.querySelectorAll(".rd-cu")];
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("a11y-calma");
  let girando = false, abierta = null, t1 = 0, t2 = 0;
  disco.style.transform = `rotate(${rot}deg)`;
  ctx.onLeave(() => { clearTimeout(t1); clearTimeout(t2); if (hoja.open) hoja.close(); });

  const pinta = () => {
    cunas.forEach((c, n) => c.setAttribute("fill", P[de(n)][est.vividas.includes(n) ? 1 : 2]));
    bTuya.hidden = est.tuya == null;
    if (est.tuya != null) bTuya.querySelector("b").textContent = idea(est.tuya)[0];
    const v = est.vividas.length;
    $(".rd-cuenta").textContent = v === N ? "Pintaste la rueda completa. ¡Gracias por vivirla!" : v ? `${v} de ${N} ideas pintadas` : "Cada idea que vivas se pinta en la rueda.";
  };
  const senala = (n) => { marca.setAttribute("visibility", "visible"); marca.setAttribute("transform", `rotate(${ang(n)})`); };
  // Al azar, primero entre las que faltan por vivir y sin repetir la última.
  const azar = () => {
    const l = [...Array(N).keys()].filter((n) => n !== ultima && n !== est.tuya), f = l.filter((n) => !est.vividas.includes(n));
    const m = f.length ? f : l; return m[Math.floor(Math.random() * m.length)];
  };
  function girar() {
    if (girando) return;
    if (hoja.open) hoja.close();
    const n = azar(), ms = quieto ? 0 : 4200, falta = (((-ang(n) - rot) % 360) + 360) % 360;
    ultima = n; girando = true; bGirar.disabled = true; caja.classList.add("is-gira"); marca.setAttribute("visibility", "hidden");
    rot += falta + (ms ? 1800 + Math.random() * 10 - 5 : 0);
    disco.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12,.7,.1,1)` : "none";
    disco.style.transform = `rotate(${rot}deg)`;
    t1 = setTimeout(() => {
      senala(n);
      t2 = setTimeout(() => { girando = false; bGirar.disabled = false; caja.classList.remove("is-gira"); abre(n); }, ms ? 650 : 0);
    }, ms);
  }

  const X = `<button type="button" class="rd-x" data-a="cerrar" aria-label="Cerrar">${icon("x")}</button>`;
  const muestra = (i, html) => {
    hoja.style.setProperty("--rd-c", P[i][1]); hoja.style.setProperty("--rd-l", P[i][2]);
    hoja.innerHTML = html; if (!hoja.open) hoja.showModal();
    hoja.scrollTop = 0; hoja.querySelector("#rdTit").focus();
  };
  function abre(n) {
    if (girando) return;
    abierta = ultima = n; senala(n);
    const [t, , cita, ref, pasa, consejo] = idea(n);
    const accion = est.vividas.includes(n) ? `<button type="button" class="rd-btn" data-a="despinta">Quitar la pintura</button>`
      : est.tuya === n ? `<button type="button" class="rd-btn is-p" data-a="vivi">¡La viví!</button>`
        : `<button type="button" class="rd-btn is-p" data-a="elige">La vivo esta semana</button>`;
    muestra(de(n), `<div class="rd-cab"><p>${P[de(n)][0]}</p><h2 id="rdTit" tabindex="-1">${t}</h2>${X}</div>
      <div class="rd-cue"><blockquote>«${cita}»<cite>${ref}</cite></blockquote><h3>Nos pasa</h3><p>${pasa}</p><h3>Consejo</h3><p>${consejo}</p>
      <div class="rd-bot">${accion}<button type="button" class="rd-btn" data-a="girar">Girar de nuevo</button></div></div>`);
  }
  function principio(i) {
    if (girando) return;
    muestra(i, `<div class="rd-cab"><h2 id="rdTit" tabindex="-1">${P[i][0]}</h2><p>${IDEAS[i].frase}</p>${X}</div>
      <div class="rd-cue rd-lis">${IDEAS[i].ideas.map((d, j) => `<button type="button" class="rd-btn${est.vividas.includes(i * 4 + j) ? " is-v" : ""}" data-n="${i * 4 + j}">${d[0]}</button>`).join("")}</div>`);
  }
  const A = {
    cerrar: () => hoja.close(), girar,
    elige: () => { est.tuya = abierta; guarda(); pinta(); hoja.close(); },
    vivi: () => { est.vividas.push(abierta); est.tuya = null; guarda(); pinta(); hoja.close(); },
    despinta: () => { est.vividas = est.vividas.filter((x) => x !== abierta); guarda(); pinta(); abre(abierta); },
  };
  hoja.addEventListener("click", (e) => {
    if (e.target === hoja) { hoja.close(); return; }
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.n) abre(+b.dataset.n); else A[b.dataset.a]?.();
  });
  // En el dibujo, los botones van en orden: las 20 ideas y luego los 5 principios.
  disco.querySelectorAll("[role=button]").forEach((g, k) => {
    const f = () => (k < N ? abre(k) : principio(k - N));
    g.addEventListener("click", f);
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f(); } });
  });
  $(".rd-centro").addEventListener("click", girar);
  bGirar.addEventListener("click", girar);
  bTuya.addEventListener("click", () => abre(est.tuya));
  pinta();
}
