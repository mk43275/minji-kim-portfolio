// Safer City for Pittsburgh: re-rank ZIP code hotspots by the weights you choose.
// Data: our cleaned 2023 WPRDC condemned + dead-end property records, grouped by ZIP (no owner data).
(function () {
  const DATA = [{"zip": "15210", "total": 346, "condemned": 263, "fail": 238, "active": 276, "danger": 1, "area": "Carrick, Knoxville"}, {"zip": "15212", "total": 287, "condemned": 209, "fail": 178, "active": 223, "danger": 2, "area": "North Side"}, {"zip": "15219", "total": 219, "condemned": 185, "fail": 179, "active": 196, "danger": 0, "area": "Hill District, Downtown"}, {"zip": "15208", "total": 205, "condemned": 174, "fail": 166, "active": 167, "danger": 0, "area": "Homewood"}, {"zip": "15206", "total": 178, "condemned": 149, "fail": 131, "active": 156, "danger": 0, "area": "East Liberty, Larimer"}, {"zip": "15207", "total": 154, "condemned": 127, "fail": 118, "active": 117, "danger": 0, "area": "Hazelwood, Greenfield"}, {"zip": "15214", "total": 146, "condemned": 107, "fail": 99, "active": 113, "danger": 0, "area": "Perry North, Spring Hill"}, {"zip": "15204", "total": 100, "condemned": 67, "fail": 56, "active": 84, "danger": 0, "area": "Sheraden, Esplen"}, {"zip": "15220", "total": 67, "condemned": 44, "fail": 42, "active": 56, "danger": 0, "area": "Banksville, Green Tree"}, {"zip": "15233", "total": 60, "condemned": 56, "fail": 42, "active": 39, "danger": 1, "area": "Manchester, Chateau"}, {"zip": "15224", "total": 53, "condemned": 46, "fail": 35, "active": 36, "danger": 0, "area": "Bloomfield, Garfield"}, {"zip": "15203", "total": 48, "condemned": 40, "fail": 34, "active": 31, "danger": 0, "area": "South Side"}, {"zip": "15221", "total": 48, "condemned": 44, "fail": 43, "active": 42, "danger": 0, "area": "East Hills, Wilkinsburg"}, {"zip": "15211", "total": 39, "condemned": 30, "fail": 24, "active": 27, "danger": 0, "area": "Mount Washington"}, {"zip": "15201", "total": 36, "condemned": 30, "fail": 19, "active": 19, "danger": 0, "area": "Lawrenceville"}, {"zip": "15216", "total": 34, "condemned": 26, "fail": 23, "active": 23, "danger": 0, "area": "Brookline, Beechview"}, {"zip": "15213", "total": 28, "condemned": 22, "fail": 14, "active": 21, "danger": 0, "area": "Oakland"}, {"zip": "15226", "total": 24, "condemned": 20, "fail": 11, "active": 13, "danger": 0, "area": "Overbrook"}, {"zip": "15217", "total": 22, "condemned": 19, "fail": 18, "active": 15, "danger": 0, "area": "Squirrel Hill"}, {"zip": "15205", "total": 21, "condemned": 15, "fail": 17, "active": 18, "danger": 0, "area": "Crafton Heights, Elliott"}, {"zip": "15235", "total": 12, "condemned": 12, "fail": 10, "active": 7, "danger": 0, "area": "Lincoln-Lemington, Penn Hills"}];
  const $ = (id) => document.getElementById(id);
  let picked = DATA[0].zip;
  function scoreOf(d, w, rate) {
    const raw = w.fail * d.fail + w.active * d.active + w.cond * d.condemned;
    return rate ? raw / d.total : raw;
  }
  function render() {
    const w = { fail: +$('w-fail').value, active: +$('w-active').value, cond: +$('w-cond').value };
    const rate = $('w-rate').checked;
    $('o-fail').textContent = '(' + w.fail + ')'; $('o-active').textContent = '(' + w.active + ')'; $('o-cond').textContent = '(' + w.cond + ')';
    const rows = DATA.map((d) => ({ d, s: scoreOf(d, w, rate) })).sort((a, b) => b.s - a.s);
    const max = rows[0].s || 1;
    const tb = $('rank'); tb.innerHTML = '';
    rows.forEach(({ d, s }, i) => {
      const tr = document.createElement('tr');
      tr.tabIndex = 0; tr.style.cursor = 'pointer';
      if (d.zip === picked) tr.style.background = 'var(--bg)';
      const pct = Math.round((s / max) * 100);
      tr.innerHTML = '<td><b></b></td><td></td><td><div class="bar"><i></i></div></td>';
      tr.querySelector('b').textContent = (i < 3 ? '● ' : '') + d.zip;
      tr.children[1].textContent = d.area;
      const bar = tr.querySelector('i'); bar.style.width = pct + '%'; if (i >= 3) bar.style.background = '#c9a27e';
      const pick = () => { picked = d.zip; render(); };
      tr.addEventListener('click', pick);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      tb.append(tr);
    });
    const d = DATA.find((x) => x.zip === picked);
    const rank = rows.findIndex((r) => r.d.zip === picked) + 1;
    const pc = (n) => Math.round((n / d.total) * 100) + '%';
    $('detail').innerHTML = '<p class="small">Selected</p><p class="verdict"></p><ul class="reasons"></ul>';
    $('detail').querySelector('.verdict').textContent = d.zip + ' · #' + rank + ' of ' + DATA.length;
    const ul = $('detail').querySelector('ul');
    [['Properties on the list', d.total], ['Condemned', d.condemned + ' (' + pc(d.condemned) + ')'], ['Failed last inspection', d.fail + ' (' + pc(d.fail) + ')'], ['Case still open', d.active + ' (' + pc(d.active) + ')'], ['Rated dangerous (score 3–4)', d.danger]]
      .forEach(([k, v]) => { const li = document.createElement('li'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = v; li.append(a, b); ul.append(li); });
  }
  ['w-fail', 'w-active', 'w-cond', 'w-rate'].forEach((id) => $(id).addEventListener('input', render));
  render();
})();
