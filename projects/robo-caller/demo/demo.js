// Less Annoying Robo Caller: text + voice fusion, illustrated with readable rules.
(function () {
  const $ = (id) => document.getElementById(id);
  const SAMPLES = [
    ['Calm question', 'Hi, I was wondering when my order is supposed to arrive?', [30, 40, 20]],
    ['Polite but loud', 'Okay. Can you please just check my order status.', [82, 70, 68]],
    ['Angry words, flat voice', 'This is ridiculous, I have called three times and nobody helps.', [38, 35, 22]],
    ['About to hang up', 'I am so done with this. This is the worst service ever, get me a real person NOW!', [92, 80, 85]],
  ];
  const LEX = [
    [/\b(ridiculous|worst|terrible|awful|useless|hate|unacceptable|joke|pathetic)\b/gi, 0.22, 'Harsh words'],
    [/\b(again|still|third|three times|every time|keep|always|never)\b/gi, 0.12, 'Repeat-problem words'],
    [/\b(real person|human|agent|representative|manager|supervisor)\b/gi, 0.2, 'Asks for a person'],
    [/\b(done|cancel|quit|leaving|hang up)\b/gi, 0.15, 'Threatens to leave'],
    [/!/g, 0.08, 'Exclamation marks'],
    [/\b[A-Z]{3,}\b/g, 0.1, 'SHOUTED words'],
    [/\b(please|thanks|thank you|wondering|could you)\b/gi, -0.12, 'Polite phrasing'],
  ];
  const clamp = (x) => Math.max(0, Math.min(1, x));

  function textScore(t) {
    let s = 0.1; const cues = [];
    LEX.forEach(([re, w, label]) => {
      const n = (t.match(re) || []).length;
      if (n) { const d = w * Math.min(n, 3); s += d; cues.push([label + (n > 1 ? ` ×${n}` : ''), d]); }
    });
    return [clamp(s), cues];
  }
  function voiceScore(loud, pitch, vary) {
    const s = clamp(0.45 * loud + 0.2 * pitch + 0.35 * vary - 0.1);
    const cues = [];
    if (loud > 0.65) cues.push(['Raised voice', 0.45 * loud]);
    if (vary > 0.6) cues.push(['Pitch jumping around', 0.35 * vary]);
    if (loud < 0.4 && vary < 0.35) cues.push(['Calm, steady voice', -0.15]);
    return [s, cues];
  }

  function update() {
    const [t, tc] = textScore($('txt').value);
    const [v, vc] = voiceScore($('v-loud').value / 100, $('v-pitch').value / 100, $('v-var').value / 100);
    // Fusion: weighted average plus agreement boost, so two weak signals that agree count for more.
    const both = clamp(0.5 * t + 0.5 * v + 0.35 * (t - 0.5) * (v - 0.5) * 4 * Math.min(t, v));
    [['text', t], ['voice', v], ['both', both]].forEach(([k, x]) => {
      $('b-' + k).style.width = Math.round(x * 100) + '%';
      $('n-' + k).textContent = Math.round(x * 100) + '%';
    });
    const vd = $('verdict');
    if (both >= 0.6) { vd.className = 'verdict bad'; vd.textContent = 'Hand this caller to a person now'; }
    else if (both >= 0.4) { vd.className = 'verdict mid'; vd.textContent = 'Getting frustrated. Offer a person.'; }
    else { vd.className = 'verdict ok'; vd.textContent = 'All good. The bot can keep helping.'; }
    const miss = Math.abs(t - v) > 0.15;
    $('verdict-why').textContent = miss
      ? `Words and voice disagree (${Math.round(t * 100)}% vs ${Math.round(v * 100)}%). Using only one would ${t > v ? 'over' : 'under'}-react; together they balance out.`
      : 'Words and voice agree, which makes the call more certain.';
    const ul = $('cues'); ul.innerHTML = '';
    tc.concat(vc).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).forEach(([label, d]) => {
      const li = document.createElement('li'); li.className = d > 0 ? 'up' : 'down';
      const s = document.createElement('span'); s.textContent = label;
      const b = document.createElement('b'); b.textContent = d > 0 ? 'more frustrated' : 'calmer';
      li.append(s, b); ul.append(li);
    });
  }

  function load([, text, [l, p, v]]) { $('txt').value = text; $('v-loud').value = l; $('v-pitch').value = p; $('v-var').value = v; update(); }
  SAMPLES.forEach((s) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s[0]; b.onclick = () => load(s); $('ex').append(b); });
  ['txt', 'v-loud', 'v-pitch', 'v-var'].forEach((id) => $(id).addEventListener('input', update));

  // Mic: measure loudness and pitch locally for 4 seconds, then discard the audio.
  $('mic').addEventListener('click', async () => {
    const st = $('mic-status');
    if (!navigator.mediaDevices || !window.AudioContext) { st.textContent = 'Your browser can’t use the mic here.'; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { st.textContent = 'Mic not allowed. The sliders still work.'; return; }
    const ctx = new AudioContext(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser();
    an.fftSize = 2048; src.connect(an); const buf = new Float32Array(an.fftSize);
    const rms = [], pitches = []; st.textContent = 'Listening… say something to the bot.';
    const t0 = performance.now();
    await new Promise((done) => {
      (function tick() {
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (const x of buf) sum += x * x; const r = Math.sqrt(sum / buf.length); rms.push(r);
        if (r > 0.02) { // simple autocorrelation pitch estimate, 70–400 Hz
          let best = 0, lag = 0;
          for (let L = Math.floor(ctx.sampleRate / 400); L < ctx.sampleRate / 70; L++) {
            let c = 0; for (let i = 0; i < buf.length - L; i++) c += buf[i] * buf[i + L];
            if (c > best) { best = c; lag = L; }
          }
          if (lag) pitches.push(ctx.sampleRate / lag);
        }
        if (performance.now() - t0 < 4000) requestAnimationFrame(tick); else done();
      })();
    });
    stream.getTracks().forEach((t) => t.stop()); ctx.close();
    const voiced = rms.filter((r) => r > 0.02);
    if (voiced.length < 10 || pitches.length < 5) { st.textContent = 'Didn’t catch much. Try speaking a bit louder.'; return; }
    const loud = Math.min(1, (voiced.reduce((a, b) => a + b, 0) / voiced.length) / 0.15);
    const mean = pitches.reduce((a, b) => a + b, 0) / pitches.length;
    const sd = Math.sqrt(pitches.reduce((a, b) => a + (b - mean) ** 2, 0) / pitches.length);
    $('v-loud').value = Math.round(loud * 100);
    $('v-pitch').value = Math.round(Math.min(1, Math.max(0, (mean - 90) / 250)) * 100);
    $('v-var').value = Math.round(Math.min(1, sd / 60) * 100);
    st.textContent = 'Done. Voice sliders set from your mic; the audio was discarded.';
    update();
  });

  load(SAMPLES[2]);
})();
