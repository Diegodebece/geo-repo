// Genera data/clues.js para el modo pistas.
// Uso: npm install && npm run build:clues
// Junta las pistas escritas a mano (tools/pistas/*.mjs) con datos abiertos de
// world-countries (superficie, fronteras, salida al mar y región).
//
// Cada país tiene 5 sets de 5 pistas (la 6.ª, la bandera, la agrega el juego):
//   1. dato curioso difícil (h[k])
//   2. superficie y fronteras
//   3. dato curioso más fácil (m[k])
//   4. región
//   5. capital, o en los sets impares los países con los que limita
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const world = require("world-countries");
const SETS = 5;

// Archivos por continente. Formato: id: ["Capital", [5 datos difíciles], [5 datos más fáciles]]
const hand = {};
for (const f of readdirSync(join(root, "tools", "pistas")).filter((f) => f.endsWith(".mjs")).sort()) {
  const mod = await import(join(root, "tools", "pistas", f));
  for (const [id, v] of Object.entries(mod.default)) {
    if (hand[id]) throw new Error("País repetido: " + id);
    hand[id] = v;
  }
}

// Nombres en español de los países, del mismo archivo que usa el juego.
const NAMES = {};
{
  const window = {};
  new Function("window", readFileSync(join(root, "data", "countries.js"), "utf8"))(window);
  for (const [id, c] of Object.entries(window.COUNTRIES)) NAMES[id] = c.name;
}
const byCca3 = new Map(world.map((c) => [c.cca3, c.cca2.toLowerCase()]));

function list(items) {
  return items.length === 1 ? items[0] : items.slice(0, -1).join(", ") + " y " + items.at(-1);
}

const REGION = {
  "Caribbean": "el Caribe",
  "Southern Asia": "el sur de Asia",
  "Middle Africa": "África central",
  "Northern Europe": "el norte de Europa",
  "Southeast Europe": "el sudeste de Europa",
  "Southern Europe": "el sur de Europa",
  "Western Asia": "Asia occidental (Medio Oriente)",
  "South America": "América del Sur",
  "Polynesia": "Polinesia, en el océano Pacífico",
  "Australia and New Zealand": "Oceanía",
  "Central Europe": "Europa central",
  "Eastern Africa": "África oriental",
  "Western Europe": "Europa occidental",
  "Western Africa": "África occidental",
  "Eastern Europe": "Europa del Este",
  "Central America": "América Central",
  "North America": "América del Norte",
  "South-Eastern Asia": "el sudeste asiático",
  "Southern Africa": "el sur de África",
  "Eastern Asia": "Asia oriental",
  "Northern Africa": "el norte de África",
  "Melanesia": "Melanesia, en el océano Pacífico",
  "Micronesia": "Micronesia, en el océano Pacífico",
  "Central Asia": "Asia central",
};

function fmtArea(km2) {
  const n = (x, d) => x.toLocaleString("es-AR", { maximumFractionDigits: d });
  if (km2 >= 1e6) return `${n(Math.round(km2 / 1e5) / 10, 1)} millones de km²`;
  if (km2 >= 1e4) return `${n(Math.round(km2 / 1e3) * 1e3, 0)} km²`;
  if (km2 >= 100) return `${n(Math.round(km2 / 10) * 10, 0)} km²`;
  return `${n(km2, 1)} km²`;
}

function geoClue(c) {
  const b = c.borders.length;
  let s = `Mide unos ${fmtArea(c.area)}`;
  if (b === 0) s += " y no limita por tierra con ningún país";
  else s += ` y limita con ${b === 1 ? "un solo país" : `${b} países`}`;
  if (c.landlocked) s += ", sin salida al mar";
  return s + ".";
}

const out = {};
for (const [id, [cap, h, m]] of Object.entries(hand)) {
  const c = world.find((x) => x.cca2 === id.toUpperCase());
  if (!c) throw new Error("No está en world-countries: " + id);
  if (!NAMES[id]) throw new Error("No está en el juego: " + id);
  const region = REGION[c.subregion];
  if (!region) throw new Error("Región sin traducir: " + c.subregion);
  if (h.length !== SETS || m.length !== SETS) throw new Error(`Hacen falta ${SETS} + ${SETS} datos: ` + id);
  const name = NAMES[id].toLowerCase();
  for (const t of [...h, ...m]) {
    if (t.toLowerCase().includes(name)) console.warn(`⚠ ${id} nombra al país: ${t}`);
    if (t.toLowerCase().includes(cap.toLowerCase())) console.warn(`⚠ ${id} nombra la capital: ${t}`);
  }
  const neighbors = c.borders.map((b) => NAMES[byCca3.get(b)]).filter(Boolean).sort((a, b) => a.localeCompare(b, "es"));
  const sets = [];
  for (let k = 0; k < SETS; k++) {
    const fifth = k % 2 === 1 && neighbors.length ? `Limita con ${list(neighbors)}.` : `Su capital es ${cap}.`;
    sets.push([h[k], geoClue(c), m[k], `Está en ${region}.`, fifth]);
  }
  out[id] = sets;
}
writeFileSync(join(root, "data", "clues.js"), "window.CLUES=" + JSON.stringify(out) + ";\n");
console.log(Object.keys(out).length, "países con pistas");
