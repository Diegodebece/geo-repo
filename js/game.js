/* Modo sencillo: te damos bandera + nombre, lo encontrás en el mapa. */
(function () {
  const ROUNDS = 10;
  const MAX_TRIES = 3;
  const POINTS = [100, 50, 25]; // por acierto en el 1.º, 2.º o 3.er intento
  const SPEED_BONUS = 50; // extra si acertás al primer intento rápido
  const BONUS_SECONDS = 10;

  // Cajas [lon0, lat0, lon1, lat1] para encuadrar cada región.
  const REGIONS = [
    { id: "ALL", box: null },
    { id: "SA", box: [-82, -56, -34, 13] },
    { id: "NA", box: [-128, 6, -58, 56] },
    { id: "EU", box: [-25, 35, 45, 71] },
    { id: "AF", box: [-19, -36, 52, 38] },
    { id: "AS", box: [26, -11, 146, 56] },
    { id: "OC", box: [112, -48, 180, 16] },
  ];

  const C = window.COUNTRIES;
  const { t, nombrePais } = window.MundoClick;
  const $ = (id) => document.getElementById(id);
  const flagUrl = (id) => `flags/${id}.svg`;

  let state = null;
  let view = "flat";
  let region = REGIONS[0];
  let lastResult = null;

  const inRegion = (id, r) => r.id === "ALL" || (C[id].regions || []).includes(r.id);

  const map = new WorldMap($("map"), {
    isClickable: (id) => id in C,
    onClick: (id) => guess(id),
  });

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function setView(v) {
    view = v;
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    map.setView(v);
  }

  function setRegion(r) {
    region = r;
    document.querySelectorAll("#regions button").forEach((b) => b.classList.toggle("active", b.dataset.region === r.id));
    const ids = r.id === "ALL" ? null : new Set(Object.keys(C).filter((id) => inRegion(id, r)));
    map.setRegion(ids, r.box);
    map.reset();
  }

  function start() {
    const pool = Object.keys(C).filter((id) => C[id].pool && map.byId.has(id) && inRegion(id, region));
    state = { queue: shuffle(pool).slice(0, ROUNDS), round: 0, score: 0, streak: 0, results: [] };
    $("menu").classList.add("hidden");
    $("end").classList.add("hidden");
    $("hud").classList.remove("hidden");
    next();
  }

  function next() {
    map.clearMarks();
    if (state.round >= state.queue.length) return finish();
    const id = state.queue[state.round];
    state.target = id;
    state.tries = 0;
    state.locked = false;
    state.startedAt = performance.now();
    $("target-flag").src = flagUrl(id);
    $("target-name").textContent = nombrePais(id);
    updateHud();
    map.reset();
  }

  function updateHud() {
    $("score").textContent = state.score;
    $("round").textContent = `${Math.min(state.round + 1, state.queue.length)}/${state.queue.length}`;
    $("streak").textContent = state.streak ? `🔥 ${state.streak}` : "0";
    $("tries").textContent = "●".repeat(MAX_TRIES - state.tries) + "○".repeat(state.tries);
  }

  function toast(text, kind, ms = 1600) {
    const t = $("toast");
    t.textContent = text;
    t.className = `show ${kind}`;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.className = kind), ms);
  }

  function guess(id) {
    if (!state || state.locked) return;
    const target = state.target;
    if (id === target) {
      const secs = (performance.now() - state.startedAt) / 1000;
      let pts = POINTS[state.tries];
      if (state.tries === 0 && secs < BONUS_SECONDS) pts += Math.round(SPEED_BONUS * (1 - secs / BONUS_SECONDS));
      state.streak++;
      state.score += pts;
      state.results.push({ id, ok: true, pts });
      map.mark(id, "ok");
      toast(t("toast.ok", { n: pts }), "ok");
      endRound(900);
      return;
    }
    state.tries++;
    map.mark(id, "bad");
    setTimeout(() => map.unmark(id, "bad"), 700);
    if (state.tries >= MAX_TRIES) {
      state.streak = 0;
      state.results.push({ id: target, ok: false, pts: 0 });
      toast(t("toast.reveal", { country: nombrePais(target) }), "info", 2600);
      setTimeout(() => {
        map.mark(target, "reveal");
        map.focus(target);
      }, 400);
      endRound(2600);
    } else {
      toast(t("toast.wrong", { country: nombrePais(id) }), "bad");
    }
    updateHud();
  }

  function endRound(delay) {
    state.locked = true;
    updateHud();
    setTimeout(() => {
      state.round++;
      next();
    }, delay);
  }

  function finish() {
    $("hud").classList.add("hidden");
    $("toast").className = "";
    const ok = state.results.filter((r) => r.ok).length;
    $("final-score").textContent = state.score;
    lastResult = { ok, total: state.queue.length };
    $("final-detail").textContent = t("end.detail", { ...lastResult, region: t(`region.${region.id}`) });
    const list = $("final-list");
    list.replaceChildren(
      ...state.results.map((r) => {
        const row = document.createElement("div");
        const img = document.createElement("img");
        img.src = flagUrl(r.id);
        img.alt = "";
        const name = document.createElement("span");
        name.textContent = `${r.ok ? "✅" : "❌"} ${nombrePais(r.id)}`;
        name.dataset.country = r.id;
        row.append(img, name);
        return row;
      })
    );
    $("end").classList.remove("hidden");
    state = null;
  }

  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("zoom-in").addEventListener("click", () => map.zoomBy(1.6));
  $("zoom-out").addEventListener("click", () => map.zoomBy(1 / 1.6));
  $("zoom-reset").addEventListener("click", () => map.reset());
  $("start").addEventListener("click", start);
  $("again").addEventListener("click", () => {
    $("end").classList.add("hidden");
    $("menu").classList.remove("hidden");
  });
  for (const r of REGIONS) {
    const b = document.createElement("button");
    b.textContent = (r.id === "ALL" ? "🌐 " : "") + t(`region.${r.id}`);
    b.dataset.region = r.id;
    b.addEventListener("click", () => setRegion(r));
    $("regions").append(b);
  }
  setRegion(region);

  // Idioma: botones ES/EN y refresco de los textos armados desde JS.
  function marcarIdioma() {
    const idioma = window.MundoClick.idioma();
    document.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("active", b.dataset.lang === idioma));
  }
  document.querySelectorAll("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => window.MundoClick.setIdioma(b.dataset.lang))
  );
  document.addEventListener("mundoclick:idioma", () => {
    marcarIdioma();
    document.querySelectorAll("#regions button").forEach((b) => {
      b.textContent = (b.dataset.region === "ALL" ? "🌐 " : "") + t(`region.${b.dataset.region}`);
    });
    if (state && state.target) $("target-name").textContent = nombrePais(state.target);
    document.querySelectorAll("#final-list [data-country]").forEach((el) => {
      el.textContent = el.textContent.slice(0, 2) + nombrePais(el.dataset.country);
    });
    const res = $("end").classList.contains("hidden") ? null : lastResult;
    if (res) $("final-detail").textContent = t("end.detail", { ...res, region: t(`region.${region.id}`) });
  });
  window.MundoClick.aplicarHTML();
  marcarIdioma();
  setView(view);
  map.svg.classed("flat", true);
})();
