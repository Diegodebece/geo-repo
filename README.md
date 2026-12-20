# Mundo Click

Juego de geografía en el navegador (HTML5, sin servidor). Pensado para subir a itch.io.

## Modo sencillo

Te mostramos la bandera y el nombre de un país; lo tenés que clickear en el mapa.

- 10 países por partida, 3 intentos por país.
- Puntos: 100 al primer intento (+ hasta 50 extra si acertás en menos de 10 s), 50 al segundo, 25 al tercero.
- Si errás los 3, el mapa te muestra dónde estaba.
- Los países muy chicos (islas, microestados) tienen además un puntito para que se puedan clickear.

## Mapa

- **Planisferio** (proyección Natural Earth) o **Globo** (ortográfica, se gira arrastrando).
- Zoom con rueda, pellizco o los botones `+` / `−`; `⤢` vuelve a la vista completa.

## Jugar en local

Abrí `index.html` en el navegador. No hace falta instalar nada.

## Subir a itch.io

1. `npm run zip` (genera `dist/juego.zip` con `index.html` en la raíz).
2. En itch.io: *Create new project* → *Kind of project: HTML* → subí el zip y marcá *This file will be played in the browser*.

## Datos

Los archivos de `data/` y `flags/` se generan con `npm install && npm run build:data` a partir de:

- [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth, dominio público)
- [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- [i18n-iso-countries](https://github.com/michaelwittig/node-i18n-iso-countries) para los nombres en español
- [d3](https://d3js.org) y [topojson-client](https://github.com/topojson/topojson-client) en `vendor/` (ISC)
