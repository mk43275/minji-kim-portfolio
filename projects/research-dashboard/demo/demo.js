// Researcher Commercialization Dashboard: search + ranking over a SYNTHETIC set of labs.
(function () {
  const $ = (id) => document.getElementById(id);
  // pat = patents, ind = share of papers with industry co-authors, sbir = SBIR/STTR awards, cit = citation growth (yr/yr)
  const LABS = [
    ['Solid-State Battery Lab', 'Univ. A', 'solid state lithium battery electrolyte energy storage grid cathode', 6, 0.42, 2, 0.35],
    ['Grid Storage Group', 'Univ. B', 'flow battery grid energy storage renewable integration vanadium cost', 2, 0.18, 1, 0.12],
    ['Coastal Resilience Lab', 'Univ. C', 'flood sensing coastal resilience sea level rise sensors forecasting', 1, 0.10, 0, 0.22],
    ['Drug Delivery Lab', 'Univ. A', 'nanoparticle drug delivery targeted therapy polymer cancer', 9, 0.55, 3, 0.28],
    ['Wearable Sensors Lab', 'Univ. D', 'wearable sensor health monitoring flexible electronics sweat glucose', 4, 0.38, 2, 0.41],
    ['Trustworthy AI Group', 'Univ. B', 'machine learning fairness explainability governance audit models', 0, 0.20, 0, 0.55],
    ['Network Security Lab', 'Univ. C', 'cybersecurity intrusion detection network anomaly machine learning', 3, 0.47, 2, 0.30],
    ['Quantum Sensing Lab', 'Univ. A', 'quantum sensing magnetometer navigation precision measurement', 5, 0.25, 1, 0.48],
    ['Ag-Tech Robotics Lab', 'Univ. D', 'agriculture robotics crop monitoring drones computer vision', 2, 0.33, 2, 0.19],
    ['Water Treatment Lab', 'Univ. B', 'water treatment membrane filtration pfas removal environmental', 3, 0.29, 1, 0.26],
    ['Medical Imaging AI Lab', 'Univ. C', 'medical imaging deep learning radiology detection computer vision', 2, 0.36, 1, 0.52],
    ['Advanced Materials Lab', 'Univ. D', 'composite materials manufacturing aerospace lightweight 3d printing', 7, 0.50, 2, 0.15],
  ].map(([name, uni, text, pat, ind, sbir, cit]) => ({ name, uni, words: text.split(' '), pat, ind, sbir, cit }));
  const EX = ['battery storage', 'cybersecurity', 'computer vision', 'water', 'drug delivery'];
  const STEM = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(ies|es|s)$/, '');

  // IDF over the lab vocabularies
  const df = {}; LABS.forEach((l) => new Set(l.words.map(STEM)).forEach((w) => { df[w] = (df[w] || 0) + 1; }));
  const idf = (w) => Math.log(1 + LABS.length / (df[w] || 0.5));

  function rel(lab, q) {
    const words = new Set(lab.words.map(STEM));
    const qs = q.split(/\s+/).map(STEM).filter(Boolean);
    if (!qs.length) return 1;
    let hit = 0, tot = 0;
    qs.forEach((w) => { tot += idf(w); if ([...words].some((x) => x === w || (w.length > 3 && x.startsWith(w)))) hit += idf(w); });
    return hit / tot;
  }

  function render() {
    const q = $('q').value.trim();
    const w = { pat: +$('w-pat').value, ind: +$('w-ind').value, sbir: +$('w-sbir').value, cit: +$('w-cit').value };
    const wsum = w.pat + w.ind + w.sbir + w.cit || 1;
    const rows = LABS.map((l) => {
      const sig = (w.pat * Math.min(l.pat / 9, 1) + w.ind * l.ind / 0.55 + w.sbir * l.sbir / 3 + w.cit * l.cit / 0.55) / wsum;
      return { l, r: rel(l, q), sig, total: rel(l, q) * sig };
    }).filter((x) => x.r > 0).sort((a, b) => b.total - a.total).slice(0, 5);
    const ol = $('res'); ol.innerHTML = '';
    if (!rows.length) { ol.innerHTML = '<li class="small">No labs match that topic in this small demo set. Try one of the examples.</li>'; return; }
    rows.forEach(({ l, r, sig }, i) => {
      const li = document.createElement('li');
      li.style.cssText = 'padding:.8rem 0;border-bottom:1px dashed var(--line)';
      li.innerHTML = '<div style="display:flex;justify-content:space-between;gap:1rem"><b></b><span class="small"></span></div><div class="small"></div><div style="display:grid;grid-template-columns:5.5rem 1fr;gap:.2rem .6rem;align-items:center;margin-top:.4rem"><span class="small">Relevance</span><div class="bar"><i></i></div><span class="small">Signals</span><div class="bar"><i style="background:var(--text)"></i></div></div>';
      li.querySelector('b').textContent = (i + 1) + '. ' + l.name;
      li.querySelector('span.small').textContent = l.uni;
      li.querySelectorAll('div.small')[0].textContent = `${l.pat} patents · ${Math.round(l.ind * 100)}% industry co-authored · ${l.sbir} SBIR/STTR · citations +${Math.round(l.cit * 100)}%/yr`;
      const bars = li.querySelectorAll('.bar i'); bars[0].style.width = Math.round(r * 100) + '%'; bars[1].style.width = Math.round(Math.min(sig, 1) * 100) + '%';
      ol.append(li);
    });
  }

  $('f').addEventListener('submit', (e) => { e.preventDefault(); render(); });
  ['w-pat', 'w-ind', 'w-sbir', 'w-cit'].forEach((id) => $(id).addEventListener('input', render));
  EX.forEach((t) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { $('q').value = t; render(); }; $('ex').append(b); });
  $('q').value = EX[0]; render();
})();
