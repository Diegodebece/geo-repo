/* Mapa del mundo con dos vistas (planisferio y globo), zoom y paneo. */
(function () {
  const SMALL_AREA = 6e-5; // estereorradianes: debajo de esto el país también lleva un marcador
  const MARKER_MAX_PX = 18; // si el país ya se ve más grande que esto en pantalla, no hace falta marcador
  const SNAP_PX = 22; // un click en el agua hasta esta distancia de un país chico cuenta como ese país
  const SNAP_MAX_PX = 160; // sólo países (o archipiélagos) que en pantalla miden menos que esto
  const RING_MAX_PX = 60; // debajo de este tamaño en pantalla, el hover dibuja un anillo alrededor
  const DEG = 180 / Math.PI;
  const RAD = Math.PI / 180;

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
      // Tamaño angular aproximado (radianes), para saber cuánto ocupa en pantalla.
      const [[l0, p0], [l1, p1]] = d3.geoBounds(feature);
      const dLon = (l1 - l0 + 360) % 360;
      const spanRad = Math.max(dLon * Math.cos(((p0 + p1) / 2) * RAD), p1 - p0) * RAD;
      return { id, feature, area, anchor, spanRad, small: area < SMALL_AREA, color: color.get(id) };
    });
  }

  // Puntos a lo largo del borde de una caja lon/lat, para encuadrarla en cualquier proyección.
  function boxPoints([lon0, lat0, lon1, lat1]) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const lon = lon0 + ((lon1 - lon0) * i) / 16;
      const lat = lat0 + ((lat1 - lat0) * i) / 16;
      pts.push([lon, lat0], [lon, lat1], [lon0, lat], [lon1, lat]);
    }
    return pts;
  }

  class WorldMap {
    constructor(svgEl, { isClickable = () => true, onClick = () => {} } = {}) {
      this.svg = d3.select(svgEl);
      this.isClickable = isClickable;
      this.onClick = onClick;
      this.countries = buildFeatures(window.WORLD);
      this.byId = new Map(this.countries.map((c) => [c.id, c]));
      // Islas y microestados en alta resolución (y los que sólo existen en esa versión).
      for (const d of buildFeatures(window.WORLD_DETAIL)) {
        const c = this.byId.get(d.id);
        if (c) c.feature = d.feature;
        else {
          d.color = d.id.charCodeAt(0) % 5;
          this.countries.push(d);
          this.byId.set(d.id, d);
        }
      }
      // Geometría simplificada para redibujar el globo rápido mientras se mueve.
      for (const l of buildFeatures(window.WORLD_LITE)) {
        const c = this.byId.get(l.id);
        if (c) c.lite = l.feature;
      }
      this.view = "flat";
      this.home = null; // caja [lon0, lat0, lon1, lat1] de la región elegida
      this.rotation = [-10, -15];
      this.k = 1;
      this.hoverId = null;
      this.programmatic = false;

      const defs = this.svg.append("defs");
      const og = defs.append("radialGradient").attr("id", "ocean-grad").attr("cx", "40%").attr("cy", "35%");
      og.append("stop").attr("offset", "0%").attr("stop-color", "#2f80c0");
      og.append("stop").attr("offset", "100%").attr("stop-color", "#0f3c66");
      const shade = defs.append("radialGradient").attr("id", "globe-shade").attr("cx", "38%").attr("cy", "32%");
      shade.append("stop").attr("offset", "0%").attr("stop-color", "#fff").attr("stop-opacity", 0.18);
      shade.append("stop").attr("offset", "65%").attr("stop-color", "#fff").attr("stop-opacity", 0);
      shade.append("stop").attr("offset", "100%").attr("stop-color", "#000").attr("stop-opacity", 0.2);

      this.root = this.svg.append("g");
      this.sphere = this.root.append("path").attr("class", "sphere");
      this.graticule = this.root.append("path").attr("class", "graticule").datum(d3.geoGraticule10());
      this.paths = this.root.append("g").selectAll("path")
        .data(this.countries)
        .join("path")
        .attr("class", (c) => `country c${c.color}` + (this.isClickable(c.id) ? "" : " off"));
      this.outline = this.root.append("path").attr("class", "sphere-outline");
      this.shade = this.root.append("path").attr("class", "globe-shade").attr("fill", "url(#globe-shade)");
      this.markers = this.countries.filter((c) => c.small && this.isClickable(c.id));
      this.dots = this.root.append("g").selectAll("circle")
        .data(this.markers)
        .join("circle")
        .attr("class", "dot");
      const hover = this.root.append("g").attr("class", "hover-layer");
      this.hoverShape = hover.append("path").attr("class", "hover-shape");
      this.hoverRing = hover.append("circle").attr("class", "hover-ring");

      this.paths.on("click", (e, c) => this.handleClick(c.id));
      this.dots.on("click", (e, c) => this.handleClick(c.id));
      this.sphere.on("click", (e) => {
        const near = this.nearestMarker(e);
        if (near) this.handleClick(near.id);
      });
      this.svg
        .on("pointermove", (e) => this.onPointerMove(e))
        .on("pointerleave", () => this.setHover(null));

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

    handleClick(id) {
      if (this.isClickable(id)) this.onClick(id);
    }

    // Píxeles de pantalla por unidad del sistema de coordenadas de `root`.
    get screenScale() {
      return this.view === "flat" ? this.k : 1;
    }

    screenSize(c) {
      return c.spanRad * this.projection.scale() * this.screenScale;
    }

    isFacing(c) {
      if (this.view !== "globe") return true;
      const center = this.projection.invert(this.projection.translate());
      return d3.geoDistance(c.anchor, center) < Math.PI / 2 - 0.05;
    }

    markerVisible(c) {
      return this.isFacing(c) && this.screenSize(c) < MARKER_MAX_PX;
    }

    // País chico (en pantalla) más cercano al puntero: así un click en el agua
    // al lado de una isla o un archipiélago cuenta como ese país.
    nearestMarker(event) {
      const [mx, my] = d3.pointer(event, this.root.node());
      let best = null;
      let bestD = Infinity;
      const s = this.screenScale;
      let bestArea = Infinity;
      for (const c of this.countries) {
        if (!this.isClickable(c.id) || this.screenSize(c) > SNAP_MAX_PX) continue;
        const [[x0, y0], [x1, y1]] = this.screenBounds(c);
        if (!isFinite(x0)) continue; // del otro lado del globo
        const dx = Math.max(x0 - mx, 0, mx - x1);
        const dy = Math.max(y0 - my, 0, my - y1);
        const d = Math.hypot(dx, dy) * s;
        const area = (x1 - x0) * (y1 - y0);
        if (d < SNAP_PX && (d < bestD || (d === bestD && area < bestArea))) [best, bestD, bestArea] = [c, d, area];
      }
      return best;
    }

    // Caja del país en coordenadas de `root`, recalculada sólo cuando cambia la proyección.
    screenBounds(c) {
      if (c.boundsVersion !== this.boundsVersion) {
        c.bounds = this.path.bounds(c.lite || c.feature);
        c.boundsVersion = this.boundsVersion;
      }
      return c.bounds;
    }

    onPointerMove(e) {
      if (e.buttons) return; // arrastrando
      const t = e.target;
      const datum = t.classList && (t.classList.contains("country") || t.classList.contains("dot")) ? d3.select(t).datum() : null;
      const c = datum || this.nearestMarker(e);
      this.setHover(c && this.isClickable(c.id) ? c.id : null);
    }

    setHover(id) {
      if (id === this.hoverId) return;
      this.hoverId = id;
      this.paths.classed("hover", (c) => c.id === id);
      this.dots.classed("hover", (c) => c.id === id);
      this.svg.classed("pointing", !!id);
      this.renderHover();
    }

    renderHover(fast = false) {
      const c = this.hoverId && this.byId.get(this.hoverId);
      if (!c) {
        this.hoverShape.attr("d", null);
        this.hoverRing.attr("display", "none");
        return;
      }
      const feature = fast && c.lite ? c.lite : c.feature;
      this.hoverShape.attr("d", this.path(feature));
      // Islas y países chicos: anillo alrededor para que se note qué territorio es.
      const px = this.screenSize(c);
      if (px < RING_MAX_PX && this.isFacing(c)) {
        const [[x0, y0], [x1, y1]] = this.path.bounds(feature);
        const s = this.screenScale;
        const cx = isFinite(x0) ? (x0 + x1) / 2 : this.projection(c.anchor)[0];
        const cy = isFinite(y0) ? (y0 + y1) / 2 : this.projection(c.anchor)[1];
        const r = Math.max(16, (Math.hypot(x1 - x0, y1 - y0) * s) / 2 + 10);
        this.hoverRing.attr("display", null).attr("cx", cx).attr("cy", cy).attr("r", r / s);
      } else {
        this.hoverRing.attr("display", "none");
      }
    }

    layout() {
      const [w, h] = this.size;
      this.svg.attr("viewBox", `0 0 ${w} ${h}`);
      const pad = Math.min(w, h) * 0.06;
      if (this.view === "flat") {
        this.projection = d3.geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: "Sphere" });
        this.zoom.scaleExtent([1, 60]).translateExtent([[0, 0], [w, h]]);
      } else {
        this.projection = d3.geoOrthographic().fitExtent([[pad, pad], [w - pad, h - pad]], { type: "Sphere" }).rotate(this.rotation);
        this.baseScale = this.projection.scale();
        this.projection.scale(this.baseScale * this.k);
        this.zoom.scaleExtent([1, 40]).translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]);
      }
      this.path = d3.geoPath(this.projection);
      const base = this.view === "flat" ? this.projection.scale() : this.baseScale;
      this.dotR = Math.max(3, Math.min(5.5, base / 42));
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
      this.reset();
    }

    // Región elegida: atenúa el resto del mapa y define la vista "inicio".
    setRegion(ids, box) {
      this.home = box;
      this.paths.classed("dim", (c) => !!ids && !ids.has(c.id));
      this.dots.classed("dim", (c) => !!ids && !ids.has(c.id));
    }

    onZoom(e) {
      const t = e.transform;
      if (this.view === "flat") {
        this.k = t.k;
        this.root.attr("transform", t);
        this.updateDots();
        this.renderHover();
        return;
      }
      // Globo: el arrastre rota, la rueda/pellizco cambia la escala.
      const se = e.sourceEvent;
      const prev = this.prevT || d3.zoomIdentity;
      const s0 = this.projection.scale();
      const s1 = this.baseScale * t.k;
      const pinch = se && se.touches && se.touches.length > 1;
      if (!this.programmatic && se && se.type !== "wheel" && !pinch) {
        this.rotate((t.x - prev.x) / s0, (t.y - prev.y) / s0);
      } else if (!this.programmatic && se && s1 !== s0) {
        // Zoom hacia el puntero: el lugar bajo el mouse queda donde está.
        const [px, py] = d3.pointer(pinch ? se.touches[0] : se, this.svg.node());
        const geo = this.projection.invert([px, py]);
        this.projection.scale(s1);
        for (let i = 0; i < 4 && geo && isFinite(geo[0]) && isFinite(geo[1]); i++) {
          const q = this.projection.rotate(this.rotation)(geo);
          if (!q || !isFinite(q[0])) break;
          this.rotate((px - q[0]) / s1, (py - q[1]) / s1);
        }
      }
      this.prevT = t;
      this.k = t.k;
      this.projection.rotate(this.rotation).scale(this.baseScale * this.k);
      this.scheduleRender(true);
    }

    // Gira el globo como si se arrastrara (dx, dy en radianes de pantalla).
    rotate(dx, dy) {
      this.rotation = [
        this.rotation[0] + dx * DEG,
        Math.max(-89, Math.min(89, this.rotation[1] - dy * DEG)),
      ];
    }

    scheduleRender(fast) {
      this.pendingFast = fast;
      if (this.raf) return;
      this.raf = requestAnimationFrame(() => {
        this.raf = null;
        this.render(this.pendingFast);
      });
    }

    updateDots() {
      const s = this.screenScale;
      this.dots
        .attr("display", (c) => (this.markerVisible(c) ? null : "none"))
        .attr("r", this.dotR / s)
        .attr("cx", (c) => this.projection(c.anchor)[0])
        .attr("cy", (c) => this.projection(c.anchor)[1]);
    }

    render(fast = false) {
      this.boundsVersion = (this.boundsVersion || 0) + 1;
      const p = this.path;
      const globe = this.view === "globe";
      this.sphere.attr("d", p({ type: "Sphere" }));
      this.outline.attr("d", globe ? p({ type: "Sphere" }) : null);
      this.shade.attr("d", globe ? p({ type: "Sphere" }) : null).attr("opacity", Math.min(1, 1.6 / this.k));
      this.graticule.attr("d", p);
      this.paths.attr("d", (c) => p(fast && c.lite ? c.lite : c.feature));
      this.updateDots();
      this.renderHover(fast);
    }

    zoomBy(f) {
      this.svg.transition().duration(250).call(this.zoom.scaleBy, f);
    }

    // Vuelve a la vista de inicio (todo el mundo o la región elegida).
    reset() {
      const box = this.home;
      if (this.view === "globe") {
        if (!box) return this.animateGlobe(this.rotation, 1);
        const [lon0, lat0, lon1, lat1] = box;
        const lat = (lat0 + lat1) / 2;
        const span = Math.max((lon1 - lon0) * Math.cos(lat * RAD), lat1 - lat0);
        return this.animateGlobe([-(lon0 + lon1) / 2, -lat], Math.max(1, Math.min(5, 130 / span)));
      }
      let t = d3.zoomIdentity;
      if (box) {
        const [w, h] = this.size;
        const pts = boxPoints(box).map((pt) => this.projection(pt));
        const [x0, x1] = d3.extent(pts, (pt) => pt[0]);
        const [y0, y1] = d3.extent(pts, (pt) => pt[1]);
        const k = Math.max(1, Math.min(20, 0.95 * Math.min(w / (x1 - x0), h / (y1 - y0))));
        t = d3.zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      }
      this.svg.transition().duration(600).call(this.zoom.transform, t);
    }

    focus(id) {
      const c = this.byId.get(id);
      if (!c) return;
      if (this.view === "flat") {
        const [w, h] = this.size;
        const [[x0, y0], [x1, y1]] = this.path.bounds(c.feature);
        const [ax, ay] = this.projection(c.anchor);
        const k = Math.max(1.5, Math.min(12, 0.4 / Math.max((x1 - x0) / w, (y1 - y0) / h)));
        const t = d3.zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-ax, -ay);
        this.svg.transition().duration(900).call(this.zoom.transform, t);
      } else {
        const span = Math.max(c.spanRad * DEG, 1);
        const k = Math.max(1.2, Math.min(10, 70 / span));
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
