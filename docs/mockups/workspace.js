(() => {
  const root = document.getElementById("workspace-study");
  root.innerHTML = `<div class="paper-history">
  <header>
  <details class="file"><summary><strong class="filename">Locating fixture</strong><small>.cad ▾</small></summary>
  <div class="file-menu"><label>Document name<input class="filename-field" value="Locating fixture"></label><button data-action="renameFile">Rename</button><button data-action="reset">Reopen example</button></div></details>
  <nav aria-label="Document history"><button data-action="undo">Undo</button><button data-action="redo">Redo</button></nav>
  <div class="look" aria-label="Appearance"><button data-action="theme" aria-label="Change day or night appearance">◐</button><button data-action="accent" aria-label="Change highlighter colour">●</button></div>
  </header>
  <main><div class="stage-tools"></div><div class="model"></div></main>
  <aside hidden role="dialog" aria-label="Timeline controls"></aside>
  <div class="view-line"><span class="health"></span><span class="view-controls"><span class="orientation"></span> · mm <button data-action="zoomOut" aria-label="Zoom out">−</button><button data-action="fit">Fit</button><button data-action="zoomIn" aria-label="Zoom in">+</button></span></div>
  <section class="timeline-paper" aria-label="Feature history" tabindex="-1">
  <div class="scroll"><div class="track"></div></div>
  <footer><span role="status" class="notice"></span><button hidden data-action="restoreGroup">Undo disband</button></footer>
  </section>
</div>
`;
  const fixture = window.bodyHistoryFixture;
  const r = root.querySelector(".paper-history");
  const track = r.querySelector(".track"),
    aside = r.querySelector("aside");
  const pins = Array.from({ length: 24 }, (_, i) => ({
    id: "pin" + i,
    name: "Pin " + String.fromCharCode(65 + Math.floor(i / 6)) + (1 + (i % 6)),
    x: -35 + 14 * (i % 6),
    y: 14 - 9 * Math.floor(i / 6),
  }));
  const initial = fixture?.steps || [
    ["outline", "Footprint", "Sketch", "XY · closed profile", [], [["+", "profile"]], "Base"],
    ["base", "Base plate", "Extrude", "8 mm · new body", ["outline"], [["+", "plate"]], "Base"],
    ["probe", "Probe point", "Sketch", "XY · 1 point", [], [["+", "probePoint"]], "Base"],
    ["datum", "Pin level", "Plane", "XY + 8 mm", [], [["+", "plane"]], null],
    ["centres", "Pin circles", "Sketch", "24 profiles", ["datum"], [["+", "circles"]], null],
    [
      "pins",
      "Locating pins",
      "Extrude",
      "12 mm · new bodies",
      ["centres"],
      pins.map((p) => ["+", p.id]),
      null,
    ],
    [
      "merge",
      "Attach pin",
      "Combine",
      "join · consume tool",
      ["base", "pins"],
      [
        ["→", "plate"],
        ["−", "pin0"],
      ],
      null,
    ],
  ];
  const catalog = fixture?.objects || {
    probePoint: ["Probe point", "Sketch"],
    profile: ["Footprint", "Sketch"],
    plate: ["Base", "Body"],
    plane: ["Pin level", "Plane"],
    circles: ["Pin circles", "Sketch"],
    ...Object.fromEntries(pins.map((p) => [p.id, [p.name, "Body"]])),
  };
  const esc = (x) =>
    String(x).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const btn = (label, action, extra = "") =>
    '<button data-action="' + action + '" ' + extra + ">" + label + "</button>";

  const groupNames = new Map();
  const label = (g) => groupNames.get(g) || g;
  let undoGroup = null,
    listOffset = 0,
    lastBody = null,
    detached = null,
    anchorKey = null,
    headerDrag = null;
  let steps, objects, cursor, panel, move, folded, serial, note;
  let past = [],
    future = [],
    connected = false,
    docName = fixture?.name || "Locating fixture",
    tool = "Select",
    filter = "All",
    zoom = 1,
    stageMode = "";
  function snapshot() {
    return JSON.stringify({
      steps,
      objects,
      serial,
      docName,
      connected,
      groups: [...groupNames],
      folds: [...folded],
      cursor,
    });
  }
  function record() {
    past.push(snapshot());
    future = [];
  }
  function restore(raw) {
    const v = JSON.parse(raw);
    steps = v.steps;
    objects = v.objects;
    serial = v.serial;
    docName = v.docName;
    connected = v.connected;
    cursor = v.cursor;
    groupNames.clear();
    v.groups.forEach(([k, n]) => groupNames.set(k, n));
    folded = new Set(v.folds);
    panel = null;
    move = null;
    undoGroup = null;
  }
  function dependents(id) {
    const ids = new Set([id]);
    for (const s of steps) if (s.deps.some((d) => ids.has(d))) ids.add(s.id);
    return [...ids];
  }
  let lastNameClick = null;
  function editStepName(step) {
    const cell = track.querySelector('[data-cell="' + CSS.escape(step.id) + '"]');
    const input = document.createElement("input");
    input.className = "step-rename";
    input.setAttribute("aria-label", "Step name");
    input.value = step.name;
    cell.append(input);
    input.focus();
    input.select();
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.stopPropagation();
      if (event.key === "Escape") input.value = step.name;
      input.blur();
      cell.querySelector(".pick").focus({ preventScroll: true });
    });
    input.addEventListener(
      "blur",
      () => {
        const name = input.value.trim();
        if (name && name !== step.name) {
          record();
          step.name = name;
          cell.querySelector(".pick b").textContent = name;
          cell.querySelector(".more").setAttribute("aria-label", "Actions for " + name);
        }
        input.remove();
      },
      { once: true },
    );
  }
  function stepActions() {
    const s = by(cursor);
    return s ? btn(s.off ? "Unsuppress" : "Suppress", "suppress") + btn("Delete…", "delete") : "";
  }
  function reset() {
    past = [];
    future = [];
    stageMode = "";
    zoom = 1;
    connected = false;
    docName = fixture?.name || "Locating fixture";
    groupNames.clear();
    undoGroup = null;
    steps = initial.map(([id, name, kind, meta, deps, outs, group]) => ({
      id,
      name,
      kind,
      meta,
      deps,
      outs: structuredClone(outs),
      group,
      off: id === "merge",
    }));
    objects = Object.fromEntries(
      Object.entries(catalog).map(([id, [name, kind]]) => [
        id,
        { name, kind, hidden: ["Sketch", "Plane"].includes(kind), finish: "Aluminium" },
      ]),
    );
    cursor = null;
    panel = null;
    move = null;
    folded = new Set();
    serial = 0;
    note = "";
    render();
  }
  const by = (id) => steps.find((s) => s.id === id);
  function state() {
    let limit = cursor === null ? steps.length - 1 : steps.findIndex((s) => s.id === cursor);
    let built = new Set(),
      assets = new Set(),
      status = {};
    steps.forEach((s, i) => {
      const why =
        i > limit
          ? "paused"
          : s.off
            ? "suppressed"
            : s.deps.some((id) => !built.has(id))
              ? "missing input"
              : s.outs.some(([op, id]) => op !== "+" && !assets.has(id))
                ? "lost body"
                : "";
      status[s.id] = why;
      if (why) return;
      built.add(s.id);
      for (const [op, id] of s.outs) {
        if (op === "+") assets.add(id);
        if (op === "−") assets.delete(id);
      }
    });
    return { built, assets, status };
  }
  const picked = (id) => ["object", "appearance"].includes(panel?.type) && panel.id === id;
  function picture(st) {
    if (fixture) {
      r.querySelector(".model").innerHTML = fixture.picture(st, objects, picked, connected);
      return;
    }

    const P = (x, y, z) => [144 + x * 1.55 + y * 0.68, 110 + x * 0.32 - y * 0.65 - z * 1.65];
    const face = [
      [-48, -23],
      [48, -23],
      [48, 23],
      [-48, 23],
    ];
    const poly = (corners, fill, attr = "") =>
      '<polygon points="' + corners.join(" ") + '" fill="' + fill + '" ' + attr + "/>";
    const seen = (id) => st.assets.has(id) && !objects[id].hidden;
    const tone = (id) =>
      picked(id)
        ? "var(--hi)"
        : { Graphite: "light-dark(#848980,#51584f)", Brass: "light-dark(#d4bf86,#a79259)" }[
            objects[id].finish
          ] || "var(--metal)";
    let art = "";
    if (seen("plate")) {
      for (const [a, b] of [
        [0, 1],
        [1, 2],
      ])
        art += poly(
          [P(...face[a], 0), P(...face[b], 0), P(...face[b], 8), P(...face[a], 8)],
          "var(--side)",
        );
      art += poly(
        face.map((v) => P(...v, 8)),
        tone("plate"),
      );
    }
    if (seen("profile") || (cursor === "outline" && st.built.has("outline")))
      art += poly(
        face.map((v) => P(...v, 0)),
        "none",
        'stroke-dasharray="3 2"',
      );
    for (const s of steps) {
      if (s.kind === "Plane" && s.id !== "datum" && seen(s.outs[0][1]))
        art += poly(
          face.map(([x, y]) => P(x * 1.17, y * 1.4, 0)),
          "var(--hi)",
          'fill-opacity=".18" stroke-dasharray="4 3"',
        );
    }
    if (seen("plane") || (cursor === "datum" && st.built.has("datum")))
      art += poly(
        face.map(([x, y]) => P(x * 1.17, y * 1.4, 8)),
        "var(--hi)",
        'fill-opacity=".22" stroke-dasharray="4 3"',
      );
    for (const { id, x, y } of [...pins].sort((a, b) => P(a.x, a.y, 8)[1] - P(b.x, b.y, 8)[1])) {
      const [cx, cy] = P(x, y, 8),
        top = cy - 17,
        merged = id === "pin0" && st.built.has("merge");
      if (seen(id) || (merged && seen("plate"))) {
        const fill = tone(merged ? "plate" : id);
        art +=
          '<g data-model-body="' +
          id +
          '"><path d="M' +
          (cx - 4.5) +
          " " +
          top +
          'v17a4.5 1.9 0 0 0 9 0v-17" fill="' +
          fill +
          '"/><ellipse cx="' +
          cx +
          '" cy="' +
          top +
          '" rx="4.5" ry="1.9" fill="' +
          fill +
          '"/></g>';
      }
      if (seen("circles") || (cursor === "centres" && st.built.has("centres")))
        art += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="4.5" ry="1.9" fill="none"/>';
    }
    if (seen("probePoint") || (cursor === "probe" && st.built.has("probe"))) {
      const [cx, cy] = P(-55, 5, 0);
      art += '<circle cx="' + cx + '" cy="' + cy + '" r="2.2" fill="var(--ink)"/>';
    }
    r.querySelector(".model").innerHTML =
      '<svg viewBox="0 0 285 165" role="img" aria-label="Locating fixture at the history cursor"><g stroke="var(--ink)" stroke-width="1.15" stroke-linejoin="round">' +
      art +
      "</g></svg>";
  }
  function workspace(st) {
    const f = by(cursor),
      sketch = f?.kind === "Sketch",
      mode = sketch ? "Sketch" : "Model";
    if (stageMode !== mode) {
      stageMode = mode;
      tool = "Select";
      filter = "All";
      zoom = 1;
    }
    const model = r.querySelector(".model");
    model.classList.toggle("sketch", sketch);
    const geometry =
      sketch && !st.built.has(f.id)
        ? ""
        : fixture
          ? fixture.sketch(f?.id, connected)
          : f?.id === "outline"
            ? '<rect x="68" y="41" width="148" height="78" fill="none"/>'
            : f?.id === "centres"
              ? pins
                  .map(
                    (p) =>
                      '<circle cx="' +
                      (142 + p.x * 1.8) +
                      '" cy="' +
                      (80 + p.y * 1.8) +
                      '" r="5"/>',
                  )
                  .join("")
              : f?.id === "probe"
                ? '<circle cx="112" cy="76" r="2" fill="var(--ink)"/>'
                : "";
    if (sketch)
      model.innerHTML =
        '<svg viewBox="0 0 285 165" aria-label="Plane-local sketch"><g stroke="var(--rule)" stroke-dasharray="3 3"><path d="M0 82h285M142 0v165"/></g><g class="entities" stroke="var(--ink)" fill="none">' +
        geometry +
        (st.built.has(f.id) ? f.points || [] : [])
          .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="2" fill="var(--ink)"/>')
          .join("") +
        "</g></svg>";
    const svg = model.querySelector("svg");
    svg.style.transform = "scale(" + zoom + ")";
    const tools = sketch ? ["Select", "Point"] : ["Select", "Measure"];
    const options =
      tool === "Point"
        ? ["On", "Off"]
        : tool === "Measure"
          ? ["Body"]
          : sketch
            ? ["All", "Points", "Curves"]
            : ["All", "Faces", "Edges"];
    if (!options.includes(filter)) filter = options[0];
    const row = (name, options, key, active) =>
      '<div class="tool-row"><small>' +
      name +
      "</small>" +
      options
        .map((v) => btn(v, key, 'data-value="' + v + '" aria-pressed="' + (v === active) + '"'))
        .join("") +
      "</div>";
    r.querySelector(".stage-tools").innerHTML =
      row("Tools", tools, "tool", tool) +
      row(
        tool === "Point" ? "Snap" : tool === "Measure" ? "Target" : "Filter",
        options,
        "filter",
        filter,
      );
    if (fixture && by("profile") && by("tabs"))
      r.querySelector(".stage-tools").insertAdjacentHTML(
        "beforeend",
        '<div class="tool-row">' +
          btn(connected ? "Separate the profiles" : "Connect the profiles", "connect") +
          "</div>",
      );
    const count = [...st.assets].filter((k) => objects[k].kind === "Body").length;
    const missed = Object.values(st.status).filter((v) => v === "missing input").length;
    r.querySelector(".health").textContent = Object.values(st.status).includes("lost body")
      ? "Lost body · Lid"
      : missed
        ? missed + " step" + (missed === 1 ? "" : "s") + " missing input"
        : sketch
          ? "Sketch · " + (f.id === "centres" ? "Pin level" : "XY") + " plane"
          : tool === "Measure" && !fixture && st.built.has("base")
            ? "Base plate · 96 × 46 × 8 mm"
            : "Model · " + count + (count === 1 ? " body" : " bodies");
    r.querySelector(".orientation").textContent = sketch ? "Plane view" : "ISO · Z-up";
    r.querySelector(".filename").textContent = docName;
    r.querySelector(".filename-field").value = docName;
    r.querySelector("[data-action=undo]").disabled = !past.length;
    r.querySelector("[data-action=redo]").disabled = !future.length;
  }
  function gap(i) {
    const edge = i === 0 || i === steps.length,
      beyond = cursor !== null && i > steps.findIndex((s) => s.id === cursor);
    const position = i === 0 ? "before first step" : "after " + esc(steps[i - 1].name);
    const classes = [
      "gap",
      edge ? "endpoint" : "between",
      beyond ? "future" : "",
      panel?.type === "insert" && panel.pos === i ? "open" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      '<button class="' +
      classes +
      '" data-gap="' +
      i +
      '" aria-label="Insert ' +
      position +
      '"><i class="ink-hit" aria-hidden="true"></i><i class="join-mark" aria-hidden="true"><i class="shaft"></i><i class="wing upper"></i><i class="wing lower"></i><i class="cross"></i></i><span aria-hidden="true"><svg viewBox="-10 -10 20 20"><path d="M-4 0h8 M0 -4v8" stroke="currentColor" stroke-width="1.5"/></svg></span></button>'
    );
  }
  function illustration(s) {
    const outline = '<path d="m7 25 39-12 24 7-39 13Z"/>';
    const plate = outline + '<path d="m7 25 0 5 24 8 39-13v-5M31 33v5"/>';
    const cylinder = (x, y) =>
      '<g transform="translate(' +
      x +
      " " +
      y +
      ')"><ellipse rx="6" ry="2.5"/><path d="M-6 0v11a6 2.5 0 0 0 12 0V0"/></g>';
    let lines;
    if (s.meta === "XY · empty") lines = "";
    else if (s.id === "bossSketch" || s.id === "mount")
      lines = '<ellipse cx="38" cy="22" rx="13" ry="6"/>';
    else if (s.id === "tabs" && !connected)
      lines =
        '<g transform="scale(.57) translate(2 12)">' +
        plate +
        '</g><g transform="scale(.57) translate(55 0)">' +
        plate +
        "</g>";
    else if (s.id === "probe") lines = '<circle cx="38" cy="22" r="1.8" fill="currentColor"/>';
    else if (s.kind === "Plane")
      lines = '<g stroke-dasharray="3 3">' + outline + '</g><path d="m20 28 0 6m40-18v6"/>';
    else if (s.id === "centres")
      lines =
        '<ellipse cx="24" cy="26" rx="7" ry="3"/><ellipse cx="54" cy="17" rx="7" ry="3"/><path d="m15 29 48-15" stroke-dasharray="2 3"/>';
    else if (s.id === "pins")
      lines = pins
        .map(
          ({ x, y }) =>
            '<g transform="translate(' +
            (37 + x * 0.64 + y * 0.34) +
            " " +
            (18 + x * 0.12 - y * 0.23) +
            ') scale(.43)">' +
            cylinder(0, 0) +
            "</g>",
        )
        .join("");
    else if (s.kind === "Combine") lines = plate + cylinder(26, 15);
    else lines = s.kind === "Sketch" ? outline : plate;
    return (
      '<svg class="study-drawing" viewBox="0 0 76 44" aria-hidden="true"><g fill="var(--p)" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round">' +
      lines +
      "</g></svg>"
    );
  }
  function cell(s, i, st) {
    const status = st.status[s.id];
    const many =
      s.outs.length > 1 && s.outs.every(([op, id]) => op === "+" && objects[id].kind === "Body");
    const outputs = many
      ? btn(
          "+ ○ " + s.outs.length + " bodies ▾",
          "outputs",
          'class="count" data-owner="' + s.id + '" ' + (status ? "disabled" : ""),
        )
      : s.outs
          .map(([op, id]) => {
            const o = objects[id],
              enabled = st.assets.has(id) && op !== "−" && !status,
              attrs =
                'data-id="' + id + '" data-owner="' + s.id + '" ' + (enabled ? "" : "disabled"),
              name = esc(o.name),
              sym = { Body: "○", Plane: "◇", Sketch: "▫" }[o.kind];
            return (
              '<div class="chip ' +
              (picked(id) ? "picked" : "") +
              '">' +
              btn(
                op + " " + sym + " " + (op === "−" ? "<s>" + name + "</s>" : name),
                "object",
                attrs,
              ) +
              (op !== "−"
                ? btn(
                    M.icon(o.hidden ? "eyeOff" : "eye", 13),
                    "eye",
                    attrs +
                      ' class="eye" aria-label="' +
                      (o.hidden ? "Show " : "Hide ") +
                      name +
                      '"',
                  )
                : "") +
              "</div>"
            );
          })
          .join("");
    return (
      '<div data-cell="' +
      s.id +
      '" class="cell ' +
      (s.id === cursor ? "active " : "") +
      (status === "lost body" || status === "missing input" ? "failed" : status ? "paused" : "") +
      '">' +
      btn(
        illustration(s) +
          "<small><em>" +
          String(i + 1).padStart(2, "0") +
          "</em><span>" +
          s.kind +
          "</span></small><b>" +
          esc(s.name) +
          '</b><span class="meta">' +
          esc(
            status === "lost body"
              ? "! lost body · Lid"
              : status === "missing input"
                ? "! missing input"
                : status || s.meta,
          ) +
          "</span>",
        "step",
        'class="pick" data-id="' + s.id + '"',
      ) +
      btn(
        "···",
        "actions",
        'class="more" aria-label="Actions for ' + esc(s.name) + '" data-id="' + s.id + '"',
      ) +
      '<div class="chips">' +
      outputs +
      "</div>" +
      "</div>"
    );
  }
  function showPanel() {
    aside.hidden = !panel;
    if (!panel) {
      detached = null;
      anchorKey = null;
      tip.hidden = true;
      return;
    }
    let title = "",
      body = "";
    if (panel.type === "group") {
      const g = panel.g,
        n = steps.filter((s) => s.group === g).length;
      title = "Edit group";
      body =
        '<label>Name<input data-group-name value="' +
        esc(label(g)) +
        '"></label>' +
        btn("Save name", "saveGroup") +
        btn("Disband group", "disband") +
        '<div class="group-hint">' +
        n +
        " steps will stay in their current order.</div>";
    }
    if (panel.type === "actions") {
      title = by(panel.id).name;
      body = stepActions();
    }
    if (panel.type === "delete") {
      const doomed = dependents(panel.id);
      title = "Delete " + by(panel.id).name + "?";
      body =
        "<p>" +
        esc(
          doomed
            .slice(1)
            .map((id) => by(id).name)
            .join(", ") || "Only this step",
        ) +
        (doomed.length > 1 ? " will also be deleted." : ".") +
        "</p>" +
        btn("Cancel", "close") +
        btn(
          "Delete " + doomed.length + (doomed.length === 1 ? " step" : " steps"),
          "confirmDelete",
        );
    }

    if (panel.type === "outputs") {
      const st = state();
      const s = by(panel.owner);
      title = s.outs.length + " bodies";
      body =
        '<div class="body-list">' +
        s.outs
          .map(([, id]) => {
            const o = objects[id],
              enabled = st.assets.has(id),
              attrs =
                'data-id="' + id + '" data-owner="' + s.id + '" ' + (enabled ? "" : "disabled");
            return (
              "<div>" +
              btn(esc(o.name), "object", attrs) +
              btn(
                o.hidden ? "Show" : "Hide",
                "eye",
                attrs + ' aria-label="' + (o.hidden ? "Show " : "Hide ") + esc(o.name) + '"',
              ) +
              "</div>"
            );
          })
          .join("") +
        "</div>";
    }
    if (panel.type === "object") {
      const o = objects[panel.id];
      title = o.name;
      body = '<label>Name<input data-name value="' + esc(o.name) + '"></label>';
      if (
        o.kind === "Body" &&
        by(panel.owner).outs.some(([op, id]) => id === panel.id && op === "+")
      )
        body += btn("Appearance…", "appearance");
    }
    if (panel.type === "appearance") {
      const o = objects[panel.id];
      title = o.name;
      body =
        "<label>Appearance<select data-finish>" +
        ["Aluminium", "Brass", "Graphite"]
          .map((f) => "<option " + (o.finish === f ? "selected" : "") + ">" + f + "</option>")
          .join("") +
        "</select></label>";
    }
    if (panel.type === "insert") {
      title = "Insert " + (panel.pos ? "after " + steps[panel.pos - 1].name : "at start");
      body = btn("Sketch", "add", 'data-kind="Sketch"') + btn("Plane", "add", 'data-kind="Plane"');
    }

    if (
      ["object", "appearance"].includes(panel.type) &&
      by(panel.owner)?.outs.every(([op, id]) => op === "+" && objects[id].kind === "Body") &&
      by(panel.owner).outs.length > 1
    )
      body += btn("← All bodies", "outputs", 'data-owner="' + panel.owner + '"');
    aside.innerHTML =
      '<div class="title">' +
      esc(title) +
      btn("×", "close", 'class="close" aria-label="Close"') +
      "</div>" +
      body;
    aside.setAttribute("aria-label", title);
    if (panel.type === "outputs") aside.querySelector(".body-list").scrollTop = listOffset;
    placePanel();
  }
  function groupBand(g) {
    const name = esc(label(g)),
      key = esc(g),
      closed = folded.has(g);
    return (
      '<div class="group-head">' +
      btn(
        closed ? "▸" : "▾",
        "fold",
        'class="disclosure" data-g="' +
          key +
          '" aria-expanded="' +
          !closed +
          '" aria-label="' +
          (closed ? "Expand " : "Collapse ") +
          name +
          '"',
      ) +
      btn(
        name,
        "editGroup",
        'class="group-name" data-g="' + key + '" aria-label="Edit group ' + name + '"',
      ) +
      '<i aria-hidden="true"></i>' +
      btn("↑ Lift out of " + name, "exit", 'class="exit" data-exit="' + key + '" hidden') +
      "</div>"
    );
  }
  function render() {
    r.querySelector('[data-action="restoreGroup"]').hidden = !undoGroup;
    const st = state();
    picture(st);
    workspace(st);
    let html = "";
    for (let i = 0; i < steps.length;) {
      let j = i + 1;
      const g = steps[i].group;
      if (g) while (j < steps.length && steps[j].group === g) j++;
      html +=
        '<div class="group">' +
        (g ? groupBand(g) : '<div class="band"></div>') +
        '<div class="cells">' +
        gap(i);
      if (g && folded.has(g))
        html += btn(
          j - i + " steps",
          "fold",
          'data-g="' + esc(g) + '" class="stack" aria-label="Expand ' + esc(label(g)) + '"',
        );
      else for (let k = i; k < j; k++) html += (k === i ? "" : gap(k)) + cell(steps[k], k, st);
      html += "</div></div>";
      i = j;
    }
    track.innerHTML =
      html +
      '<div class="group"><div class="band"></div><div class="cells">' +
      gap(steps.length) +
      "</div></div>";
    showPanel();
    r.querySelector(".notice").textContent = note;
    r.classList.toggle("moving", !!move);
    if (move) mark();
  }
  function verdict(target) {
    if (!canLift(move)) return "Move a step at the edge of its group";
    if (target.dataset.exit) return by(move).group === target.dataset.exit ? "" : "Different group";
    const from = steps.findIndex((s) => s.id === move);
    if (target.dataset.gap !== undefined) {
      const pos = +target.dataset.gap;
      if (pos === from || pos === from + 1) return "Already here";
      const moving = by(move);
      const left = steps[pos - 1]?.group,
        right = steps[pos]?.group;
      if (moving.group && left !== moving.group && right !== moving.group)
        return "Lift out of " + label(moving.group) + " before reordering outside it";
      if (left && left === right && moving.group !== left)
        return "Drop on an adjacent member to join " + label(left);
      const seq = steps.filter((s) => s.id !== move);
      seq.splice(pos - (pos > from ? 1 : 0), 0, by(move));
      const done = new Set();
      for (const s of seq) {
        const dep = s.deps.find((id) => !done.has(id));
        if (dep) return s.name + " needs " + by(dep).name + " first";
        done.add(s.id);
      }
      return "";
    }
    const to = steps.findIndex((s) => s.id === target.dataset.cell);
    if (to === from) return "Original position";
    if (Math.abs(to - from) !== 1) return "Group with an adjacent step";
    if (by(move).group && by(move).group === steps[to].group) return "Already grouped";
    if (by(move).group && steps[to].group) return "Move out of the existing group first";
    return "";
  }
  function mark() {
    track.querySelectorAll("[data-exit]").forEach((b) => {
      b.hidden = b.dataset.exit !== by(move).group;
    });
    track.querySelectorAll("[data-gap],[data-cell],[data-exit]").forEach((t) => {
      const why = verdict(t);
      t.classList.add(why ? "blocked" : "legal");
      t.title = why || destination(t);
      if (t.dataset.cell && !why) {
        const g = by(t.dataset.cell).group || by(move).group;
        t.dataset.dropLabel = g ? "Join " + label(g) : "Group together";
      }
    });
  }
  function finish(t) {
    const why = verdict(t);
    if (why) {
      note = why;
      r.querySelector(".notice").textContent = why;
      return;
    }
    const s = by(move),
      from = steps.indexOf(s);
    record();
    undoGroup = null;
    if (t.dataset.exit) {
      const g = s.group;
      s.group = null;
      note = s.name + " left " + label(g);
    } else if (t.dataset.gap !== undefined) {
      const pos = +t.dataset.gap;
      const group = s.group;
      steps.splice(from, 1);
      steps.splice(pos - (pos > from ? 1 : 0), 0, s);
      s.group = group;
      note = "Moved " + s.name;
    } else {
      const other = by(t.dataset.cell);
      s.group = other.group = s.group || other.group || "Group " + ++serial;
      note = "Grouped " + s.name + " and " + other.name;
    }
    for (const x of steps)
      if (x.group && steps.filter((y) => y.group === x.group).length === 1) x.group = null;
    move = null;
    panel = null;
    render();
  }
  function canLift(id) {
    const i = steps.findIndex((s) => s.id === id),
      group = steps[i]?.group;
    return !group || steps[i - 1]?.group !== group || steps[i + 1]?.group !== group;
  }
  function destination(t) {
    const name = by(move).name;
    if (t.dataset.exit) {
      const members = steps.filter((s) => s.group === t.dataset.exit);
      return members.length === 2
        ? "Release " + name + " · both steps will stand alone"
        : "Release " + name + " from " + label(t.dataset.exit) + " in place";
    }
    if (t.dataset.gap !== undefined) {
      const i = Number(t.dataset.gap);
      return i < steps.length
        ? "Place " + name + " before " + steps[i].name
        : "Place " + name + " at the end";
    }
    const other = by(t.dataset.cell);
    return other.group
      ? "Add " + name + " to " + label(other.group)
      : by(move).group
        ? "Add " + other.name + " to " + label(by(move).group)
        : "Group " + name + " and " + other.name;
  }

  let gesture = null,
    ignoreClick = false,
    frame = 0;
  const scroller = r.querySelector(".scroll");
  r.querySelector(".model").addEventListener("click", (e) => {
    const svg = r.querySelector(".model svg");
    if (!svg) return;
    if (stageMode === "Sketch" && tool === "Point") {
      const f = by(cursor),
        p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      if (!f || p.x < 0 || p.y < 0 || p.x > 285 || p.y > 165) return;
      record();
      const snap = (v) => (filter === "On" ? Math.round(v / 5) * 5 : v);
      (f.points ??= []).push([snap(p.x), snap(p.y)]);
      render();
      return;
    }
    if (tool !== "Select") return;
    const shape = e.target.closest("path,polygon,ellipse,circle,rect");
    svg.querySelectorAll(".selected-mark").forEach((n) => n.classList.remove("selected-mark"));
    if (!shape || !svg.contains(shape)) return;
    if (stageMode === "Sketch") {
      if (!shape.closest(".entities")) return;
      const point = shape.tagName === "circle" && Number(shape.getAttribute("r")) <= 2;
      if ((filter === "Points" && !point) || (filter === "Curves" && point)) return;
    } else if (filter === "Edges") {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(shape.getScreenCTM().inverse());
      if (!shape.isPointInStroke(p)) return;
    }
    shape.classList.add("selected-mark");
  });
  const tip = document.createElement("i");
  tip.className = "anchor-tip";
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
  r.append(tip);
  function ownerSelector() {
    if (!panel) return null;
    const key = (x) => CSS.escape(String(x));
    if (panel.type === "group") return '.group-name[data-g="' + key(panel.g) + '"]';
    if (panel.type === "insert") return '[data-gap="' + panel.pos + '"]';
    if (panel.type === "delete" || panel.type === "actions")
      return '.more[data-id="' + key(panel.id) + '"]';
    const owner = '[data-owner="' + key(panel.owner) + '"]';
    if (panel.type === "outputs" || track.querySelector(".count" + owner)) return ".count" + owner;
    return '[data-action="object"]' + owner + '[data-id="' + key(panel.id) + '"]';
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(v, hi));
  }
  function placePanel() {
    tip.hidden = true;
    const selector = ownerSelector(),
      origin = selector && r.querySelector(selector);
    if (!origin || gesture?.active) {
      aside.hidden = true;
      return;
    }
    if (anchorKey !== selector) {
      detached = null;
      anchorKey = selector;
    }
    const mark =
      panel.type === "insert"
        ? origin.matches(".between") && !matchMedia("(pointer:coarse)").matches
          ? origin.querySelector(".cross")
          : origin.querySelector("span")
        : origin;
    const a = mark.getBoundingClientRect(),
      rootBox = r.getBoundingClientRect(),
      strip = scroller.getBoundingClientRect();
    if (panel.type !== "insert") origin.classList.add("owns-panel");
    if (!detached && (a.right <= strip.left || a.left >= strip.right)) {
      aside.hidden = true;
      return;
    }
    aside.hidden = false;
    const w = aside.offsetWidth,
      h = aside.offsetHeight,
      gap = 7;
    const x = a.left - rootBox.left - r.clientLeft,
      y = a.top - rootBox.top - r.clientTop;
    const center = x + a.width / 2,
      insert = panel.type === "insert";
    // The insert cross animates. Its centre stays fixed inside the 20 px highlight.
    const anchorTop = insert ? y + a.height / 2 - 10 : y;
    const anchorBottom = insert ? anchorTop + 20 : y + a.height;
    const above = anchorTop >= h + gap + 4 || r.clientHeight - anchorBottom < h + gap;
    const left = clamp(detached?.x ?? (insert ? center - w / 2 : x), 5, r.clientWidth - w - 5);
    const top = clamp(
      detached?.y ?? (above ? anchorTop - h - gap : anchorBottom + gap),
      5,
      r.clientHeight - h - 5,
    );
    aside.style.left = left + "px";
    aside.style.top = top + "px";
    if (!detached) {
      tip.style.left = (insert ? center : clamp(center, left + 9, left + w - 9)) + "px";
      tip.style.top = (above ? top + h : top) + "px";
      tip.classList.toggle("above", !above);
      tip.hidden = false;
    }
  }
  function dismiss() {
    const selector = ownerSelector();
    panel = null;
    move = null;
    detached = null;
    anchorKey = null;
    tip.hidden = true;
    render();
    if (selector) r.querySelector(selector)?.focus({ preventScroll: true });
  }
  aside.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || !e.target.closest(".title") || e.target.closest("button"))
      return;
    e.preventDefault();
    headerDrag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: aside.offsetLeft,
      top: aside.offsetTop,
    };
    aside.setPointerCapture(e.pointerId);
  });
  aside.addEventListener("pointermove", (e) => {
    if (headerDrag?.id !== e.pointerId) return;
    detached = {
      x: headerDrag.left + e.clientX - headerDrag.x,
      y: headerDrag.top + e.clientY - headerDrag.y,
    };
    placePanel();
  });
  aside.addEventListener("lostpointercapture", () => {
    headerDrag = null;
  });
  scroller.addEventListener("scroll", placePanel, { passive: true });
  new ResizeObserver(placePanel).observe(r);
  const paper = r.querySelector(".timeline-paper");
  const isPaper = (el) => paper.contains(el) && !el.closest("button,input,select,[data-cell]");
  let paperPress = null;
  paper.addEventListener("pointerdown", (e) => {
    paperPress =
      e.isPrimary && e.button === 0 && isPaper(e.target)
        ? { x: e.clientX, y: e.clientY, scroll: scroller.scrollLeft }
        : null;
  });
  paper.addEventListener("pointercancel", () => {
    paperPress = null;
  });
  paper.addEventListener("click", (e) => {
    const press = paperPress;
    paperPress = null;
    if (
      !press ||
      !isPaper(e.target) ||
      ignoreClick ||
      gesture?.active ||
      Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5 ||
      press.scroll !== scroller.scrollLeft
    )
      return;
    cursor = null;
    panel = null;
    move = null;
    note = "";
    render();
    paper.focus({ preventScroll: true });
  });
  r.addEventListener("click", (e) => {
    if (
      panel &&
      !move &&
      !paper.contains(e.target) &&
      !aside.contains(e.target) &&
      !e.target.closest("button,[data-cell]") &&
      e.target.isConnected
    )
      dismiss();
  });
  function paintTarget(t) {
    track
      .querySelectorAll(".aim,.group-with")
      .forEach((n) => n.classList.remove("aim", "group-with"));
    if (t) {
      const problem = verdict(t);
      t.classList.add("aim");
      if (!problem && t.dataset.cell) {
        const group = by(t.dataset.cell).group || by(move).group;
        for (const c of track.querySelectorAll("[data-cell]"))
          if (c === t || c === gesture.source || (group && by(c.dataset.cell).group === group))
            c.classList.add("group-with");
      }
      r.querySelector(".notice").textContent = problem || destination(t);
    } else r.querySelector(".notice").textContent = "Release to cancel";
  }
  function targetAt(x, y) {
    const t = document.elementFromPoint(x, y)?.closest("[data-gap],[data-cell],[data-exit]");
    return t && track.contains(t) ? t : null;
  }
  function preview() {
    if (!gesture?.active) return;
    const { x, y, ghost } = gesture;
    ghost.style.left = Math.min(innerWidth - ghost.offsetWidth - 3, Math.max(3, x + 10)) + "px";
    ghost.style.top = Math.max(0, y - ghost.offsetHeight - 9) + "px";
    const box = scroller.getBoundingClientRect();
    if (y >= box.top && y <= box.bottom && x >= box.left && x <= box.right) {
      if (x < box.left + 22) scroller.scrollLeft -= 7;
      if (x > box.right - 22) scroller.scrollLeft += 7;
    }
    const t = targetAt(x, y);
    if (t !== gesture.target) {
      gesture.target = t;
      paintTarget(t);
    }
    frame = requestAnimationFrame(preview);
  }
  function stop(commit) {
    const g = gesture;
    if (!g) return;
    gesture = null;
    cancelAnimationFrame(frame);
    if (track.hasPointerCapture(g.pointer)) track.releasePointerCapture(g.pointer);
    if (!g.active) return;
    g.ghost.remove();
    const dest = commit && targetAt(g.x, g.y);
    ignoreClick = true;
    setTimeout(() => {
      ignoreClick = false;
    }, 0);
    if (dest && !verdict(dest)) finish(dest);
    else {
      note = dest ? verdict(dest) : "Move cancelled";
      move = null;
      panel = g.previous;
      render();
    }
  }
  track.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || move) return;
    const origin = e.target.closest(".study-drawing");
    if (!origin) return;
    const source = origin.closest("[data-cell]"),
      id = source.dataset.cell;
    if (!canLift(id)) {
      r.querySelector(".notice").textContent = "Move a step at the edge of its group.";
      return;
    }
    gesture = {
      id,
      source,
      pointer: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      previous: panel,
    };
  });
  window.addEventListener("pointermove", (e) => {
    const g = gesture;
    if (!g || e.pointerId !== g.pointer) return;
    g.x = e.clientX;
    g.y = e.clientY;
    if (g.active || Math.hypot(g.x - g.startX, g.y - g.startY) < 6) return;
    g.active = true;
    move = g.id;
    panel = null;
    aside.hidden = true;
    tip.hidden = true;
    r.classList.add("moving");
    g.source.classList.add("source");
    mark();
    track.setPointerCapture(e.pointerId);
    g.ghost = document.createElement("div");
    g.ghost.className = "lift";
    g.ghost.setAttribute("aria-hidden", "true");
    g.ghost.innerHTML = illustration(by(move)) + "<span>" + esc(by(move).name) + "</span>";
    r.append(g.ghost);
    preview();
  });
  window.addEventListener("pointerup", (e) => {
    if (gesture?.pointer === e.pointerId) {
      gesture.x = e.clientX;
      gesture.y = e.clientY;
      stop(true);
    }
  });
  window.addEventListener("pointercancel", (e) => {
    if (gesture?.pointer === e.pointerId) stop(false);
  });
  window.addEventListener("blur", () => stop(false));
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && gesture?.active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        stop(false);
      }
    },
    true,
  );
  r.addEventListener(
    "click",
    (e) => {
      if (ignoreClick) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  r.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    const dest = t.closest("[data-gap],[data-cell],[data-exit]");
    if (move && dest) {
      finish(dest);
      return;
    }
    const { action, id, g, owner } = t.dataset;
    note = "";
    if (
      [
        "connect",
        "confirmDelete",
        "suppress",
        "add",
        "saveGroup",
        "disband",
        "restoreGroup",
        "eye",
        "renameFile",
      ].includes(action)
    )
      record();
    if (action === "connect") {
      connected = !connected;
      by("tabs").outs = connected
        ? [["+", "body"]]
        : [
            ["+", "body"],
            ["+", "lid"],
          ];
      by("tabs").meta = connected ? "8 mm · new body" : "8 mm · new bodies";
      by("profile").meta = connected ? "XY · 1 profile" : "XY · 2 profiles";
      panel = null;
    }
    if (action === "undo" && past.length) {
      future.push(snapshot());
      restore(past.pop());
      note = "Undone";
    }
    if (action === "redo" && future.length) {
      past.push(snapshot());
      restore(future.pop());
      note = "Redone";
    }
    if (action === "renameFile") {
      docName = r.querySelector(".filename-field").value.trim() || docName;
      r.querySelector(".file").open = false;
    }
    if (action === "tool") {
      tool = t.dataset.value;
      filter = "All";
    }
    if (action === "filter") filter = t.dataset.value;
    if (action === "fit") zoom = 1;
    if (action === "zoomIn") zoom = Math.min(2.25, zoom * 1.25);
    if (action === "zoomOut") zoom = Math.max(0.55, zoom / 1.25);
    if (action === "theme") {
      M.applyTheme(document.documentElement.dataset.theme === "night" ? "day" : "night");
    }
    if (action === "accent") {
      const colours = ["yellow", "pink", "blue", "green"];
      M.applyHighlight(
        colours[(colours.indexOf(document.documentElement.dataset.highlight) + 1) % colours.length],
      );
    }

    if (t.dataset.gap !== undefined) {
      const pos = +t.dataset.gap;
      if (pos) cursor = steps[pos - 1].id;
      panel = { type: "insert", pos };
    }
    if (action === "editGroup") {
      panel = { type: "group", g };
    }
    if (action === "saveGroup") {
      const name = aside.querySelector("[data-group-name]").value.trim();
      if (name) groupNames.set(panel.g, name);
      panel = null;
    }
    if (action === "disband") {
      const key = panel.g,
        items = steps.filter((s) => s.group === key);
      undoGroup = { key, ids: items.map((s) => s.id), fold: folded.has(key) };
      items.forEach((s) => (s.group = null));
      folded.delete(key);
      note = "Disbanded " + label(key);
      panel = null;
    }
    if (action === "restoreGroup" && undoGroup) {
      const u = undoGroup;
      u.ids.forEach((id) => (by(id).group = u.key));
      if (u.fold) {
        folded.add(u.key);
        if (u.ids.includes(cursor)) cursor = null;
      }
      undoGroup = null;
      panel = null;
      note = "Group restored";
    }
    if (action === "reset") {
      reset();
      return;
    }
    if (action === "close") {
      const back = aside.querySelector("[data-action=outputs]");
      if (back) {
        back.click();
        return;
      }
      dismiss();
      return;
    }
    if (action === "step") {
      const now = performance.now();
      const nameClick = e.target.closest(".pick b");
      if (nameClick && lastNameClick?.id === id && now - lastNameClick.time < 500) {
        lastNameClick = null;
        editStepName(by(id));
        return;
      }
      lastNameClick = nameClick ? { id, time: now } : null;
      cursor = id;
      panel = null;
    }
    if (action === "actions") {
      cursor = id;
      panel = panel?.type === "actions" && panel.id === id ? null : { type: "actions", id };
    }
    if (action === "delete") {
      panel = { type: "delete", id: cursor };
    }
    if (action === "confirmDelete") {
      const doomed = dependents(cursor);
      steps = steps.filter((s) => !doomed.includes(s.id));
      for (const s of steps)
        if (s.group && steps.filter((v) => v.group === s.group).length === 1) s.group = null;
      cursor = null;
      panel = null;
      undoGroup = null;
      note = "Deleted " + doomed.length + (doomed.length === 1 ? " step" : " steps");
    }

    if (action === "outputs") {
      if (t.closest("aside") === null) {
        listOffset = 0;
        lastBody = null;
        if (panel?.type === "outputs" && panel.owner === owner) {
          dismiss();
          return;
        }
      }
      panel = { type: "outputs", owner };
    }
    if (action === "object") {
      const list = t.closest(".body-list");
      if (list) {
        listOffset = list.scrollTop;
        lastBody = id;
      }
      panel = { type: "object", id, owner };
    }
    if (action === "eye") {
      objects[id].hidden = !objects[id].hidden;
      if (panel?.type === "outputs") {
        const st = state();
        picture(st);
        workspace(st);
        t.textContent = objects[id].hidden ? "Show" : "Hide";
        t.setAttribute("aria-label", t.textContent + " " + objects[id].name);
        return;
      }
    }
    if (action === "appearance") {
      panel.type = "appearance";
    }
    if (action === "suppress") {
      panel = null;
      const s = by(cursor);
      s.off = !s.off;
      note = s.name + (s.off ? " suppressed" : " enabled");
    }

    if (action === "fold") {
      if (folded.has(g)) folded.delete(g);
      else {
        folded.add(g);
        if (by(cursor)?.group === g) cursor = null;
      }
      panel = null;
      move = null;
    }
    if (action === "add") {
      undoGroup = null;
      const pos = panel.pos,
        kind = t.dataset.kind,
        k = "new" + ++serial,
        name = kind + " " + serial;
      const group = steps[pos - 1]?.group || null;
      folded.delete(group);
      objects[k] = { name, kind, hidden: false };
      steps.splice(pos, 0, {
        id: k,
        name,
        kind,
        meta: kind === "Plane" ? "XY · 0 mm" : "XY · empty",
        deps: [],
        outs: [["+", k]],
        group,
      });
      cursor = k;
      panel = null;
      note = "Inserted " + name;
    }
    render();
    if (action === "actions" && panel)
      aside.querySelector("[data-action=suppress]").focus({ preventScroll: true });
    if (action === "delete")
      aside.querySelector("[data-action=close]:not(.close)").focus({ preventScroll: true });
    if (action === "suppress" || (action === "actions" && !panel))
      track
        .querySelector('.more[data-id="' + CSS.escape(cursor) + '"]')
        ?.focus({ preventScroll: true });
    if (action === "step")
      track
        .querySelector('.pick[data-id="' + CSS.escape(cursor) + '"]')
        ?.focus({ preventScroll: true });
    if (action === "confirmDelete") paper.focus({ preventScroll: true });
    if (panel?.type === "insert")
      aside.querySelector("[data-kind]")?.focus({ preventScroll: true });
    if (panel?.type === "group")
      aside.querySelector("[data-group-name]")?.focus({ preventScroll: true });
    if (action === "outputs" && !lastBody)
      aside.querySelector(".body-list button")?.focus({ preventScroll: true });
    if (action === "outputs" && lastBody)
      aside
        .querySelector('[data-action="object"][data-id="' + CSS.escape(lastBody) + '"]')
        ?.focus({ preventScroll: true });
    if (action === "object") {
      const input = aside.querySelector("input");
      input.focus();
      input.select();
    }
  });
  r.addEventListener("change", (e) => {
    if (e.target.matches("[data-name]") && panel) {
      record();
      const o = objects[panel.id];
      o.name = e.target.value.trim() || o.name;
      e.target.value = o.name;
      aside.querySelector(".title").firstChild.textContent = o.name;
      const trigger = track.querySelector(
        '[data-action="object"][data-id="' + CSS.escape(panel.id) + '"]',
      );
      if (trigger) {
        for (const b of track.querySelectorAll(
          '[data-action="object"][data-id="' + CSS.escape(panel.id) + '"]',
        ))
          b.lastChild.textContent = b.textContent.replace(/^(.*?[○◇▫] ).*$/, "$1") + o.name;
      }
    }
    if (e.target.matches("[data-finish]")) {
      record();
      objects[panel.id].finish = e.target.value;
      render();
    }
  });
  r.addEventListener("keydown", (e) => {
    if (gesture?.active) return;
    if (e.key === "Escape") {
      if (r.querySelector(".file").open) {
        r.querySelector(".file").open = false;
        r.querySelector("summary").focus();
        return;
      }
      if (panel) {
        if (
          ["object", "appearance"].includes(panel.type) &&
          aside.querySelector('[data-action="outputs"]')
        ) {
          aside.querySelector('[data-action="outputs"]').click();
        } else dismiss();
      } else {
        cursor = null;
        note = "";
        render();
        scroller.scrollLeft = scroller.scrollWidth;
        paper.focus({ preventScroll: true });
      }
    }
    if (e.key === "Enter" && e.target.matches("[data-group-name]")) {
      aside.querySelector("[data-action=saveGroup]").click();
    }
    if (e.key === "Enter" && e.target.matches("[data-name]")) e.target.blur();
  });
  reset();
  scroller.scrollLeft = scroller.scrollWidth;
})();
