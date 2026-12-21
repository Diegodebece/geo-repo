/* Modo pistas: adiviná el país con pistas cada vez más fáciles. Un click por pista.
 * Las partidas salen de una semilla, así que un código reproduce los mismos 10 países
 * para cualquiera que lo juegue. El código también puede llevar los resultados de quien
 * lo compartió, para compararse al final. Todo funciona sin servidor. */
(function () {
  const ROUNDS = 10;
  const CLUES_PER_ROUND = 6;
  const POINTS = [100, 80, 60, 40, 20, 10]; // por acertar con la pista 1, 2, … 6
  // Dirección pública del juego (por ejemplo la página de itch.io) para armar el link.
  // Si queda vacía se usa la dirección actual, salvo dentro de itch.io, donde no se puede saber.
  const PUBLIC_URL = "";

  const C = window.COUNTRIES;
  const MC = window.MundoClick;
  const t = MC.t;
  const nombre = (id) => MC.nombrePais(id);
  // Pistas por idioma: CLUES[idioma][país] = 5 sets de 5 pistas. Los países y los sets
  // son los mismos en los dos idiomas, así el código sirve igual en español y en inglés.
  const clues = () => window.CLUES[MC.idioma()] || window.CLUES.es;
  const $ = (id) => document.getElementById(id);
  const flagUrl = (id) => `flags/${id}.svg`;
  const NUM = ["❌", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣"];

  // ---------- Códigos ----------
  const ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin 0/O ni 1/I para no confundir
  const BITS = 30; // 6 caracteres de 5 bits

  function enc(n) {
    let s = "";
    for (let i = 0; i < 6; i++) {
      s = ABC[n & 31] + s;
      n >>>= 5;
    }
    return s;
  }
  function dec(s) {
    let n = 0;
    for (const ch of s) {
      const v = ABC.indexOf(ch);
      if (v < 0) return null;
      n = n * 32 + v;
    }
    return n;
  }
  // results: número de pista con la que acertó cada ronda (1..6), 0 si no acertó.
  function makeCode(seed, results) {
    let code = enc(seed);
    if (results) code += "-" + enc(results.reduce((n, r, i) => n + r * 2 ** (3 * i), 0));
    return code;
  }
  function parseCode(raw) {
    const s = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (s.length !== 6 && s.length !== 12) return null;
    const seed = dec(s.slice(0, 6));
    if (seed === null) return null;
    let rival = null;
    if (s.length === 12) {
      let n = dec(s.slice(6));
      if (n === null) return null;
      rival = [];
      for (let i = 0; i < ROUNDS; i++) {
        const r = n % 8;
        if (r > CLUES_PER_ROUND) return null;
        rival.push(r);
        n = Math.floor(n / 8);
      }
    }
    return { seed, rival };
  }
  const ptsFor = (r) => (r ? POINTS[r - 1] : 0);

  // ---------- Azar con semilla ----------
  function mulberry32(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pickCountries(seed) {
    const rnd = mulberry32(seed);
    const pool = Object.keys(window.CLUES.es).filter((id) => id in C && map.byId.has(id)).sort();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const queue = pool.slice(0, ROUNDS);
    // Cada país tiene varios sets de pistas; la semilla elige cuál, así el código da el mismo.
    const sets = queue.map((id) => Math.floor(rnd() * window.CLUES.es[id].length));
    return { queue, sets };
  }

  // ---------- Desafío del día ----------
  // La fecha local (AAAA-MM-DD) elige la semilla: todos juegan los mismos países ese día.
  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function dateSeed(date) {
    let h = 2166136261; // FNV-1a
    for (const ch of "mundoclick-pistas-" + date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return (h >>> 0) % 2 ** BITS;
  }
  const dailyKey = (date) => `mundoclick:pistas:diario:${date}`;
  function dailySaved(date) {
    try {
      return JSON.parse(localStorage.getItem(dailyKey(date)));
    } catch {
      return null;
    }
  }
  const prettyDate = (date) => {
    const [, m, d] = date.split("-");
    return MC.idioma() === "en" ? `${m}/${d}` : `${d}/${m}`;
  };

  // Punto de enganche para los grupos (js/grupos.js): al terminar el diario se dispara
  // document "mundoclick:diario" con { fecha, puntos, resultados, codigo }, donde resultados
  // tiene 10 números: la pista con la que acertó (1..6) o 0 si no lo sacó.
  // window.MundoClick.jugarDiario() arranca (o muestra, si ya se jugó) el desafío de hoy.
  function reportDaily(r) {
    document.dispatchEvent(
      new CustomEvent("mundoclick:diario", { detail: { fecha: r.date, puntos: r.score, resultados: r.results, codigo: r.code } })
    );
  }

  // ---------- Juego ----------
  let state = null;
  let challenge = null; // { seed, rival } que vino en un link o código
  let lastEnd = null; // última pantalla final, para retraducirla

  const map = new WorldMap($("map"), {
    isClickable: (id) => id in C,
    onClick: (id) => guess(id),
  });

  function setView(v) {
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    map.setView(v);
  }

  function start(ch, daily = null) {
    const seed = daily ? dateSeed(daily) : ch ? ch.seed : Math.floor(Math.random() * 2 ** BITS);
    state = {
      seed,
      daily,
      rival: ch ? ch.rival : null,
      ...pickCountries(seed),
      round: 0,
      score: 0,
      rivalScore: 0,
      results: [],
    };
    $("menu").classList.add("hidden");
    $("end").classList.add("hidden");
    $("hud").classList.remove("hidden");
    $("rival-box").classList.toggle("hidden", !state.rival);
    nextRound();
  }

  function nextRound() {
    map.clearMarks();
    if (state.round >= state.queue.length) return finish();
    state.target = state.queue[state.round];
    state.clue = 0;
    state.locked = false;
    renderClues();
    updateHud();
    map.reset();
  }

  function clueItem(i) {
    const id = state.target;
    const li = document.createElement("li");
    if (i < CLUES_PER_ROUND - 1) {
      li.textContent = clues()[id][state.sets[state.round]][i];
    } else {
      const img = document.createElement("img");
      img.src = flagUrl(id);
      img.alt = t("clues.flagAlt");
      li.append(t("clues.flag") + " ", img);
    }
    return li;
  }
  // Dibuja todas las pistas reveladas (también al cambiar de idioma en medio de la ronda).
  function renderClues() {
    const items = [];
    for (let i = 0; i <= state.clue; i++) items.push(clueItem(i));
    $("clue-list").replaceChildren(...items);
    items.at(-1).scrollIntoView({ block: "nearest" });
  }

  function updateHud() {
    $("clue-count").textContent = t("clues.count", { n: state.clue + 1, total: CLUES_PER_ROUND });
    $("worth").textContent = t("clues.worth", { n: POINTS[state.clue] });
    $("score").textContent = state.score;
    $("round").textContent = `${Math.min(state.round + 1, ROUNDS)}/${ROUNDS}`;
    $("rival").textContent = state.rivalScore;
  }

  function toast(text, kind, ms = 1800) {
    const el = $("toast");
    el.textContent = text;
    el.className = `show ${kind}`;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (el.className = kind), ms);
  }

  function rivalLine() {
    if (!state.rival) return "";
    const r = state.rival[state.round];
    return r ? t("clues.rivalGot", { n: r }) : t("clues.rivalMiss");
  }

  function guess(id) {
    if (!state || state.locked) return;
    const target = state.target;
    if (id === target) {
      const pts = POINTS[state.clue];
      state.score += pts;
      state.results.push(state.clue + 1);
      map.mark(id, "ok");
      toast(t("toast.ok", { n: pts }) + rivalLine(), "ok", 2000);
      return endRound(1600);
    }
    map.mark(id, "bad");
    setTimeout(() => map.unmark(id, "bad"), 700);
    if (state.clue >= CLUES_PER_ROUND - 1) {
      state.results.push(0);
      toast(t("clues.was", { country: nombre(target) }) + rivalLine(), "info", 2800);
      setTimeout(() => {
        map.mark(target, "reveal");
        map.focus(target);
      }, 400);
      return endRound(3000);
    }
    toast(t("clues.wrong", { country: nombre(id) }), "bad");
    state.clue++;
    renderClues();
    updateHud();
  }

  function endRound(delay) {
    state.locked = true;
    if (state.rival) state.rivalScore += ptsFor(state.rival[state.round]);
    updateHud();
    setTimeout(() => {
      state.round++;
      nextRound();
    }, delay);
  }

  function shareUrl(code) {
    let base = PUBLIC_URL;
    if (!base && !/itch\.zone$|itch\.io$/.test(location.hostname) && location.protocol.startsWith("http")) {
      base = location.origin + location.pathname;
    }
    return base ? `${base}#${code}` : "";
  }

  function finish() {
    const s = state;
    state = null;
    $("hud").classList.add("hidden");
    const code = makeCode(s.seed, s.results);
    if (s.daily) {
      const result = { date: s.daily, score: s.score, results: s.results, code };
      try {
        localStorage.setItem(dailyKey(s.daily), JSON.stringify(result));
      } catch {}
      reportDaily(result);
      updateDailyButton();
    }
    showEnd(s, code);
  }

  function showEnd(s, code) {
    const ok = s.results.filter(Boolean).length;
    lastEnd = { s, code };
    $("end").querySelector("h2").textContent = s.daily ? t("clues.dailyTitle", { date: prettyDate(s.daily) }) : t("end.title");
    $("final-score").textContent = s.score;
    let detail = t("clues.detail", { ok, total: ROUNDS });
    if (s.rival) {
      const diff = s.score - s.rivalScore;
      detail += " " + t(diff > 0 ? "clues.vsWin" : diff < 0 ? "clues.vsLose" : "clues.vsTie", { n: s.rivalScore });
    }
    $("final-detail").textContent = detail;

    $("final-list").replaceChildren(
      ...s.queue.map((id, i) => {
        const r = s.results[i];
        const row = document.createElement("div");
        row.className = "row";
        const img = document.createElement("img");
        img.src = flagUrl(id);
        img.alt = "";
        const name = document.createElement("span");
        name.textContent = `${NUM[r]} ${nombre(id)}`;
        const pts = document.createElement("span");
        pts.className = "pts";
        pts.textContent = ptsFor(r);
        const vs = document.createElement("span");
        vs.className = "vs";
        if (s.rival) vs.textContent = t("clues.rivalCol", { r: NUM[s.rival[i]] });
        row.append(img, name, pts, vs);
        return row;
      })
    );

    const url = shareUrl(code);
    $("share-code").textContent = code;
    $("share-note").textContent = t(url ? "clues.shareNoteUrl" : "clues.shareNoteCode");
    const text =
      "🌍 Mundo Click · " +
      (s.daily ? t("clues.dailyTitle", { date: prettyDate(s.daily) }) : t("mode.clues")) +
      "\n" +
      t("clues.shareScore", { n: s.score, grid: s.results.map((r) => NUM[r]).join("") }) +
      "\n" +
      t("clues.shareCode", { code }) +
      (url ? `\n${url}` : "");
    $("share").onclick = () => share(text);
    $("end").classList.remove("hidden");
  }

  async function share(text) {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast(t("clues.copied"), "ok");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      // Sin permiso de portapapeles (puede pasar dentro de itch.io): copiamos a mano.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      toast(t(ok ? "clues.copied" : "clues.copyFail"), ok ? "ok" : "bad");
    }
  }

  function showChallenge(ch) {
    challenge = ch;
    const box = $("challenge-info");
    if (!ch) return box.classList.add("hidden");
    const pts = ch.rival ? ch.rival.reduce((a, r) => a + ptsFor(r), 0) : null;
    box.textContent = ch.rival ? t("clues.challenged", { n: pts }) : t("clues.challengedCode");
    box.classList.remove("hidden");
    $("start").textContent = t("clues.accept");
  }

  function playCode() {
    const ch = parseCode($("code-input").value);
    $("code-error").classList.toggle("hidden", !!ch);
    if (ch) start(ch);
  }

  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("zoom-in").addEventListener("click", () => map.zoomBy(1.6));
  $("zoom-out").addEventListener("click", () => map.zoomBy(1 / 1.6));
  $("zoom-reset").addEventListener("click", () => map.reset());
  function updateDailyButton() {
    const date = today();
    const saved = dailySaved(date);
    $("daily").textContent = saved
      ? "📅 " + t("clues.dailyDone", { n: saved.score })
      : "📅 " + t("clues.dailyTitle", { date: prettyDate(date) });
    $("daily-note").textContent = t(saved ? "clues.dailyNoteDone" : "clues.dailyNote");
  }
  function playDaily() {
    const date = today();
    const saved = dailySaved(date);
    if (!saved) return start(null, date);
    // Ya jugado: mostramos el resultado guardado sin dejar jugarlo de nuevo.
    const { queue } = pickCountries(dateSeed(date));
    $("menu").classList.add("hidden");
    $("end").classList.add("hidden");
    showEnd({ daily: date, score: saved.score, results: saved.results, queue, rival: null, rivalScore: 0 }, saved.code);
  }
  $("daily").addEventListener("click", playDaily);
  window.MundoClick = Object.assign(window.MundoClick || {}, { jugarDiario: playDaily });
  updateDailyButton();
  $("start").addEventListener("click", () => start(challenge));
  $("again").addEventListener("click", () => {
    showChallenge(null);
    $("start").textContent = t("clues.new");
    start(null);
  });
  $("code-go").addEventListener("click", playCode);
  $("code-input").addEventListener("keydown", (e) => e.key === "Enter" && playCode());
  map.svg.classed("flat", true);

  // ---------- Idioma ----------
  function markLang() {
    $("code-input").placeholder = t("clues.codePlaceholder");
    document.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("active", b.dataset.lang === MC.idioma()));
  }
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => MC.setIdioma(b.dataset.lang)));
  document.addEventListener("mundoclick:idioma", () => {
    markLang();
    document.title = t("clues.pageTitle");
    updateDailyButton();
    if (challenge) showChallenge(challenge);
    else $("start").textContent = t("clues.new");
    if (state) {
      renderClues();
      updateHud();
    }
    if (lastEnd && !$("end").classList.contains("hidden")) showEnd(lastEnd.s, lastEnd.code);
  });
  markLang();
  updateDailyButton();
  document.addEventListener("DOMContentLoaded", () => (document.title = t("clues.pageTitle")));

  // ¿Vino un código en el link? (pistas.html#ABCDEF-GHJKMN)
  const fromLink = parseCode(decodeURIComponent(location.hash.slice(1)));
  if (fromLink) showChallenge(fromLink);
  else $("start").textContent = t("clues.new");
})();
