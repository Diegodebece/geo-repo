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

  // ---------- Fechas (locales, como el desafío diario) ----------
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoy = () => iso(new Date());
  const sumarDias = (f, n) => {
    const [y, m, d] = f.split("-").map(Number);
    return iso(new Date(y, m - 1, d + n));
  };
  const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  function fechaLinda(f) {
    if (f === hoy()) return "Hoy";
    if (f === sumarDias(hoy(), -1)) return "Ayer";
    const [y, m, d] = f.split("-").map(Number);
    return `${DIAS[new Date(y, m - 1, d).getDay()]} ${d}/${m}`;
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
      throw new Error("No hay conexión con el servidor. Probá de nuevo en un rato.");
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.message) || `Error del servidor (${res.status})`);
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
        if (/inválid/.test(e.message)) store.pendientes = store.pendientes.filter((x) => x !== p);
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
  const abrirBtn = el("button", "secondary wide grupos-btn", "👥 Grupos: tabla del diario con amigos");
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
      back.title = "Volver";
      back.addEventListener("click", onBack);
      h.append(back);
    } else h.append(el("span"));
    h.append(el("h2", null, titulo));
    const x = el("button", "g-icon", "✕");
    x.title = "Cerrar";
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
    panel.replaceChildren(header("Tu nombre", volver ? () => render() : null));
    panel.append(el("p", "sub", "Así te van a ver tus amigos en la tabla."));
    const row = el("div", "code-row");
    const inp = el("input");
    inp.maxLength = 20;
    inp.placeholder = "Tu nombre";
    inp.value = store.nombre || "";
    inp.className = "g-name";
    const ok = el("button", "secondary", "Listo");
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
    panel.append(header("Grupos"));
    const quien = el("p", "sub g-quien");
    quien.append(`Jugás como ${store.nombre} · `);
    const cambiar = el("a", null, "cambiar");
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
        lista.append(el("p", "g-vacio", "Todavía no estás en ningún grupo. Creá uno y pasales el código a tus amigos, o unite con el código que te pasaron."));
      }
      for (const g of store.grupos) {
        const b = el("button", "g-item");
        b.append(el("strong", null, g.nombre), el("span", "g-meta", `${g.codigo} · ${g.miembros} ${g.miembros === 1 ? "jugador" : "jugadores"}`));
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
    cod.placeholder = "Código del grupo";
    cod.maxLength = 8;
    cod.autocomplete = "off";
    cod.spellcheck = false;
    const unirBtn = el("button", "secondary", "Unirme");
    unir.append(cod, unirBtn);
    // Crear
    const crear = el("div", "code-row");
    const nom = el("input", "g-name");
    nom.placeholder = "Nombre del grupo nuevo";
    nom.maxLength = 30;
    const crearBtn = el("button", "secondary", "Crear");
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
    share.append(el("span", "label", "Código del grupo"), el("span", "g-code", v.codigo));
    const copiar = el("button", "secondary", "Invitar");
    copiar.addEventListener("click", () =>
      copiarTexto(
        `🌍 Sumate a mi grupo "${v.nombre}" de Mundo Click y jugamos el desafío diario.\n` +
          `Entrá al modo pistas → Grupos → código ${v.codigo}`
      )
    );
    share.append(copiar);
    panel.append(share);
    if (v.nuevo) panel.append(el("p", "g-tip", "¡Grupo creado! Pasales el código a tus amigos para que se unan."));

    // Jugar el de hoy
    if (!diarioGuardado(hoy()) && window.MundoClick && window.MundoClick.jugarDiario) {
      const jugar = el("button", "primary g-jugar", "▶ Jugar el desafío de hoy");
      jugar.addEventListener("click", () => {
        cerrar();
        window.MundoClick.jugarDiario();
      });
      panel.append(jugar);
    }

    // Pestañas y navegación de días
    const tabs = el("div", "seg g-tabs");
    for (const [k, t] of [["dia", "Por día"], ["total", "Acumulado"]]) {
      const b = el("button", v.tab === k ? "active" : "", t);
      b.addEventListener("click", () => abrir({ ...v, tab: k, nuevo: false }));
      tabs.append(b);
    }
    panel.append(tabs);

    if (v.tab === "dia") {
      const nav = el("div", "g-nav");
      const prev = el("button", "g-icon", "‹");
      prev.title = "Día anterior";
      prev.addEventListener("click", () => abrir({ ...v, fecha: sumarDias(v.fecha, -1), nuevo: false }));
      const next = el("button", "g-icon", "›");
      next.title = "Día siguiente";
      next.disabled = v.fecha >= hoy();
      next.addEventListener("click", () => abrir({ ...v, fecha: sumarDias(v.fecha, 1), nuevo: false }));
      nav.append(prev, el("strong", null, fechaLinda(v.fecha)), next);
      panel.append(nav);
    }

    const tabla = el("div", "g-tabla");
    tabla.append(el("p", "g-vacio", "Cargando…"));
    panel.append(tabla);

    const salir = el("button", "g-salir", "Salir del grupo");
    salir.addEventListener("click", async () => {
      if (!salir.dataset.ok) {
        salir.dataset.ok = "1";
        salir.textContent = "¿Seguro? Tocá de nuevo para salir";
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
      .then((t) => {
        if (vista !== v) return; // ya se fue a otra pantalla
        tabla.replaceChildren(...(v.tab === "dia" ? filasDia(t) : filasTotal(t)));
      })
      .catch((e) => {
        if (vista === v) tabla.replaceChildren(el("p", "error", e.message));
      });
  }

  function medalla(i) {
    return ["🥇", "🥈", "🥉"][i] || `${i + 1}.`;
  }

  function filasDia(t) {
    const jugaron = t.dia.filter((r) => r.puntos != null);
    const faltan = t.dia.filter((r) => r.puntos == null);
    const out = [];
    if (!jugaron.length) out.push(el("p", "g-vacio", "Nadie jugó este día todavía."));
    jugaron.forEach((r, i) => {
      const row = el("div", "g-row" + (r.yo ? " yo" : ""));
      const pos = i > 0 && r.puntos === jugaron[i - 1].puntos ? out[out.length - 1].dataset.pos : medalla(i);
      row.dataset.pos = pos;
      row.append(el("span", "g-pos", pos), el("span", "g-nombre", r.nombre), el("span", "g-detalle", r.detalle.map((x) => NUM[x]).join("")), el("strong", "g-pts", r.puntos));
      out.push(row);
    });
    if (faltan.length) out.push(el("p", "g-faltan", `Falta${faltan.length === 1 ? "" : "n"}: ${faltan.map((r) => r.nombre).join(", ")}`));
    return out;
  }

  function filasTotal(t) {
    const out = [];
    const jugaron = t.total.filter((r) => r.dias > 0);
    if (!jugaron.length) return [el("p", "g-vacio", "Todavía no hay resultados en este grupo.")];
    const head = el("div", "g-row g-th");
    head.append(el("span"), el("span", null, "Jugador"), el("span", null, "días · 🏆"), el("span", "g-pts", "Puntos"));
    out.push(head);
    t.total.forEach((r, i) => {
      const row = el("div", "g-row" + (r.yo ? " yo" : ""));
      row.append(el("span", "g-pos", r.dias ? medalla(i) : "–"), el("span", "g-nombre", r.nombre), el("span", "g-detalle", `${r.dias} · ${r.ganados}`), el("strong", "g-pts", r.puntos));
      out.push(row);
    });
    out.push(el("p", "g-faltan", "🏆 = días que ganó (o empató primero)."));
    return out;
  }

  async function copiarTexto(text) {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      aviso("Copiado: pegalo en el chat 📋");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      aviso(ok ? "Copiado: pegalo en el chat 📋" : "No pude copiar: pasales el código");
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
      const btn = el("button", "secondary wide", store.grupos.length ? "👥 Ver la tabla de mis grupos" : "👥 Armá un grupo y compará con amigos");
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

  // Si quedó algo sin mandar de otra vez, se intenta al cargar.
  enviarPendientes();

  // Expone para depurar desde la consola.
  window.MundoClickGrupos = { abrir, store };
})();
