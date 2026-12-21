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

// Archivos por continente: tools/pistas/*.mjs (español) y tools/pistas/en/*.mjs (inglés).
// Formato: id: ["Capital", [5 datos difíciles], [5 datos más fáciles]]
async function loadDir(dir) {
  const hand = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort()) {
    const mod = await import(join(dir, f));
    for (const [id, v] of Object.entries(mod.default)) {
      if (hand[id]) throw new Error("País repetido: " + id);
      hand[id] = v;
    }
  }
  return hand;
}
const HAND = {
  es: await loadDir(join(root, "tools", "pistas")),
  en: await loadDir(join(root, "tools", "pistas", "en")),
};

// Nombres de los países en los dos idiomas, del mismo archivo que usa el juego.
const NAMES = { es: {}, en: {} };
{
  const window = {};
  new Function("window", readFileSync(join(root, "data", "countries.js"), "utf8"))(window);
  for (const [id, c] of Object.entries(window.COUNTRIES)) {
    NAMES.es[id] = c.name.es ?? c.name;
    NAMES.en[id] = c.name.en ?? c.name;
  }
}
const byCca3 = new Map(world.map((c) => [c.cca3, c.cca2.toLowerCase()]));

function list(items, and) {
  return items.length === 1 ? items[0] : items.slice(0, -1).join(", ") + ` ${and} ` + items.at(-1);
}

const REGION = {
  "Caribbean": ["el Caribe", "the Caribbean"],
  "Southern Asia": ["el sur de Asia", "South Asia"],
  "Middle Africa": ["África central", "Central Africa"],
  "Northern Europe": ["el norte de Europa", "Northern Europe"],
  "Southeast Europe": ["el sudeste de Europa", "Southeast Europe"],
  "Southern Europe": ["el sur de Europa", "Southern Europe"],
  "Western Asia": ["Asia occidental (Medio Oriente)", "Western Asia (the Middle East)"],
  "South America": ["América del Sur", "South America"],
  "Polynesia": ["Polinesia, en el océano Pacífico", "Polynesia, in the Pacific Ocean"],
  "Australia and New Zealand": ["Oceanía", "Oceania"],
  "Central Europe": ["Europa central", "Central Europe"],
  "Eastern Africa": ["África oriental", "East Africa"],
  "Western Europe": ["Europa occidental", "Western Europe"],
  "Western Africa": ["África occidental", "West Africa"],
  "Eastern Europe": ["Europa del Este", "Eastern Europe"],
  "Central America": ["América Central", "Central America"],
  "North America": ["América del Norte", "North America"],
  "South-Eastern Asia": ["el sudeste asiático", "Southeast Asia"],
  "Southern Africa": ["el sur de África", "Southern Africa"],
  "Eastern Asia": ["Asia oriental", "East Asia"],
  "Northern Africa": ["el norte de África", "North Africa"],
  "Melanesia": ["Melanesia, en el océano Pacífico", "Melanesia, in the Pacific Ocean"],
  "Micronesia": ["Micronesia, en el océano Pacífico", "Micronesia, in the Pacific Ocean"],
  "Central Asia": ["Asia central", "Central Asia"],
};

const L = {
  es: {
    locale: "es-AR",
    million: "millones de km²",
    size: (a) => `Mide unos ${a}`,
    island: " y no limita por tierra con ningún país",
    borders: (b) => ` y limita con ${b === 1 ? "un solo país" : `${b} países`}`,
    landlocked: ", sin salida al mar",
    region: (r) => `Está en ${r}.`,
    capital: (c) => `Su capital es ${c}.`,
    neighbors: (n) => `Limita con ${list(n, "y")}.`,
  },
  en: {
    locale: "en-US",
    million: "million km²",
    size: (a) => `It covers about ${a}`,
    island: " and has no land borders",
    borders: (b) => ` and borders ${b === 1 ? "just one country" : `${b} countries`}`,
    landlocked: ", with no coastline",
    region: (r) => `It's in ${r}.`,
    capital: (c) => `Its capital is ${c}.`,
    neighbors: (n) => `It borders ${list(n, "and")}.`,
  },
};

function fmtArea(km2, l) {
  const n = (x, d) => x.toLocaleString(l.locale, { maximumFractionDigits: d });
  if (km2 >= 1e6) return `${n(Math.round(km2 / 1e5) / 10, 1)} ${l.million}`;
  if (km2 >= 1e4) return `${n(Math.round(km2 / 1e3) * 1e3, 0)} km²`;
  if (km2 >= 100) return `${n(Math.round(km2 / 10) * 10, 0)} km²`;
  return `${n(km2, 1)} km²`;
}

function geoClue(c, l) {
  const b = c.borders.length;
  let s = l.size(fmtArea(c.area, l));
  s += b === 0 ? l.island : l.borders(b);
  if (c.landlocked) s += l.landlocked;
  return s + ".";
}

const out = { es: {}, en: {} };
for (const lang of ["es", "en"]) {
  const l = L[lang];
  for (const id of Object.keys(HAND.es)) {
    const entry = HAND[lang][id];
    if (!entry) {
      console.warn(`⚠ falta ${id} en ${lang}`);
      continue;
    }
    const [cap, h, m] = entry;
    const c = world.find((x) => x.cca2 === id.toUpperCase());
    if (!c) throw new Error("No está en world-countries: " + id);
    if (!NAMES[lang][id]) throw new Error("No está en el juego: " + id);
    const region = REGION[c.subregion];
    if (!region) throw new Error("Región sin traducir: " + c.subregion);
    if (h.length !== SETS || m.length !== SETS) throw new Error(`Hacen falta ${SETS} + ${SETS} datos: ${id} (${lang})`);
    const name = NAMES[lang][id].toLowerCase();
    for (const t of [...h, ...m]) {
      if (t.toLowerCase().includes(name)) console.warn(`⚠ ${id} (${lang}) nombra al país: ${t}`);
      if (t.toLowerCase().includes(cap.toLowerCase())) console.warn(`⚠ ${id} (${lang}) nombra la capital: ${t}`);
    }
    const neighbors = c.borders
      .map((b) => NAMES[lang][byCca3.get(b)])
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, lang));
    const sets = [];
    for (let k = 0; k < SETS; k++) {
      const fifth = k % 2 === 1 && neighbors.length ? l.neighbors(neighbors) : l.capital(cap);
      sets.push([h[k], geoClue(c, l), m[k], l.region(region[lang === "es" ? 0 : 1]), fifth]);
    }
    out[lang][id] = sets;
  }
}
// Si falta algún país en inglés, se usa el español para no romper la partida.
for (const id of Object.keys(out.es)) out.en[id] ??= out.es[id];
writeFileSync(join(root, "data", "clues.js"), "window.CLUES=" + JSON.stringify(out) + ";\n");
console.log(Object.keys(out.es).length, "países con pistas");
