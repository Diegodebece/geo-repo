/* Idiomas (español / inglés).
 *
 * Contrato para el resto del juego:
 * - El idioma actual está en document.documentElement.lang ("es" o "en")
 *   y se guarda en localStorage "mundoclick:idioma".
 * - Al cambiarlo se dispara en document el evento "mundoclick:idioma" con detail { idioma }.
 * - window.MundoClick.t(clave, vars)       → texto traducido ("{n} puntos" con vars { n: 3 }).
 * - window.MundoClick.idioma()             → "es" | "en".
 * - window.MundoClick.setIdioma("en")      → cambia el idioma.
 * - window.MundoClick.nombrePais("ar")     → nombre del país en el idioma actual.
 * - window.MundoClick.registrarTextos({ es: {...}, en: {...} }) → suma textos de otro módulo.
 * - En el HTML: data-i18n="clave" (texto), data-i18n-title / data-i18n-aria (atributos).
 */
(function () {
  const IDIOMAS = ["es", "en"];
  const CLAVE = "mundoclick:idioma";
  const EVENTO = "mundoclick:idioma";

  const TEXTOS = {
    es: {
      "app.title": "Mundo Click",
      "map.aria": "Mapa del mundo",
      "menu.sub": "Te mostramos una bandera y un país. Encontralo en el mapa.",
      "mode.simple": "Modo sencillo",
      "mode.simple.desc": "10 países · 3 intentos por país · más rápido, más puntos",
      "menu.region": "Región",
      "menu.view": "Vista",
      "menu.language": "Idioma",
      "menu.play": "Jugar",
      "menu.hint": "Rueda o pellizco para hacer zoom · arrastrá para moverte",
      "view.flat": "Planisferio",
      "view.globe": "Globo",
      "zoom.in": "Acercar",
      "zoom.out": "Alejar",
      "zoom.reset": "Volver a la vista inicial",
      "hud.find": "Encontrá",
      "hud.score": "Puntos",
      "hud.round": "Ronda",
      "hud.streak": "Racha",
      "toast.ok": "¡Bien! +{n}",
      "toast.wrong": "Eso es {country}",
      "toast.reveal": "Era acá: {country}",
      "end.title": "¡Terminaste!",
      "end.points": "puntos",
      "end.detail": "Acertaste {ok} de {total} países · {region}",
      "end.again": "Jugar otra vez",
      "region.ALL": "Todo el mundo",
      "region.SA": "América del Sur",
      "region.NA": "América del Norte y Central",
      "region.EU": "Europa",
      "region.AF": "África",
      "region.AS": "Asia",
      "region.OC": "Oceanía",
    },
    en: {
      "app.title": "Mundo Click",
      "map.aria": "World map",
      "menu.sub": "We show you a flag and a country. Find it on the map.",
      "mode.simple": "Easy mode",
      "mode.simple.desc": "10 countries · 3 tries each · faster means more points",
      "menu.region": "Region",
      "menu.view": "View",
      "menu.language": "Language",
      "menu.play": "Play",
      "menu.hint": "Scroll or pinch to zoom · drag to move",
      "view.flat": "Flat map",
      "view.globe": "Globe",
      "zoom.in": "Zoom in",
      "zoom.out": "Zoom out",
      "zoom.reset": "Back to start view",
      "hud.find": "Find",
      "hud.score": "Score",
      "hud.round": "Round",
      "hud.streak": "Streak",
      "toast.ok": "Nice! +{n}",
      "toast.wrong": "That's {country}",
      "toast.reveal": "It was here: {country}",
      "end.title": "Finished!",
      "end.points": "points",
      "end.detail": "You got {ok} of {total} countries · {region}",
      "end.again": "Play again",
      "region.ALL": "Whole world",
      "region.SA": "South America",
      "region.NA": "North & Central America",
      "region.EU": "Europe",
      "region.AF": "Africa",
      "region.AS": "Asia",
      "region.OC": "Oceania",
    },
  };

  function inicial() {
    const guardado = localStorage.getItem(CLAVE);
    if (IDIOMAS.includes(guardado)) return guardado;
    const nav = (navigator.language || "es").slice(0, 2).toLowerCase();
    return IDIOMAS.includes(nav) ? nav : "es";
  }

  let actual = inicial();

  function t(clave, vars = {}) {
    const texto = TEXTOS[actual][clave] ?? TEXTOS.es[clave] ?? clave;
    return texto.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }

  function nombrePais(id) {
    const c = window.COUNTRIES && window.COUNTRIES[id];
    if (!c) return id;
    return c.name[actual] ?? c.name.es;
  }

  function aplicarHTML(raiz = document) {
    raiz.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    raiz.querySelectorAll("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle)));
    raiz.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    document.title = t("app.title");
  }

  function setIdioma(idioma) {
    if (!IDIOMAS.includes(idioma)) return;
    actual = idioma;
    localStorage.setItem(CLAVE, idioma);
    document.documentElement.lang = idioma;
    aplicarHTML();
    document.dispatchEvent(new CustomEvent(EVENTO, { detail: { idioma } }));
  }

  function registrarTextos(dic) {
    for (const idioma of IDIOMAS) Object.assign(TEXTOS[idioma], dic[idioma] || {});
  }

  document.documentElement.lang = actual;
  window.MundoClick = Object.assign(window.MundoClick || {}, {
    t,
    idioma: () => actual,
    idiomas: IDIOMAS,
    setIdioma,
    nombrePais,
    registrarTextos,
    aplicarHTML,
  });
  document.addEventListener("DOMContentLoaded", () => aplicarHTML());
})();
