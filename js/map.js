/* Mapa del mundo con dos vistas (planisferio y globo), zoom y paneo. */
(function () {
  const SMALL_AREA = 6e-5; // estereorradianes: debajo de esto el país también lleva un punto clickeable
  const DEG = 180 / Math.PI;

  function buildFeatures(topo) {
    const obj = topo.objects.countries;
    const byId = d3.group(obj.geometries.map((g, i) => [g, i]), ([g]) => g.id);
    const neighbors = topojson.neighbors(obj.geometries);

    // Colorea países vecinos con tonos distintos (coloreo goloso).
    const color = new Map();
    for (const [id, items] of byId) {
      const used = new Set();
      for (const [, i] of items) for (const j of neighbors[i]) {
        const c = color.get(obj.geometries[j].id);
        if (c !== undefined) used.add(c);
      }
      let c = 0;
      while (used.has(c)) c++;
      color.set(id, c % 5);
    }

    return Array.from(byId, ([id, items]) => {
      const geometry = topojson.merge(topo, items.map(([g]) => g));
      const feature = { type: "Feature", id, geometry, properties: {} };
      const area = d3.geoArea(feature);
      // Centro del polígono más grande (para islas desperdigadas).
      let anchor = d3.geoCentroid(feature);
      if (geometry.type === "MultiPolygon" && geometry.coordinates.length > 1) {
        const biggest = d3.greatest(geometry.coordinates, (p) => d3.geoArea({ type: "Polygon", coordinates: p }));
        anchor = d3.geoCentroid({ type: "Polygon", coordinates: biggest });
      }
      return { id, feature, area, anchor, small: area < SMALL_AREA, color: color.get(id) };
    });
  }

  class WorldMap {
    constructor(svgEl, { isClickable = () => true, onClick = () => {} } = {}) {
      this.svg = d3.select(svgEl);
      this.isClickable = isClickable;
      this.onClick = onClick;
      this.countries = buildFeatures(window.WORLD);
      this.byId = new Map(this.countries.map((c) => [c.id, c]));
      // Geometría simplificada para redibujar el globo rápido mientras se mueve.
      for (const l of buildFeatures(window.WORLD_LITE)) {
        const c = this.byId.get(l.id);
        if (c) c.lite = l.feature;
      }
      this.view = "flat";
      this.rotation = [-10, -15];
      this.k = 1;
      this.programmatic = false;

      const defs = this.svg.append("defs");
      const og = defs.append("radialGradient").attr("id", "ocean-grad").attr("cx", "40%").attr("cy", "35%");
      og.append("stop").attr("offset", "0%").attr("stop-color", "#2f80c0");
      og.append("stop").attr("offset", "100%").attr("stop-color", "#0f3c66");
      const shade = defs.append("radialGradient").attr("id", "globe-shade").attr("cx", "38%").attr("cy", "32%");
      shade.append("stop").attr("offset", "0%").attr("stop-color", "#fff").attr("stop-opacity", 0.18);
      shade.append("stop").attr("offset", "55%").attr("stop-color", "#fff").attr("stop-opacity", 0);
      shade.append("stop").attr("offset", "100%").attr("stop-color", "#000").attr("stop-opacity", 0.38);

      this.root = this.svg.append("g");
      this.sphere = this.root.append("path").attr("class", "sphere");
      this.graticule = this.root.append("path").attr("class", "graticule").datum(d3.geoGraticule10());
      this.paths = this.root.append("g").selectAll("path")
        .data(this.countries)
        .join("path")
        .attr("class", (c) => `country c${c.color}` + (this.isClickable(c.id) ? "" : " off"));
      this.dots = this.root.append("g").selectAll("circle")
        .data(this.countries.filter((c) => c.small && this.isClickable(c.id)))
        .join("circle")
        .attr("class", "dot");
      this.outline = this.root.append("path").attr("class", "sphere-outline");
      this.shade = this.root.append("path").attr("class", "globe-shade").attr("fill", "url(#globe-shade)");

      const click = (event, c) => {
        if (this.isClickable(c.id)) this.onClick(c.id, event);
      };
      this.paths.on("click", click);
      this.dots.on("click", click);

      this.zoom = d3.zoom().clickDistance(5)
        .on("zoom", (e) => this.onZoom(e))
        .on("end", () => {
          if (!this.programmatic && this.view === "globe") this.scheduleRender(false);
        });
      this.svg.call(this.zoom).on("dblclick.zoom", null);

      new ResizeObserver(() => this.layout()).observe(svgEl);
      this.layout();
    }

    get size() {
      const r = this.svg.node().getBoundingClientRect();
      return [r.width || 800, r.height || 600];
    }

    layout() {
      const [w, h] = this.size;
      this.svg.attr("viewBox", `0 0 ${w} ${h}`);
      const pad = Math.min(w, h) * 0.06;
      if (this.view === "flat") {
        this.projection = d3.geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: "Sphere" });
        this.zoom.scaleExtent([1, 40]).translateExtent([[0, 0], [w, h]]);
      } else {
        this.projection = d3.geoOrthographic().fitExtent([[pad, pad], [w - pad, h - pad]], { type: "Sphere" }).rotate(this.rotation);
        this.baseScale = this.projection.scale();
        this.projection.scale(this.baseScale * this.k);
        this.zoom.scaleExtent([1, 30]).translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]);
      }
      this.path = d3.geoPath(this.projection);
      const base = this.view === "flat" ? this.projection.scale() : this.baseScale;
      this.dotR = Math.max(2.5, Math.min(5, base / 45));
      this.render();
    }

    setView(view) {
      if (view === this.view) return;
      this.view = view;
      this.svg.classed("globe", view === "globe").classed("flat", view === "flat");
      this.k = 1;
      this.prevT = null;
      this.root.attr("transform", null);
      this.layout();
      this.programmatic = true;
      this.svg.call(this.zoom.transform, d3.zoomIdentity);
      this.programmatic = false;
    }

    onZoom(e) {
      const t = e.transform;
      if (this.view === "flat") {
        this.k = t.k;
        this.root.attr("transform", t);
        this.dots.attr("r", this.dotR / t.k);
        return;
      }
      // Globo: el arrastre rota, la rueda/pellizco cambia la escala.
      const se = e.sourceEvent;
      const prev = this.prevT || d3.zoomIdentity;
      if (!this.programmatic && se && se.type !== "wheel" && !(se.touches && se.touches.length > 1)) {
        const s = this.projection.scale();
        this.rotation = [
          this.rotation[0] + ((t.x - prev.x) * DEG) / s,
          Math.max(-89, Math.min(89, this.rotation[1] - ((t.y - prev.y) * DEG) / s)),
        ];
      }
      this.prevT = t;
      this.k = t.k;
      this.projection.rotate(this.rotation).scale(this.baseScale * this.k);
      this.scheduleRender(true);
    }

    scheduleRender(fast) {
      this.pendingFast = fast;
      if (this.raf) return;
      this.raf = requestAnimationFrame(() => {
        this.raf = null;
        this.render(this.pendingFast);
      });
    }

    render(fast = false) {
      const p = this.path;
      const globe = this.view === "globe";
      this.sphere.attr("d", p({ type: "Sphere" }));
      this.outline.attr("d", globe ? p({ type: "Sphere" }) : null);
      this.shade.attr("d", globe ? p({ type: "Sphere" }) : null).attr("opacity", Math.min(1, 1.6 / this.k));
      this.graticule.attr("d", p);
      this.paths.attr("d", (c) => p(fast && c.lite ? c.lite : c.feature));
      const center = this.projection.invert(this.projection.translate());
      this.dots
        .attr("r", globe ? this.dotR : this.dotR / this.k)
        .attr("display", (c) => (globe && d3.geoDistance(c.anchor, center) > Math.PI / 2 - 0.05 ? "none" : null))
        .attr("cx", (c) => this.projection(c.anchor)[0])
        .attr("cy", (c) => this.projection(c.anchor)[1]);
    }

    zoomBy(f) {
      this.svg.transition().duration(250).call(this.zoom.scaleBy, f);
    }

    reset() {
      if (this.view === "globe") return this.animateGlobe(this.rotation, 1);
      this.svg.transition().duration(500).call(this.zoom.transform, d3.zoomIdentity);
    }

    focus(id) {
      const c = this.byId.get(id);
      if (!c) return;
      if (this.view === "flat") {
        const [w, h] = this.size;
        const [[x0, y0], [x1, y1]] = this.path.bounds(c.feature);
        const [ax, ay] = this.projection(c.anchor);
        const k = Math.max(1.5, Math.min(8, 0.4 / Math.max((x1 - x0) / w, (y1 - y0) / h)));
        const t = d3.zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-ax, -ay);
        this.svg.transition().duration(900).call(this.zoom.transform, t);
      } else {
        const [[l0, p0], [l1, p1]] = d3.geoBounds(c.feature);
        const span = Math.max(Math.abs(l1 - l0) % 360, p1 - p0, 1);
        const k = Math.max(1.2, Math.min(8, 70 / span));
        this.animateGlobe([-c.anchor[0], -c.anchor[1]], k);
      }
    }

    animateGlobe(rotation, k) {
      const r = d3.interpolate(this.rotation, rotation);
      const s = d3.interpolate(this.k, k);
      this.svg.transition("globe").duration(1000).tween("globe", () => (u) => {
        this.rotation = r(u);
        this.programmatic = true;
        this.svg.call(this.zoom.transform, d3.zoomIdentity.scale(s(u)));
        this.programmatic = false;
      }).on("end", () => this.scheduleRender(false));
    }

    mark(id, cls) {
      this.paths.filter((c) => c.id === id).classed(cls, true);
      this.dots.filter((c) => c.id === id).classed(cls, true);
    }

    unmark(id, cls) {
      this.paths.filter((c) => c.id === id).classed(cls, false);
      this.dots.filter((c) => c.id === id).classed(cls, false);
    }

    clearMarks() {
      for (const cls of ["ok", "bad", "reveal"]) {
        this.paths.classed(cls, false);
        this.dots.classed(cls, false);
      }
    }
  }

  window.WorldMap = WorldMap;
})();
