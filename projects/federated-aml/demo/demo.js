/* Live federated AML demo.
 *
 * Everything runs in the visitor's browser: synthetic data, local training at
 * each institution, the aggregator and its governance controls. Nothing is sent
 * anywhere. It is a JavaScript port of the Brumley Python prototype, scaled down
 * so it trains in real time.
 */
(() => {
  "use strict";

  // ---------------------------------------------------------------- random
  function rngFrom(seed) {
    let a = seed >>> 0;
    const u = () => {                       // mulberry32
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const normal = () => {
      let x = 0, y = 0;
      while (x === 0) x = u();
      while (y === 0) y = u();
      return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * y);
    };
    const gamma = (k, theta) => {           // Marsaglia and Tsang
      if (k < 1) return gamma(k + 1, theta) * Math.pow(u(), 1 / k);
      const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
      for (;;) {
        let x, v;
        do { x = normal(); v = 1 + c * x; } while (v <= 0);
        v = v * v * v;
        const uu = u();
        if (uu < 1 - 0.0331 * x * x * x * x) return d * v * theta;
        if (Math.log(uu) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v * theta;
      }
    };
    const beta = (a1, b1) => { const g1 = gamma(a1, 1), g2 = gamma(b1, 1); return g1 / (g1 + g2); };
    const poisson = (lam) => { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= u(); } while (p > L); return k - 1; };
    const lognormal = (m, s) => Math.exp(m + s * normal());
    const int = (n) => Math.floor(u() * n);
    return { u, normal, gamma, beta, poisson, lognormal, int };
  }

  // ---------------------------------------------------------------- data
  const TYPOLOGIES = ["structuring", "money_mule", "cross_border_layering", "remittance_smurfing"];
  const TYPO_LABEL = { structuring: "Structuring", money_mule: "Money mules",
    cross_border_layering: "Cross-border layering", remittance_smurfing: "Remittance smurfing" };
  const OPTIONAL = ["account_age", "device_change", "owner_verified"];
  const N_FEAT = 9 + OPTIONAL.length * 2;

  const PROFILES = [
    { id: "large", name: "Large bank", kind: "bank", n: 8000, rate: 0.010,
      mix: { structuring: 0.40, cross_border_layering: 0.45, money_mule: 0.15 },
      collects: ["account_age", "owner_verified"] },
    { id: "community", name: "Community bank", kind: "bank", n: 2000, rate: 0.009,
      mix: { structuring: 0.75, money_mule: 0.25 }, collects: ["account_age", "owner_verified"] },
    { id: "msb", name: "Money services business", kind: "msb", n: 4000, rate: 0.012,
      mix: { remittance_smurfing: 0.65, cross_border_layering: 0.25, structuring: 0.10 }, collects: [] },
    { id: "fintech", name: "Fintech", kind: "fintech", n: 3500, rate: 0.010,
      mix: { money_mule: 0.85, structuring: 0.15 }, collects: ["account_age", "device_change"] },
  ];

  function normalRow(r, kind) {
    const amt = Math.min(Math.max(r.lognormal(kind === "bank" ? 6.3 : 5.6, 1.1), 5), 250000);
    const cross = r.u() < { bank: 0.04, msb: 0.55, fintech: 0.06 }[kind];
    return {
      amount: amt,
      cash: r.u() < { bank: 0.15, msb: 0.60, fintech: 0.02 }[kind] ? 1 : 0,
      cross_border: cross ? 1 : 0,
      high_risk_geo: cross && r.u() < 0.06 ? 1 : 0,
      velocity: r.poisson(1.2),
      new_cp: r.u() < 0.18 ? 1 : 0,
      pass_through: r.beta(1.2, 6),
      account_age: r.gamma(4, 1),
      device_change: r.u() < 0.05 ? 1 : 0,
      owner_verified: r.u() < 0.97 ? 1 : 0,
    };
  }

  function launderingRow(r, typ, kind) {
    const b = normalRow(r, kind);
    if (typ === "structuring") {
      b.amount = 8000 + r.u() * 1990; b.cash = r.u() < 0.85 ? 1 : 0; b.velocity = r.poisson(3.5);
    } else if (typ === "money_mule") {
      b.pass_through = r.beta(9, 1.5); b.account_age = r.gamma(1, 0.15); b.new_cp = r.u() < 0.8 ? 1 : 0;
      b.device_change = r.u() < 0.55 ? 1 : 0; b.velocity = r.poisson(3);
    } else if (typ === "cross_border_layering") {
      b.amount = r.lognormal(10.6, 0.7); b.cross_border = 1; b.high_risk_geo = r.u() < 0.65 ? 1 : 0;
      b.new_cp = r.u() < 0.7 ? 1 : 0; b.owner_verified = r.u() < 0.35 ? 1 : 0; b.pass_through = r.beta(5, 2);
    } else {
      b.amount = 300 + r.u() * 2600; b.cash = r.u() < 0.9 ? 1 : 0; b.cross_border = 1;
      b.high_risk_geo = r.u() < 0.45 ? 1 : 0; b.velocity = r.poisson(5);
    }
    return b;
  }

  // Shared schema: 9 core features, then each optional feature with a "missing" flag.
  // Values are pre-scaled to a consortium-agreed range so no one shares statistics.
  function toVec(row, collects) {
    const a = row.amount, v = new Float64Array(N_FEAT);
    v[0] = Math.log10(a) - 3;
    v[1] = a >= 8000 && a < 10000 ? 1 : 0;
    v[2] = Math.round(a) % 500 === 0 ? 1 : 0;
    v[3] = row.cash; v[4] = row.cross_border; v[5] = row.high_risk_geo;
    v[6] = Math.min(row.velocity, 12) / 4; v[7] = row.new_cp; v[8] = row.pass_through;
    const opt = { account_age: Math.min(row.account_age, 10) / 3, device_change: row.device_change,
      owner_verified: row.owner_verified };
    OPTIONAL.forEach((f, i) => {
      const have = collects.includes(f);
      v[9 + 2 * i] = have ? opt[f] : 0;
      v[10 + 2 * i] = have ? 0 : 1;
    });
    return v;
  }

  function generate(p, n, r, mix, rate) {
    mix = mix || p.mix; rate = rate || p.rate;
    const nPos = Math.max(1, Math.round(n * rate));
    const keys = Object.keys(mix), X = [], y = [], t = [];
    for (let i = 0; i < n - nPos; i++) { X.push(toVec(normalRow(r, p.kind), p.collects)); y.push(0); t.push("none"); }
    for (let i = 0; i < nPos; i++) {
      let x = r.u(), k = keys[keys.length - 1];
      for (const kk of keys) { x -= mix[kk]; if (x <= 0) { k = kk; break; } }
      X.push(toVec(launderingRow(r, k, p.kind), p.collects)); y.push(1); t.push(k);
    }
    return { X, y, t };
  }

  // ---------------------------------------------------------------- model
  const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  function predict(w, x) { let s = w[N_FEAT]; for (let j = 0; j < N_FEAT; j++) s += w[j] * x[j]; return sigmoid(s); }

  function localTrain(w0, d, steps, r, flipLabels) {
    const w = Float64Array.from(w0), g = new Float64Array(N_FEAT + 1), n = d.y.length;
    const batch = 128, lr = 0.3, posW = 20, l2 = 1e-4;
    for (let s = 0; s < steps; s++) {
      g.fill(0);
      for (let b = 0; b < batch; b++) {
        const i = r.int(n), x = d.X[i];
        const yy = flipLabels ? 1 - d.y[i] : d.y[i];
        const e = (predict(w, x) - yy) * (yy === 1 ? posW : 1);
        for (let j = 0; j < N_FEAT; j++) g[j] += e * x[j];
        g[N_FEAT] += e;
      }
      for (let j = 0; j < N_FEAT; j++) w[j] -= lr * (g[j] / batch + l2 * w[j]);
      w[N_FEAT] -= lr * g[N_FEAT] / batch;
    }
    return w;
  }

  // Share of laundering caught if investigators review the top 2% of scores.
  function caught(w, d, typFilter) {
    const scores = d.X.map((x, i) => [predict(w, x), i]).sort((a, b) => b[0] - a[0]);
    const k = Math.floor(d.y.length * 0.02), flagged = new Uint8Array(d.y.length);
    for (let i = 0; i < k; i++) flagged[scores[i][1]] = 1;
    let hit = 0, tot = 0;
    for (let i = 0; i < d.y.length; i++) {
      if (d.y[i] !== 1 || (typFilter && d.t[i] !== typFilter)) continue;
      tot++; hit += flagged[i];
    }
    return tot ? hit / tot : 0;
  }

  const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  function hash(w) {               // short fingerprint for the registry
    let h = 2166136261 >>> 0;
    for (const x of w) { h ^= Math.round(x * 1e6) & 0xffffffff; h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }

  // ---------------------------------------------------------------- scenarios
  const SCENARIOS = [
    { key: "normal", title: "Four institutions train one model",
      text: "Each institution trains on its own synthetic transactions and sends only a model update. The aggregator combines them into one shared model.",
      attack: false, safeguards: true, noise: 0 },
    { key: "attack_open", title: "A compromised participant, no safeguards",
      text: "The fintech's system is compromised and sends updates that push the model the wrong way. With no checks at the aggregator, detection collapses for everyone.",
      attack: true, safeguards: false, noise: 0 },
    { key: "attack_guarded", title: "Same attack, safeguards on",
      text: "The aggregator clips every update and rejects any that is far larger than the others. The fintech's updates are rejected and logged, and the other three keep training.",
      attack: true, safeguards: true, noise: 0 },
    { key: "privacy", title: "Adding privacy noise",
      text: "Random noise is added to each combined update so it reveals less about any customer. More noise means more privacy and less detection.",
      attack: false, safeguards: true, noise: 1.0 },
  ];

  const ROUNDS = 36, STEPS = 30;
  const state = { tour: true, scenarioIdx: 0, settings: { ...SCENARIOS[0] }, speed: 1,
    episode: 0, round: 0, running: true, paused: false, reduced: false };

  let ep = null;   // the current episode

  function newEpisode() {
    state.episode++;
    const seed = (Date.now() ^ (state.episode * 2654435761)) >>> 0;
    const r = rngFrom(seed);
    const even = Object.fromEntries(TYPOLOGIES.map((t) => [t, 0.25]));
    const inst = PROFILES.map((p) => ({
      p, train: generate(p, p.n, r), val: generate(p, 1500, r),
      test: generate(p, 3000, r, even, 0.02),
    }));
    const w0 = new Float64Array(N_FEAT + 1);
    const tr = rngFrom(seed + 1);
    // Baselines, trained once per episode with the same total effort.
    const local = inst.map((d) => localTrain(w0, d.train, ROUNDS * STEPS, tr, false));
    const pooled = { X: [].concat(...inst.map((d) => d.train.X)), y: [].concat(...inst.map((d) => d.train.y)) };
    const central = localTrain(w0, pooled, ROUNDS * STEPS, tr, false);
    ep = { r: tr, inst, w: w0, local, central,
      localCaught: inst.map((d, i) => caught(local[i], d.test)),
      centralCaught: inst.map((d) => caught(central, d.test)),
      history: [], registry: [], seed };
    state.round = 0;
    log("admission", `New consortium #${state.episode}: 4 institutions admitted. Core schema present for all.`);
    renderTables(); renderChart();
  }

  function trainRound() {
    const s = state.settings, R = ep.r;
    state.round++;
    const updates = ep.inst.map((d, i) => {
      const isAttacker = s.attack && d.p.id === "fintech";
      const w = localTrain(ep.w, d.train, STEPS, R, false);
      let delta = w.map((x, j) => x - ep.w[j]);
      if (isAttacker) delta = delta.map((x) => -10 * x);
      return { i, name: d.p.name, delta, n: d.p.n, nrm: norm(delta), attacker: isAttacker };
    });
    const sorted = updates.map((u) => u.nrm).sort((a, b) => a - b);
    const med = (sorted[1] + sorted[2]) / 2;
    const kept = [];
    updates.forEach((u) => {
      u.accepted = true; u.clipped = false;
      if (s.safeguards && u.nrm > 3 * med) u.accepted = false;
      else {
        let d = u.delta;
        if (s.safeguards && u.nrm > 1.0) { d = d.map((x) => x / u.nrm); u.clipped = true; }
        kept.push({ d, wt: s.safeguards ? Math.sqrt(u.n) : u.n });
      }
    });
    const tw = kept.reduce((a, k) => a + k.wt, 0);
    const combined = new Float64Array(N_FEAT + 1);
    kept.forEach((k) => k.d.forEach((x, j) => { combined[j] += x * k.wt / tw; }));
    if (s.noise > 0 && kept.length) {
      const sigma = s.noise * 1.0 / kept.length;
      for (let j = 0; j < combined.length; j++) combined[j] += R.normal() * sigma;
    }
    ep.w = ep.w.map((x, j) => x + combined[j]);

    // Each institution validates on its own holdout; only the number is pooled.
    const fedCaught = ep.inst.map((d) => caught(ep.w, d.test));
    const valPooled = ep.inst.reduce((a, d) => a + caught(ep.w, d.val), 0) / ep.inst.length;
    const ver = { v: `v${state.round}`, h: hash(ep.w) };
    ep.registry.push(ver);
    ep.history.push({ round: state.round, fed: mean(fedCaught) });
    ep.fedCaught = fedCaught;

    updates.forEach((u) => {
      if (!u.accepted) log("reject", `Round ${state.round}: ${u.name} update rejected, size ${u.nrm.toFixed(2)} vs median ${med.toFixed(2)}.`);
    });
    const acc = updates.filter((u) => u.accepted).length;
    log("round", `Round ${state.round}: ${acc} of 4 updates accepted${s.noise ? `, noise ${s.noise}` : ""}. Model ${ver.v} (${ver.h}) registered. Pooled validation ${pct(valPooled)}.`);
    animatePackets(updates);
    renderTables(); renderChart();
  }

  // ---------------------------------------------------------------- UI helpers
  const $ = (id) => document.getElementById(id);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const logItems = [];
  function log(kind, text) {
    logItems.unshift({ kind, text });
    if (logItems.length > 9) logItems.pop();
    const el = $("log");
    if (!el) return;
    el.innerHTML = logItems.map((l) =>
      `<li class="${l.kind}">${l.kind === "reject" ? '<span class="flag">✕ Rejected</span> ' : ""}${l.text}</li>`).join("");
  }

  function renderTables() {
    if (!ep) return;
    $("round").textContent = `${state.round} / ${ROUNDS}`;
    $("version").textContent = ep.registry.length ? `${ep.registry.at(-1).v} · ${ep.registry.at(-1).h}` : "v0";
    const fed = ep.fedCaught ? mean(ep.fedCaught) : null;
    $("kpi-fed").textContent = fed === null ? "–" : pct(fed);
    $("kpi-local").textContent = pct(mean(ep.localCaught));
    $("kpi-central").textContent = pct(mean(ep.centralCaught));
    const rows = ep.inst.map((d, i) => {
      const f = ep.fedCaught ? ep.fedCaught[i] : 0, l = ep.localCaught[i];
      const atk = state.settings.attack && d.p.id === "fintech";
      return `<tr${atk ? ' class="atk"' : ""}><th scope="row">${d.p.name}${atk ? ' <span class="flag">compromised</span>' : ""}</th>
        <td><div class="bar"><i class="b-local" style="width:${l * 100}%"></i></div><span>${pct(l)}</span></td>
        <td><div class="bar"><i class="b-fed" style="width:${f * 100}%"></i></div><span>${ep.fedCaught ? pct(f) : "–"}</span></td></tr>`;
    }).join("");
    $("inst-rows").innerHTML = rows;
    // node labels in the diagram
    ep.inst.forEach((d, i) => {
      const t = $(`node-${d.p.id}-val`);
      if (t) t.textContent = ep.fedCaught ? `shared model catches ${pct(ep.fedCaught[i])}` : "training…";
      const g = $(`node-${d.p.id}`);
      if (g) g.classList.toggle("atk", state.settings.attack && d.p.id === "fintech");
    });
  }

  function renderChart() {
    const svg = $("chart");
    if (!svg || !ep) return;
    const W = 560, H = 240, L = 44, Rp = 92, T = 14, B = 30;
    const x = (r) => L + (r / ROUNDS) * (W - L - Rp);
    const y = (v) => T + (1 - v) * (H - T - B);
    let s = "";
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      s += `<line x1="${L}" x2="${W - Rp}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
      s += `<text x="${L - 8}" y="${y(v) + 4}" class="tick" text-anchor="end">${v * 100}%</text>`;
    }
    for (const r of [0, 12, 24, 36]) s += `<text x="${x(r)}" y="${H - 8}" class="tick" text-anchor="middle">${r}</text>`;
    const lv = mean(ep.localCaught), cv = mean(ep.centralCaught);
    s += `<line x1="${L}" x2="${W - Rp}" y1="${y(cv)}" y2="${y(cv)}" class="ref"/>`;
    s += `<text x="${W - Rp + 6}" y="${y(cv) + 4}" class="lab">All data pooled</text>`;
    s += `<line x1="${L}" x2="${W - Rp}" y1="${y(lv)}" y2="${y(lv)}" class="loc"/>`;
    s += `<text x="${W - Rp + 6}" y="${y(lv) + 4}" class="lab">Each alone</text>`;
    if (ep.history.length) {
      const pts = [[0, 0]].concat(ep.history.map((h) => [h.round, h.fed]));
      s += `<polyline class="fed" points="${pts.map(([r, v]) => `${x(r)},${y(v)}`).join(" ")}"/>`;
      const last = pts.at(-1);
      s += `<circle cx="${x(last[0])}" cy="${y(last[1])}" r="4.5" class="fed-dot"/>`;
      s += `<text x="${x(last[0]) - 6}" y="${y(last[1]) + (last[1] > 0.5 ? 20 : -10)}" class="lab strong" text-anchor="end">Federated ${pct(last[1])}</text>`;
    }
    svg.innerHTML = s;
    const tbody = $("chart-table");
    if (tbody) tbody.innerHTML = ep.history.slice(-5).map((h) => `<tr><td>${h.round}</td><td>${pct(h.fed)}</td></tr>`).join("");
  }

  const NODE_POS = { large: [90, 70], community: [510, 70], msb: [90, 250], fintech: [510, 250] };
  const AGG = [300, 160];
  function animatePackets(updates) {
    if (state.reduced) return;
    const layer = $("packets");
    if (!layer) return;
    const dur = Math.max(250, 600 / state.speed);
    updates.forEach((u) => {
      const id = PROFILES[u.i].id, [sx, sy] = NODE_POS[id];
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("r", "6");
      c.setAttribute("class", u.accepted ? "pkt" : "pkt bad");
      layer.appendChild(c);
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        const stop = u.accepted ? 1 : 0.7;
        const kk = Math.min(k, stop);
        c.setAttribute("cx", sx + (AGG[0] - sx) * kk);
        c.setAttribute("cy", sy + (AGG[1] - sy) * kk);
        if (k < 1) requestAnimationFrame(step);
        else {
          c.remove();
          if (u.accepted) {               // the new model goes back out
            const back = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            back.setAttribute("r", "4"); back.setAttribute("class", "pkt back");
            layer.appendChild(back);
            const t1 = performance.now();
            const step2 = (tt) => {
              const q = Math.min(1, (tt - t1) / dur);
              back.setAttribute("cx", AGG[0] + (sx - AGG[0]) * q);
              back.setAttribute("cy", AGG[1] + (sy - AGG[1]) * q);
              if (q < 1) requestAnimationFrame(step2); else back.remove();
            };
            requestAnimationFrame(step2);
          }
        }
      };
      requestAnimationFrame(step);
    });
    const agg = $("agg");
    if (agg && updates.some((u) => !u.accepted)) {
      agg.classList.add("alert");
      setTimeout(() => agg.classList.remove("alert"), dur * 1.6);
    }
  }

  function applyScenario(sc) {
    state.settings = { attack: sc.attack, safeguards: sc.safeguards, noise: sc.noise };
    $("sc-title").textContent = sc.title;
    $("sc-text").textContent = sc.text;
    syncControls();
  }

  function syncControls() {
    $("ctl-attack").checked = state.settings.attack;
    $("ctl-guard").checked = state.settings.safeguards;
    $("ctl-noise").value = String(state.settings.noise);
    $("ctl-tour").checked = state.tour;
    $("ctl-pause").textContent = state.paused ? "Resume" : "Pause";
  }

  function manualChange() {
    state.tour = false;
    state.settings = { attack: $("ctl-attack").checked, safeguards: $("ctl-guard").checked,
      noise: parseFloat($("ctl-noise").value) };
    $("sc-title").textContent = "Your settings";
    $("sc-text").textContent = "Changes apply from the next round. Start a new consortium to see them from round 1.";
    syncControls();
    renderTables();
  }

  // ---------------------------------------------------------------- loop
  let timer = null, holdUntil = 0;
  function tick() {
    if (!state.paused && document.visibilityState === "visible") {
      const now = performance.now();
      if (state.round >= ROUNDS) {
        if (!holdUntil) holdUntil = now + 3500 / state.speed;
        if (now >= holdUntil) {
          holdUntil = 0;
          if (state.tour) {
            state.scenarioIdx = (state.scenarioIdx + 1) % SCENARIOS.length;
            applyScenario(SCENARIOS[state.scenarioIdx]);
          }
          newEpisode();
        }
      } else {
        trainRound();
      }
    }
    timer = setTimeout(tick, (state.reduced ? 1400 : 650) / state.speed);
  }

  function init() {
    state.reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    applyScenario(SCENARIOS[0]);
    ["ctl-attack", "ctl-guard", "ctl-noise"].forEach((id) => $(id).addEventListener("change", manualChange));
    $("ctl-tour").addEventListener("change", (e) => {
      state.tour = e.target.checked;
      if (state.tour) { state.scenarioIdx = 0; applyScenario(SCENARIOS[0]); newEpisode(); }
    });
    $("ctl-restart").addEventListener("click", () => { holdUntil = 0; newEpisode(); });
    $("ctl-pause").addEventListener("click", () => { state.paused = !state.paused; syncControls(); });
    $("ctl-speed").addEventListener("change", (e) => { state.speed = parseFloat(e.target.value); });
    newEpisode();
    tick();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
