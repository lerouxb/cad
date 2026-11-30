// Standalone orthographic study. Model, cube and guides use the same camera frame.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const canvas = $("model"),
    ctx = canvas.getContext("2d"),
    cube = $("cube");
  const X = [1, 0, 0],
    Y = [0, 1, 0],
    Z = [0, 0, 1];
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const mul = (v, s) => v.map((x) => x * s);
  const add = (...vs) => vs.reduce((a, b) => a.map((v, i) => v + b[i]));
  const unit = (v) => mul(v, 1 / (Math.hypot(...v) || 1));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const turn = (v, axis, angle) =>
    add(
      mul(v, Math.cos(angle)),
      mul(cross(axis, v), Math.sin(angle)),
      mul(axis, dot(v, axis) * (1 - Math.cos(angle))),
    );
  function frame(normal, top) {
    const eye = unit(normal),
      right = unit(cross(top, eye));
    return { eye, right, up: cross(eye, right) };
  }
  const home = frame([1, -1, 1], Z);
  const sides = [
    { name: "Top", plane: "XY", normal: Z, top: Y },
    { name: "Bottom", plane: "XY", normal: mul(Z, -1), top: mul(Y, -1) },
    { name: "Front", plane: "XZ", normal: mul(Y, -1), top: Z },
    { name: "Back", plane: "XZ", normal: Y, top: Z },
    { name: "Right", plane: "YZ", normal: X, top: Z },
    { name: "Left", plane: "YZ", normal: mul(X, -1), top: Z },
  ];
  const planeAxes = { XY: [X, Y], XZ: [X, Z], YZ: [Y, Z] };
  let camera = home,
    mode = "upright",
    projection = "perspective",
    zoom = 1,
    animation = 0;
  let width, height, scale;
  const style = getComputedStyle(document.documentElement);
  const color = (token) => style.getPropertyValue(token).trim();
  const ink = color("--model-edge"),
    guideInk = color("--ink-3");
  const night = document.documentElement.dataset.theme === "night";
  const focus = [23, 0, 7];

  function project(p) {
    const delta = add(p, mul(focus, -1));
    const projectedScale =
      projection === "perspective" ? (scale * 270) / (270 - dot(camera.eye, delta)) : scale;
    return [
      width * (width < 600 ? 0.47 : 0.48) + projectedScale * dot(camera.right, delta),
      height * (width < 600 ? 0.6 : 0.51) - projectedScale * dot(camera.up, delta),
    ];
  }
  function path(points, close = true) {
    points.forEach((point, i) => ctx[i ? "lineTo" : "moveTo"](...project(point)));
    if (close) ctx.closePath();
  }
  function line(a, b, stroke, weight = 1) {
    ctx.beginPath();
    path([a, b], false);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  function label(p, text) {
    const [x, y] = project(p);
    ctx.fillText(text, x + 4, y - 4);
  }

  // The two ends have different diameters; the raised hub makes the underside
  // distinguishable from the top and gives each orthographic view a useful profile.
  function arc(x, r, from, to, n) {
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n;
      return [x + r * Math.cos(a), r * Math.sin(a)];
    });
  }
  const circle = (x, r) => arc(x, r, 0, 2 * Math.PI, 100).slice(0, -1);
  const tangent = Math.acos((23 - 13) / 55);
  const outline = [
    ...arc(0, 23, tangent, 2 * Math.PI - tangent, 72),
    ...arc(55, 13, -tangent, tangent, 56),
  ];
  const arm = { outer: outline, holes: [circle(0, 9), circle(55, 6)], bottom: 0, top: 9 };
  const hub = { outer: circle(0, 17), holes: [circle(0, 9)], bottom: 9, top: 20 };
  const ringAt = (loop, z) => loop.map(([x, y]) => [x, y, z]);
  function fillWall(loop, bottom, top, inner) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length];
      const normal = unit([b[1] - a[1], a[0] - b[0], 0]);
      if (inner) {
        normal[0] *= -1;
        normal[1] *= -1;
      }
      if (dot(normal, camera.eye) < 0) continue;
      const shade = Math.round(
        (night ? 68 : 197) + (night ? 11 : 15) * dot(normal, [-0.5, -0.8, 0]),
      );
      const fill = "rgb(" + shade + "," + (shade - 2) + "," + (shade - 9) + ")";
      ctx.beginPath();
      path([
        [...a, bottom],
        [...b, bottom],
        [...b, top],
        [...a, top],
      ]);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.65;
      ctx.stroke();
      line([...a, bottom], [...b, bottom], ink, 0.85);
      line([...a, top], [...b, top], ink, 0.85);
    }
  }
  function solid({ outer, holes, bottom, top }) {
    const near = camera.eye[2] >= 0 ? top : bottom;
    fillWall(outer, bottom, top, false);
    if (Math.abs(camera.eye[2]) < 0.00001) return;
    ctx.beginPath();
    path(ringAt(outer, near));
    for (const hole of holes) path(ringAt(hole, near));
    ctx.fillStyle = camera.eye[2] >= 0 ? color("--model-face-2") : color("--model-face-3");
    ctx.fill("evenodd");
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const hole of holes) {
      ctx.save();
      ctx.beginPath();
      path(ringAt(hole, near));
      ctx.clip();
      fillWall(hole, bottom, top, true);
      ctx.restore();
    }
  }
  function guides() {
    const plane = $("guide-plane").value;
    const [a, b] = planeAxes[plane];
    const point = (i, j) => add(mul(a, i), mul(b, j));
    const kind = $("surface").value;
    if (kind === "checks") {
      ctx.fillStyle = color("--grid");
      for (let i = -7; i < 8; i++)
        for (let j = -7; j < 8; j++) {
          if ((i + j) % 2 === 0) {
            ctx.beginPath();
            path([
              point(i * 10, j * 10),
              point(i * 10 + 10, j * 10),
              point(i * 10 + 10, j * 10 + 10),
              point(i * 10, j * 10 + 10),
            ]);
            ctx.fill();
          }
        }
    } else if (kind === "grid") {
      for (let i = -70; i <= 80; i += 10) {
        line(point(i, -70), point(i, 80), color("--grid-major"), 0.7);
        line(point(-70, i), point(80, i), color("--grid-major"), 0.7);
      }
    }
    if ($("planes").checked) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = guideInk;
      ctx.fillStyle = guideInk;
      for (const [name, [u, v]] of Object.entries(planeAxes)) {
        const corner = add(mul(u, 38), mul(v, 38));
        ctx.beginPath();
        path([[0, 0, 0], mul(u, 38), corner, mul(v, 38)]);
        ctx.stroke();
        label(corner, name);
      }
      ctx.restore();
    }
  }
  function draw() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.font = "11px " + style.getPropertyValue("--font-mono");
    scale = Math.min(width / 122, height / 99) * zoom;
    guides();
    for (const part of camera.eye[2] >= 0 ? [arm, hub] : [hub, arm]) solid(part);
    if ($("origin").checked) {
      ctx.fillStyle = ink;
      for (const [i, axis] of [X, Y, Z].entries()) {
        const end = mul(axis, 13);
        line([0, 0, 0], end, guideInk, 1.3);
        if (Math.abs(dot(axis, camera.eye)) < 0.995) label(end, "XYZ"[i]);
      }
      ctx.beginPath();
      ctx.arc(...project([0, 0, 0]), 2.4, 0, 2 * Math.PI);
      ctx.fill();
    }
    drawCube();
    const side = sides.find((s) => dot(s.normal, camera.eye) > 0.99999);
    $("view-name").textContent = side
      ? side.name + " · " + side.plane
      : dot(camera.eye, home.eye) > 0.99999 && dot(camera.up, home.up) > 0.99999
        ? "Isometric"
        : "Custom view";
    document
      .querySelectorAll("[data-plane]")
      .forEach((btn) =>
        btn.setAttribute("aria-pressed", String(btn.dataset.plane === side?.plane)),
      );
  }

  const ns = "http://www.w3.org/2000/svg";
  const makeSvg = (tag) => document.createElementNS(ns, tag);
  for (const side of sides) {
    const group = makeSvg("g"),
      face = makeSvg("polygon"),
      text = makeSvg("text"),
      title = makeSvg("title");
    title.textContent = side.name + " · " + side.plane;
    group.setAttribute("aria-label", title.textContent);
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", "0");
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("dominant-baseline", "central");
    text.textContent = side.name.toUpperCase();
    group.append(title, face, text);
    cube.append(group);
    group.addEventListener("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        snap(side);
      }
    });
    side.elements = { group, face, text };
  }
  function drawCube() {
    const size = 29;
    for (const side of sides) {
      const { group, face, text } = side.elements;
      const visible = dot(side.normal, camera.eye) > 0.015;
      group.style.display = visible ? "" : "none";
      if (!visible) continue;
      const basis = frame(side.normal, side.top);
      const screen = (p) => [55 + size * dot(p, camera.right), 53 - size * dot(p, camera.up)];
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => screen(add(side.normal, mul(basis.right, x), mul(basis.up, y))));
      face.setAttribute("points", corners.map((p) => p.join(",")).join(" "));
      face.setAttribute(
        "fill",
        color(side.plane === "XY" ? "--bg" : side.plane === "XZ" ? "--bg-2" : "--bg-3"),
      );
      const [cx, cy] = screen(side.normal);
      // Keep the lettering readable even when a face is foreshortened or rolled.
      const slope =
        (Math.atan2(-dot(basis.right, camera.up), dot(basis.right, camera.right)) * 180) / Math.PI;
      const angle = ((slope + 270) % 180) - 90;
      text.setAttribute("transform", "translate(" + cx + " " + cy + ") rotate(" + angle + ")");
      text.style.display = dot(side.normal, camera.eye) > 0.3 ? "" : "none";
    }
  }
  function moveTo(end) {
    cancelAnimationFrame(animation);
    const start = camera,
      axis = cross(start.eye, end.eye);
    const normal = Math.hypot(...axis) > 1e-6 ? unit(axis) : start.up;
    const tilt = Math.acos(clamp(dot(start.eye, end.eye), -1, 1));
    const movedUp = turn(start.up, normal, tilt);
    const spin = Math.atan2(dot(end.eye, cross(movedUp, end.up)), dot(movedUp, end.up));
    const began = performance.now();
    function tick(now) {
      const t = clamp((now - began) / 220, 0, 1);
      if (t === 1 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        camera = end;
        draw();
        return;
      }
      const ease = t * t * (3 - 2 * t),
        eye = turn(start.eye, normal, tilt * ease);
      camera = frame(eye, turn(turn(start.up, normal, tilt * ease), eye, spin * ease));
      draw();
      animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  function snap(side) {
    $("guide-plane").value = side.plane;
    moveTo(frame(side.normal, side.top));
  }
  function level(eye) {
    const up = Math.abs(eye[2]) > 0.999999 ? (eye[2] > 0 ? Y : mul(Y, -1)) : Z;
    return frame(eye, up);
  }
  function upright(start, dx, dy) {
    const right = turn(start.right, Z, -dx);
    const eye = turn(turn(start.eye, Z, -dx), right, -dy);
    return frame(eye, cross(eye, right));
  }
  function trackball(x, y, rect) {
    const radius = Math.min(rect.width, rect.height) * 0.44;
    const u = (x - rect.left - rect.width / 2) / radius,
      v = (rect.top + rect.height / 2 - y) / radius;
    return unit([u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))]);
  }
  function freeOrbit(start, from, to) {
    const axis = cross(from, to),
      length = Math.hypot(...axis);
    if (length < 1e-8) return start;
    const world = unit(
      add(mul(start.right, axis[0]), mul(start.up, axis[1]), mul(start.eye, axis[2])),
    );
    const angle = -Math.atan2(length, dot(from, to));
    return frame(turn(start.eye, world, angle), turn(start.up, world, angle));
  }
  function attachOrbit(element) {
    let drag = null;
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) return;
      cancelAnimationFrame(animation);
      if (element === cube) event.preventDefault();
      else element.focus({ preventScroll: true });
      const box = element.getBoundingClientRect();
      const side = sides.find((s) => s.elements.group.contains(event.target));
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        box,
        side,
        moved: false,
        previous: trackball(event.clientX, event.clientY, box),
      };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x,
        dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      const current = trackball(event.clientX, event.clientY, drag.box);
      const sensitivity = 3.3 / Math.min(drag.box.width, drag.box.height);
      camera =
        mode === "free"
          ? freeOrbit(camera, drag.previous, current)
          : upright(camera, dx * sensitivity, dy * sensitivity);
      drag.previous = current;
      drag.x = event.clientX;
      drag.y = event.clientY;
      draw();
    });
    element.addEventListener("pointerup", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && drag.side) snap(drag.side);
      drag = null;
    });
    element.addEventListener("lostpointercapture", () => {
      drag = null;
    });
  }
  attachOrbit(canvas);
  attachOrbit(cube);
  canvas.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "home") {
      event.preventDefault();
      moveTo(home);
      return;
    }
    if (!["arrowleft", "arrowright", "arrowup", "arrowdown", "q", "e"].includes(key)) return;
    event.preventDefault();
    cancelAnimationFrame(animation);
    const step = Math.PI / 12;
    const dx = key === "arrowright" ? step : key === "arrowleft" ? -step : 0;
    const dy = key === "arrowdown" ? step : key === "arrowup" ? -step : 0;
    if (dx || dy) {
      if (mode === "upright") camera = upright(camera, dx, dy);
      else {
        const axis = dx ? camera.up : camera.right,
          angle = dx ? -dx : -dy;
        camera = frame(turn(camera.eye, axis, angle), turn(camera.up, axis, angle));
      }
    } else if (mode === "free")
      camera = frame(camera.eye, turn(camera.up, camera.eye, key === "q" ? step : -step));
    draw();
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const px = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
      zoom = clamp(zoom * Math.exp(-px * 0.0012), 0.55, 2.2);
      draw();
    },
    { passive: false },
  );
  document.querySelectorAll("[data-mode]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (mode === btn.dataset.mode) return;
      mode = btn.dataset.mode;
      document
        .querySelectorAll("[data-mode]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      $("gesture").textContent =
        mode === "free" ? "Drag to orbit · drag around the rim to roll" : "Drag to orbit · Upright";
      if (mode === "upright" && Math.abs(camera.eye[2]) < 0.99999) moveTo(level(camera.eye));
    }),
  );
  document
    .querySelectorAll("[data-plane]")
    .forEach((btn) =>
      btn.addEventListener("click", () => snap(sides.find((s) => s.plane === btn.dataset.plane))),
    );
  $("home").addEventListener("click", () => moveTo(home));
  const panels = { guides: $("guide-panel"), orbit: $("orbit-panel") };
  function showPanel(key) {
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== key;
      $(name).setAttribute("aria-expanded", String(!panel.hidden));
    }
  }
  for (const [name, panel] of Object.entries(panels))
    $(name).onclick = () => showPanel(panel.hidden ? name : null);
  $("guide-panel").addEventListener("change", draw);
  document.querySelectorAll("[data-projection]").forEach(
    (btn) =>
      (btn.onclick = () => {
        projection = btn.dataset.projection;
        document
          .querySelectorAll("[data-projection]")
          .forEach((b) => b.setAttribute("aria-pressed", String(btn === b)));
        draw();
      }),
  );
  document.addEventListener("pointerdown", (event) => {
    if (!$("navigator").contains(event.target)) showPanel(null);
  });
  document.addEventListener("keydown", (event) => {
    const open = Object.keys(panels).find((name) => !panels[name].hidden);
    if (event.key === "Escape" && open) {
      showPanel(null);
      $(open).focus();
    }
  });
  function widget(visible) {
    showPanel(null);
    $("navigator").hidden = !visible;
    $("restore").hidden = visible;
    $(visible ? "home" : "restore").focus();
  }
  $("hide").onclick = () => widget(false);
  $("restore").onclick = () => widget(true);
  new ResizeObserver(draw).observe(canvas);
  draw();
})();
