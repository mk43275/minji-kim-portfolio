// ReVision: illustrated privacy-preserving visual instruction rewriting.
(function () {
  const $ = (id) => document.getElementById(id);
  // k = kept in the rewrite, p = private (stays on device), n = neither
  const SCENES = [
    { label: 'Parking sign', ask: 'Can I park here right now?',
      lines: [['NO PARKING 7AM–9AM MON–FRI', 'k'], ['2 HOUR PARKING 9AM–6PM', 'k'], ['EXCEPT VEHICLES WITH PERMIT ZONE B', 'k'], ['(Your car: plate KPX-4821 in the corner of the shot)', 'p'], ['(Your street and house number on the building behind)', 'p']],
      when: 'It’s Tuesday at 8:15 AM.',
      out: 'A sign says “No parking 7–9 AM Mon–Fri, 2-hour parking 9 AM–6 PM, except Zone B permits.” It’s Tuesday at 8:15 AM and I don’t have a permit. Can I park here?' },
    { label: 'Package label', ask: 'Is this the right box to return?',
      lines: [['SHIP TO: Minji K.', 'p'], ['1204 Elm St, Apt 3B, Austin TX', 'p'], ['ORDER #112-4482931-55', 'p'], ['ITEM: Wireless earbuds, black', 'k'], ['RETURN BY: Jan 15', 'k']],
      when: 'You’re returning wireless earbuds bought last month.',
      out: 'My package label lists “wireless earbuds, black” with a return-by date of January 15. I’m returning wireless earbuds. Is this the right package, and am I still within the return window?' },
    { label: 'Restaurant receipt', ask: 'How much should I tip on this?',
      lines: [['THE NOODLE HOUSE · 4th St', 'n'], ['Subtotal $48.20', 'k'], ['Tax $3.98', 'k'], ['Total $52.18', 'k'], ['VISA •••• 6411 · Auth 082713', 'p'], ['Server: Jamie', 'p']],
      when: 'Service was good.',
      out: 'My restaurant bill is $48.20 before tax and $52.18 after tax. Service was good. How much should I tip, and should I tip on the pre-tax amount?' },
    { label: 'Event flyer', ask: 'Will this conflict with my class?',
      lines: [['AI POLICY FORUM', 'k'], ['THURSDAY, FEB 12 · 6–8 PM', 'k'], ['Room 2.402', 'k'], ['RSVP: minji.k@email.com (your handwriting)', 'p']],
      when: 'Your calendar shows a class Thursdays 5–6:30 PM.',
      out: 'An event runs Thursday, February 12, 6–8 PM. I have a class on Thursdays from 5 to 6:30 PM. Do they overlap, and by how much?' },
  ];
  let cur = 0, timers = [];

  function drawPhoto() {
    const s = SCENES[cur];
    $('photo').innerHTML = '';
    s.lines.forEach(([t]) => { const d = document.createElement('div'); d.textContent = t; $('photo').append(d); });
    $('ask').textContent = '“' + s.ask + '”';
    $('steps').innerHTML = '<p class="small">Press <b>Rewrite on device</b> to see what gets sent.</p>';
    [...$('scenes').children].forEach((b, i) => b.setAttribute('aria-pressed', i === cur ? 'true' : 'false'));
  }

  function run() {
    timers.forEach(clearTimeout); timers = [];
    const s = SCENES[cur];
    const rows = [...$('photo').children];
    rows.forEach((r) => { r.style.textDecoration = ''; r.style.background = ''; r.style.color = ''; });
    $('steps').innerHTML = '';
    const step = (ms, fn) => timers.push(setTimeout(fn, ms));
    const add = (html) => { const p = document.createElement('div'); p.innerHTML = html; p.style.marginBottom = '.9rem'; $('steps').append(p); return p; };
    step(100, () => add('<p class="small">Reading the photo and your question on the device…</p>'));
    s.lines.forEach(([, kind], i) => step(500 + i * 350, () => {
      const r = rows[i];
      if (kind === 'k') { r.style.background = '#DDE9D3'; }
      if (kind === 'p') { r.style.textDecoration = 'line-through'; r.style.color = '#8f2d1d'; }
      if (kind === 'n') { r.style.color = 'var(--soft)'; }
    }));
    const t = 600 + s.lines.length * 350;
    step(t, () => {
      const kept = s.lines.filter((l) => l[1] === 'p').length;
      add('<p class="small">Context: </p>').querySelector('p').append(s.when);
      const box = add('<p class="small">Sent to the cloud assistant</p><p style="border-left:3px solid var(--accent);padding:.2rem 0 .2rem .9rem;margin-top:.3rem;font-size:1.05rem"></p>');
      box.querySelectorAll('p')[1].textContent = s.out;
      const k = add('<ul class="reasons"></ul>').querySelector('ul');
      [['Image sent', 'No', 'down'], ['Private details sent', '0 of ' + kept, 'down'], ['Question still answerable', 'Yes', 'down']].forEach(([a, b, c]) => {
        const li = document.createElement('li'); li.className = c; const x = document.createElement('span'); x.textContent = a; const y = document.createElement('b'); y.textContent = b; li.append(x, y); k.append(li);
      });
    });
  }

  SCENES.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.label; b.onclick = () => { cur = i; timers.forEach(clearTimeout); drawPhoto(); }; $('scenes').append(b); });
  $('go').addEventListener('click', run);
  drawPhoto();
})();
