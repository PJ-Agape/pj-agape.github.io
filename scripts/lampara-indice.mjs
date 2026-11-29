// Lámpara: arma data/lampara/indice.json a partir de las fichas de pasaje.
// Úsalo cada vez que agregues o cambies una ficha:  node scripts/lampara-indice.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const D = new URL("../data/lampara/", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, D), "utf8"));
const nombres = read("nombres.json");
const files = readdirSync(new URL("pasajes/", D)).filter((f) => f.endsWith(".json")).sort();
const pasajes = [], personas = {}, lugares = {};
const libros = read("libros.json").libros, orden = Object.fromEntries(libros.map((l) => [l.id, l.orden]));
for (const f of files) {
  const p = read("pasajes/" + f);
  if (p.id + ".json" !== f) throw new Error(`El id de ${f} no coincide con el archivo`);
  if (!orden[p.libro]) throw new Error(`Libro desconocido en ${f}: ${p.libro}`);
  pasajes.push({ id: p.id, ref: p.ref, libro: p.libro, cap: p.cap, vv: p.vv, titulo: p.titulo, frase: p.frase, temas: p.temas || [],
    liturgia: p.liturgia || [], personas: (p.personas || []).map((x) => x.id), lugares: (p.lugares || []).map((x) => x.id), estado: p.estado });
  for (const [list, into, gen] of [[p.personas, personas, nombres.personas], [p.lugares, lugares, nombres.lugares]])
    for (const x of list || []) {
      const e = (into[x.id] ||= { id: x.id, n: x.n, nota: gen[x.id] || x.nota, pasajes: [] });
      if (x.n.length < e.n.length) e.n = x.n; // el nombre más simple
      e.pasajes.push(p.id);
    }
}
pasajes.sort((a, b) => orden[a.libro] - orden[b.libro] || a.cap - b.cap || a.vv[0][0] - b.vv[0][0]);
const byName = (o) => Object.values(o).sort((a, b) => a.n.localeCompare(b.n, "es"));
writeFileSync(new URL("indice.json", D), JSON.stringify({ version: 1, generado: new Date().toISOString().slice(0, 10), pasajes, personas: byName(personas), lugares: byName(lugares) }, null, 1) + "\n");
console.log(`indice.json: ${pasajes.length} pasajes, ${Object.keys(personas).length} personas, ${Object.keys(lugares).length} lugares`);
