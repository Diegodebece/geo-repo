# Mundo Click

Juego de geografía en el navegador (HTML5, sin servidor). Pensado para subir a itch.io.

## Modo sencillo

Te mostramos la bandera y el nombre de un país; lo tenés que clickear en el mapa.

- 10 países por partida, 3 intentos por país.
- Puntos: 100 al primer intento (+ hasta 50 extra si acertás en menos de 10 s), 50 al segundo, 25 al tercero.
- Si errás los 3, el mapa te muestra dónde estaba.
- Elegís la región: todo el mundo, América del Sur, América del Norte y Central, Europa, África, Asia u Oceanía. El mapa arranca encuadrado ahí y atenúa el resto.
- Los países muy chicos (islas, microestados) tienen un puntito, y un click en el agua cerca de una isla o archipiélago cuenta como ese país.
- Al pasar el mouse se resalta el territorio entero con borde blanco; si es chico, además se marca con un anillo.
- Islas y microestados usan el mapa de alta resolución (Natural Earth 10m), así se ven bien con zoom.

## Mapa

- **Planisferio** (proyección Natural Earth) o **Globo** (ortográfica, se gira arrastrando).
- Zoom con rueda, pellizco o los botones `+` / `−` (hacia donde está el puntero); `⤢` vuelve a la vista de la región.

## Idiomas

Español e inglés, con el selector ES/EN del menú. Arranca en el idioma del navegador y recuerda la elección.

Para módulos nuevos (`js/i18n.js`):

- El idioma está en `document.documentElement.lang` y en `localStorage["mundoclick:idioma"]`.
- Al cambiarlo se dispara `document` → evento `mundoclick:idioma` con `detail: { idioma }`.
- `MundoClick.t(clave, vars)`, `MundoClick.idioma()`, `MundoClick.setIdioma("en")`, `MundoClick.nombrePais(id)`.
- `MundoClick.registrarTextos({ es: {...}, en: {...} })` suma textos; en el HTML, `data-i18n`, `data-i18n-title` y `data-i18n-aria`.
- En `data/countries.js`, `name` es `{ es, en }`.

## Jugar en local

Abrí `index.html` en el navegador. No hace falta instalar nada.

## Subir a itch.io

1. `npm run zip` (genera `dist/juego.zip` con `index.html` en la raíz).
2. En itch.io: *Create new project* → *Kind of project: HTML* → subí el zip y marcá *This file will be played in the browser*.

## Datos

Los archivos de `data/` y `flags/` se generan con `npm install && npm run build:data` a partir de:

- [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth, dominio público)
- [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- [countries-list](https://github.com/annexare/Countries) para los continentes
- [i18n-iso-countries](https://github.com/michaelwittig/node-i18n-iso-countries) para los nombres en español
- [d3](https://d3js.org) y [topojson-client](https://github.com/topojson/topojson-client) en `vendor/` (ISC)
