/*
 * Model-tool showcase: Combine / Split Body (body ops) and Section Analysis.
 * Isometric, stylised geometry — a design target, not a real B-rep.
 * Not imported by src/.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* isometric helpers                                                   */
  /* ------------------------------------------------------------------ */

  var K = 0.8660254;

  function makeIso(cx, cy, s) {
    return {
      s: s,
      p: function (x, y, z) {
        return [cx + (x - y) * K * s, cy + (x + y) * 0.5 * s - z * s];
      }
    };
  }

  function pts3(iso, arr) {
    return arr.map(function (q) {
      return iso.p(q[0], q[1], q[2]);
    });
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function subv(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function poly(pts, cls) {
    return (
      '<polygon points="' +
      pts
        .map(function (q) {
          return q[0].toFixed(1) + "," + q[1].toFixed(1);
        })
        .join(" ") +
      '" class="' + cls + '"/>'
    );
  }

  // the shared operation vocabulary (BOOLEANS.md): the state key stays "new"
  function opLabel(op) {
    return op === "new" ? "new body" : op;
  }

  function clipX(ring, x, keepLess) {
    var out = [];
    var n = ring.length;
    for (var i = 0; i < n; i++) {
      var a = ring[i],
        b = ring[(i + 1) % n];
      var ain = keepLess ? a[0] <= x : a[0] >= x;
      var bin = keepLess ? b[0] <= x : b[0] >= x;
      if (ain) out.push(a);
      if (ain !== bin) {
        var t = (x - a[0]) / (b[0] - a[0] || 1);
        out.push([x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
    return out;
  }

  function boxFaces(b) {
    return {
      top: [
        [b.x0, b.y0, b.z1],
        [b.x1, b.y0, b.z1],
        [b.x1, b.y1, b.z1],
        [b.x0, b.y1, b.z1]
      ],
      xmax: [
        [b.x1, b.y0, b.z0],
        [b.x1, b.y1, b.z0],
        [b.x1, b.y1, b.z1],
        [b.x1, b.y0, b.z1]
      ],
      ymax: [
        [b.x0, b.y1, b.z0],
        [b.x1, b.y1, b.z0],
        [b.x1, b.y1, b.z1],
        [b.x0, b.y1, b.z1]
      ]
    };
  }

  function drawBox(iso, b, clip, ghost) {
    var f = boxFaces(b);
    var html = "";
    function emit(ring, cls) {
      var r = clip ? clipX(ring, clip.value, clip.keepLess) : ring;
      if (r.length >= 3) html += poly(pts3(iso, r), ghost ? "bo-ghost" : cls);
    }
    emit(f.ymax, "bo-face-y");
    emit(f.xmax, "bo-face-x");
    emit(f.top, "bo-face-top");
    return html;
  }

  // a box whose top face has a real circular hole (even-odd fill)
  function drawBoxHole(iso, b, hole) {
    var f = boxFaces(b);
    var html =
      poly(pts3(iso, f.ymax), "bo-face-y") +
      poly(pts3(iso, f.xmax), "bo-face-x");
    var top = pts3(iso, f.top);
    var d =
      "M " +
      top
        .map(function (q) {
          return q[0].toFixed(1) + " " + q[1].toFixed(1);
        })
        .join(" L ") +
      " Z";
    if (hole) d += " " + ellipsePath(iso, hole.x, hole.y, b.z1, hole.r);
    html +=
      '<path d="' + d + '" fill-rule="evenodd" class="bo-face-top"/>';
    return html;
  }

  function boxCorners(b) {
    return [
      [b.x0, b.y0, b.z0],
      [b.x1, b.y0, b.z0],
      [b.x1, b.y1, b.z0],
      [b.x0, b.y1, b.z0],
      [b.x0, b.y0, b.z1],
      [b.x1, b.y0, b.z1],
      [b.x1, b.y1, b.z1],
      [b.x0, b.y1, b.z1]
    ];
  }

  // a box from its 8 corners (bottom 0-3, top 4-7), so it can be rotated.
  // only front-facing faces are drawn, shaded by their dominant axis.
  function drawBoxCorners(iso, c, prefix, ghost) {
    var quads = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7]
    ];
    var html = "";
    quads.forEach(function (q) {
      var p0 = c[q[0]],
        p1 = c[q[1]],
        p2 = c[q[2]];
      var n = cross(subv(p1, p0), subv(p2, p1));
      if (n[0] + n[1] + n[2] <= 0) return;
      var ax = Math.abs(n[0]),
        ay = Math.abs(n[1]),
        az = Math.abs(n[2]);
      var name = az >= ax && az >= ay ? "top" : ax >= ay ? "x" : "y";
      var cls = ghost
        ? "bo-ghost"
        : prefix
          ? prefix + "-" + name
          : "bo-face-" + name;
      html += poly(pts3(iso, q.map(function (i) { return c[i]; })), cls);
    });
    return html;
  }

  // the visible far wall of a bore, between the top and bottom openings.
  // In this isometric the far side of a circle is theta in [135deg, 315deg].
  function boreWall(iso, x, y, r, zTop, zBot) {
    var pts = [];
    var n = 24;
    for (var k = 0; k <= n; k++) {
      var th = Math.PI * 0.75 + (Math.PI * k) / n;
      pts.push(iso.p(x + r * Math.cos(th), y + r * Math.sin(th), zTop));
    }
    for (var k2 = 0; k2 <= n; k2++) {
      var th2 = Math.PI * 1.75 - (Math.PI * k2) / n;
      pts.push(iso.p(x + r * Math.cos(th2), y + r * Math.sin(th2), zBot));
    }
    return poly(pts, "bo-bore");
  }

  // a transparent cylinder outline, for a ghost tool body
  function cylinderGhost(iso, x, y, r, z0, z1, cls) {
    var top = iso.p(x, y, z1),
      bot = iso.p(x, y, z0);
    var rx = 1.2247 * r * iso.s;
    return (
      '<path d="' + ellipsePath(iso, x, y, z1, r) + '" class="' + cls + '" fill="none"/>' +
      '<path d="' + ellipsePath(iso, x, y, z0, r) + '" class="' + cls + '" fill="none"/>' +
      '<line x1="' + (top[0] - rx).toFixed(1) + '" y1="' + top[1].toFixed(1) +
      '" x2="' + (bot[0] - rx).toFixed(1) + '" y2="' + bot[1].toFixed(1) +
      '" class="' + cls + '"/>' +
      '<line x1="' + (top[0] + rx).toFixed(1) + '" y1="' + top[1].toFixed(1) +
      '" x2="' + (bot[0] + rx).toFixed(1) + '" y2="' + bot[1].toFixed(1) +
      '" class="' + cls + '"/>'
    );
  }

  function ellipsePath(iso, x, y, z, r) {
    var pts = [];
    var n = 48;
    for (var k = 0; k <= n; k++) {
      var a = (k / n) * Math.PI * 2;
      pts.push(iso.p(x + r * Math.cos(a), y + r * Math.sin(a), z));
    }
    return (
      "M " +
      pts
        .map(function (q) {
          return q[0].toFixed(1) + " " + q[1].toFixed(1);
        })
        .join(" L ") +
      " Z"
    );
  }

  function cylinderSolid(iso, x, y, r, z0, z1, sideCls, topCls) {
    var top = iso.p(x, y, z1),
      bot = iso.p(x, y, z0);
    var rx = 1.2247 * r * iso.s;
    var d =
      "M " + (top[0] - rx).toFixed(1) + " " + top[1].toFixed(1) +
      " L " + (bot[0] - rx).toFixed(1) + " " + bot[1].toFixed(1);
    var a0 = Math.PI * 0.75,
      a1 = -Math.PI * 0.25,
      n = 24;
    for (var k = 0; k <= n; k++) {
      var a = a0 + ((a1 - a0) * k) / n;
      var q = iso.p(x + r * Math.cos(a), y + r * Math.sin(a), z0);
      d += " L " + q[0].toFixed(1) + " " + q[1].toFixed(1);
    }
    d += " L " + (top[0] + rx).toFixed(1) + " " + top[1].toFixed(1) + " Z";
    return (
      '<path d="' + d + '" class="' + sideCls + '"/>' +
      '<path d="' + ellipsePath(iso, x, y, z1, r) + '" class="' + topCls + '"/>'
    );
  }

  function planeQuad(iso, b, axis, pos) {
    var q;
    if (axis === "x")
      q = [
        [pos, b.y0, b.z0],
        [pos, b.y1, b.z0],
        [pos, b.y1, b.z1],
        [pos, b.y0, b.z1]
      ];
    else if (axis === "y")
      q = [
        [b.x0, pos, b.z0],
        [b.x1, pos, b.z0],
        [b.x1, pos, b.z1],
        [b.x0, pos, b.z1]
      ];
    else
      q = [
        [b.x0, b.y0, pos],
        [b.x1, b.y0, pos],
        [b.x1, b.y1, pos],
        [b.x0, b.y1, pos]
      ];
    return poly(pts3(iso, q), "bo-plane");
  }

  function planeLabel(iso, b, axis, pos, text) {
    var a;
    if (axis === "x") a = iso.p(pos, b.y1, b.z1);
    else if (axis === "y") a = iso.p(b.x1, pos, b.z1);
    else a = iso.p(b.x1, b.y1, pos);
    return (
      '<text class="bo-plane-label" x="' + (a[0] + 8).toFixed(1) + '" y="' +
      (a[1] - 6).toFixed(1) + '">' + text + "</text>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* shared panel                                                        */
  /* ------------------------------------------------------------------ */

  function panelHtml(spec, p) {
    var html =
      '<div class="tool-panel-head"><div>' +
      '<div class="tool-panel-kicker">' + spec.kicker + "</div>" +
      '<h2 class="tool-panel-title">' + spec.title + "</h2></div></div>" +
      '<div class="tool-panel-body">';
    if (spec.list) {
      html += '<div class="picker-section">' + spec.list.label + "</div>";
      spec.list.rows.forEach(function (r) {
        html +=
          '<button class="picker-row' +
          (p[spec.list.key] === r.value ? " is-selected" : "") +
          '" type="button" data-list="' + r.value + '">' +
          '<span class="row-name">' + r.name + "</span>" +
          '<span class="row-meta">' + r.meta + "</span></button>";
      });
    }
    spec.rows.forEach(function (row) {
      if (row.when && !row.when(p)) return;
      if (row.type === "sub") {
        html +=
          '<div class="input-list"><div class="input-row">' +
          '<span class="input-kind">' + row.kind + "</span>" +
          '<span class="input-detail">' + row.detail + "</span>" +
          '<span class="input-remove">remove</span></div></div>';
        return;
      }
      var v = p[row.key];
      var ctrl = "";
      if (row.type === "seg") {
        ctrl =
          '<div class="seg" data-key="' + row.key + '">' +
          row.options
            .map(function (o) {
              return (
                '<button type="button" data-value="' + o[0] + '" class="' +
                (String(v) === String(o[0]) ? "is-selected" : "") + '">' +
                o[1] + "</button>"
              );
            })
            .join("") +
          "</div>";
      } else if (row.type === "checkbox") {
        ctrl = '<input type="checkbox" data-check="' + row.key + '" aria-label="Keep tool"' +
          (v ? " checked" : "") + '>';
      } else if (row.type === "toggle") {
        ctrl =
          '<button type="button" class="toggle" data-key="' + row.key +
          '" aria-pressed="' + (v ? "true" : "false") + '">' +
          (v ? "on" : "off") + "</button>";
      } else if (row.type === "range") {
        ctrl =
          '<input class="tool-range" type="range" data-input="' + row.key +
          '" min="' + row.min + '" max="' + row.max + '" step="1" value="' +
          v + '">';
      } else if (row.type === "input") {
        ctrl =
          '<label class="tool-input"><input type="text" inputmode="decimal" data-input="' +
          row.key + '" value="' + fmt1(v) + '">' +
          '<span class="unit">' + (row.unit || "") + "</span></label>";
      } else if (row.type === "static") {
        ctrl = '<span class="tool-note">' + row.value + "</span>";
      } else if (row.type === "action") {
        ctrl = '<span class="tool-note">' + row.value +
          '</span><button class="text-action" type="button">' + row.action + "</button>";
      }
      html +=
        '<div class="tool-row"><span class="tool-label">' + row.label +
        "</span>" + ctrl + "</div>";
    });
    html += "</div>";
    if (spec.hint) html += '<div class="tool-hint">' + spec.hint + "</div>";
    html += ShowcaseUI.footer(spec.summary(p), [
      { id: "apply", label: spec.primary || "apply" },
      { id: "cancel", label: "cancel", quiet: true }
    ]);
    return html;
  }

  function wirePanel(panel, onSeg, onToggle, onInput) {
    panel.addEventListener("click", function (e) {
      var seg = e.target.closest(".seg button");
      if (seg) {
        onSeg(seg.closest(".seg").getAttribute("data-key"), seg.getAttribute("data-value"));
        return;
      }
      var tog = e.target.closest(".toggle");
      if (tog) onToggle(tog.getAttribute("data-key"));
    });
    panel.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-input]");
      if (inp) onInput(inp.getAttribute("data-input"), Number(inp.value));
    });
  }

  function layoutPanel(panel, viewport) {
    if (panel.dataset && panel.dataset.dragged) return;
    panel.style.left = "auto";
    panel.style.top = "24px";
    panel.style.right = "24px";
  }

  /* ------------------------------------------------------------------ */
  /* body ops: combine + split body                                      */
  /* ------------------------------------------------------------------ */

  var PLATE = { x0: 0, y0: 0, z0: 0, x1: 110, y1: 74, z1: 18 };
  var CYL = { x: 55, y: 37, r: 16, z0: -10, z1: 52 };
  var ENV = { x0: 0, y0: 0, z0: -10, x1: 110, y1: 74, z1: 52 };

  // splitting tools: existing datum planes or a tool body (not a free slider)
  var SPLIT_TOOLS = {
    plane1: { name: "Plane 1", meta: "offset", axis: "x", at: 40, plane: true },
    plane2: { name: "Plane 2", meta: "midplane", axis: "y", at: 37, plane: true },
    body2: { name: "Body 2", meta: "tool body", axis: "z", at: 9, plane: false }
  };

  var bo = {
    tool: "combine",
    msg: "",
    params: {
      combine: { op: "cut", keepTools: false },
      split: { tool: "plane1", offset: 40, keepBoth: true }
    }
  };
  // A later Move already targets the cylinder. Insert Combine immediately before it.
  var combineStudy = { variant: "explicit", cursor: "edit", saved: null };
  var BO_DEFAULTS = JSON.parse(JSON.stringify(bo.params));

  function boSpec(tool) {
    if (tool === "combine") {
      return {
        kicker: "body op",
        title: "combine",
        rows: [
          { type: "seg", key: "op", label: "operation", options: [["join", "join"], ["cut", "cut"], ["intersect", "intersect"]] },
          { type: "static", label: "target", value: "plate" },
          { type: "static", label: "tool", value: "cylinder" },
          combineStudy.variant === "explicit"
            ? { type: "seg", key: "keepTools", label: "after combine", options: [["true", "keep tool"], ["false", "consume"]] }
            : { type: "checkbox", key: "keepTools", label: "keep tool" }
        ],
        hint: bo.params.combine.keepTools
          ? "Move cylinder will keep its target."
          : "Move cylinder will lose its target. Edit Combine to restore it.",
        summary: function (p) {
          return p.op + " \u00b7 " + (p.keepTools ? "keep tools" : "consume tool");
        }
      };
    }
    return {
      kicker: "body op",
      title: "split body",
      list: {
        label: "splitting tool",
        key: "tool",
        rows: [
          { value: "plane1", name: "Plane 1", meta: "offset 40.0 mm" },
          { value: "plane2", name: "Plane 2", meta: "midplane" },
          { value: "body2", name: "Body 2", meta: "tool body" }
        ]
      },
      rows: [
        { type: "input", key: "offset", label: "plane offset", unit: "mm", when: function (p) { return SPLIT_TOOLS[p.tool].plane; } },
        { type: "toggle", key: "keepBoth", label: "keep both" },
        { type: "static", label: "target", value: "plate" }
      ],
      hint: "the position lives on the plane; edit the plane, not the split",
      summary: function (p) {
        var t = SPLIT_TOOLS[p.tool];
        var pos = t.plane ? p.offset : t.at;
        return (
          t.name + " \u00b7 " + t.meta +
          (t.plane ? " " + fmt1(pos) + " mm" : "") +
          " \u00b7 " + (p.keepBoth ? "keep both" : "keep one")
        );
      }
    };
  }

  function fmt1(n) {
    return (Math.round(n * 10) / 10).toFixed(1);
  }

  function splitBox(axis, pos, first) {
    var c = { x0: PLATE.x0, y0: PLATE.y0, z0: PLATE.z0, x1: PLATE.x1, y1: PLATE.y1, z1: PLATE.z1 };
    if (axis === "x") {
      if (first) c.x1 = pos;
      else c.x0 = pos;
    } else if (axis === "y") {
      if (first) c.y1 = pos;
      else c.y0 = pos;
    } else {
      if (first) c.z1 = pos;
      else c.z0 = pos;
    }
    return c;
  }

  function splitAt(p) {
    var t = SPLIT_TOOLS[p.tool];
    return { axis: t.axis, pos: t.plane ? p.offset : t.at };
  }

  function combineResult(iso, op, keep, moved) {
    var html = "";
    if (op === "intersect") {
      html = cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z0, PLATE.z1, "bo-face-x", "bo-face-top");
    } else if (op === "cut") {
      html = boreWall(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, PLATE.z0) +
        drawBoxHole(iso, PLATE, { x: CYL.x, y: CYL.y, r: CYL.r });
    } else {
      html = drawBox(iso, PLATE, null, false);
      if (op === "join") html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "bo-face-x", "bo-face-top");
    }
    if (keep) {
      // Lift the retained cylinder clear of the plate at the later Move step.
      var lift = moved ? 70 : 0;
      var bottom = !moved && op !== "intersect" ? PLATE.z1 : CYL.z0 + lift;
      html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, bottom, CYL.z1 + lift, "bo-tool-side", "bo-tool-top");
    }
    return html;
  }

  function boRender(iso, layer, footEl) {
    var tool = bo.tool;
    var p = bo.params[tool];
    var html = "";
    if (tool === "combine") {
      var op = p.op;
      if (combineStudy.cursor !== "edit") {
        var later = combineStudy.cursor === "later";
        var applied = combineStudy.cursor !== "before" && combineStudy.saved;
        var kept = !applied || applied.keepTools;
        layer.innerHTML = combineResult(iso, applied && applied.op, kept, later && kept);
        footEl.textContent = (kept ? "2 bodies" : "1 body") + " · " + (later
          ? (kept ? "Cylinder moved 70 mm" : "Move cylinder skipped · target consumed by Combine")
          : applied ? "Combine applied · " + applied.op : "Before Combine");
        return;
      }
      if (op === "join") {
        html += drawBox(iso, PLATE, null, false);
        // only the boss above the plate is added material (BOOLEANS.md)
        html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "op-add-side", "op-add-top");
        html += cylinderGhost(iso, CYL.x, CYL.y, CYL.r, PLATE.z0, CYL.z1, p.keepTools ? "bo-kept-outline" : "bo-ghost");
      } else if (op === "cut") {
        // a real bore through the top face; the removed plug is cut red, the
        // tool above is a ghost (BOOLEANS.md)
        html += boreWall(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, PLATE.z0);
        html += drawBoxHole(iso, PLATE, { x: CYL.x, y: CYL.y, r: CYL.r });
        html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z0, PLATE.z1, "op-remove", "op-remove");
        html += p.keepTools
          ? cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "bo-tool-kept", "bo-tool-kept")
          : cylinderGhost(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "bo-ghost");
      } else {
        // intersect: the plate is context (ghost); only the shared cylinder
        // segment is a real result; the rest of the tool is discarded (ghost)
        html += drawBox(iso, PLATE, null, true);
        if (!p.keepTools) {
          html += cylinderGhost(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "bo-ghost");
        }
        html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z0, PLATE.z1, "bo-face-x", "bo-face-top");
        if (p.keepTools) {
          html += cylinderSolid(iso, CYL.x, CYL.y, CYL.r, PLATE.z1, CYL.z1, "bo-tool-kept", "bo-tool-kept");
        }
      }
    } else {
      var at = splitAt(p);
      var a = splitBox(at.axis, at.pos, true);
      var b = splitBox(at.axis, at.pos, false);
      html += drawBox(iso, a, null, false);
      html += p.keepBoth ? drawBox(iso, b, null, false) : drawBox(iso, b, null, true);
      html += planeQuad(iso, ENV, at.axis, at.pos);
      if (SPLIT_TOOLS[p.tool].plane) {
        html += planeLabel(iso, ENV, at.axis, at.pos, SPLIT_TOOLS[p.tool].name);
      }
    }
    layer.innerHTML = html;
    footEl.innerHTML =
      "<b>" + (tool === "combine" ? "combine" : "split body") + "</b> \u00b7 " +
      boSpec(tool).summary(p) + (bo.msg ? " \u00b7 " + bo.msg : "");
  }

  /* ------------------------------------------------------------------ */
  /* bodies in the timeline                                              */
  /* ------------------------------------------------------------------ */

  var BD_R1 = { x0: 10, y0: 10, z0: 0, x1: 60, y1: 50, z1: 8 };
  var BD_R2 = { x0: 70, y0: 10, z0: 0, x1: 120, y1: 50, z1: 8 };
  var BD_RM = { x0: 10, y0: 10, z0: 0, x1: 120, y1: 50, z1: 8 };
  var BD_BOSS = { x: 35, y: 30, r: 9, z0: 8, z1: 20 };
  var BD_HOLE = { x: 95, y: 30, r: 7 };

  function bdSelectOverlay(iso, box, hole) {
    var f = boxFaces(box);
    var html = "";
    html += poly(pts3(iso, f.xmax), "bo-select-x");
    html += poly(pts3(iso, f.ymax), "bo-select-y");
    var top = pts3(iso, f.top);
    var d =
      "M " +
      top
        .map(function (q) {
          return q[0].toFixed(1) + " " + q[1].toFixed(1);
        })
        .join(" L ") +
      " Z";
    // cut the hole out of the tint so the hole itself is not highlighted
    if (hole) d += " " + ellipsePath(iso, hole.x, hole.y, box.z1, hole.r);
    html += '<path d="' + d + '" fill-rule="evenodd" class="bo-select-top"/>';
    return html;
  }

  // This fixture supplies the case/lid geometry to the shared history workspace.
  // Build from successful step IDs, since a reorder can change every ordinal.
  function bodyPicture(st, objects, picked, connected) {
    var iso = makeIso(530, 415, 4);
    var html = "";
    var merged = connected || st.built.has("combine");
    var hasHole = st.built.has("cut");
    var hole = { x: BD_HOLE.x, y: BD_HOLE.y, r: BD_HOLE.r };
    var hideBody = !st.assets.has("body") || objects.body.hidden;
    var hideLid = !st.assets.has("lid") || objects.lid.hidden;
    var selBody = picked("body") && !hideBody;
    var selLid = picked("lid") && !hideLid;

    function bodyFinish(id, svg) {
      var fill = { Brass: "#bba477", Graphite: "#747970" }[objects[id].finish];
      if (!fill) return svg;
      return '<g style="--model-face-1:' + fill + ';--model-face-2:color-mix(in srgb,' +
        fill + ' 82%,black);--model-face-3:color-mix(in srgb,' + fill + ' 92%,black)">' + svg + '</g>';
    }

    function plate(id, box, bored) {
      var geometry = bored
        ? boreWall(iso, hole.x, hole.y, hole.r, box.z1, box.z0) + drawBoxHole(iso, box, hole)
        : drawBox(iso, box, null, false);
      return bodyFinish(id, geometry);
    }

    if (!hideBody) html += plate("body", merged ? BD_RM : BD_R1, merged && hasHole);
    if (!merged && !hideLid) html += plate("lid", BD_R2, hasHole);

    // 2. the selection tint, over the body but under the boss
    if (selBody) {
      html += bdSelectOverlay(iso, merged ? BD_RM : BD_R1, merged && hasHole ? hole : null);
    }
    if (selLid && !merged) {
      html += bdSelectOverlay(iso, BD_R2, hasHole ? hole : null);
    }

    // 3. the boss, on top
    if (st.built.has("boss") && !hideBody) {
      html += bodyFinish("body", cylinderSolid(
        iso, BD_BOSS.x, BD_BOSS.y, BD_BOSS.r, BD_BOSS.z0, BD_BOSS.z1,
        "bo-face-x", "bo-face-top"
      ));
      if (selBody) {
        html += cylinderSolid(
          iso, BD_BOSS.x, BD_BOSS.y, BD_BOSS.r, BD_BOSS.z0, BD_BOSS.z1,
          "bo-select-x", "bo-select-top"
        );
      }
    }

    if (st.assets.has("profiles") && !objects.profiles.hidden) {
      html += profileQuad(iso, connected ? BD_RM : BD_R1, 0, "bo-profile");
      if (!connected) html += profileQuad(iso, BD_R2, 0, "bo-profile");
    }
    if (st.assets.has("plane") && !objects.plane.hidden) html += planeQuad(iso, ENV, "x", 65);
    return '<svg viewBox="0 0 1200 700" role="img" aria-label="Case and lid at the history cursor">' + html + '</svg>';
  }

  if (document.querySelector('[data-fixture="bodies"]')) {
    window.bodyHistoryFixture = {
      name: "Case and lid",
      steps: [
        ["profile", "Base profiles", "Sketch", "XY · 2 profiles", [], [["+", "profiles"]]],
        ["tabs", "Tab bodies", "Extrude", "8 mm · new bodies", ["profile"], [["+", "body"], ["+", "lid"]]],
        ["symmetry", "Symmetry", "Plane", "midplane", [], [["+", "plane"]]],
        ["bossSketch", "Boss profile", "Sketch", "on symmetry", ["symmetry"], [["+", "bossProfile"]], "Case details"],
        ["boss", "Boss", "Extrude", "6 mm · join", ["tabs","bossSketch"], [["→", "body"]], "Case details"],
        ["mount", "Mounting hole", "Sketch", "top of lid", ["tabs"], [["+", "holeProfile"]], "Case details"],
        ["cut", "Hole", "Extrude", "through all · cut", ["mount","tabs"], [["→", "lid"]], "Case details"],
        ["combine", "Merge lid", "Combine", "join · consume lid", ["tabs","boss","cut"], [["→", "body"],["−", "lid"]]]
      ],
      objects: {profiles:["Base profiles","Sketch"],body:["Body","Body"],lid:["Lid","Body"],plane:["Symmetry","Plane"],bossProfile:["Boss profile","Sketch"],holeProfile:["Mounting hole","Sketch"]},
      sketch: function(id, connected) {
        if (id === "profile") return connected ? '<rect x="65" y="50" width="150" height="60"/>' : '<path d="M65 50h60v60H65zM155 50h60v60h-60z"/>';
        return id === "bossSketch" || id === "mount" ? '<circle cx="142" cy="82" r="24"/>' : "";
      },
      picture: bodyPicture
    };
  }

  /* ------------------------------------------------------------------ */
  /* section analysis                                                    */
  /* ------------------------------------------------------------------ */

  // Simplified case, board and removable lid. The initial YZ slice goes
  // through two standoffs so the air gaps are visible at workshop scale.
  var SECTION_PARTS = [
    { x0: 0, y0: 0, z0: 0, x1: 104, y1: 70, z1: 4 },
    { x0: 0, y0: 0, z0: 4, x1: 104, y1: 3, z1: 28 },
    { x0: 0, y0: 67, z0: 4, x1: 104, y1: 70, z1: 28 },
    { x0: 0, y0: 3, z0: 4, x1: 3, y1: 67, z1: 28 },
    { x0: 101, y0: 3, z0: 4, x1: 104, y1: 67, z1: 28 },
    { x0: 17, y0: 9, z0: 4, x1: 23, y1: 15, z1: 17 },
    { x0: 17, y0: 55, z0: 4, x1: 23, y1: 61, z1: 17 },
    { x0: 81, y0: 9, z0: 4, x1: 87, y1: 15, z1: 17 },
    { x0: 81, y0: 55, z0: 4, x1: 87, y1: 61, z1: 17 },
    { x0: 9, y0: 7, z0: 17, x1: 95, y1: 63, z1: 19, board: true },
    { x0: 0, y0: 0, z0: 28, x1: 104, y1: 70, z1: 32, lid: true }
  ];
  var SEC_ENV = { x0: 0, y0: 0, z0: 0, x1: 104, y1: 70, z1: 32 };

  var sec = { pos: 20, flip: false, lid: true, board: true, msg: "" };
  var SEC_DEFAULTS = JSON.parse(JSON.stringify(sec));

  function secRender(iso, layer, metaEl) {
    var keepLess = !sec.flip;
    var clip = { value: sec.pos, keepLess: keepLess };
    var html = "";
    // the cutting plane behind the body
    html += planeQuad(iso, SEC_ENV, "x", sec.pos);
    var visibleParts = SECTION_PARTS.filter(function (b) { return (!b.lid || sec.lid) && (!b.board || sec.board); });
    visibleParts.forEach(function (b) {
      html += drawBox(iso, b, clip, false);
    });
    // the cut cross-section
    visibleParts.forEach(function (b) {
      if (b.x0 <= sec.pos && sec.pos <= b.x1) {
        html += poly(
          pts3(iso, [
            [sec.pos, b.y0, b.z0],
            [sec.pos, b.y1, b.z0],
            [sec.pos, b.y1, b.z1],
            [sec.pos, b.y0, b.z1]
          ]),
          "sec-cut"
        );
      }
    });
    layer.innerHTML = html;
    metaEl.textContent =
      "plane X \u00b7 " + Math.round(sec.pos) + " mm \u00b7 " +
      (sec.flip ? "keep +x" : "keep \u2212x") +
      (sec.msg ? " \u00b7 " + sec.msg : "");
  }

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */

  function bootBodyOps() {
    var layer = document.getElementById("bo-layer");
    var panel = document.getElementById("tool-panel");
    ShowcaseUI.makeDraggable(panel, document.getElementById("viewport"));
    var foot = document.getElementById("bo-foot");
    var iso = makeIso(540, 400, 2.6);
    var history = document.getElementById("combine-history");
    var variant = document.getElementById("combine-variant");

    function editCombine() {
      bo.params.combine = Object.assign({}, combineStudy.saved || BO_DEFAULTS.combine);
      combineStudy.cursor = "edit";
    }

    function renderHistory() {
      history.hidden = variant.hidden = bo.tool !== "combine";
      if (history.hidden) return;
      var cursor = combineStudy.cursor;
      var p = cursor === "edit" ? bo.params.combine : combineStudy.saved;
      var chips = document.getElementById("combine-chips");
      chips.innerHTML = p ? '<span>→ ○ Plate</span>' + (p.keepTools
        ? '<span>→ ○ Cylinder</span>' : '<span>− ○ <s>Cylinder</s></span>') : "Insert before Move";
      document.getElementById("move-reference").textContent = p && !p.keepTools
        ? (cursor === "edit" ? "Will lose Cylinder" : "! Cylinder consumed by Combine")
        : "↑ 70 mm · Cylinder";
      history.querySelectorAll("[data-cursor]").forEach(function (button) {
        var step = button.dataset.cursor;
        button.setAttribute("aria-pressed", String(cursor === step || (cursor === "result" && step === "edit")));
      });
    }
    variant.querySelector("select").addEventListener("change", function (e) {
      combineStudy.variant = e.target.value;
      if (combineStudy.cursor !== "edit") editCombine();
      render();
    });
    history.addEventListener("click", function (e) {
      var button = e.target.closest("[data-cursor]");
      if (!button) return;
      if (button.dataset.cursor === "edit") editCombine();
      else combineStudy.cursor = button.dataset.cursor;
      render();
    });

    function render() {
      renderHistory();
      boRender(iso, layer, foot);
      panel.hidden = bo.tool === "combine" && combineStudy.cursor !== "edit";
      panel.innerHTML = panelHtml(boSpec(bo.tool), bo.params[bo.tool]);
      layoutPanel(panel);
    }

    function setTool(tool) {
      bo.tool = tool;
      bo.msg = "";
      if (tool === "combine") editCombine();
      Array.prototype.forEach.call(document.querySelectorAll("[data-tool]"), function (b) {
        var on = b.getAttribute("data-tool") === tool;
        b.classList.toggle("is-active", on);
      });
      render();
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-tool]"), function (b) {
      b.addEventListener("click", function () {
        setTool(b.getAttribute("data-tool"));
      });
    });

    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-action]");
      if (act) {
        if (bo.tool === "combine") {
          if (act.dataset.action === "apply") combineStudy.saved = Object.assign({}, bo.params.combine);
          combineStudy.cursor = combineStudy.saved ? "result" : "before";
        } else if (act.getAttribute("data-action") === "cancel") {
          bo.params.split = Object.assign({}, BO_DEFAULTS.split);
          bo.msg = "";
        } else {
          bo.msg = "applied";
        }
        render();
        return;
      }
      var listRow = e.target.closest("[data-list]");
      if (listRow) {
        var t = listRow.getAttribute("data-list");
        bo.params.split.tool = t;
        var def = SPLIT_TOOLS[t];
        if (def.plane) bo.params.split.offset = def.at;
        render();
        return;
      }
      var seg = e.target.closest(".seg button");
      if (seg) {
        var key = seg.closest(".seg").getAttribute("data-key");
        var val = seg.getAttribute("data-value");
        bo.params[bo.tool][key] = key === "keepTools" ? val === "true" : val;
        render();
        return;
      }
      var tog = e.target.closest(".toggle");
      if (tog) {
        var k = tog.getAttribute("data-key");
        bo.params[bo.tool][k] = !bo.params[bo.tool][k];
        render();
      }
    });
    panel.addEventListener("change", function (e) {
      if (e.target.dataset.check === "keepTools") {
        bo.params.combine.keepTools = e.target.checked;
        render();
        panel.querySelector("[data-check]").focus();
      }
    });
    panel.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-input]");
      if (inp) {
        var key = inp.getAttribute("data-input");
        var v = Number(inp.value);
        if (key === "offset") v = Math.max(0, Math.min(110, v));
        bo.params[bo.tool][key] = v;
        boRender(iso, layer, foot);
      }
    });

    setTool("combine");
  }

  /* ------------------------------------------------------------------ */
  /* body transforms: move / copy + align                                */
  /* ------------------------------------------------------------------ */

  var TR_PLATE = { x0: 0, y0: 0, z0: 0, x1: 110, y1: 74, z1: 18 };
  var TR_BLOCK = { x0: 18, y0: 22, z0: 34, x1: 50, y1: 54, z1: 66 };

  var tr = {
    tool: "move",
    msg: "",
    params: {
      move: { dx: 34, dy: 22, dz: 0, rot: 0, copy: true },
      align: { ax: "centre", ay: "centre", az: "ontop" }
    }
  };
  var TR_DEFAULTS = JSON.parse(JSON.stringify(tr.params));

  function alignAxis(bmin, bmax, rmin, rmax, mode) {
    if (mode === "min") return rmin;
    if (mode === "max") return rmax;
    if (mode === "centre") return (rmin + rmax) / 2 - (bmax - bmin) / 2;
    if (mode === "ontop") return rmax;
    if (mode === "below") return rmin - (bmax - bmin);
    return bmin;
  }

  function alignedBox(b, ref, p) {
    var w = b.x1 - b.x0,
      d = b.y1 - b.y0,
      h = b.z1 - b.z0;
    var x0 = alignAxis(b.x0, b.x1, ref.x0, ref.x1, p.ax);
    var y0 = alignAxis(b.y0, b.y1, ref.y0, ref.y1, p.ay);
    var z0 = alignAxis(b.z0, b.z1, ref.z0, ref.z1, p.az);
    return { x0: x0, y0: y0, z0: z0, x1: x0 + w, y1: y0 + d, z1: z0 + h };
  }

  function movedCorners(b, p) {
    var cx = (b.x0 + b.x1) / 2,
      cy = (b.y0 + b.y1) / 2;
    var a = ((p.rot || 0) * Math.PI) / 180;
    var ca = Math.cos(a),
      sa = Math.sin(a);
    return boxCorners(b).map(function (q) {
      var dx = q[0] - cx,
        dy = q[1] - cy;
      return [
        cx + dx * ca - dy * sa + p.dx,
        cy + dx * sa + dy * ca + p.dy,
        q[2] + p.dz
      ];
    });
  }

  function trSpec(tool) {
    if (tool === "move") {
      return {
        kicker: "body transform",
        title: "move / copy",
        rows: [
          { type: "input", key: "dx", label: "x", unit: "mm" },
          { type: "input", key: "dy", label: "y", unit: "mm" },
          { type: "input", key: "dz", label: "z", unit: "mm" },
          { type: "input", key: "rot", label: "rotate Z", unit: "deg" },
          { type: "toggle", key: "copy", label: "create copy" },
          { type: "static", label: "body", value: "block" }
        ],
        hint: "move or duplicate a body without redrawing it",
        summary: function (p) {
          return (
            (p.copy ? "copy" : "move") + " \u00b7 " +
            fmt1(p.dx) + ", " + fmt1(p.dy) + ", " + fmt1(p.dz) + " mm" +
            (p.rot ? " \u00b7 " + fmt1(p.rot) + "\u00b0" : "")
          );
        }
      };
    }
    return {
      kicker: "body transform",
      title: "align",
      rows: [
        { type: "seg", key: "ax", label: "X", options: [["none", "none"], ["min", "left"], ["centre", "centre"], ["max", "right"]] },
        { type: "seg", key: "ay", label: "Y", options: [["none", "none"], ["min", "front"], ["centre", "centre"], ["max", "back"]] },
        { type: "seg", key: "az", label: "Z", options: [["none", "none"], ["below", "below"], ["centre", "centre"], ["ontop", "on top"]] },
        { type: "static", label: "reference", value: "plate" }
      ],
      hint: "snap the block to the plate on each axis",
      summary: function (p) {
        return "X " + p.ax + " \u00b7 Y " + p.ay + " \u00b7 Z " + p.az;
      }
    };
  }

  function trRender(iso, layer, footEl) {
    var tool = tr.tool;
    var p = tr.params[tool];
    var html = "";
    if (tool === "move") {
      var moved = movedCorners(TR_BLOCK, p);
      html += drawBox(iso, TR_PLATE, null, false);
      if (p.copy) {
        html += drawBoxCorners(iso, boxCorners(TR_BLOCK), null, false);
        html += drawBoxCorners(iso, moved, "bo-result", false);
      } else {
        html += drawBoxCorners(iso, boxCorners(TR_BLOCK), null, true);
        html += drawBoxCorners(iso, moved, "bo-result", false);
      }
    } else {
      var aligned = alignedBox(TR_BLOCK, TR_PLATE, p);
      html += drawBox(iso, TR_PLATE, null, false);
      html += drawBoxCorners(iso, boxCorners(TR_BLOCK), null, true);
      html += drawBoxCorners(iso, boxCorners(aligned), "bo-result", false);
      // a guide from the block's centre to where it lands
      var from = [
        (TR_BLOCK.x0 + TR_BLOCK.x1) / 2,
        (TR_BLOCK.y0 + TR_BLOCK.y1) / 2,
        TR_BLOCK.z0
      ];
      var to = [
        (aligned.x0 + aligned.x1) / 2,
        (aligned.y0 + aligned.y1) / 2,
        aligned.z0
      ];
      var f = iso.p(from[0], from[1], from[2]);
      var t = iso.p(to[0], to[1], to[2]);
      html +=
        '<line x1="' + f[0].toFixed(1) + '" y1="' + f[1].toFixed(1) +
        '" x2="' + t[0].toFixed(1) + '" y2="' + t[1].toFixed(1) +
        '" class="bo-ghost"/>';
    }
    layer.innerHTML = html;
    footEl.innerHTML =
      "<b>" + (tool === "move" ? "move / copy" : "align") + "</b> \u00b7 " +
      trSpec(tool).summary(p) + (tr.msg ? " \u00b7 " + tr.msg : "");
  }

  function bootTransform() {
    var layer = document.getElementById("tr-layer");
    var panel = document.getElementById("tool-panel");
    ShowcaseUI.makeDraggable(panel, document.getElementById("viewport"));
    var foot = document.getElementById("tr-foot");
    var iso = makeIso(540, 400, 2.6);

    function render() {
      trRender(iso, layer, foot);
      panel.innerHTML = panelHtml(trSpec(tr.tool), tr.params[tr.tool]);
      layoutPanel(panel);
    }

    function setTool(tool) {
      tr.tool = tool;
      Array.prototype.forEach.call(document.querySelectorAll("[data-tool]"), function (b) {
        var on = b.getAttribute("data-tool") === tool;
        b.classList.toggle("is-active", on);
      });
      render();
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-tool]"), function (b) {
      b.addEventListener("click", function () {
        setTool(b.getAttribute("data-tool"));
      });
    });

    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-action]");
      if (act) {
        if (act.getAttribute("data-action") === "cancel") {
          tr.params = JSON.parse(JSON.stringify(TR_DEFAULTS));
          tr.msg = "";
        } else {
          tr.msg = "applied";
        }
        render();
        return;
      }
      var seg = e.target.closest(".seg button");
      if (seg) {
        tr.params[tr.tool][seg.closest(".seg").getAttribute("data-key")] = seg.getAttribute("data-value");
        render();
        return;
      }
      var tog = e.target.closest(".toggle");
      if (tog) {
        var k = tog.getAttribute("data-key");
        tr.params[tr.tool][k] = !tr.params[tr.tool][k];
        render();
      }
    });
    panel.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-input]");
      if (inp) {
        tr.params[tr.tool][inp.getAttribute("data-input")] = Number(inp.value) || 0;
        trRender(iso, layer, foot);
      }
    });

    setTool("move");
  }

  /* ------------------------------------------------------------------ */
  /* extrude options                                                     */
  /* ------------------------------------------------------------------ */

  var EX_PROFILE = { x0: 34, y0: 22, x1: 74, y1: 50 };
  var EX_TARGET = { x0: 24, y0: 12, x1: 84, y1: 60, z0: 40, z1: 58 };

  var ex = {
    start: "plane",
    startOffset: 14,
    end: "object",
    distance: 30,
    taper: 0,
    op: "join",
    msg: ""
  };
  var EX_DEFAULTS = JSON.parse(JSON.stringify(ex));

  function exExtents(p) {
    var z0 = p.start === "offset" ? p.startOffset : 0;
    var z1;
    if (p.end === "blind") z1 = z0 + p.distance;
    else if (p.end === "all") z1 = EX_TARGET.z1 + 12;
    else z1 = EX_TARGET.z0;
    if (z1 <= z0 + 0.5) z1 = z0 + 0.5;
    return [z0, z1];
  }

  function exCorners(p) {
    var e = exExtents(p);
    var h = e[1] - e[0];
    var b = EX_PROFILE;
    var w = b.x1 - b.x0,
      d = b.y1 - b.y0;
    var inset = h * Math.tan(((p.taper || 0) * Math.PI) / 180);
    var lim = Math.min(w, d) / 2 - 1;
    inset = Math.max(-lim, Math.min(lim, inset));
    return [
      [b.x0, b.y0, e[0]],
      [b.x1, b.y0, e[0]],
      [b.x1, b.y1, e[0]],
      [b.x0, b.y1, e[0]],
      [b.x0 + inset, b.y0 + inset, e[1]],
      [b.x1 - inset, b.y0 + inset, e[1]],
      [b.x1 - inset, b.y1 - inset, e[1]],
      [b.x0 + inset, b.y1 - inset, e[1]]
    ];
  }

  function profileQuad(iso, b, z, cls) {
    return poly(
      pts3(iso, [
        [b.x0, b.y0, z],
        [b.x1, b.y0, z],
        [b.x1, b.y1, z],
        [b.x0, b.y1, z]
      ]),
      cls
    );
  }

  var EX_SPEC = {
    kicker: "sketch feature",
    title: "extrude",
    rows: [
      { type: "static", label: "sketch", value: "Sketch 1" },
      { type: "action", label: "profile", value: "1 selected", action: "select" },
      { type: "sub", kind: "Profile 1", detail: "1,200 mm²" },
      { type: "seg", key: "start", label: "start", options: [["plane", "profile"], ["offset", "offset"]] },
      { type: "input", key: "startOffset", label: "start offset", unit: "mm", when: function (p) { return p.start === "offset"; } },
      { type: "seg", key: "end", label: "end", options: [["blind", "blind"], ["object", "to object"], ["next", "to next"], ["all", "all"]] },
      { type: "input", key: "distance", label: "distance", unit: "mm", when: function (p) { return p.end === "blind"; } },
      { type: "input", key: "taper", label: "taper", unit: "deg" },
      { type: "seg", key: "op", label: "operation", options: [["new", "new body"], ["join", "join"], ["cut", "cut"], ["intersect", "intersect"]] },
      { type: "static", label: "target", value: "block", when: function (p) { return p.op !== "new"; } }
    ],
    hint: "start offset and to-object are the two that are used most",
    summary: function (p) {
      var s = p.start === "offset" ? "offset " + fmt1(p.startOffset) : "from profile";
      var e =
        p.end === "blind"
          ? "blind " + fmt1(p.distance)
          : p.end === "object"
            ? "to object"
            : p.end === "next"
              ? "to next"
              : "all";
      var t = p.taper ? " \u00b7 taper " + fmt1(p.taper) + "\u00b0" : "";
      return s + " \u00b7 " + e + t + " \u00b7 " + opLabel(p.op);
    }
  };

  // a prism segment of the extrude footprint between two z values
  function exSegmentCorners(p, z0, z1) {
    var b = EX_PROFILE;
    var h = z1 - z0;
    var inset = h * Math.tan(((p.taper || 0) * Math.PI) / 180);
    var lim = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2 - 1;
    inset = Math.max(-lim, Math.min(lim, inset));
    return [
      [b.x0, b.y0, z0],
      [b.x1, b.y0, z0],
      [b.x1, b.y1, z0],
      [b.x0, b.y1, z0],
      [b.x0 + inset, b.y0 + inset, z1],
      [b.x1 - inset, b.y0 + inset, z1],
      [b.x1 - inset, b.y1 - inset, z1],
      [b.x0 + inset, b.y1 - inset, z1]
    ];
  }

  function exOverlap(p) {
    var e = exExtents(p);
    var z0 = Math.max(e[0], EX_TARGET.z0);
    var z1 = Math.min(e[1], EX_TARGET.z1);
    return z1 > z0 + 0.2 ? [z0, z1] : null;
  }

  function exRender(iso, layer, footEl) {
    var p = ex;
    var e = exExtents(p);
    var overlap = p.op === "cut" || p.op === "intersect" || p.op === "join" ? exOverlap(p) : null;
    var html = "";
    // the sketch profile, and the start position when offset
    html += profileQuad(iso, EX_PROFILE, 0, "bo-profile");
    if (p.start === "offset") {
      html += profileQuad(iso, EX_PROFILE, p.startOffset, "bo-profile-ghost");
    }
    if (p.op === "new") {
      // no diff tint: the whole body is new (BOOLEANS.md)
      html += drawBoxCorners(iso, exCorners(p), "bo-result", false);
    } else if (p.op === "join") {
      // the target stays normal; highlight only material the join adds, i.e.
      // the tool outside the target. The tool∩target overlap is already material.
      html += drawBox(iso, EX_TARGET, null, false);
      if (overlap) {
        if (e[0] < overlap[0] - 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, e[0], overlap[0]), "op-add", false);
        if (e[1] > overlap[1] + 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, overlap[1], e[1]), "op-add", false);
      } else {
        html += drawBoxCorners(iso, exCorners(p), "op-add", false);
      }
    } else if (p.op === "cut") {
      // the target stays normal; the removed overlap is cut red; the tool
      // outside the target is a ghost
      html += drawBox(iso, EX_TARGET, null, false);
      if (overlap) {
        if (e[0] < overlap[0] - 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, e[0], overlap[0]), null, true);
        if (e[1] > overlap[1] + 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, overlap[1], e[1]), null, true);
        html += drawBoxCorners(iso, exSegmentCorners(p, overlap[0], overlap[1]), "op-remove", false);
      } else {
        html += drawBoxCorners(iso, exCorners(p), null, true);
      }
    } else {
      // intersect: the target is context; only the overlap is a result; the
      // rest of the tool is discarded. Never red (BOOLEANS.md).
      html += drawBox(iso, EX_TARGET, null, true);
      if (overlap) {
        if (e[0] < overlap[0] - 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, e[0], overlap[0]), null, true);
        if (e[1] > overlap[1] + 0.2) html += drawBoxCorners(iso, exSegmentCorners(p, overlap[1], e[1]), null, true);
        html += drawBoxCorners(iso, exSegmentCorners(p, overlap[0], overlap[1]), "op-normal", false);
      } else {
        html += drawBoxCorners(iso, exCorners(p), null, true);
      }
    }
    layer.innerHTML = html;
    var noOverlap =
      (p.op === "cut" || p.op === "intersect") && !overlap
        ? " \u00b7 no overlap: set end to all"
        : "";
    footEl.innerHTML = "<b>extrude</b> \u00b7 " + EX_SPEC.summary(p) +
      noOverlap + (ex.msg ? " \u00b7 " + ex.msg : "");
  }

  function bootExtrude() {
    var layer = document.getElementById("ex-layer");
    var panel = document.getElementById("tool-panel");
    ShowcaseUI.makeDraggable(panel, document.getElementById("viewport"));
    var foot = document.getElementById("ex-foot");
    var iso = makeIso(540, 380, 2.6);

    function render() {
      exRender(iso, layer, foot);
      panel.innerHTML = panelHtml(EX_SPEC, ex);
      layoutPanel(panel);
    }

    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-action]");
      if (act) {
        if (act.getAttribute("data-action") === "cancel") {
          Object.keys(ex).forEach(function (k) { delete ex[k]; });
          Object.keys(EX_DEFAULTS).forEach(function (k) { ex[k] = EX_DEFAULTS[k]; });
          ex.msg = "";
        } else {
          ex.msg = "applied";
        }
        render();
        return;
      }
      var seg = e.target.closest(".seg button");
      if (seg) {
        ex[seg.closest(".seg").getAttribute("data-key")] = seg.getAttribute("data-value");
        render();
      }
    });
    panel.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-input]");
      if (inp) {
        ex[inp.getAttribute("data-input")] = Number(inp.value) || 0;
        exRender(iso, layer, foot);
      }
    });

    render();
  }

  function bootSection() {
    var layer = document.getElementById("sec-layer");
    var panel = document.getElementById("tool-panel");
    ShowcaseUI.makeDraggable(panel, document.getElementById("viewport"));
    var meta = document.getElementById("sec-meta");
    var iso = makeIso(540, 400, 2.6);
    var spec = {
      kicker: "inspect",
      title: "section analysis",
      primary: "done",
      rows: [
        { type: "range", key: "pos", label: "plane X", min: 0, max: 104 },
        { type: "toggle", key: "flip", label: "flip side" },
        { type: "toggle", key: "board", label: "show board" },
        { type: "toggle", key: "lid", label: "show lid" }
      ],
      hint: "a view-only cut through the body",
      summary: function () {
        return "X \u00b7 " + Math.round(sec.pos) + " mm";
      }
    };

    function render() {
      secRender(iso, layer, meta);
      panel.innerHTML = panelHtml(spec, sec);
      layoutPanel(panel);
    }

    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-action]");
      if (act) {
        if (act.getAttribute("data-action") === "cancel") {
          sec.pos = SEC_DEFAULTS.pos;
          sec.flip = SEC_DEFAULTS.flip;
          sec.board = SEC_DEFAULTS.board;
          sec.lid = SEC_DEFAULTS.lid;
          sec.msg = "";
        } else {
          sec.msg = "done";
        }
        render();
        return;
      }
      var tog = e.target.closest(".toggle");
      if (tog) {
        var key = tog.getAttribute("data-key");
        sec[key] = !sec[key];
        render();
      }
    });
    panel.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-input]");
      if (inp) {
        sec[inp.getAttribute("data-input")] = Number(inp.value);
        secRender(iso, layer, meta);
      }
    });

    render();
  }

  function boot() {
    if (document.getElementById("bo-layer")) bootBodyOps();
    if (document.getElementById("tr-layer")) bootTransform();
    if (document.getElementById("ex-layer")) bootExtrude();
    if (document.getElementById("sec-layer")) bootSection();
    if (window.M && window.M.hydrateIcons) window.M.hydrateIcons(document);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
