// Phish in the Web: explainable, in-browser URL checker.
// Feature extraction follows the original Gradio demo (25 URL features); scoring is a
// transparent weighted sum so every flag can be explained.
(function () {
  const $ = (id) => document.getElementById(id);
  const EXAMPLES = [
    ['Real bank', 'https://www.chase.com/personal/checking'],
    ['Look-alike login', 'http://secure-chase.com-account-verify.xyz/login.php?user=you&session=88213'],
    ['IP address host', 'http://192.168.14.22/paypal/signin/update'],
    ['@ trick', 'https://apple.com@id-recovery.top/verify'],
    ['Long tracking link', 'https://news.example.org/2026/12/story?utm_source=mail&utm_medium=email&utm_campaign=weekly'],
  ];
  const SENSITIVE = /login|log-in|signin|sign-in|password|passwd|verify|verification|account|secure|update|banking|confirm|admin|user|wallet|recovery/i;
  const BRANDS = ['paypal', 'apple', 'microsoft', 'office365', 'outlook', 'amazon', 'google', 'netflix', 'chase', 'wellsfargo', 'bankofamerica', 'instagram', 'facebook', 'coinbase', 'dropbox', 'docusign', 'usps', 'irs'];
  const BAD_TLDS = ['zip', 'top', 'xyz', 'tk', 'click', 'country', 'gq', 'ml', 'cf', 'work', 'support', 'rest', 'mov'];
  const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'rb.gy'];
  const TWO_PART = ['co.uk', 'ac.uk', 'gov.uk', 'com.au', 'co.jp', 'co.kr', 'com.br'];

  function parse(raw) {
    let s = raw.trim();
    if (!s) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s;
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    return { s, u };
  }

  function registered(host) {
    const parts = host.split('.');
    const last2 = parts.slice(-2).join('.');
    return TWO_PART.includes(last2) ? parts.slice(-3).join('.') : last2;
  }

  function features(s, u) {
    const host = u.hostname.toLowerCase();
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    const reg = isIp ? host : registered(host);
    const sub = isIp ? '' : host.slice(0, Math.max(0, host.length - reg.length - 1));
    const afterHost = s.slice(s.indexOf(u.host) + u.host.length);
    const brand = BRANDS.find((b) => s.toLowerCase().includes(b) && !reg.startsWith(b));
    return {
      NumDots: (s.match(/\./g) || []).length,
      SubdomainLevel: sub ? sub.split('.').length : 0,
      PathLevel: u.pathname.split('/').filter(Boolean).length,
      UrlLength: s.length,
      NumDash: (s.match(/-/g) || []).length,
      NumDashInHostname: (host.match(/-/g) || []).length,
      AtSymbol: s.includes('@') ? 1 : 0,
      TildeSymbol: s.includes('~') ? 1 : 0,
      NumUnderscore: (s.match(/_/g) || []).length,
      NumPercent: (s.match(/%/g) || []).length,
      NumQueryComponents: u.search ? u.search.slice(1).split('&').filter(Boolean).length : 0,
      NumAmpersand: (s.match(/&/g) || []).length,
      NumHash: (s.match(/#/g) || []).length,
      NumNumericChars: (s.match(/\d/g) || []).length,
      NoHttps: u.protocol === 'https:' ? 0 : 1,
      RandomString: /\d{5}/.test(s) ? 1 : 0,
      IpAddress: isIp ? 1 : 0,
      DomainInSubdomains: /\.(com|net|org)\b/.test(sub) ? 1 : 0,
      DomainInPaths: /\.(com|net|org)\b/i.test(u.pathname) ? 1 : 0,
      HttpsInHostname: host.includes('https') ? 1 : 0,
      HostnameLength: host.length,
      PathLength: u.pathname.length,
      QueryLength: Math.max(0, u.search.length - 1),
      DoubleSlashInPath: u.pathname.includes('//') ? 1 : 0,
      NumSensitiveWords: ((s.match(new RegExp(SENSITIVE.source, 'gi')) || []).length),
      _brand: brand, _reg: reg, _tld: host.split('.').pop(), _host: host, _puny: host.includes('xn--'),
    };
  }

  function score(f) {
    const r = [];
    const add = (w, text) => r.push({ w, text });
    if (f.IpAddress) add(3, 'The address is a raw IP number, not a name');
    if (f.AtSymbol) add(2.5, 'Has an @, which hides the real site after it');
    if (f._brand) add(2.5, f.IpAddress ? `Mentions “${f._brand}” but has no real site name` : `Mentions “${f._brand}” but the site is really ${f._reg}`);
    if (f._puny) add(2, 'Uses look-alike characters (punycode)');
    if (f.HttpsInHostname) add(2, '“https” is part of the name, to look secure');
    if (f.DomainInSubdomains) add(1.8, 'A fake “.com” sits inside the subdomain');
    if (BAD_TLDS.includes(f._tld)) add(1.2, `Ends in .${f._tld}, common in phishing`);
    if (SHORTENERS.includes(f._host)) add(1, 'A link shortener hides where it goes');
    if (f.NoHttps) add(1.5, 'No HTTPS, so the connection isn’t encrypted');
    if (f.NumSensitiveWords) add(Math.min(2, 1 + 0.4 * (f.NumSensitiveWords - 1)), `Sensitive words (${f.NumSensitiveWords}) like login or verify`);
    if (f.SubdomainLevel >= 3) add(1.5, `${f.SubdomainLevel} levels of subdomain`); else if (f.SubdomainLevel === 2) add(0.5, 'Two levels of subdomain');
    if (f.NumDashInHostname >= 2) add(1, `${f.NumDashInHostname} dashes in the site name`);
    if (f.UrlLength > 120) add(1.5, `Very long (${f.UrlLength} characters)`); else if (f.UrlLength > 75) add(0.7, `Long (${f.UrlLength} characters)`);
    if (f.RandomString) add(0.8, 'A long run of digits, like a random ID');
    if (f.DoubleSlashInPath) add(1, 'A double slash inside the path');
    if (f.TildeSymbol) add(0.5, 'Has a ~');
    if (f.NumPercent >= 3) add(0.8, 'Heavily encoded characters (%)');
    if (f.NumDots >= 5) add(0.8, `${f.NumDots} dots`);
    if (f.DomainInPaths) add(0.6, 'A domain name appears in the path');
    if (!f.NoHttps) add(-1, 'Uses HTTPS');
    if (f.SubdomainLevel <= 1 && f.HostnameLength <= 20 && !f.IpAddress) add(-1.2, 'Short, simple site name');
    if (!f.NumSensitiveWords && !f.AtSymbol && !f._brand) add(-0.6, 'No login or brand bait');
    const total = r.reduce((a, b) => a + b.w, 0);
    const p = 1 / (1 + Math.exp(-(total - 2.2)));
    r.sort((a, b) => Math.abs(b.w) - Math.abs(a.w));
    return { p, r };
  }

  function show(raw) {
    const out = $('out');
    const parsed = parse(raw);
    if (!parsed) { out.innerHTML = '<p class="verdict mid">That doesn’t look like a link. Try again.</p>'; return; }
    const f = features(parsed.s, parsed.u);
    const { p, r } = score(f);
    const pct = Math.round(p * 100);
    const [cls, word] = p >= 0.7 ? ['bad', 'It’s a phish! Proceed with caution.'] : p >= 0.4 ? ['mid', 'Suspicious. Look twice.'] : ['ok', 'No phish. Swim freely.'];
    out.innerHTML = `<p class="small">Phishing risk</p><div class="meter"><i style="width:${pct}%"></i></div>
      <p class="verdict ${cls}">${word}</p><p class="small">${pct}% risk for <b></b></p>`;
    out.querySelector('b').textContent = f._host;
    $('why-empty').hidden = true;
    const ul = $('reasons'); ul.innerHTML = '';
    r.forEach(({ w, text }) => {
      const li = document.createElement('li'); li.className = w > 0 ? 'up' : 'down';
      const sp = document.createElement('span'); sp.textContent = text;
      const b = document.createElement('b'); b.textContent = (w > 0 ? '+' : '−') + Math.abs(w).toFixed(1);
      li.append(sp, b); ul.append(li);
    });
    const tb = $('feat'); tb.innerHTML = '';
    Object.entries(f).filter(([k]) => !k.startsWith('_')).forEach(([k, v]) => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td></td>'; tr.children[0].textContent = k; tr.children[1].textContent = v;
      tb.append(tr);
    });
  }

  $('f').addEventListener('submit', (ev) => { ev.preventDefault(); show($('url').value); });
  EXAMPLES.forEach(([label, url]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.addEventListener('click', () => { $('url').value = url; show(url); });
    $('ex').append(b);
  });
  $('url').value = EXAMPLES[1][1]; show(EXAMPLES[1][1]);
})();
