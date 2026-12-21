// Genera data/world.js, data/countries.js y copia las banderas a flags/.
// Uso: npm install && npm run build:data
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const iso = require("i18n-iso-countries");
const simplify = require("topojson-simplify");
const { quantize, feature } = require("topojson-client");
const { topology } = require("topojson-server");
const { geoArea } = require("d3-geo");
iso.registerLocale(require("i18n-iso-countries/langs/es.json"));
iso.registerLocale(require("i18n-iso-countries/langs/en.json"));
const world = require("world-atlas/countries-50m.json");
const { countries: countryInfo } = require("countries-list");
const flagDir = join(dirname(require.resolve("flag-icons/package.json")), "flags", "4x3");

// Geometrías sin código ISO en Natural Earth.
const NO_ID = {
  "Somaliland": "so",
  "N. Cyprus": "cy",
  "Kosovo": "xk",
  "Indian Ocean Ter.": "au",
  "Siachen Glacier": null,
};

// Nombres más cortos o más comunes, por idioma.
const NAMES_EN = {
  ru: "Russia", sy: "Syria", bn: "Brunei", ci: "Ivory Coast", tr: "Turkey", ps: "Palestine",
  va: "Vatican City", fm: "Micronesia", us: "United States", tz: "Tanzania", tw: "Taiwan",
  st: "São Tomé and Príncipe", md: "Moldova", mk: "North Macedonia", la: "Laos", ir: "Iran",
  gm: "Gambia", cd: "DR Congo", cg: "Republic of the Congo", cn: "China", xk: "Kosovo",
  vi: "U.S. Virgin Islands", vg: "British Virgin Islands", fk: "Falkland Islands",
  gs: "South Georgia", io: "British Indian Ocean Territory", hm: "Heard and McDonald Islands",
  mf: "Saint Martin (France)", sx: "Sint Maarten", tf: "French Southern Lands",
  um: "U.S. Minor Outlying Islands", sh: "Saint Helena",
};
const NAMES_ES = {
  sy: "Siria", kr: "Corea del Sur", kp: "Corea del Norte", la: "Laos",
  cd: "República Democrática del Congo", cg: "República del Congo",
  va: "Ciudad del Vaticano", tl: "Timor Oriental", bn: "Brunéi",
  sh: "Santa Helena", xk: "Kosovo", gs: "Georgia del Sur",
  vi: "Islas Vírgenes (EE. UU.)", vg: "Islas Vírgenes Británicas",
  mf: "San Martín (Francia)", sx: "San Martín (Países Bajos)",
  io: "Territorio Británico del Índico", hm: "Islas Heard y McDonald",
  bw: "Botsuana", bj: "Benín", bh: "Baréin", sr: "Surinam",
};

// Territorios y zonas que se dibujan pero no salen como pregunta.
const NOT_IN_POOL = new Set(
  "mp vi gu as pr gs io sh pn ai fk ky bm vg tc ms je gg im eh nu ck aw cw pm wf mf bl pf nc tf ax gl fo mo hk hm nf aq sx gi um".split(" ")
);

// Países transcontinentales que también aparecen en otra región.
const EXTRA_REGIONS = { ru: ["EU"], tr: ["EU"] };

const geoms = [];
for (const g of world.objects.countries.geometries) {
  let id = g.id ? iso.numericToAlpha2(g.id)?.toLowerCase() : NO_ID[g.properties.name];
  if (id === undefined) throw new Error("Sin código: " + g.properties.name);
  geoms.push({ ...g, id: id ?? "zz", properties: {} });
}
const topo = { ...world, objects: { countries: { ...world.objects.countries, geometries: geoms } } };
writeFileSync(join(root, "data", "world.js"), "window.WORLD=" + JSON.stringify(topo) + ";\n");

// Versión liviana para redibujar rápido el globo mientras lo girás.
const pre = simplify.presimplify(topo);
const lite = simplify.simplify(pre, 0.01);
lite.arcs = lite.arcs.map((arc) => arc.map((pt) => pt.slice(0, 2)));
const liteQ = quantize(lite, 1e5);
writeFileSync(join(root, "data", "world-lite.js"), "window.WORLD_LITE=" + JSON.stringify(liteQ) + ";\n");

// Países chicos (islas, microestados) en alta resolución, para que se vean bien con zoom.
// También suma los que no están en la versión 50m (Tuvalu, Gibraltar).
const DETAIL_AREA = 1e-3; // estereorradianes (~40.000 km²)
const world10 = require("world-atlas/countries-10m.json");
const ids50 = new Set(geoms.map((g) => g.id));
const detail = [];
for (const f of feature(world10, world10.objects.countries).features) {
  if (!f.id) continue;
  const id = iso.numericToAlpha2(f.id)?.toLowerCase();
  if (!id) continue;
  if (geoArea(f) < DETAIL_AREA || !ids50.has(id)) detail.push({ ...f, id, properties: {} });
}
const detailTopo = topology({ countries: { type: "FeatureCollection", features: detail } }, 1e6);
writeFileSync(join(root, "data", "world-detail.js"), "window.WORLD_DETAIL=" + JSON.stringify(detailTopo) + ";\n");

const countries = {};
mkdirSync(join(root, "flags"), { recursive: true });
for (const id of new Set([...geoms.map((g) => g.id), ...detail.map((f) => f.id)])) {
  if (id === "zz") continue;
  const name = {
    es: NAMES_ES[id] ?? iso.getName(id.toUpperCase(), "es"),
    en: NAMES_EN[id] ?? iso.getName(id.toUpperCase(), "en"),
  };
  const flagSrc = join(flagDir, id + ".svg");
  const hasFlag = existsSync(flagSrc);
  if (hasFlag) copyFileSync(flagSrc, join(root, "flags", id + ".svg"));
  const info = countryInfo[id.toUpperCase()];
  const continents = info ? [info.continent, ...(EXTRA_REGIONS[id] ?? [])] : [];
  countries[id] = { name, pool: hasFlag && !NOT_IN_POOL.has(id), regions: continents };
}
writeFileSync(join(root, "data", "countries.js"), "window.COUNTRIES=" + JSON.stringify(countries, null, 0) + ";\n");
console.log(Object.keys(countries).length, "países;", Object.values(countries).filter((c) => c.pool).length, "en juego");
