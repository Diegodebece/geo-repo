// Genera data/clues.js para el modo pistas.
// Uso: npm install && npm run build:clues
// Junta las pistas escritas a mano (tools/pistas-es.mjs) con datos abiertos de
// world-countries (superficie, fronteras, salida al mar y región).
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import hand from "./pistas-es.mjs";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const world = require("world-countries");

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
for (const [id, h] of Object.entries(hand)) {
  const c = world.find((x) => x.cca2 === id.toUpperCase());
  if (!c) throw new Error("No está en world-countries: " + id);
  const region = REGION[c.subregion];
  if (!region) throw new Error("Región sin traducir: " + c.subregion);
  if (h.f.length !== 2) throw new Error("Hacen falta 2 datos curiosos: " + id);
  // Orden: de más difícil a más fácil. La 6.ª pista (la bandera) la agrega el juego.
  out[id] = [h.f[0], geoClue(c), h.f[1], `Está en ${region}.`, `Su capital es ${h.cap}.`];
}
writeFileSync(join(root, "data", "clues.js"), "window.CLUES=" + JSON.stringify(out) + ";\n");
console.log(Object.keys(out).length, "países con pistas");
