/* Grupos: armás un grupo con amigos (o te unís con un código) y ven la tabla del desafío diario,
 * día por día y acumulada. Los datos viven en Supabase (ver supabase/grupos.sql y README).
 *
 * Se engancha al modo pistas sin tocarlo:
 *  - escucha el evento "mundoclick:diario" ({ fecha, puntos, resultados }) al terminar el diario;
 *  - usa window.MundoClick.jugarDiario() si existe, para el botón "Jugar el de hoy". */
(function () {
  // Datos públicos del proyecto de Supabase (Project Settings → API). Nunca pongas acá la clave secreta.
  const SUPABASE_URL = "";
  const SUPABASE_KEY = ""; // la "publishable" (sb_publishable_…) o la "anon public" (eyJ…)

  const NUM = ["❌", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣"];
  const LS = "mundoclick.grupos.v1";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  const enabled = !!(SUPABASE_URL && SUPABASE_KEY);
  if (!enabled) return; // sin cuenta configurada, el juego sigue igual sin grupos

  // ---------- Idioma (ES / EN) ----------
  // Sigue el idioma del juego (js/i18n.js): <html lang> o "mundoclick:idioma" en localStorage.
  // Al cambiarlo, el juego dispara document "mundoclick:idioma" y el panel se vuelve a dibujar.
  const TXT = {
    es: {
      abrir: "👥 Grupos: tabla del diario con amigos",
      volver: "Volver", cerrar: "Cerrar",
      tuNombre: "Tu nombre", nombreSub: "Así te van a ver tus amigos en la tabla.", listo: "Listo",
      grupos: "Grupos", jugasComo: "Jugás como {n} · ", cambiar: "cambiar",
      sinGrupos: "Todavía no estás en ningún grupo. Creá uno y pasales el código a tus amigos, o unite con el código que te pasaron.",
      jugadores: (n) => `${n} ${n === 1 ? "jugador" : "jugadores"}`,
      codigoGrupo: "Código del grupo", unirme: "Unirme", nombreNuevo: "Nombre del grupo nuevo", crear: "Crear",
      invitar: "Invitar",
      invitacion: (g, c) => `🌍 Sumate a mi grupo "${g}" de Mundo Click y jugamos el desafío del día.\nEntrá al modo pistas → Grupos → código ${c}`,
      creado: "¡Grupo creado! Pasales el código a tus amigos para que se unan.",
      jugarHoy: "▶ Jugar el desafío de hoy", porDia: "Por día", acumulado: "Acumulado",
      diaAnt: "Día anterior", diaSig: "Día siguiente", hoy: "Hoy", ayer: "Ayer",
      dias: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
      cargando: "Cargando…", salir: "Salir del grupo", salirSeguro: "¿Seguro? Tocá de nuevo para salir",
      nadieDia: "Nadie jugó este día todavía.", faltan: (l) => `Falta${l.length === 1 ? "" : "n"}: ${l.join(", ")}`,
      sinResultados: "Todavía no hay resultados en este grupo.",
      jugador: "Jugador", diasGan: "días · 🏆", puntos: "Puntos", ganadosNota: "🏆 = días que ganó (o empató primero).",
      copiado: "Copiado: pegalo en el chat 📋", noCopie: "No pude copiar: pasales el código",
      verTabla: "👥 Ver la tabla de mis grupos", armaGrupo: "👥 Armá un grupo y compará con amigos",
      sinConexion: "No hay conexión con el servidor. Probá de nuevo en un rato.",
      errorServidor: (n) => `Error del servidor (${n})`,
      err: {
        "jugador inválido": "No pudimos reconocerte. Probá recargar la página.",
        "falta el nombre del grupo": "Falta el nombre del grupo.",
        "creaste demasiados grupos": "Creaste demasiados grupos.",
        "no existe un grupo con ese código": "No existe un grupo con ese código.",
        "el grupo está lleno": "El grupo está lleno.",
        "estás en demasiados grupos": "Estás en demasiados grupos.",
        "no estás en ese grupo": "No estás en ese grupo.",
      },
    },
    en: {
      abrir: "👥 Groups: daily leaderboard with friends",
      volver: "Back", cerrar: "Close",
      tuNombre: "Your name", nombreSub: "This is how your friends will see you on the leaderboard.", listo: "Done",
      grupos: "Groups", jugasComo: "Playing as {n} · ", cambiar: "change",
      sinGrupos: "You're not in any group yet. Create one and send the code to your friends, or join with a code they sent you.",
      jugadores: (n) => `${n} ${n === 1 ? "player" : "players"}`,
      codigoGrupo: "Group code", unirme: "Join", nombreNuevo: "New group name", crear: "Create",
      invitar: "Invite",
      invitacion: (g, c) => `🌍 Join my Mundo Click group "${g}" and let's play the daily challenge.\nGo to Clues mode → Groups → code ${c}`,
      creado: "Group created! Send the code to your friends so they can join.",
      jugarHoy: "▶ Play today's challenge", porDia: "By day", acumulado: "All time",
      diaAnt: "Previous day", diaSig: "Next day", hoy: "Today", ayer: "Yesterday",
      dias: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      cargando: "Loading…", salir: "Leave group", salirSeguro: "Sure? Tap again to leave",
      nadieDia: "Nobody has played this day yet.", faltan: (l) => `Still to play: ${l.join(", ")}`,
      sinResultados: "No results in this group yet.",
      jugador: "Player", diasGan: "days · 🏆", puntos: "Points", ganadosNota: "🏆 = days won (or tied for first).",
      copiado: "Copied: paste it in the chat 📋", noCopie: "Couldn't copy: send them the code",
      verTabla: "👥 See my groups' leaderboard", armaGrupo: "👥 Make a group and compare with friends",
      sinConexion: "Can't reach the server. Try again in a while.",
      errorServidor: (n) => `Server error (${n})`,
      err: {
        "jugador inválido": "We couldn't recognize you. Try reloading the page.",
        "falta el nombre del grupo": "The group needs a name.",
        "creaste demasiados grupos": "You've created too many groups.",
        "no existe un grupo con ese código": "There's no group with that code.",
        "el grupo está lleno": "That group is full.",
        "estás en demasiados grupos": "You're in too many groups.",
        "no estás en ese grupo": "You're not in that group.",
        "fecha inválida": "Invalid date.",
        "resultado inválido": "Invalid result.",
      },
    },
  };
  function idioma() {
    const mc = window.MundoClick;
    if (mc && typeof mc.idioma === "function") return mc.idioma() === "en" ? "en" : "es";
    let l = document.documentElement.lang || "";
    try {
      l = localStorage.getItem("mundoclick:idioma") || l;
    } catch {}
    return /^en/i.test(l) ? "en" : "es";
  }
  const t = (k, ...a) => {
    const v = TXT[idioma()][k];
    return typeof v === "function" ? v(...a) : v;
  };
  const tErr = (m) => TXT[idioma()].err[m] || m;

  // ---------- Fechas (locales, como el desafío diario) ----------
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoy = () => iso(new Date());
  const sumarDias = (f, n) => {
    const [y, m, d] = f.split("-").map(Number);
    return iso(new Date(y, m - 1, d + n));
  };
  function fechaLinda(f) {
    if (f === hoy()) return t("hoy");
    if (f === sumarDias(hoy(), -1)) return t("ayer");
    const [y, m, d] = f.split("-").map(Number);
    const dia = t("dias")[new Date(y, m - 1, d).getDay()];
    return idioma() === "en" ? `${dia} ${m}/${d}` : `${dia} ${d}/${m}`;
  }

  // ---------- Estado guardado en el navegador ----------
  function load() {
    try {
      return JSON.parse(localStorage.getItem(LS)) || {};
    } catch {
      return {};
    }
  }
  const store = load();
  const save = () => {
    try {
      localStorage.setItem(LS, JSON.stringify(store));
    } catch {}
  };
  if (!store.id) {
    store.id = crypto.randomUUID ? crypto.randomUUID() : uuid();
    store.secreto = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
    store.nombre = "";
    store.grupos = [];
    store.pendientes = []; // resultados del diario que todavía no se pudieron mandar
    store.enviados = {}; // fecha → true
    save();
  }
  store.enviados = store.enviados || {};
  // El modo pistas guarda cada diario jugado en "mundoclick:pistas:diario:AAAA-MM-DD".
  function diarioGuardado(fecha) {
    try {
      return JSON.parse(localStorage.getItem(`mundoclick:pistas:diario:${fecha}`));
    } catch {
      return null;
    }
  }
  function encolar(fecha, resultados) {
    if (store.enviados[fecha] || store.pendientes.some((p) => p.fecha === fecha)) return;
    store.pendientes.push({ fecha, resultados: resultados.map(Number) });
    save();
  }
  // Diarios jugados antes de tener grupo (o sin conexión): se mandan igual, hasta 2 días atrás.
  for (const f of [sumarDias(hoy(), -2), sumarDias(hoy(), -1), hoy()]) {
    const g = diarioGuardado(f);
    if (g && Array.isArray(g.results)) encolar(f, g.results);
  }
  function uuid() {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ---------- Servidor ----------
  async function rpc(fn, args) {
    const headers = { "Content-Type": "application/json", apikey: SUPABASE_KEY };
    // Las claves viejas (anon, un JWT) también van como Bearer; las nuevas "publishable" no.
    if (SUPABASE_KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
    let res;
    try {
      res = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers,
        body: JSON.stringify(args),
      });
    } catch {
      throw new Error(t("sinConexion"));
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.message && tErr(body.message)) || t("errorServidor", res.status));
    return body;
  }
  const yo = () => ({ p_jugador: store.id, p_secreto: store.secreto });

  async function enviarPendientes() {
    if (!store.nombre || !store.pendientes.length) return;
    for (const p of [...store.pendientes]) {
      try {
        await rpc("enviar_resultado", { ...yo(), p_nombre: store.nombre, p_fecha: p.fecha, p_detalle: p.resultados });
        store.pendientes = store.pendientes.filter((x) => x !== p);
        store.enviados[p.fecha] = true;
      } catch (e) {
        // Fecha vencida o dato inválido: no tiene sentido reintentar.
        if (/inválid|invalid/i.test(e.message)) store.pendientes = store.pendientes.filter((x) => x !== p);
        else break;
      }
    }
    save();
  }

  // ---------- Interfaz ----------
  const overlay = el("div", "overlay hidden");
  overlay.id = "grupos";
  const panel = el("div", "panel grupos-panel");
  overlay.append(panel);
  $("app").append(overlay);
  overlay.addEventListener("click", (e) => e.target === overlay && cerrar());
  document.addEventListener("keydown", (e) => e.key === "Escape" && !overlay.classList.contains("hidden") && cerrar());

  // Botón en el menú del modo pistas, debajo del desafío del día.
  const abrirBtn = el("button", "secondary wide grupos-btn", t("abrir"));
  abrirBtn.addEventListener("click", () => abrir());
  const ancla = $("daily-note") || $("start");
  if (ancla) ancla.after(abrirBtn);

  let vista = { tipo: "lista" }; // o { tipo: "grupo", codigo, fecha, tab }

  function cerrar() {
    overlay.classList.add("hidden");
  }
  function abrir(v) {
    if (v) vista = v;
    overlay.classList.remove("hidden");
    render();
  }

  function header(titulo, onBack) {
    const h = el("div", "g-head");
    if (onBack) {
      const back = el("button", "g-icon", "←");
      back.title = t("volver");
      back.addEventListener("click", onBack);
      h.append(back);
    } else h.append(el("span"));
    h.append(el("h2", null, titulo));
    const x = el("button", "g-icon", "✕");
    x.title = t("cerrar");
    x.addEventListener("click", cerrar);
    h.append(x);
    return h;
  }
  function errorBox() {
    return el("p", "error hidden");
  }
  function showError(box, e) {
    box.textContent = e.message || String(e);
    box.classList.remove("hidden");
  }
  function busy(btn, on) {
    btn.disabled = on;
    btn.classList.toggle("busy", on);
  }

  function render() {
    panel.replaceChildren();
    if (!store.nombre) return renderNombre();
    if (vista.tipo === "grupo") return renderGrupo();
    renderLista();
  }

  function renderNombre(volver) {
    panel.replaceChildren(header(t("tuNombre"), volver ? () => render() : null));
    panel.append(el("p", "sub", t("nombreSub")));
    const row = el("div", "code-row");
    const inp = el("input");
    inp.maxLength = 20;
    inp.placeholder = t("tuNombre");
    inp.value = store.nombre || "";
    inp.className = "g-name";
    const ok = el("button", "secondary", t("listo"));
    row.append(inp, ok);
    const err = errorBox();
    panel.append(row, err);
    const go = async () => {
      const n = inp.value.trim();
      if (!n) return inp.focus();
      busy(ok, true);
      try {
        const grupos = await rpc("mis_grupos", { ...yo(), p_nombre: n });
        store.nombre = n;
        store.grupos = grupos;
        save();
        await enviarPendientes();
        render();
      } catch (e) {
        showError(err, e);
      } finally {
        busy(ok, false);
      }
    };
    ok.addEventListener("click", go);
    inp.addEventListener("keydown", (e) => e.key === "Enter" && go());
    setTimeout(() => inp.focus(), 50);
  }

  function renderLista() {
    panel.append(header(t("grupos")));
    const quien = el("p", "sub g-quien");
    quien.append(t("jugasComo").replace("{n}", store.nombre));
    const cambiar = el("a", null, t("cambiar"));
    cambiar.href = "#";
    cambiar.addEventListener("click", (e) => {
      e.preventDefault();
      renderNombre(true);
    });
    quien.append(cambiar);
    panel.append(quien);

    const lista = el("div", "g-lista");
    const pintar = () => {
      lista.replaceChildren();
      if (!store.grupos.length) {
        lista.append(el("p", "g-vacio", t("sinGrupos")));
      }
      for (const g of store.grupos) {
        const b = el("button", "g-item");
        b.append(el("strong", null, g.nombre), el("span", "g-meta", `${g.codigo} · ${t("jugadores", g.miembros)}`));
        b.addEventListener("click", () => abrir({ tipo: "grupo", codigo: g.codigo, nombre: g.nombre, fecha: hoy(), tab: "dia" }));
        lista.append(b);
      }
    };
    pintar();
    panel.append(lista);

    // Unirse
    const err = errorBox();
    const unir = el("div", "code-row");
    const cod = el("input");
    cod.placeholder = t("codigoGrupo");
    cod.maxLength = 8;
    cod.autocomplete = "off";
    cod.spellcheck = false;
    const unirBtn = el("button", "secondary", t("unirme"));
    unir.append(cod, unirBtn);
    // Crear
    const crear = el("div", "code-row");
    const nom = el("input", "g-name");
    nom.placeholder = t("nombreNuevo");
    nom.maxLength = 30;
    const crearBtn = el("button", "secondary", t("crear"));
    crear.append(nom, crearBtn);
    panel.append(unir, crear, err);

    const unirse = async () => {
      if (!cod.value.trim()) return cod.focus();
      err.classList.add("hidden");
      busy(unirBtn, true);
      try {
        const r = await rpc("unirse_grupo", { ...yo(), p_nombre: store.nombre, p_codigo: cod.value });
        store.grupos = r.grupos;
        save();
        abrir({ tipo: "grupo", codigo: r.codigo, nombre: r.nombre, fecha: hoy(), tab: "dia" });
      } catch (e) {
        showError(err, e);
      } finally {
        busy(unirBtn, false);
      }
    };
    const crearGrupo = async () => {
      if (!nom.value.trim()) return nom.focus();
      err.classList.add("hidden");
      busy(crearBtn, true);
      try {
        const r = await rpc("crear_grupo", { ...yo(), p_nombre: store.nombre, p_grupo: nom.value });
        store.grupos = r.grupos;
        save();
        abrir({ tipo: "grupo", codigo: r.codigo, nombre: r.nombre, fecha: hoy(), tab: "dia", nuevo: true });
      } catch (e) {
        showError(err, e);
      } finally {
        busy(crearBtn, false);
      }
    };
    unirBtn.addEventListener("click", unirse);
    cod.addEventListener("keydown", (e) => e.key === "Enter" && unirse());
    crearBtn.addEventListener("click", crearGrupo);
    nom.addEventListener("keydown", (e) => e.key === "Enter" && crearGrupo());

    // Refresca la lista (cantidad de jugadores, grupos borrados) sin bloquear.
    rpc("mis_grupos", { ...yo(), p_nombre: store.nombre })
      .then((g) => {
        store.grupos = g;
        save();
        pintar();
      })
      .catch(() => {});
  }

  function renderGrupo() {
    const v = vista;
    panel.append(header(v.nombre || v.codigo, () => abrir({ tipo: "lista" })));

    // Código para compartir
    const share = el("div", "g-share");
    share.append(el("span", "label", t("codigoGrupo")), el("span", "g-code", v.codigo));
    const copiar = el("button", "secondary", t("invitar"));
    copiar.addEventListener("click", () =>
      copiarTexto(t("invitacion", v.nombre, v.codigo))
    );
    share.append(copiar);
    panel.append(share);
    if (v.nuevo) panel.append(el("p", "g-tip", t("creado")));

    // Jugar el de hoy
    if (!diarioGuardado(hoy()) && window.MundoClick && window.MundoClick.jugarDiario) {
      const jugar = el("button", "primary g-jugar", t("jugarHoy"));
      jugar.addEventListener("click", () => {
        cerrar();
        window.MundoClick.jugarDiario();
      });
      panel.append(jugar);
    }

    // Pestañas y navegación de días
    const tabs = el("div", "seg g-tabs");
    for (const [k, txt] of [["dia", t("porDia")], ["total", t("acumulado")]]) {
      const b = el("button", v.tab === k ? "active" : "", txt);
      b.addEventListener("click", () => abrir({ ...v, tab: k, nuevo: false }));
      tabs.append(b);
    }
    panel.append(tabs);

    if (v.tab === "dia") {
      const nav = el("div", "g-nav");
      const prev = el("button", "g-icon", "‹");
      prev.title = t("diaAnt");
      prev.addEventListener("click", () => abrir({ ...v, fecha: sumarDias(v.fecha, -1), nuevo: false }));
      const next = el("button", "g-icon", "›");
      next.title = t("diaSig");
      next.disabled = v.fecha >= hoy();
      next.addEventListener("click", () => abrir({ ...v, fecha: sumarDias(v.fecha, 1), nuevo: false }));
      nav.append(prev, el("strong", null, fechaLinda(v.fecha)), next);
      panel.append(nav);
    }

    const tabla = el("div", "g-tabla");
    tabla.append(el("p", "g-vacio", t("cargando")));
    panel.append(tabla);

    const salir = el("button", "g-salir", t("salir"));
    salir.addEventListener("click", async () => {
      if (!salir.dataset.ok) {
        salir.dataset.ok = "1";
        salir.textContent = t("salirSeguro");
        return;
      }
      busy(salir, true);
      try {
        store.grupos = await rpc("salir_grupo", { ...yo(), p_codigo: v.codigo });
        save();
        abrir({ tipo: "lista" });
      } catch (e) {
        busy(salir, false);
        tabla.replaceChildren(el("p", "error", e.message));
      }
    });
    panel.append(salir);

    enviarPendientes()
      .then(() => rpc("tabla_grupo", { ...yo(), p_codigo: v.codigo, p_fecha: v.fecha }))
      .then((tb) => {
        if (vista !== v) return; // ya se fue a otra pantalla
        tabla.replaceChildren(...(v.tab === "dia" ? filasDia(tb) : filasTotal(tb)));
      })
      .catch((e) => {
        if (vista === v) tabla.replaceChildren(el("p", "error", e.message));
      });
  }

  function medalla(i) {
    return ["🥇", "🥈", "🥉"][i] || `${i + 1}.`;
  }

  function filasDia(tb) {
    const jugaron = tb.dia.filter((r) => r.puntos != null);
    const faltan = tb.dia.filter((r) => r.puntos == null);
    const out = [];
    if (!jugaron.length) out.push(el("p", "g-vacio", t("nadieDia")));
    jugaron.forEach((r, i) => {
      const row = el("div", "g-row" + (r.yo ? " yo" : ""));
      const pos = i > 0 && r.puntos === jugaron[i - 1].puntos ? out[out.length - 1].dataset.pos : medalla(i);
      row.dataset.pos = pos;
      row.append(el("span", "g-pos", pos), el("span", "g-nombre", r.nombre), el("span", "g-detalle", r.detalle.map((x) => NUM[x]).join("")), el("strong", "g-pts", r.puntos));
      out.push(row);
    });
    if (faltan.length) out.push(el("p", "g-faltan", t("faltan", faltan.map((r) => r.nombre))));
    return out;
  }

  function filasTotal(tb) {
    const out = [];
    const jugaron = tb.total.filter((r) => r.dias > 0);
    if (!jugaron.length) return [el("p", "g-vacio", t("sinResultados"))];
    const head = el("div", "g-row g-th");
    head.append(el("span"), el("span", null, t("jugador")), el("span", null, t("diasGan")), el("span", "g-pts", t("puntos")));
    out.push(head);
    tb.total.forEach((r, i) => {
      const row = el("div", "g-row" + (r.yo ? " yo" : ""));
      row.append(el("span", "g-pos", r.dias ? medalla(i) : "–"), el("span", "g-nombre", r.nombre), el("span", "g-detalle", `${r.dias} · ${r.ganados}`), el("strong", "g-pts", r.puntos));
      out.push(row);
    });
    out.push(el("p", "g-faltan", t("ganadosNota")));
    return out;
  }

  async function copiarTexto(text) {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      aviso(t("copiado"));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      aviso(ok ? t("copiado") : t("noCopie"));
    }
  }
  function aviso(text) {
    const t = $("toast");
    if (!t) return;
    t.textContent = text;
    t.className = "show ok";
    clearTimeout(aviso.timer);
    aviso.timer = setTimeout(() => (t.className = "ok"), 1800);
  }

  // ---------- Al terminar el desafío diario ----------
  document.addEventListener("mundoclick:diario", async (e) => {
    const d = e.detail || {};
    if (!d.fecha || !Array.isArray(d.resultados)) return;
    encolar(d.fecha, d.resultados);
    // En la pantalla final, un acceso a la tabla del grupo.
    const end = document.querySelector("#end .panel");
    if (end && !$("g-end")) {
      const box = el("div", "g-end");
      box.id = "g-end";
      const again = $("again");
      if (again) again.before(box);
      else end.append(box);
    }
    const box = $("g-end");
    if (box) {
      box.replaceChildren();
      const btn = el("button", "secondary wide", store.grupos.length ? t("verTabla") : t("armaGrupo"));
      btn.addEventListener("click", () => {
        $("end").classList.add("hidden");
        $("menu").classList.remove("hidden");
        const g = store.grupos[0];
        abrir(store.grupos.length === 1 ? { tipo: "grupo", codigo: g.codigo, nombre: g.nombre, fecha: d.fecha, tab: "dia" } : { tipo: "lista" });
      });
      box.append(btn);
    }
    await enviarPendientes();
  });

  // Cambio de idioma: rehace el botón y el panel abierto.
  document.addEventListener("mundoclick:idioma", () => {
    abrirBtn.textContent = t("abrir");
    if (!overlay.classList.contains("hidden")) render();
  });

  // Si quedó algo sin mandar de otra vez, se intenta al cargar.
  enviarPendientes();

  // Expone para depurar desde la consola.
  window.MundoClickGrupos = { abrir, store };
})();
