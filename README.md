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

## Modo pistas (`pistas.html`)

Adiviná el país con pistas cada vez más fáciles. Un click en el mapa por pista.

- 10 países por partida, hasta 6 pistas por país: dato curioso difícil → superficie y fronteras → dato curioso más fácil → región → capital o países limítrofes → bandera.
- Puntos según la pista con la que acertás: 100, 80, 60, 40, 20, 10.
- Cada país tiene 5 sets de pistas; en cada partida sale uno al azar.
- **Desafío por código:** al terminar te da un código (ej. `FXBABM-3L8Q8K`) para pasarle a amigos. Juegan los mismos países y pistas, y al final ven tu resultado ronda por ronda. Fuera de itch.io también funciona como link (`pistas.html#CÓDIGO`). Si completás `PUBLIC_URL` en `js/pistas.js` con la página de itch, el texto para compartir incluye el link.
- **Desafío del día:** la fecha local elige los 10 países, así que todos juegan lo mismo ese día; se juega una vez por día. Al terminar se dispara el evento `mundoclick:diario` (para la tabla de grupos).
- Pistas en español e inglés: escritas a mano en `tools/pistas/*.mjs` (español) y `tools/pistas/en/*.mjs` (inglés); superficie, fronteras y región salen de [world-countries](https://github.com/mledoze/countries) (ODbL). `npm run build:clues` genera `data/clues.js`.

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

## Grupos (tabla del desafío del día)

En el modo pistas, el botón **👥 Grupos** deja crear un grupo o unirse con un código de 6 letras, y ver la tabla del desafío del día de todos los del grupo, día por día y acumulada. Cada jugador cuenta una sola vez por día (la primera partida del diario) y ese resultado aparece en todos sus grupos.

Como itch.io solo sirve archivos estáticos, los grupos guardan los datos en [Supabase](https://supabase.com) (plan gratis). Para activarlos:

1. Crear un proyecto en Supabase.
2. En **SQL Editor → New query**, pegar todo `supabase/grupos.sql` y tocar **Run**.
3. En **Project Settings → API Keys**, copiar la URL del proyecto y la clave **publishable** (o la *anon public* de las claves viejas) en `SUPABASE_URL` y `SUPABASE_KEY`, arriba de `js/grupos.js`. **Nunca** la clave secreta / service_role.

Sin esos dos datos el botón de grupos no aparece y el juego funciona igual. La clave publishable es pública a propósito: las tablas están cerradas con RLS y solo se puede llamar a las funciones de `supabase/grupos.sql`, que validan todo (los puntos se recalculan en el servidor). Ojo: en el plan gratis Supabase pausa el proyecto si pasa una semana sin uso; se reactiva desde el panel.
