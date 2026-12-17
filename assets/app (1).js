/* GCC projects - dashboard UI */
(function () {
  'use strict';
  var C = window.GCCCore;
  var CHANNELS = C.CHANNELS, CH = C.CH;
  var COLORS = { gsearch: '#257de0', gdg: '#00b894', meta: '#6a4ce2', other: '#a39e93' };
  var STATUS_ORDER = ['Following', 'Attempted to Contact', 'Call Back Today', 'Site Visit Planned', 'Site Visit Done', 'Visited', 'EOI', 'Booked', 'Broker', 'Dead'];

  // Login check. Hashes are sha256("username:password"); plain passwords are not stored in the code.
  var USERS = {
    teampistol: { hash: '1640908f5eb7c3aecd51c200b2153e67ff78587c8a5bb6e0a7c0920429a1cb5e', role: 'admin' },
    teamgcc: { hash: '844bf018eabc65f12940aa73179c4badcc56ae36ef65af4166332ff4a7eed9b5', role: 'client' }
  };
  var DATA_URL = 'data/data.json';

  var S = {
    role: null, data: null, published: null, loadError: null,
    tab: 'overall', proj: 'all',
    filter: { preset: 'all', from: '', to: '', ch: 'all' },
    sel: { day: null, week: null, month: null },
    metric: { day: 'spend', week: 'spend', month: 'spend' },
    charts: [], uploadMsg: {}, publishMsg: null
  };

  /* ---------------- utilities ---------------- */
  var $ = function (s, el) { return (el || document).querySelector(s); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var store = {
    get: function (k, session) { try { var v = (session ? sessionStorage : localStorage).getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set: function (k, v, session) { try { (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k, session) { try { (session ? sessionStorage : localStorage).removeItem(k); } catch (e) { /* ignore */ } }
  };
  function inr(v) { return v == null || !isFinite(v) ? '–' : '₹' + Math.round(v).toLocaleString('en-IN'); }
  function aedVal(v) { var r = S.data && S.data.settings && +S.data.settings.aedRate; return r > 0 ? v / r : null; }
  function aedTxt(v) { var a = v == null || !isFinite(v) ? null : aedVal(v); return a == null ? '–' : 'AED ' + Math.round(a).toLocaleString('en-US'); }
  // INR with AED underneath, for table cells and KPI tiles.
  function both(v) { return v == null || !isFinite(v) ? '–' : inr(v) + '<span class="aed">' + aedTxt(v) + '</span>'; }
  function bothInline(v) { return v == null || !isFinite(v) ? '–' : inr(v) + ' (' + aedTxt(v) + ')'; }
  function aedRound(v) { var a = aedVal(v || 0); return a == null ? '' : Math.round(a); }
  function num(v) { return v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-IN'); }
  function pct(v, dp) { return v == null || !isFinite(v) ? '–' : (v * 100).toFixed(dp == null ? 1 : dp) + '%'; }
  function todayIST() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(Date.now() + 19800000); return d.toISOString().slice(0, 10); }
  }
  function stamp(isoTs) {
    if (!isoTs) return 'never';
    try {
      return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(isoTs));
    } catch (e) { return isoTs.slice(0, 16).replace('T', ' '); }
  }

  function sha256(str) {
    var K = [], H = [], primes = [], n = 2;
    while (primes.length < 64) { var ok = true; for (var i = 0; i < primes.length && primes[i] * primes[i] <= n; i++) if (n % primes[i] === 0) { ok = false; break; } if (ok) primes.push(n); n++; }
    var frac = function (x) { return ((x - Math.floor(x)) * 4294967296) >>> 0; };
    for (var p = 0; p < 64; p++) { K[p] = frac(Math.cbrt(primes[p])); if (p < 8) H[p] = frac(Math.sqrt(primes[p])); }
    var bytes = new TextEncoder().encode(str), l = bytes.length;
    var len = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(len);
    buf.set(bytes); buf[l] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(len - 4, (l * 8) >>> 0); dv.setUint32(len - 8, Math.floor(l / 536870912));
    var W = new Uint32Array(64), r = function (x, k) { return (x >>> k) | (x << (32 - k)); };
    for (var o = 0; o < len; o += 64) {
      for (var t = 0; t < 16; t++) W[t] = dv.getUint32(o + t * 4);
      for (t = 16; t < 64; t++) {
        var s0 = r(W[t - 15], 7) ^ r(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        var s1 = r(W[t - 2], 17) ^ r(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
        var t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  var xlsxPromise = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'assets/vendor/xlsx.full.min.js';
      s.onload = function () { res(window.XLSX); };
      s.onerror = function () { xlsxPromise = null; rej(new Error('Could not load the Excel reader.')); };
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  /* ---------------- data loading ---------------- */
  function normalise(d) {
    var base = C.defaultData();
    d = d || {};
    Object.keys(base).forEach(function (k) { if (d[k] == null) d[k] = base[k]; });
    d.settings = Object.assign({}, base.settings, d.settings || {});
    d.settings.mapping = Object.assign({}, d.settings.mapping || base.settings.mapping);
    if (!Array.isArray(d.projects) || !d.projects.length) d.projects = base.projects;
    // Projects added to the defaults later (for example Binghatti The Arts District) join older saved data.
    base.projects.forEach(function (bp) { if (!d.projects.some(function (x) { return x.id === bp.id; })) d.projects.push(bp); });
    d.projects.forEach(function (p) {
      p.keywords = Array.isArray(p.keywords) ? p.keywords : [];
      p.plan = Object.assign(C.emptyPlan(), p.plan || {});
      ['gsearch', 'gdg', 'meta'].forEach(function (c) { if (!p.plan.rows[c]) p.plan.rows[c] = { spend: 0, leads: 0, ql: 0, sv: 0, bk: 0 }; });
    });
    return d;
  }
  function fetchPublished() {
    return fetch(DATA_URL + '?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(normalise);
  }
  function saveDraft() {
    if (S.role !== 'admin') return;
    var ok = store.set('gcc.draft', { data: S.data, base: S.published && S.published.updatedAt, savedAt: new Date().toISOString() });
    if (!ok) toast('Could not save on this browser (storage blocked). Publish or download before closing.');
    renderDraftBar();
  }
  function hasDraft() { return !!store.get('gcc.draft'); }

  /* ---------------- login ---------------- */
  function showLogin(err) {
    $('#app').hidden = true;
    var l = $('#login'); l.hidden = false;
    $('#loginErr').textContent = err || '';
    setTimeout(function () { var u = $('#user'); if (u) u.focus(); }, 30);
  }
  function onLogin(ev) {
    ev.preventDefault();
    var u = $('#user').value.trim().toLowerCase(), p = $('#pass').value;
    var rec = USERS[u];
    if (!rec || sha256(u + ':' + p) !== rec.hash) { $('#loginErr').textContent = 'That username and password did not match.'; return; }
    store.set('gcc.role', rec.role, true);
    $('#pass').value = '';
    start(rec.role);
  }
  function logout() {
    store.del('gcc.role', true);
    S.role = null; S.data = null;
    destroyCharts();
    showLogin('');
  }

  function start(role) {
    S.role = role;
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#roleTag').textContent = role === 'admin' ? 'PropertyPistol team' : 'GCC view';
    document.body.classList.toggle('is-admin', role === 'admin');
    if (role === 'admin') loadXLSX().catch(function () { /* reported when a file needs it */ });
    $('#view').innerHTML = '<p class="muted pad">Loading data…</p>';
    fetchPublished().then(function (d) { S.published = d; }, function (e) { S.loadError = e; S.published = null; })
      .then(function () {
        var draft = role === 'admin' ? store.get('gcc.draft') : null;
        if (draft && draft.data) S.data = normalise(draft.data);
        else if (S.published) S.data = clone(S.published);
        else S.data = normalise(null);
        var span = C.dataSpan(S.data);
        if (span.to) { S.sel.day = span.to; S.sel.week = C.weekStart(span.to); S.sel.month = C.monthKey(span.to); }
        var sp = store.get('gcc.proj', true);
        S.proj = sp && C.projectById(S.data, sp) ? sp : 'all';
        if (role !== 'admin' && ['uploads', 'visits', 'targets'].indexOf(S.tab) >= 0) S.tab = 'overall';
        renderShell();
        render();
        showAlerts(false);
      });
  }

  /* ---------------- shell ---------------- */
  var TABS = [
    { id: 'overall', label: 'Overall' },
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'campaigns', label: 'Campaigns' },
    { id: 'uploads', label: 'Data & publish', admin: true },
    { id: 'visits', label: 'Visits & EOI', admin: true },
    { id: 'targets', label: 'Settings', admin: true }
  ];
  function renderShell() {
    var html = '', addedSep = false;
    TABS.forEach(function (t) {
      if (t.admin && S.role !== 'admin') return;
      if (t.admin && !addedSep) { html += '<span class="tab-sep" aria-hidden="true"></span>'; addedSep = true; }
      html += '<button class="tab' + (S.tab === t.id ? ' on' : '') + '" data-tab="' + t.id + '">' + t.label + '</button>';
    });
    $('#tabs').innerHTML = html;
    renderProjects();
    renderDraftBar();
  }
  function projName(id, withCity) {
    var p = C.projectById(S.data, id);
    return p ? p.name + (withCity && p.city ? ', ' + p.city : '') : (id ? id : 'Not a GCC project');
  }
  function renderProjects() {
    var sel = $('#projSel');
    if (!sel || !S.data) return;
    var h = '<option value="all"' + (S.proj === 'all' ? ' selected' : '') + '>All GCC projects (' + S.data.projects.length + ')</option>';
    S.data.projects.forEach(function (p) { h += '<option value="' + esc(p.id) + '"' + (S.proj === p.id ? ' selected' : '') + '>' + esc(p.name + ' · ' + p.city) + '</option>'; });
    sel.innerHTML = h;
    var p = S.proj === 'all' ? null : C.projectById(S.data, S.proj);
    $('#projTitle').textContent = p ? p.name : 'GCC Projects';
    $('#projSub').textContent = p ? p.city + ' mandate · Google and Meta performance' : 'All GCC projects · Google and Meta performance';
    document.title = (p ? p.name + ' ' + p.city : 'GCC Projects') + ' · Performance';
  }
  function renderDraftBar() {
    var bar = $('#draftBar');
    if (!bar) return;
    if (S.role !== 'admin' || !hasDraft()) { bar.hidden = true; return; }
    var d = store.get('gcc.draft');
    var moved = S.published && d && d.base && d.base !== S.published.updatedAt;
    bar.hidden = false;
    bar.innerHTML = '<span><strong>Unpublished changes.</strong> The view-only login still shows data from ' + esc(stamp(S.published && S.published.updatedAt)) + '.' +
      (moved ? ' The published file has changed since these edits began.' : '') + '</span>' +
      '<span class="draft-actions"><button class="btn btn-ink" data-act="goPublish">Publish</button><button class="btn" data-act="discard">Discard changes</button></span>';
  }
  function setUpdated() {
    var u = S.data && S.data.updatedAt;
    $('#updated').textContent = u ? 'Data as of ' + stamp(u) : 'No data published yet';
  }

  function range() {
    var span = C.dataSpan(S.data), t = todayIST(), f = S.filter;
    if (!span.from) return { from: null, to: null };
    switch (f.preset) {
      case 'today': return { from: t, to: t };
      case 'yesterday': var y = C.addDays(t, -1); return { from: y, to: y };
      case 'last7': return { from: C.addDays(t, -6), to: t };
      case 'month': return { from: t.slice(0, 8) + '01', to: t };
      case 'custom': return { from: f.from || span.from, to: f.to || span.to };
      default: return { from: span.from, to: span.to };
    }
  }

  function filterBar(opts) {
    var f = S.filter, r = range();
    var presets = [['all', 'All time'], ['month', 'This month'], ['last7', 'Last 7 days'], ['yesterday', 'Yesterday'], ['today', 'Today'], ['custom', 'Custom']];
    var h = '<div class="filters"><div class="seg" role="group" aria-label="Date range">';
    presets.forEach(function (p) { h += '<button class="' + (f.preset === p[0] ? 'on' : '') + '" data-preset="' + p[0] + '">' + p[1] + '</button>'; });
    h += '</div><label class="field-inline"><span>From</span><input type="date" id="fFrom" value="' + esc(r.from || '') + '"></label>' +
      '<label class="field-inline"><span>To</span><input type="date" id="fTo" value="' + esc(r.to || '') + '"></label>';
    if (!opts || !opts.noChannel) {
      h += '<label class="field-inline"><span>Channel</span><select id="fCh"><option value="all">All channels</option>';
      CHANNELS.forEach(function (c) { h += '<option value="' + c.id + '"' + (f.ch === c.id ? ' selected' : '') + '>' + c.label + '</option>'; });
      h += '</select></label>';
    }
    h += '<span class="filters-note">' + (r.from ? esc(C.fmtDayY(r.from)) + ' to ' + esc(C.fmtDayY(r.to)) : '') + '</span></div>';
    return h;
  }

  /* ---------------- charts ---------------- */
  function destroyCharts() { S.charts.forEach(function (c) { try { c.destroy(); } catch (e) { /* ignore */ } }); S.charts = []; }
  function chartBase(yFmt) {
    return {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#ffffff', titleColor: '#16140f', bodyColor: '#16140f', borderColor: '#d8d4cb', borderWidth: 1,
          padding: 10, usePointStyle: true, boxWidth: 14, boxHeight: 2, titleFont: { weight: '600' },
          callbacks: { label: function (ctx) { var v = ctx.parsed.y; return ' ' + yFmt(v) + '  ' + ctx.dataset.label; } }
        }
      },
      scales: {
        x: { grid: { display: false }, border: { color: '#d8d4cb' }, ticks: { color: '#6d6960', maxRotation: 0, autoSkipPadding: 14 } },
        y: { beginAtZero: true, grid: { color: '#eeece7' }, border: { display: false }, ticks: { color: '#6d6960', callback: function (v) { return yFmt(v, true); }, maxTicksLimit: 6 } }
      }
    };
  }
  function shortMoney(v, axis) {
    if (v == null) return '–';
    if (!axis) return bothInline(v);
    if (axis && Math.abs(v) >= 100000) return '₹' + (v / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    if (axis && Math.abs(v) >= 1000) return '₹' + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return inr(v);
  }
  function legendHTML(items, kind) {
    return '<div class="legend">' + items.map(function (it) {
      return '<span class="lg"><i class="sw ' + (kind || 'rect') + (it.dash ? ' dash' : '') + '" style="--c:' + it.color + '"></i>' + esc(it.label) + '</span>';
    }).join('') + '</div>';
  }
  function stackedBars(canvasId, labels, series, yFmt, onPick) {
    var el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    var cfg = chartBase(yFmt);
    cfg.scales.x.stacked = true; cfg.scales.y.stacked = true;
    cfg.plugins.tooltip.callbacks.footer = function (items) {
      var t = 0; items.forEach(function (i) { t += i.parsed.y || 0; });
      return items.length > 1 ? 'Total ' + yFmt(t) : '';
    };
    cfg.plugins.tooltip.footerColor = '#16140f';
    if (onPick) cfg.onClick = function (e, els, chart) {
      var pts = chart.getElementsAtEventForMode(e, 'index', { intersect: false }, false);
      if (pts.length) onPick(pts[0].index);
    };
    var ds = series.map(function (s, i) {
      return {
        label: s.label, data: s.data, backgroundColor: s.color, borderColor: '#ffffff',
        borderWidth: { top: i ? 2 : 0, bottom: 0, left: 0, right: 0 }, borderSkipped: false,
        borderRadius: 2, maxBarThickness: 36, categoryPercentage: 0.72, barPercentage: 0.9,
        pointStyle: 'line'
      };
    });
    S.charts.push(new window.Chart(el, { type: 'bar', data: { labels: labels, datasets: ds }, options: cfg }));
  }
  function lines(canvasId, labels, series, yFmt, onPick) {
    var el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    var cfg = chartBase(yFmt);
    if (onPick) cfg.onClick = function (e, els, chart) {
      var pts = chart.getElementsAtEventForMode(e, 'index', { intersect: false }, false);
      if (pts.length) onPick(pts[0].index);
    };
    var ds = series.map(function (s) {
      return {
        label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color, borderWidth: s.width || 2,
        borderDash: s.dash ? [5, 4] : [], pointRadius: s.points === false ? 0 : 3, pointHoverRadius: 5, tension: 0, spanGaps: true,
        pointStyle: 'line', pointBorderColor: '#fff'
      };
    });
    S.charts.push(new window.Chart(el, { type: 'line', data: { labels: labels, datasets: ds }, options: cfg }));
  }

  /* ---------------- metric tables ---------------- */
  var COLS = [
    { k: 'spend', label: 'Spend', f: both },
    { k: 'leads', label: 'Leads', f: num },
    { k: 'ql', label: 'QL', f: num },
    { k: 'qlp', label: 'QL %', f: pct },
    { k: 'uq', label: 'Unqualified', f: num },
    { k: 'dql', label: 'Dead QL', f: num },
    { k: 'tbd', label: 'TBD', f: num },
    { k: 'cpl', label: 'CPL', f: both },
    { k: 'cpql', label: 'CPQL', f: both },
    { k: 'sv', label: 'Site visits', f: num },
    { k: 'cpsv', label: 'CPSV', f: both },
    { k: 'eoi', label: 'EOI', f: num },
    { k: 'bk', label: 'Bookings', f: num }
  ];
  function metricCells(m, cls) {
    return COLS.map(function (c) { return '<td class="n' + (cls ? ' ' + cls : '') + '">' + c.f(m[c.k]) + '</td>'; }).join('');
  }
  function metricHead(first) {
    return '<tr><th>' + first + '</th>' + COLS.map(function (c) { return '<th class="n">' + c.label + '</th>'; }).join('') + '</tr>';
  }
  function chDot(id) { return '<i class="dot" style="--c:' + COLORS[id] + '"></i>'; }

  function channelRows(F) {
    var by = C.group(F, function (r) { return r.ch; });
    var out = [];
    CHANNELS.forEach(function (c) { if (by[c.id]) out.push({ id: c.id, label: c.label, m: by[c.id] }); });
    return out;
  }

  /* ---------------- views ---------------- */
  function emptyState() {
    return '<div class="empty"><h2>No data yet</h2><p>' + (S.role === 'admin'
      ? 'Upload the Google Ads report, the Meta report and the CRM lead dump under <a href="#" data-tab="uploads">Data &amp; publish</a>. Campaigns and leads are sorted into the six GCC projects by name.'
      : 'The PropertyPistol team has not published data for the GCC projects yet.') + '</p>' +
      (S.loadError ? '<p class="muted small">data/data.json could not be loaded (' + esc(S.loadError.message) + '). If you opened index.html straight from your computer, open it through GitHub Pages instead.</p>' : '') + '</div>';
  }

  function viewOverall() {
    var r = range(), F = C.facts(S.data, { from: r.from, to: r.to, ch: S.filter.ch, p: S.proj });
    var t = C.total(F);
    var h = filterBar();
    var qlNote = t.leads ? pct(t.qlp) + ' of leads' + (t.dql ? ' · ' + num(t.dql) + ' now Dead' : '') : '';
    var tbdNote = [t.uq ? num(t.uq) + ' Unqualified' : '', t.tbd ? num(t.tbd) + ' TBD' : ''].filter(Boolean).join(' · ');
    h += '<section class="kpis">' +
      kpi('Spend', both(t.spend), F.spend.length ? 'Google + Meta ads' : 'No spend in range') +
      kpi('Leads', num(t.leads), tbdNote) +
      kpi('Qualified leads', num(t.ql), qlNote) +
      kpi('CPL', both(t.cpl), 'Cost per lead') +
      kpi('CPQL', both(t.cpql), 'Cost per qualified lead') +
      kpi('Site visits', num(t.sv), t.sv ? 'CPSV ' + bothInline(t.cpsv) : 'Entered by PropertyPistol') +
      kpi('EOI / bookings', num(t.eoi) + ' / ' + num(t.bk), t.bk ? 'Cost per booking ' + inr(t.cpb) : '') +
      '</section>';

    if (S.proj === 'all') {
      var byP = C.group(F, function (x) { return x.p; });
      h += '<section class="panel"><header class="ph"><h2>By project</h2><span class="ph-note">Click a project to open it on its own.</span></header>' +
        '<div class="tw"><table class="t t-click"><thead>' + metricHead('Project') + '</thead><tbody>';
      S.data.projects.forEach(function (p) {
        var m = byP[p.id] || C.derive(C.emptyM());
        h += '<tr data-proj="' + esc(p.id) + '"><td><strong>' + esc(p.name) + '</strong> <span class="muted">' + esc(p.city) + '</span></td>' + metricCells(m) + '</tr>';
      });
      h += '</tbody><tfoot><tr><td>All GCC projects</td>' + metricCells(t) + '</tr></tfoot></table></div></section>';
    }

    var rows = channelRows(F);
    h += '<section class="panel"><header class="ph"><h2>By channel</h2><span class="ph-note">Performance-marketing leads only. Website, incoming call and WhatsApp count as Google Search; Google-Discovery as Demand Gen; Facebook as Meta.</span></header>' +
      '<div class="tw"><table class="t"><thead>' + metricHead('Channel') + '</thead><tbody>';
    rows.forEach(function (row) {
      h += '<tr><td>' + chDot(row.id) + esc(row.label) + '</td>' + metricCells(row.m) + '</tr>';
    });
    h += '</tbody><tfoot><tr><td>Total</td>' + metricCells(t) + '</tr></tfoot></table></div></section>';

    var days = r.from ? C.dateRange(r.from, r.to) : [];
    h += '<div class="grid-2">' +
      '<section class="panel"><header class="ph"><h2>Spend per day</h2></header>' + legendHTML(paidLegend()) + '<div class="chart"><canvas id="cSpend"></canvas></div></section>' +
      '<section class="panel"><header class="ph"><h2>Leads per day</h2></header>' + legendHTML(paidLegend(true)) + '<div class="chart"><canvas id="cLeads"></canvas></div></section>' +
      '</div>';
    h += statusBlock(F);
    $('#view').innerHTML = h;

    var byDay = C.group(F, function (x) { return x.d + '|' + x.ch; });
    var labels = days.map(function (d) { return C.fmtDay(d); });
    var spendSeries = ['gsearch', 'gdg', 'meta'].filter(chOn).map(function (ch) {
      return { label: CH[ch].label, color: COLORS[ch], data: days.map(function (d) { var m = byDay[d + '|' + ch]; return m ? Math.round(m.spend) : 0; }) };
    });
    stackedBars('cSpend', labels, spendSeries, shortMoney);
    var leadSeries = ['gsearch', 'gdg', 'meta'].filter(chOn).map(function (ch) {
      return { label: CH[ch].label, color: COLORS[ch], data: days.map(function (d) { var m = byDay[d + '|' + ch]; return m ? m.leads : 0; }) };
    });
    stackedBars('cLeads', labels, leadSeries, function (v) { return num(v); });
  }
  function chOn(ch) { return S.filter.ch === 'all' || S.filter.ch === ch; }
  function paidLegend(withOther) {
    return ['gsearch', 'gdg', 'meta'].filter(chOn)
      .map(function (ch) { return { label: CH[ch].label, color: COLORS[ch] }; });
  }
  function kpi(label, value, sub) {
    return '<div class="kpi"><div class="kpi-l">' + esc(label) + '</div><div class="kpi-v">' + value + '</div><div class="kpi-s">' + esc(sub || '') + '</div></div>';
  }

  function statusBlock(F) {
    var stCount = {}, byCh = {}, dead = {};
    var countable = function () { return true; };
    F.leads.forEach(function (r) {
      if (!countable(r)) return;
      stCount[r.st] = (stCount[r.st] || 0) + r.n;
      var k = r.ch + '|' + r.st; byCh[k] = (byCh[k] || 0) + r.n;
      if (r.st === 'Dead') { var why = r.dr || 'No reason given'; dead[why] = (dead[why] || 0) + r.n; }
    });
    var sts = Object.keys(stCount).sort(function (a, b) {
      var ia = STATUS_ORDER.indexOf(a), ib = STATUS_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || stCount[b] - stCount[a];
    });
    if (!sts.length) return '';
    var chs = ['gsearch', 'gdg', 'meta'].filter(function (c) { return sts.some(function (s) { return byCh[c + '|' + s]; }); });
    var h = '<div class="grid-2 wide-left"><section class="panel"><header class="ph"><h2>Where the leads are now</h2><span class="ph-note">Current CRM status of leads created in the selected range</span></header><div class="tw"><table class="t"><thead><tr><th>Status</th>';
    chs.forEach(function (c) { h += '<th class="n">' + chDot(c) + esc(CH[c].short) + '</th>'; });
    h += '<th class="n">Total</th><th class="n">Share</th></tr></thead><tbody>';
    var tot = 0; sts.forEach(function (s) { tot += stCount[s]; });
    sts.forEach(function (s) {
      h += '<tr><td>' + esc(s) + '</td>';
      chs.forEach(function (c) { h += '<td class="n">' + num(byCh[c + '|' + s] || 0) + '</td>'; });
      h += '<td class="n strong">' + num(stCount[s]) + '</td><td class="n muted">' + pct(stCount[s] / tot, 0) + '</td></tr>';
    });
    h += '</tbody></table></div></section>';
    var reasons = Object.keys(dead).sort(function (a, b) { return dead[b] - dead[a]; });
    var max = reasons.length ? dead[reasons[0]] : 1;
    h += '<section class="panel"><header class="ph"><h2>Why leads were closed</h2><span class="ph-note">Dead reasons from the CRM</span></header>';
    if (!reasons.length) h += '<p class="pad muted">No dead leads in this range.</p>';
    else {
      h += '<ul class="bars">';
      reasons.forEach(function (k) {
        h += '<li><span class="bl">' + esc(k.replace(/\*$/, '')) + '</span><span class="bt"><i style="width:' + (dead[k] / max * 100).toFixed(1) + '%"></i></span><span class="bv">' + dead[k] + '</span></li>';
      });
      h += '</ul>';
    }
    h += '</section></div>';
    return h;
  }

  /* ---- daily / weekly / monthly ---- */
  var GRAN = { daily: 'day', weekly: 'week', monthly: 'month' };
  var GRAN_NAME = { day: 'day', week: 'week', month: 'month' };
  var METRICS = [
    { k: 'spend', label: 'Spend', add: true, f: shortMoney },
    { k: 'leads', label: 'Leads', add: true, f: function (v) { return num(v); } },
    { k: 'ql', label: 'QL', add: true, f: function (v) { return num(v); } },
    { k: 'cpl', label: 'CPL', f: shortMoney },
    { k: 'cpql', label: 'CPQL', f: shortMoney },
    { k: 'qlp', label: 'QL %', f: function (v) { return v == null ? '–' : Math.round(v * 100) + '%'; } }
  ];

  function viewPeriod(tab) {
    var gran = GRAN[tab];
    var r = range();
    var h = filterBar();
    var periods = C.periodsBetween(r.from, r.to, gran);
    var pk = C.periodKey(gran);
    var F = C.facts(S.data, { from: r.from, to: r.to, ch: S.filter.ch, p: S.proj });
    var byP = C.group(F, function (x) { return pk(x); });
    var byPC = C.group(F, function (x) { return pk(x) + '|' + x.ch; });
    if (!periods.length) { $('#view').innerHTML = h + emptyState(); return; }

    var sel = S.sel[gran];
    if (!sel || periods.indexOf(sel) < 0) sel = periods[periods.length - 1];
    S.sel[gran] = sel;
    var i = periods.indexOf(sel);

    // Selected period report (full period bounds, channel filter applied)
    var b = C.periodBounds(sel, gran);
    var prevKey = gran === 'day' ? C.addDays(sel, -1) : gran === 'week' ? C.addDays(sel, -7) : C.monthKey(C.addDays(sel + '-01', -1));
    var pb = C.periodBounds(prevKey, gran);
    var Fs = C.facts(S.data, { from: b.from, to: b.to, ch: S.filter.ch, p: S.proj });
    var Fp = C.facts(S.data, { from: pb.from, to: pb.to, ch: S.filter.ch, p: S.proj });
    var ts = C.total(Fs), tp = C.total(Fp);
    var word = GRAN_NAME[gran];

    h += '<section class="panel report"><header class="ph ph-stepper">' +
      '<button class="step" data-act="stepPeriod" data-dir="-1"' + (i <= 0 ? ' disabled' : '') + ' aria-label="Previous ' + word + '">&#8249;</button>' +
      '<div><div class="eyebrow">' + (gran === 'day' ? 'Day report' : gran === 'week' ? 'Week report, Monday to Sunday' : 'Month report') + '</div><h2>' + esc(C.periodLabel(sel, gran, true)) + '</h2></div>' +
      '<button class="step" data-act="stepPeriod" data-dir="1"' + (i >= periods.length - 1 ? ' disabled' : '') + ' aria-label="Next ' + word + '">&#8250;</button>' +
      '<label class="field-inline push"><span>Jump to</span><select id="pSel">' + periods.slice().reverse().map(function (p) { return '<option value="' + p + '"' + (p === sel ? ' selected' : '') + '>' + esc(C.periodLabel(p, gran, true)) + '</option>'; }).join('') + '</select></label>' +
      '</header>';
    h += '<div class="tw"><table class="t"><thead>' + metricHead('Channel') + '</thead><tbody>';
    channelRows(Fs).forEach(function (row) {
      h += '<tr><td>' + chDot(row.id) + esc(row.label) + '</td>' + metricCells(row.m) + '</tr>';
    });
    h += '</tbody><tfoot><tr><td>Total</td>' + metricCells(ts) + '</tr>' +
      '<tr class="prev"><td>Previous ' + word + ' (' + esc(C.periodLabel(prevKey, gran)) + ')</td>' + metricCells(tp, 'muted') + '</tr>' +
      '<tr class="chg"><td>Change</td>' + COLS.map(function (c) { return '<td class="n">' + change(c.k, ts[c.k], tp[c.k]) + '</td>'; }).join('') + '</tr>' +
      '</tfoot></table></div></section>';

    // Trend chart
    var mk = S.metric[gran];
    var M = METRICS.filter(function (m) { return m.k === mk; })[0] || METRICS[0];
    h += '<section class="panel"><header class="ph"><h2>' + esc(M.label) + ' by ' + word + '</h2><div class="seg seg-sm push" role="group" aria-label="Metric">' +
      METRICS.map(function (m) { return '<button class="' + (m.k === M.k ? 'on' : '') + '" data-metric="' + m.k + '">' + m.label + '</button>'; }).join('') + '</div></header>' +
      (M.add ? legendHTML(paidLegend(M.k !== 'spend')) : legendHTML([{ label: 'All selected channels', color: '#16140f' }], 'line')) +
      '<div class="chart"><canvas id="cPeriod"></canvas></div><p class="hint">Click a ' + word + ' in the chart or the table to open its report above.</p></section>';

    // Full table
    var leadChs = ['gsearch', 'gdg', 'meta'].filter(chOn);
    h += '<section class="panel"><header class="ph"><h2>' + (gran === 'day' ? 'Day-wise' : gran === 'week' ? 'Week-wise' : 'Month-wise') + ' performance</h2><span class="ph-note">' + esc(C.fmtDayY(r.from)) + ' to ' + esc(C.fmtDayY(r.to)) + '</span><button class="btn btn-sm push" data-act="exportPeriods">Download CSV</button></header>' +
      '<div class="tw"><table class="t t-click"><thead><tr><th>' + (gran === 'day' ? 'Date' : gran === 'week' ? 'Week' : 'Month') + '</th><th class="n">Spend</th><th class="n">Leads</th>' +
      leadChs.map(function (c) { return '<th class="n sub">' + chDot(c) + esc(CH[c].short) + '</th>'; }).join('') +
      '<th class="n">QL</th><th class="n">QL %</th><th class="n">CPL</th><th class="n">CPQL</th><th class="n">Site visits</th><th class="n">CPSV</th><th class="n">EOI</th><th class="n">Bookings</th></tr></thead><tbody>';
    var exportRows = [];
    periods.slice().reverse().forEach(function (p) {
      var m = byP[p] || C.derive(C.emptyM());
      var cells = leadChs.map(function (c) { var x = byPC[p + '|' + c]; return x ? x.leads : 0; });
      exportRows.push([C.periodLabel(p, gran, true), Math.round(m.spend), aedRound(m.spend), m.leads].concat(cells, [m.ql, m.qlp == null ? '' : (m.qlp * 100).toFixed(1), m.cpl == null ? '' : Math.round(m.cpl), m.cpql == null ? '' : Math.round(m.cpql), m.sv, m.cpsv == null ? '' : Math.round(m.cpsv), m.eoi, m.bk]));
      h += '<tr data-period="' + p + '"' + (p === sel ? ' class="sel"' : '') + '><td>' + esc(C.periodLabel(p, gran)) + '</td><td class="n">' + both(m.spend) + '</td><td class="n strong">' + num(m.leads) + '</td>' +
        cells.map(function (v) { return '<td class="n sub">' + num(v) + '</td>'; }).join('') +
        '<td class="n">' + num(m.ql) + '</td><td class="n">' + pct(m.qlp) + '</td><td class="n">' + both(m.cpl) + '</td><td class="n">' + both(m.cpql) + '</td><td class="n">' + num(m.sv) + '</td><td class="n">' + both(m.cpsv) + '</td><td class="n">' + num(m.eoi) + '</td><td class="n">' + num(m.bk) + '</td></tr>';
    });
    var T = C.total(F);
    var tcells = leadChs.map(function (c) { var s = 0; Object.keys(byPC).forEach(function (k) { if (k.split('|')[1] === c) s += byPC[k].leads; }); return s; });
    h += '</tbody><tfoot><tr><td>Total</td><td class="n">' + both(T.spend) + '</td><td class="n">' + num(T.leads) + '</td>' + tcells.map(function (v) { return '<td class="n sub">' + num(v) + '</td>'; }).join('') +
      '<td class="n">' + num(T.ql) + '</td><td class="n">' + pct(T.qlp) + '</td><td class="n">' + both(T.cpl) + '</td><td class="n">' + both(T.cpql) + '</td><td class="n">' + num(T.sv) + '</td><td class="n">' + both(T.cpsv) + '</td><td class="n">' + num(T.eoi) + '</td><td class="n">' + num(T.bk) + '</td></tr></tfoot></table></div></section>';
    $('#view').innerHTML = h;
    S._export = { head: ['Period', 'Spend (INR)', 'Spend (AED)', 'Leads'].concat(leadChs.map(function (c) { return 'Leads ' + CH[c].short; }), ['QL', 'QL %', 'CPL', 'CPQL', 'Site visits', 'CPSV', 'EOI', 'Bookings']), rows: exportRows, name: 'gcc-' + S.proj + '-' + gran + '-report.csv' };
    S._periods = periods;

    var labels = periods.map(function (p) { return gran === 'week' ? C.fmtDay(p) : C.periodLabel(p, gran); });
    var pick = function (ix) { S.sel[gran] = periods[ix]; render(); };
    if (M.add) {
      var chs = ['gsearch', 'gdg', 'meta'].filter(chOn);
      stackedBars('cPeriod', labels, chs.map(function (c) {
        return { label: CH[c].label, color: COLORS[c], data: periods.map(function (p) { var x = byPC[p + '|' + c]; return x ? Math.round(x[M.k]) : 0; }) };
      }), M.f, pick);
    } else {
      lines('cPeriod', labels, [{ label: M.label, color: '#16140f', data: periods.map(function (p) { var x = byP[p]; return x && x[M.k] != null ? (M.k === 'qlp' ? x[M.k] : Math.round(x[M.k])) : null; }) }], M.f, pick);
    }
  }
  function change(k, a, b) {
    if (a == null || b == null || !isFinite(a) || !isFinite(b)) return '<span class="muted">–</span>';
    var lowerBetter = ['cpl', 'cpql', 'cpsv'].indexOf(k) >= 0;
    if (k === 'qlp') {
      var pts = (a - b) * 100;
      return '<span class="' + (pts > 0 ? 'up' : pts < 0 ? 'down' : '') + '">' + (pts > 0 ? '+' : '') + pts.toFixed(1) + ' pts</span>';
    }
    if (b === 0) return a === 0 ? '<span class="muted">0</span>' : '<span class="muted">new</span>';
    var d = (a - b) / b;
    var good = lowerBetter ? d < 0 : d > 0;
    var cls = k === 'spend' ? '' : (d === 0 ? '' : good ? 'up' : 'down');
    return '<span class="' + cls + '">' + (d > 0 ? '+' : '') + Math.round(d * 100) + '%</span>';
  }

  /* ---- campaigns ---- */
  function campLabel(key) {
    var c = S.data.campaigns[key];
    var k = key.replace(/^mandate-/, '');
    var p = c && C.projectById(S.data, c.p);
    if (p) {
      [C.campaignKey(p.name + ' ' + p.city), C.campaignKey(p.name)].some(function (pre) {
        if (pre && k.indexOf(pre) === 0 && k.length > pre.length) { k = k.slice(pre.length).replace(/^-/, ''); return true; }
        return false;
      });
    }
    return { short: k || key, full: c ? c.name : key };
  }
  var CH_ORDER = { gsearch: 0, gdg: 1, meta: 2, other: 3 };
  function projOrder(id) { var i = -1; S.data.projects.forEach(function (p, j) { if (p.id === id) i = j; }); return i < 0 ? 99 : i; }
  function viewCampaigns() {
    var r = range();
    var F = C.facts(S.data, { from: r.from, to: r.to, ch: S.filter.ch, p: S.proj });
    var all = S.proj === 'all';
    var h = filterBar();
    var rows = C.group(F, function (x, kind) {
      if (kind === 'manual') return null;
      return (x.c || '(untagged)') + '|' + x.ch + '|' + x.p;
    });
    var list = Object.keys(rows).map(function (k) { var p = k.split('|'); return { key: p[0], ch: p[1], p: p[2], m: rows[k] }; });
    list.sort(function (a, b) { return (projOrder(a.p) - projOrder(b.p)) || (CH_ORDER[a.ch] - CH_ORDER[b.ch]) || (b.m.spend - a.m.spend) || (b.m.leads - a.m.leads); });
    var tot = C.total(F);

    // status strip
    S._st = C.campaignStatus(S.data);
    var stOn = 0, stOff = 0;
    Object.keys(S.data.campaigns).forEach(function (k) { var c = S.data.campaigns[k]; if (!c.p || (S.proj !== 'all' && c.p !== S.proj) || (S.filter.ch !== 'all' && c.ch !== S.filter.ch)) return; if (S._st[k].on) stOn++; else stOff++; });
    var nAl = currentAlerts().length;
    h += '<section class="status-strip"><span><span class="pill on">On</span> <strong>' + stOn + '</strong> campaigns running</span><span><span class="pill off">Off</span> <strong>' + stOff + '</strong> not running</span>' +
      (nAl ? '<button class="btn btn-sm alert-btn" data-alert="open"><span class="alert-ico" aria-hidden="true">!</span>' + nAl + ' need attention</button>' : '<span class="muted">Nothing needs attention right now.</span>') +
      '<span class="small muted push">On = spent on the last day of its ad report' + (Object.keys(S.data.campaigns).some(function (k) { return S.data.campaigns[k].st; }) ? ', or marked Enabled / Active in it' : '') + '.</span></section>';

    // 1. campaign performance
    h += '<section class="panel"><header class="ph"><h2>Campaign performance</h2><span class="ph-note">Google campaigns are matched to CRM leads by campaign name. Meta leads arrive without a campaign tag, so Meta campaigns show spend only and Meta leads sit on one line per project. Dead QL = qualified leads that are now Dead (already counted in QL).</span></header>' +
      '<div class="tw"><table class="t"><thead><tr><th>Campaign</th><th>Status</th>' + (all ? '<th>Project</th>' : '') + '<th>Channel</th><th>Type</th><th class="n">Spend</th><th class="n">Share of spend</th><th class="n">Leads</th><th class="n">QL</th><th class="n">QL %</th><th class="n">Unqualified</th><th class="n">Dead QL</th><th class="n">TBD</th><th class="n">CPL</th><th class="n">CPQL</th></tr></thead><tbody>';
    list.forEach(function (x) {
      var untag = x.key === '(untagged)';
      var lab = untag ? { short: x.ch === 'meta' ? 'Meta leads (no campaign tag in CRM)' : 'Leads with no campaign tag', full: '' } : campLabel(x.key);
      var c = S.data.campaigns[x.key];
      var noSpend = !x.m.spend;
      var na = x.ch === 'meta' && !untag && !x.m.leads;
      h += '<tr><td title="' + esc(lab.full) + '">' + (untag ? '<span class="muted">' + esc(lab.short) + '</span>' : '<span class="mono">' + esc(lab.short) + '</span>') + (noSpend && !untag && !c ? ' <span class="tag">not in spend report</span>' : '') + (alertMark(x.key)) + '</td><td>' + statusPill(x.key) + '</td>' +
        (all ? '<td>' + esc(projName(x.p)) + '</td>' : '') +
        '<td>' + chDot(x.ch) + esc(CH[x.ch].short) + '</td><td class="muted">' + esc(c ? c.type : '') + '</td>' +
        '<td class="n">' + (noSpend ? '–' : both(x.m.spend)) + '</td><td class="n muted">' + (noSpend || !tot.spend ? '–' : pct(x.m.spend / tot.spend)) + '</td>' +
        '<td class="n strong">' + (na ? '<span class="muted">n/a</span>' : num(x.m.leads)) + '</td><td class="n">' + (na ? '<span class="muted">n/a</span>' : num(x.m.ql)) + '</td><td class="n">' + pct(x.m.qlp) + '</td>' +
        '<td class="n">' + (na ? '<span class="muted">n/a</span>' : num(x.m.uq)) + '</td><td class="n">' + (na ? '<span class="muted">n/a</span>' : num(x.m.dql)) + '</td><td class="n">' + (na ? '<span class="muted">n/a</span>' : num(x.m.tbd)) + '</td>' +
        '<td class="n">' + (x.m.leads && x.m.spend ? both(x.m.cpl) : '–') + '</td><td class="n">' + (x.m.ql && x.m.spend ? both(x.m.cpql) : '–') + '</td></tr>';
    });
    h += '</tbody><tfoot><tr><td colspan="' + (all ? 5 : 4) + '">Total</td><td class="n">' + both(tot.spend) + '</td><td class="n">100%</td><td class="n">' + num(tot.leads) + '</td><td class="n">' + num(tot.ql) + '</td><td class="n">' + pct(tot.qlp) + '</td><td class="n">' + num(tot.uq) + '</td><td class="n">' + num(tot.dql) + '</td><td class="n">' + num(tot.tbd) + '</td><td class="n">' + both(tot.cpl) + '</td><td class="n">' + both(tot.cpql) + '</td></tr></tfoot></table></div></section>';

    // 2. campaign x date spend grid: one row per campaign, one spend column per date
    var days = r.from ? C.dateRange(r.from, r.to) : [];
    var capped = days.length > 62;
    if (capped) days = days.slice(-62);
    var bySpend = {}, dayTot = {};
    F.spend.forEach(function (sp) {
      if (days.length && (sp.d < days[0] || sp.d > days[days.length - 1])) return;
      var k = sp.c + '|' + sp.d; bySpend[k] = (bySpend[k] || 0) + sp.v; dayTot[sp.d] = (dayTot[sp.d] || 0) + sp.v;
    });
    var camps = list.filter(function (x) { return x.m.spend && x.key !== '(untagged)'; });
    var cur = S.gridCur || 'both';
    var cell = function (v) {
      if (!v) return '·';
      if (cur === 'inr') return num(v);
      if (cur === 'aed') return aedTxt(v).replace('AED ', '');
      return num(v) + '<span class="aed">' + aedTxt(v).replace('AED ', '') + '</span>';
    };
    var curNote = cur === 'inr' ? 'Spend in ₹' : cur === 'aed' ? 'Spend in AED' : 'Spend in ₹, AED below';
    h += '<section class="panel"><header class="ph"><h2>Date-wise spend by campaign</h2><span class="ph-note">' + curNote + '. ' + (capped ? 'Last 62 days of the range.' : esc(C.fmtDay(r.from)) + ' to ' + esc(C.fmtDayY(r.to)) + '.') + '</span>' +
      '<span class="push inline-row"><span class="seg seg-sm" role="group" aria-label="Currency">' +
      [['both', '₹ + AED'], ['inr', '₹'], ['aed', 'AED']].map(function (o) { return '<button class="' + (cur === o[0] ? 'on' : '') + '" data-gridcur="' + o[0] + '">' + o[1] + '</button>'; }).join('') +
      '</span><button class="btn btn-sm" data-act="exportGrid">Download CSV</button></span></header>';
    if (!camps.length) h += '<p class="pad muted">No campaign spend in this range.</p>';
    else {
      h += '<div class="tw"><table class="t t-grid"><thead><tr><th class="sticky">Campaign</th>' + (all ? '<th>Project</th>' : '') +
        days.map(function (d) { return '<th class="n">' + esc(C.fmtDay(d, true)) + '</th>'; }).join('') + '<th class="n">Total</th></tr></thead><tbody>';
      var exp = [];
      var gridTot = 0;
      camps.forEach(function (x) {
        var lab = campLabel(x.key), sum = 0, line = [lab.full, projName(x.p), CH[x.ch].label];
        h += '<tr' + (S._st && S._st[x.key] && !S._st[x.key].on ? ' class="is-off"' : '') + '><td class="sticky" title="' + esc(lab.full) + '">' + chDot(x.ch) + '<span class="mono">' + esc(lab.short) + '</span>' + statusPill(x.key, true) + '</td>' + (all ? '<td class="muted">' + esc(projName(x.p)) + '</td>' : '') +
          days.map(function (d) {
            var v = bySpend[x.key + '|' + d] || 0; sum += v; line.push(Math.round(v));
            return '<td class="n' + (v ? '' : ' zero') + '">' + cell(v) + '</td>';
          }).join('') + '<td class="n strong">' + cell(sum) + '</td></tr>';
        gridTot += sum;
        line.push(Math.round(sum), aedRound(sum));
        exp.push(line);
      });
      h += '</tbody><tfoot><tr><td class="sticky">Total per day</td>' + (all ? '<td></td>' : '') +
        days.map(function (d) { return '<td class="n">' + cell(dayTot[d] || 0) + '</td>'; }).join('') + '<td class="n">' + cell(gridTot) + '</td></tr></tfoot></table></div>';
      exp.push(['Total per day', '', ''].concat(days.map(function (d) { return Math.round(dayTot[d] || 0); }), [Math.round(gridTot), aedRound(gridTot)]));
      S._grid = { head: ['Campaign', 'Project', 'Channel'].concat(days.map(function (d) { return d + ' (INR)'; }), ['Total (INR)', 'Total (AED)']), rows: exp, name: 'gcc-' + S.proj + '-campaign-spend-by-date.csv' };
    }
    h += '</section>';
    $('#view').innerHTML = h;
  }

  /* ---------------- admin: uploads & publish ---------------- */
  var UPLOADS = [
    { id: 'google', title: 'Google Ads report', hint: 'Google Ads daily campaign report covering the GCC campaigns (Day, Campaign, Campaign type, Cost), downloaded as CSV. The UTF-16 CSV, a normal CSV or an Excel file all work. Campaigns are sorted into projects by name; other campaigns in the account are left out.', accept: '.csv,.tsv,.txt,.xlsx,.xls' },
    { id: 'meta', title: 'Meta Ads report', hint: 'Ads Manager daily campaign report (Day, Campaign name, Amount spent), exported as .xlsx or .csv. Campaigns are sorted into projects by name.', accept: '.csv,.xlsx,.xls' },
    { id: 'crm', title: 'CRM lead dump', hint: 'The lead export covering the GCC projects (CSV or Excel). Leads are sorted into projects by Project Name / Enquiry; test leads and non-GCC projects are filtered out.', accept: '.csv,.xlsx,.xls' }
  ];
  function viewUploads() {
    var src = S.data.sources || {};
    var h = '<div class="intro"><h2>Data &amp; publish</h2><p>Upload the three files, check the numbers in the other tabs, then publish. Publishing writes <span class="mono">data/data.json</span> to the GitHub repo, and the view-only login shows the new numbers within about a minute. Re-uploading a file replaces the dates it covers and keeps everything else.</p></div>';
    h += '<div class="uploads">';
    UPLOADS.forEach(function (u) {
      var s = src[u.id], msg = S.uploadMsg[u.id];
      h += '<section class="panel upl" data-drop="' + u.id + '"><header class="ph"><h3>' + u.title + '</h3></header>' +
        '<div class="up-body"><p class="small muted">' + esc(u.hint) + '</p>' +
        '<div class="up-drop"><button class="btn btn-ink" data-act="pick" data-kind="' + u.id + '">Choose file</button><span class="small muted">or drop it here</span></div>' +
        (msg ? '<p class="up-msg ' + (msg.err ? 'err' : 'ok') + '">' + esc(msg.text) + '</p>' : '') +
        '<dl class="up-state"><dt>In the data</dt><dd>' + (s ? esc(s.file) : '<span class="muted">Nothing loaded</span>') + '</dd>' +
        (s ? '<dt>Dates</dt><dd>' + esc(C.fmtDay(s.from)) + ' to ' + esc(C.fmtDayY(s.to)) + '</dd>' +
          (s.total != null ? '<dt>Spend in file</dt><dd>' + bothInline(s.total) + (s.costColumn ? ' <span class="muted">from "' + esc(s.costColumn) + '"</span>' : '') + '</dd>' : '<dt>Leads in file</dt><dd>' + num(s.rows) + '</dd>') +
          '<dt>Loaded</dt><dd>' + esc(stamp(s.at)) + '</dd>' : '') + '</dl></div></section>';
    });
    h += '</div>';

    var gh = ghConfig();
    var pm = S.publishMsg;
    h += '<div class="grid-2"><section class="panel"><header class="ph"><h2>Publish to GitHub</h2><span class="ph-note">Your uploads sit only in this browser until you publish</span></header><div class="form pad">' +
      '<p class="small help">This sends the numbers to the repo so the view-only login sees them. It needs a GitHub token, made once: sign in to GitHub as the account that owns the repo, open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">New fine-grained token</a>, choose <em>Only select repositories</em> → this repo, set <em>Contents</em> to <em>Read and write</em>, generate, paste it below and tick Remember.</p>' +
      '' +
      '<div class="row3"><label><span>Owner</span><input id="ghOwner" value="' + esc(gh.owner) + '" placeholder="github-username"></label><label><span>Repository</span><input id="ghRepo" value="' + esc(gh.repo) + '" placeholder="repo-name"></label><label><span>Branch</span><input id="ghBranch" value="' + esc(gh.branch) + '"></label></div>' +
      '<label><span>Token</span><input id="ghToken" type="password" value="' + esc(gh.token) + '" placeholder="github_pat_…" autocomplete="off"></label>' +
      '<label class="check"><input type="checkbox" id="ghRemember"' + (gh.remember ? ' checked' : '') + '> Remember the token on this browser</label>' +
      '<div class="actions"><button class="btn btn-ink" data-act="publish">Publish now</button>' + (pm ? '<span class="pub-msg ' + (pm.err ? 'err' : 'ok') + '">' + esc(pm.text) + '</span>' : '') + '</div></div></section>' +
      '<section class="panel"><header class="ph"><h2>Without a token</h2></header><div class="pad"><p class="small">Download the data file and upload it to the repo\'s <span class="mono">data</span> folder from the GitHub website (Add file, Upload files). The result is the same.</p>' +
      '<div class="actions"><button class="btn" data-act="download">Download data.json</button><button class="btn" data-act="pick" data-kind="json">Load a data.json</button>' + (hasDraft() ? '<button class="btn btn-quiet" data-act="discard">Discard unpublished changes</button>' : '') + '</div>' +
      '<p class="small muted">Last published: ' + esc(stamp(S.published && S.published.updatedAt)) + '.</p></div></section></div>';
    $('#view').innerHTML = h;
  }
  function ghConfig() {
    var saved = store.get('gcc.gh') || {}, sess = store.get('gcc.ghtoken', true);
    var owner = saved.owner, repo = saved.repo;
    if (!owner && /\.github\.io$/i.test(location.hostname)) {
      owner = location.hostname.split('.')[0];
      var seg = location.pathname.split('/').filter(Boolean)[0];
      repo = seg && !/\.html?$/.test(seg) ? seg : owner + '.github.io';
    }
    return { owner: owner || '', repo: repo || '', branch: saved.branch || 'main', token: saved.token || sess || '', remember: !!saved.token };
  }
  function readGhForm() {
    var g = { owner: $('#ghOwner').value.trim(), repo: $('#ghRepo').value.trim(), branch: $('#ghBranch').value.trim() || 'main', token: $('#ghToken').value.trim(), remember: $('#ghRemember').checked };
    store.set('gcc.gh', { owner: g.owner, repo: g.repo, branch: g.branch, token: g.remember ? g.token : '' });
    store.set('gcc.ghtoken', g.token, true);
    return g;
  }
  function b64utf8(s) {
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function publish() {
    var g = readGhForm();
    if (!g.owner || !g.repo || !g.token) { S.publishMsg = { err: true, text: 'Fill in owner, repository and token first.' }; render(); return; }
    var out = clone(S.data); out.updatedAt = new Date().toISOString();
    var url = 'https://api.github.com/repos/' + encodeURIComponent(g.owner) + '/' + encodeURIComponent(g.repo) + '/contents/' + DATA_URL;
    var headers = { Authorization: 'Bearer ' + g.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    S.publishMsg = { text: 'Publishing…' }; render();
    fetch(url + '?ref=' + encodeURIComponent(g.branch), { headers: headers, cache: 'no-store' })
      .then(function (r) {
        if (r.status === 404) return null;
        if (r.status === 401) throw new Error('GitHub rejected the token (401). Check that it has not expired.');
        if (!r.ok) throw new Error('GitHub answered ' + r.status + ' when reading the current file.');
        return r.json();
      })
      .then(function (cur) {
        var body = { message: 'Update GCC dashboard data (' + todayIST() + ')', content: b64utf8(JSON.stringify(out)), branch: g.branch };
        if (cur && cur.sha) body.sha = cur.sha;
        return fetch(url, { method: 'PUT', headers: headers, body: JSON.stringify(body) });
      })
      .then(function (r) {
        if (r.ok) return r.json();
        return r.json().catch(function () { return {}; }).then(function (j) {
          var why = j && j.message ? j.message : 'HTTP ' + r.status;
          if (r.status === 403 || r.status === 404) why += '. The token needs Contents: read and write on ' + g.owner + '/' + g.repo + '.';
          throw new Error('Publish failed: ' + why);
        });
      })
      .then(function () {
        S.data = out; S.published = clone(out);
        store.del('gcc.draft');
        S.publishMsg = { text: 'Published at ' + stamp(out.updatedAt) + '. GitHub Pages refreshes in about a minute.' };
        setUpdated(); renderDraftBar(); render();
      })
      .catch(function (e) { S.publishMsg = { err: true, text: e.message || String(e) }; render(); });
  }
  function downloadCSV(x) {
    var lines = [x.head].concat(x.rows).map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); });
    download(x.name, '\ufeff' + lines.join('\n'), 'text/csv');
  }
  function setProj(id) {
    S.proj = id === 'all' || C.projectById(S.data, id) ? id : 'all';
    store.set('gcc.proj', S.proj, true);
    render();
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function pickFile(kind) {
    var inp = document.createElement('input');
    inp.type = 'file';
    var u = UPLOADS.filter(function (x) { return x.id === kind; })[0];
    inp.accept = kind === 'json' ? '.json,application/json' : (u ? u.accept : '');
    inp.style.display = 'none';
    inp.addEventListener('change', function () { if (inp.files && inp.files[0]) handleFile(kind, inp.files[0]); inp.remove(); });
    document.body.appendChild(inp);
    inp.click();
  }
  function rematchCampaigns() {
    var n = 0;
    Object.keys(S.data.campaigns).forEach(function (k) {
      var c = S.data.campaigns[k]; if (c.pFixed) return;
      var np = C.matchProject(c.name, S.data.projects); if (np !== c.p) { c.p = np; n++; }
    });
    return n;
  }
  function handleFile(kind, file) {
    var reader = new FileReader();
    reader.onerror = function () { S.uploadMsg[kind] = { err: true, text: 'Could not read the file.' }; render(); };
    reader.onload = function () {
      var buf = reader.result;
      var needX = /\.(xlsx|xls|xlsm)$/i.test(file.name) || (new Uint8Array(buf)[0] === 0x50 && new Uint8Array(buf)[1] === 0x4B);
      (needX ? loadXLSX() : Promise.resolve(window.XLSX)).then(function (X) {
        if (kind === 'json') {
          var d = normalise(JSON.parse(C.decodeBytes(buf)));
          if (!Array.isArray(d.spend) || !Array.isArray(d.leads)) throw new Error('That JSON is not a dashboard data file.');
          S.data = d; saveDraft();
          toast('Loaded ' + file.name + '. Publish to make it live.');
          return;
        }
        var table = C.readTable(buf, file.name, X);
        if (kind === 'crm') {
          var p = C.parseCRM(table, S.data.settings, S.data.projects);
          (p.newProjects || []).forEach(function (np) { S.data.projects.push(np); });
          if (p.newProjects && p.newProjects.length) rematchCampaigns();
          C.mergeLeads(S.data, p, file.name);
          var drop = [];
          if (p.dropped.otherProject) drop.push(p.dropped.otherProject + ' from non-GCC projects skipped');
          if (p.dropped.duplicate) drop.push(p.dropped.duplicate + ' duplicate lead numbers skipped');
          var unmapped = Object.keys(p.sources).filter(function (s) { return !S.data.settings.mapping[s.toLowerCase()]; });
          var perP = S.data.projects.filter(function (x) { return p.perProject[x.id]; }).map(function (x) { return x.name + ' ' + p.perProject[x.id]; });
          S.uploadMsg.crm = { text: 'Read ' + p.total + ' GCC leads, ' + C.fmtDay(p.from) + ' to ' + C.fmtDayY(p.to) + ' (' + perP.join(', ') + ').' + (p.newProjects && p.newProjects.length ? ' NEW PROJECT added: ' + p.newProjects.map(function (x) { return x.name + ' (' + x.city + ')'; }).join(', ') + '. Check its keywords under Settings so its campaigns match.' : '') + (drop.length ? ' ' + drop.join(', ') + '.' : '') + (unmapped.length ? ' Not counted (not performance marketing): ' + unmapped.join(', ') + '.' : '') };
        } else {
          var sp = C.parseSpend(table, kind, S.data.projects);
          C.mergeSpend(S.data, sp, kind, file.name);
          var perDay = sp.total / (C.dayDiff(sp.from, sp.to) + 1);
          var ck = Object.keys(sp.campaigns), gccN = ck.filter(function (k) { return S.data.campaigns[k] && S.data.campaigns[k].p; }).length;
          var gccSpend = 0; sp.rows.forEach(function (x) { var c = S.data.campaigns[x.c]; if (c && c.p) gccSpend += x.v; });
          S.uploadMsg[kind] = { text: 'Read ' + sp.rows.length + ' campaign-days, ' + C.fmtDay(sp.from) + ' to ' + C.fmtDayY(sp.to) + ', ' + inr(sp.total) + ' in the file (money read from "' + sp.mapping.cost + '"). ' +
            gccN + ' of ' + ck.length + ' campaigns matched a GCC project, ' + bothInline(gccSpend) + '.' + (gccN < ck.length ? ' The rest are left out; assign them under Settings if any belong to a GCC project.' : '') + (perDay > 500000 ? ' Check this: that is over ₹5 L a day.' : '') };
          var newCamps = ck.filter(function (k) { var c = S.data.campaigns[k]; return c && !c.p && !c.pFixed && C.isGccCity(c.name); });
          if (newCamps.length) S.uploadMsg[kind].text += ' POSSIBLE NEW PROJECT: ' + newCamps.length + ' campaign' + (newCamps.length > 1 ? 's' : '') + ' with a UAE city in the name match no project (' + newCamps.slice(0, 3).map(function (k) { return S.data.campaigns[k].name; }).join(', ') + (newCamps.length > 3 ? '…' : '') + '). Add the project under Settings.';
        }
        S.data.updatedAt = new Date().toISOString();
        var span = C.dataSpan(S.data);
        if (span.to) { S.sel.day = span.to; S.sel.week = C.weekStart(span.to); S.sel.month = C.monthKey(span.to); }
        saveDraft();
        S._alertAfter = true;
      }).catch(function (e) {
        S.uploadMsg[kind] = { err: true, text: e.message || String(e) };
      }).then(function () { setUpdated(); render(); if (S._alertAfter) { S._alertAfter = false; showAlerts(false); } });
    };
    reader.readAsArrayBuffer(file);
  }

  /* ---------------- admin: visits & EOI ---------------- */
  function viewVisits() {
    var t = todayIST();
    var list = (S.data.manual || []).filter(function (m) { return S.proj === 'all' || m.p === S.proj; })
      .slice().sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : projOrder(a.p) - projOrder(b.p); });
    var F = C.facts(S.data, { ch: 'all', p: S.proj });
    var planned = {}, crmVis = 0;
    F.leads.forEach(function (r) { if (/site visit/i.test(r.st)) planned[r.ch] = (planned[r.ch] || 0) + r.n; if (r.vis) crmVis += r.n; });
    var plannedTxt = Object.keys(planned).map(function (c) { return CH[c].short + ' ' + planned[c]; }).join(', ');
    var h = '<div class="intro"><h2>Site visits, EOI and bookings</h2><p>These numbers do not come from the ads reports, so enter them here by date, project and channel. Entering the same date, project and channel again updates that line.' +
      (plannedTxt ? ' The CRM currently shows leads in "Site Visit Planned": ' + esc(plannedTxt) + '.' : '') + (crmVis ? ' ' + crmVis + ' leads are marked Visited in the CRM.' : '') + '</p></div>';
    h += '<section class="panel"><header class="ph"><h2>Add or update</h2></header><form class="form pad entry entry-p" id="entryForm">' +
      '<label><span>Date</span><input type="date" name="d" value="' + t + '" required></label>' +
      '<label><span>Project</span><select name="p" required>' + S.data.projects.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.proj ? ' selected' : '') + '>' + esc(p.name + ' · ' + p.city) + '</option>'; }).join('') + '</select></label>' +
      '<label><span>Channel</span><select name="ch">' + CHANNELS.map(function (c) { return '<option value="' + c.id + '">' + c.label + '</option>'; }).join('') + '</select></label>' +
      '<label><span>Site visits</span><input type="number" name="sv" min="0" step="1" value="0"></label>' +
      '<label><span>EOI</span><input type="number" name="eoi" min="0" step="1" value="0"></label>' +
      '<label><span>Bookings</span><input type="number" name="bk" min="0" step="1" value="0"></label>' +
      '<label class="grow"><span>Note (optional)</span><input name="note" maxlength="140" placeholder="e.g. 2 visits, Dubai sales office"></label>' +
      '<button class="btn btn-ink" type="submit">Save line</button></form></section>';
    var tot = { sv: 0, eoi: 0, bk: 0 };
    h += '<section class="panel"><header class="ph"><h2>Entries' + (S.proj === 'all' ? '' : ' · ' + esc(projName(S.proj))) + '</h2><span class="ph-note">Edit a number and it saves. Remember to publish.</span></header><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Project</th><th>Channel</th><th class="n">Site visits</th><th class="n">EOI</th><th class="n">Bookings</th><th>Note</th><th></th></tr></thead><tbody>';
    if (!list.length) h += '<tr><td colspan="8" class="muted">No entries yet.</td></tr>';
    list.forEach(function (e) {
      tot.sv += +e.sv || 0; tot.eoi += +e.eoi || 0; tot.bk += +e.bk || 0;
      h += '<tr data-id="' + esc(e.id) + '"><td>' + esc(C.fmtDay(e.d, true) + ' ' + e.d.slice(0, 4)) + '</td><td>' + esc(projName(e.p)) + '</td><td>' + chDot(e.ch) + esc(CH[e.ch] ? CH[e.ch].label : e.ch) + '</td>' +
        ['sv', 'eoi', 'bk'].map(function (k) { return '<td class="n"><input class="cell" type="number" min="0" step="1" data-edit="' + k + '" value="' + (+e[k] || 0) + '"></td>'; }).join('') +
        '<td><input class="cell wide" data-edit="note" value="' + esc(e.note || '') + '" maxlength="140"></td><td class="n"><button class="btn btn-sm btn-quiet" data-act="delEntry">Remove</button></td></tr>';
    });
    h += '</tbody>' + (list.length ? '<tfoot><tr><td colspan="3">Total</td><td class="n">' + tot.sv + '</td><td class="n">' + tot.eoi + '</td><td class="n">' + tot.bk + '</td><td colspan="2"></td></tr></tfoot>' : '') + '</table></div></section>';
    $('#view').innerHTML = h;
  }

  /* ---------------- admin: targets & settings ---------------- */
  function viewTargets() {
    var s = S.data.settings;
    var h = '<div class="intro"><h2>Settings</h2><p>Currency, how campaigns and leads are sorted into the GCC projects, and which CRM sources count.</p></div>';

    // alert thresholds
    var AR = Object.assign(C.defaultAlertRules(), s.alerts || {});
    var arow = function (k, label, help, step) { return '<label><span>' + label + '</span><input type="number" min="0" step="' + (step || 1) + '" data-alertrule="' + k + '" value="' + esc(AR[k]) + '"><small class="muted">' + help + '</small></label>'; };
    h += '<section class="panel"><header class="ph"><h2>Attention alerts</h2><span class="ph-note">The pop-up checks the last 7 days each time the dashboard opens and after every upload.</span></header><div class="pad form alert-rules">' +
      arow('noLeadSpend', 'Spend with no leads (₹)', 'Flag a Google campaign that spends this much in 7 days with no CRM leads.') +
      arow('cplTimes', 'High CPL (× project average)', 'Flag a campaign whose CPL is this many times its project\'s CPL on the same channel.', 0.1) +
      arow('noQlLeads', 'Leads with no QL', 'Flag a campaign with at least this many leads in 7 days and none qualified.') +
      arow('spikeTimes', 'Spend jump (× daily average)', 'Flag a campaign whose spend yesterday was this many times its recent daily average…', 0.1) +
      arow('spikeMin', 'Spend jump, minimum (₹)', '…and at least this much.') +
      arow('staleDays', 'Report behind by (days)', 'Flag the Meta report when it is this many days behind the Google report.') +
      '<p class="small muted">A campaign is also flagged when it stopped spending in the last 3 days.</p></div></section>';

    // currency + project matching
    h += '<div class="grid-2"><section class="panel"><header class="ph"><h2>Currency</h2></header><div class="pad form">' +
      '<label><span>Rupees per 1 AED</span><input type="number" min="0" step="0.01" data-setting="aedRate" value="' + esc(s.aedRate) + '"></label>' +
      '<p class="small muted">Spend is read in INR from the ad reports. AED figures everywhere on the dashboard are INR divided by this rate. Update it when you want the AED view to follow the market.</p></div></section>' +
      '<section class="panel"><header class="ph"><h2>Project matching</h2><span class="ph-note">Comma-separated words looked for in campaign names and the CRM Project Name / Enquiry. The longest match wins.</span></header><div class="tw"><table class="t"><thead><tr><th>Project</th><th>City</th><th>Keywords</th></tr></thead><tbody>';
    S.data.projects.forEach(function (p) {
      h += '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.city) + '</td><td><input class="cell kw" data-kw="' + esc(p.id) + '" value="' + esc(p.keywords.join(', ')) + '"></td></tr>';
    });
    h += '</tbody></table></div><div class="pad form"><p class="small"><strong>Add a project</strong> (new projects in the CRM file are also added automatically)</p><div class="row3"><label><span>Name</span><input id="npName" placeholder="Project name"></label><label><span>City</span><input id="npCity" placeholder="Dubai"></label><label><span>Keywords</span><input id="npKw" placeholder="comma separated"></label></div><div class="actions"><button class="btn btn-sm btn-ink" data-act="addProject">Add project</button></div></div><div class="pad"><div class="actions"><button class="btn btn-sm" data-act="rematch">Re-match campaigns now</button><span class="small muted">Leads are matched when the CRM file is uploaded, so re-upload it after changing keywords.</span></div></div></section></div>';

    // campaign -> project
    var keys = Object.keys(S.data.campaigns);
    var spendBy = {}; S.data.spend.forEach(function (r) { spendBy[r.c] = (spendBy[r.c] || 0) + r.v; });
    keys.sort(function (a, b) { var ca = S.data.campaigns[a], cb = S.data.campaigns[b]; return (projOrder(ca.p) - projOrder(cb.p)) || ((spendBy[b] || 0) - (spendBy[a] || 0)); });
    h += '<section class="panel"><header class="ph"><h2>Campaign to project</h2><span class="ph-note">Every campaign seen in the ad reports. Campaigns set to "Not GCC" are left out of every number. A project picked by hand sticks through later uploads.</span></header><div class="tw"><table class="t"><thead><tr><th>Campaign</th><th>Channel</th><th class="n">Spend in data</th><th>Project</th><th></th></tr></thead><tbody>';
    if (!keys.length) h += '<tr><td colspan="5" class="muted">No ad report uploaded yet.</td></tr>';
    keys.forEach(function (k) {
      var c = S.data.campaigns[k];
      h += '<tr' + (c.p ? '' : ' class="dim"') + '><td class="mono">' + esc(c.name) + '</td><td>' + chDot(c.ch) + esc(CH[c.ch] ? CH[c.ch].short : c.ch) + '</td><td class="n">' + inr(spendBy[k] || 0) + '</td><td><select data-camp="' + esc(k) + '"><option value="">Not GCC (left out)</option>' +
        S.data.projects.map(function (p) { return '<option value="' + esc(p.id) + '"' + (c.p === p.id ? ' selected' : '') + '>' + esc(p.name + ' · ' + p.city) + '</option>'; }).join('') + '</select></td><td class="small muted">' + (c.pFixed ? 'set by hand' : 'by keyword') + '</td></tr>';
    });
    h += '</tbody></table></div></section>';

    var srcs = {};
    S.data.leads.forEach(function (r) { srcs[r.src] = (srcs[r.src] || 0) + r.n; });
    Object.keys(s.mapping).forEach(function (k) { if (!Object.keys(srcs).some(function (x) { return x.toLowerCase() === k; })) srcs[k] = srcs[k] || 0; });
    h += '<div class="grid-2"><section class="panel"><header class="ph"><h2>CRM source to channel</h2><span class="ph-note">Only Google Search, Demand Gen and Meta are reported. "Not counted" sources stay out of every number.</span></header><div class="tw"><table class="t"><thead><tr><th>CRM source</th><th class="n">Leads</th><th>Counts as</th></tr></thead><tbody>';
    Object.keys(srcs).sort(function (a, b) { return srcs[b] - srcs[a]; }).forEach(function (src) {
      var cur = s.mapping[src.toLowerCase()] || 'other';
      h += '<tr><td>' + esc(src) + '</td><td class="n">' + srcs[src] + '</td><td><select data-map="' + esc(src.toLowerCase()) + '">' + CHANNELS.concat([CH.other]).map(function (c) { return '<option value="' + c.id + '"' + (c.id === cur ? ' selected' : '') + '>' + c.label + '</option>'; }).join('') + '</select></td></tr>';
    });
    h += '</tbody></table></div></section>';
    h += '<section class="panel"><header class="ph"><h2>Lead rules</h2></header><div class="pad form">' +
      check('excludeTest', s.excludeTest, 'Leave out test leads', 'Status "Test Lead", or "test" in the customer name or dead-reason comment.') +
      check('excludeBroker', s.excludeBroker, 'Leave out broker leads', 'Status "Broker".') +
      check('fbEnquiryToMeta', s.fbEnquiryToMeta, 'Count telecalling "- FB" enquiries as Meta', 'Off by default: telecalling is not a performance-marketing source. Turn on to count Telecalling leads whose enquiry ends in "- FB" as Meta.') +
      '<p class="small muted">Rule and mapping changes apply straight away.</p></div></section></div>';
    $('#view').innerHTML = h;
  }
  function check(key, on, label, help) {
    return '<label class="check"><input type="checkbox" data-setting="' + key + '"' + (on ? ' checked' : '') + '><span><strong>' + esc(label) + '</strong><br><span class="small muted">' + esc(help) + '</span></span></label>';
  }

  /* ---------------- render & events ---------------- */
  function render() {
    destroyCharts();
    S._alCache = null;
    setUpdated();
    renderShell();
    updateAlertBtn();
    var t = S.tab;
    var hasData = S.data && (S.data.spend.length || S.data.leads.length);
    if (['uploads', 'visits', 'targets'].indexOf(t) >= 0 && S.role === 'admin') {
      if (t === 'uploads') viewUploads(); else if (t === 'visits') viewVisits(); else viewTargets();
      return;
    }
    if (!hasData) { $('#view').innerHTML = emptyState(); return; }
    if (t === 'overall') viewOverall();
    else if (GRAN[t]) viewPeriod(t);
    else if (t === 'campaigns') viewCampaigns();
    else { S.tab = 'overall'; viewOverall(); }
  }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 4200);
  }

  /* ---------------- campaign status and alerts ---------------- */
  function statusPill(key, small) {
    var st = S._st && S._st[key];
    if (!st) return '';
    var tip = st.how === 'report' ? 'Ad report status: ' + st.st : st.on ? 'Spent on ' + C.fmtDay(st.last) : st.last ? 'Last spend ' + C.fmtDay(st.last) + '; nothing on ' + C.fmtDay(st.to) : 'No spend in the report';
    if (small) return ' <span class="pill pill-xs ' + (st.on ? 'on' : 'off') + '" title="' + esc(tip) + '">' + (st.on ? 'On' : 'Off') + '</span>';
    return '<span class="pill ' + (st.on ? 'on' : 'off') + '">' + (st.on ? 'On' : 'Off') + '</span><span class="st-note">' + esc(st.on ? (st.how === 'report' ? st.st : 'spent ' + C.fmtDay(st.last)) : st.last ? 'last spend ' + C.fmtDay(st.last) : st.how === 'report' ? st.st : 'no spend') + '</span>';
  }
  function currentAlerts() {
    if (!S.data) return [];
    var key = S.proj + '|' + S.data.updatedAt + '|' + JSON.stringify(S.data.settings.alerts || {});
    if (!S._alCache || S._alCache.key !== key) S._alCache = { key: key, list: C.campaignAlerts(S.data, S.proj) };
    return S._alCache.list;
  }
  function alertMark(key) {
    var a = currentAlerts().filter(function (x) { return x.c === key; });
    if (!a.length) return '';
    return ' <span class="alert-mark lvl-' + a[0].level + '" title="' + esc(a.map(function (x) { return x.title + ': ' + x.detail; }).join('\n')) + '">!</span>';
  }
  function updateAlertBtn() {
    var n = currentAlerts().filter(function (a) { return a.level !== 'info'; }).length, all = currentAlerts().length;
    var b = $('#alertBtn'); if (!b) return;
    b.hidden = !all;
    $('#alertCount').textContent = all;
    b.classList.toggle('is-info', !n);
  }
  function showAlerts(force) {
    var list = currentAlerts();
    updateAlertBtn();
    if (!list.length) { if (force) toast('No campaign needs attention right now.'); return; }
    var lvlName = { high: 'Act now', medium: 'Worth a look', info: 'For information' };
    var h = '', cur = '';
    list.forEach(function (a, i) {
      if (a.level !== cur) { cur = a.level; h += '<h3 class="al-h lvl-' + cur + '">' + lvlName[cur] + '</h3>'; }
      var lab = a.c && S.data.campaigns[a.c] ? campLabel(a.c).full : a.c;
      h += '<div class="al-item lvl-' + a.level + '"><div class="al-main"><div class="al-title">' + esc(a.title) + '</div>' +
        '<div class="al-meta">' + (a.p ? esc(projName(a.p, true)) : 'All projects') + (lab ? ' · <span class="mono">' + esc(lab) + '</span>' : '') + '</div>' +
        '<div class="al-detail">' + esc(a.detail) + '</div></div>' +
        (a.p ? '<button class="btn btn-sm" data-alert="go" data-i="' + i + '">View</button>' : '') + '</div>';
    });
    S._alerts = list;
    var hi = list.filter(function (a) { return a.level === 'high'; }).length;
    $('#alertTitle').textContent = list.length + (list.length === 1 ? ' item needs' : ' items need') + ' attention';
    $('#alertSub').textContent = (S.proj === 'all' ? 'All GCC projects' : projName(S.proj, true)) + (hi ? ' · ' + hi + ' to act on now' : '');
    $('#alertList').innerHTML = h;
    $('#alertModal').hidden = false;
    var btn = $('#alertModal .modal-f .btn'); if (btn) btn.focus();
  }
  function closeAlerts() { $('#alertModal').hidden = true; }

  /* ---------------- downloads: Excel workbook and PDF ---------------- */
  var scriptPromises = {};
  function loadScript(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (scriptPromises[src]) return scriptPromises[src];
    scriptPromises[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { res(window[globalName]); };
      s.onerror = function () { delete scriptPromises[src]; rej(new Error('Could not load ' + src.split('/').pop() + '. Check the connection and try again.')); };
      document.head.appendChild(s);
    });
    return scriptPromises[src];
  }
  function dlContext() {
    var r = range();
    var chLabel = S.filter.ch === 'all' ? 'All channels' : CH[S.filter.ch].label;
    var p = S.proj === 'all' ? null : C.projectById(S.data, S.proj);
    var projLabel = p ? p.name + ', ' + p.city : 'All GCC projects';
    var slug = (p ? p.name + '-' + p.city : 'All-GCC-projects').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    var rangeLabel = r.from ? (r.from === r.to ? C.fmtDayY(r.from) : C.fmtDay(r.from) + ' to ' + C.fmtDayY(r.to)) : 'No data';
    return { r: r, chLabel: chLabel, projLabel: projLabel, rangeLabel: rangeLabel, base: 'GCC-' + slug + '-' + (r.from || '') + (r.to && r.to !== r.from ? '-to-' + r.to : '') };
  }
  function hasAnyData() { return S.data && (S.data.spend.length || S.data.leads.length || (S.data.manual || []).length); }

  function downloadExcel() {
    if (!hasAnyData()) { toast('There is no data to download yet.'); return; }
    toast('Preparing the Excel file…');
    loadXLSX().then(function (X) {
      var ctx = dlContext(), r = ctx.r;
      var F = C.facts(S.data, { from: r.from, to: r.to, ch: S.filter.ch, p: S.proj });
      var T = C.total(F), rate = +S.data.settings.aedRate || 0;
      var A = function (v) { return v == null || !isFinite(v) || !rate ? null : Math.round(v / rate); };
      var R = function (v) { return v == null || !isFinite(v) ? null : Math.round(v); };
      var P = function (v) { return v == null || !isFinite(v) ? null : v; };
      var MH = ['Spend (INR)', 'Spend (AED)', 'Leads', 'QL', 'QL %', 'CPL (INR)', 'CPL (AED)', 'CPQL (INR)', 'CPQL (AED)', 'Site visits', 'CPSV (INR)', 'CPSV (AED)', 'EOI', 'Bookings'];
      var mrow = function (m) { return [R(m.spend), A(m.spend), m.leads, m.ql, P(m.qlp), R(m.cpl), A(m.cpl), R(m.cpql), A(m.cpql), m.sv, R(m.cpsv), A(m.cpsv), m.eoi, m.bk]; };
      var wb = X.utils.book_new();
      // Adds a sheet; columns whose header says INR/AED get money format, "%" columns get percent format.
      var addSheet = function (name, head, rows, firstColWidth) {
        var ws = X.utils.aoa_to_sheet([head].concat(rows));
        var range = X.utils.decode_range(ws['!ref']);
        head.forEach(function (h, ci) {
          var fmt = /%/.test(h) ? '0.0%' : /INR|AED|Spend|Total/.test(h) ? '#,##0' : null;
          if (!fmt) return;
          for (var ri = 1; ri <= range.e.r; ri++) { var c = ws[X.utils.encode_cell({ r: ri, c: ci })]; if (c && c.t === 'n') c.z = fmt; }
        });
        ws['!cols'] = head.map(function (h, ci) { return { wch: ci === 0 ? (firstColWidth || 22) : Math.max(10, Math.min(h === 'Detail' ? 90 : h === 'Issue' ? 40 : h === 'Project' ? 28 : 16, h === 'Detail' ? 90 : h === 'Issue' ? 40 : h === 'Project' ? 28 : h.length + 2)) }; });
        X.utils.book_append_sheet(wb, ws, name.slice(0, 31));
      };

      // Summary
      var sum = [
        ['GCC Projects · performance report'], [],
        ['Project', ctx.projLabel], ['Dates', ctx.rangeLabel], ['Channel', ctx.chLabel],
        ['AED rate', rate ? '1 AED = ₹' + rate : 'not set'], ['Data as of', S.data.updatedAt ? new Date(S.data.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''],
        ['Downloaded', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })], [],
        ['Metric', 'INR', 'AED'],
        ['Spend', R(T.spend), A(T.spend)], ['Leads', T.leads, null], ['Qualified leads', T.ql, null], ['QL %', P(T.qlp), null],
        ['CPL', R(T.cpl), A(T.cpl)], ['CPQL', R(T.cpql), A(T.cpql)], ['Site visits', T.sv, null], ['CPSV', R(T.cpsv), A(T.cpsv)],
        ['EOI', T.eoi, null], ['Bookings', T.bk, null], ['Cost per booking', R(T.cpb), A(T.cpb)]
      ];
      var ws0 = X.utils.aoa_to_sheet(sum);
      ['B', 'C'].forEach(function (col) { for (var i = 11; i <= 21; i++) { var c = ws0[col + i]; if (c && c.t === 'n') c.z = i === 14 ? '0.0%' : '#,##0'; } });
      ws0['!cols'] = [{ wch: 20 }, { wch: 34 }, { wch: 14 }];
      X.utils.book_append_sheet(wb, ws0, 'Summary');

      // By project (combined view only)
      if (S.proj === 'all') {
        var byP = C.group(F, function (x) { return x.p; });
        var pr = S.data.projects.map(function (p) { return [p.name, p.city].concat(mrow(byP[p.id] || C.derive(C.emptyM()))); });
        pr.push(['All GCC projects', ''].concat(mrow(T)));
        addSheet('By project', ['Project', 'City'].concat(MH), pr, 30);
      }
      // By channel
      var chr = channelRows(F).map(function (x) { return [x.label].concat(mrow(x.m)); });
      chr.push(['Total'].concat(mrow(T)));
      addSheet('By channel', ['Channel'].concat(MH), chr);
      // Daily / weekly / monthly
      var periodSheet = function (name, keyFn, labelFn) {
        var g = C.group(F, function (x) { return keyFn(x.d); });
        var keys = Object.keys(g).sort();
        var rows = keys.map(function (k) { return [labelFn(k)].concat(mrow(g[k])); });
        rows.push(['Total'].concat(mrow(T)));
        addSheet(name, [name === 'Daily' ? 'Date' : name === 'Weekly' ? 'Week' : 'Month'].concat(MH), rows);
      };
      periodSheet('Daily', function (d) { return d; }, function (k) { return k; });
      periodSheet('Weekly', C.weekStart, function (k) { return C.periodLabel(k, 'week', true); });
      periodSheet('Monthly', C.monthKey, function (k) { return C.periodLabel(k, 'month', true); });

      // Campaigns
      var cg = C.group(F, function (x, kind) { return kind === 'manual' ? null : (x.c || '(untagged)') + '|' + x.ch + '|' + x.p; });
      var cl = Object.keys(cg).map(function (k) { var p = k.split('|'); return { key: p[0], ch: p[1], p: p[2], m: cg[k] }; });
      cl.sort(function (a, b) { return (projOrder(a.p) - projOrder(b.p)) || (CH_ORDER[a.ch] - CH_ORDER[b.ch]) || (b.m.spend - a.m.spend); });
      var stx = C.campaignStatus(S.data);
      var crow = cl.map(function (x) {
        var c = S.data.campaigns[x.key], m = x.m;
        var name = x.key === '(untagged)' ? (x.ch === 'meta' ? 'Meta leads (no campaign tag in CRM)' : 'Leads with no campaign tag') : (c ? c.name : x.key);
        var cst = stx[x.key];
        return [name, cst ? (cst.on ? 'On' : 'Off') : '', cst && cst.last ? cst.last : '', projName(x.p), CH[x.ch] ? CH[x.ch].label : x.ch, c ? c.type : '', R(m.spend), A(m.spend), T.spend && m.spend ? m.spend / T.spend : null, m.leads, m.ql, P(m.qlp), m.uq, m.dql, m.tbd,
          m.leads && m.spend ? R(m.cpl) : null, m.leads && m.spend ? A(m.cpl) : null, m.ql && m.spend ? R(m.cpql) : null, m.ql && m.spend ? A(m.cpql) : null];
      });
      crow.push(['Total', '', '', '', '', '', R(T.spend), A(T.spend), 1, T.leads, T.ql, P(T.qlp), T.uq, T.dql, T.tbd, R(T.cpl), A(T.cpl), R(T.cpql), A(T.cpql)]);
      addSheet('Campaigns', ['Campaign', 'Status', 'Last day with spend', 'Project', 'Channel', 'Type', 'Spend (INR)', 'Spend (AED)', 'Share of spend %', 'Leads', 'QL', 'QL %', 'Unqualified', 'Dead QL', 'TBD', 'CPL (INR)', 'CPL (AED)', 'CPQL (INR)', 'CPQL (AED)'], crow, 44);

      // Date-wise spend by campaign, INR and AED
      var days = r.from ? C.dateRange(r.from, r.to) : [];
      var bySp = {}, dayTot = {};
      F.spend.forEach(function (sp) { var k = sp.c + '|' + sp.d; bySp[k] = (bySp[k] || 0) + sp.v; dayTot[sp.d] = (dayTot[sp.d] || 0) + sp.v; });
      var spc = cl.filter(function (x) { return x.m.spend && x.key !== '(untagged)'; });
      ['INR', 'AED'].forEach(function (cur) {
        var conv = cur === 'INR' ? R : A, all = 0;
        var rows = spc.map(function (x) {
          var c = S.data.campaigns[x.key], sum = 0;
          var cells = days.map(function (d) { var v = bySp[x.key + '|' + d] || 0; sum += v; return v ? conv(v) : null; });
          all += sum;
          return [c ? c.name : x.key, projName(x.p), CH[x.ch] ? CH[x.ch].label : x.ch].concat(cells, [conv(sum)]);
        });
        rows.push(['Total per day', '', ''].concat(days.map(function (d) { return dayTot[d] ? conv(dayTot[d]) : null; }), [conv(all)]));
        addSheet('Spend by date (' + cur + ')', ['Campaign', 'Project', 'Channel'].concat(days.map(function (d) { return d + ' ' + cur; }), ['Total ' + cur]), rows, 44);
      });

      // Lead status
      var st = {};
      F.leads.forEach(function (l) { var k = l.st || '(blank)'; st[k] = st[k] || { gsearch: 0, gdg: 0, meta: 0, all: 0 }; st[k][l.ch] += l.n; st[k].all += l.n; });
      var srows = Object.keys(st).sort(function (a, b) { return st[b].all - st[a].all; }).map(function (k) { return [k, st[k].gsearch, st[k].gdg, st[k].meta, st[k].all, T.leads ? st[k].all / T.leads : null]; });
      addSheet('Lead status', ['Status', 'Google Search', 'Google Demand Gen', 'Meta', 'Total leads', 'Share %'], srows, 28);

      var al = C.campaignAlerts(S.data, S.proj);
      addSheet('Needs attention', ['Priority', 'Project', 'Campaign', 'Issue', 'Detail'], al.length ? al.map(function (a) {
        return [{ high: 'Act now', medium: 'Worth a look', info: 'For information' }[a.level], a.p ? projName(a.p, true) : 'All projects', a.c && S.data.campaigns[a.c] ? S.data.campaigns[a.c].name : a.c, a.title, a.detail];
      }) : [['', '', '', 'Nothing needs attention', '']], 14);
      X.writeFile(wb, ctx.base + '.xlsx', { compression: true });
      toast('Excel downloaded.');
    }).catch(function (err) { toast(err.message || 'The Excel download failed.'); });
  }

  function downloadPDF() {
    if (!hasAnyData()) { toast('There is no data to download yet.'); return; }
    toast('Preparing the PDF…');
    Promise.all([loadScript('assets/vendor/html2canvas.min.js', 'html2canvas'), loadScript('assets/vendor/jspdf.umd.min.js', 'jspdf')]).then(function (libs) {
      var h2c = libs[0], jsPDF = libs[1].jsPDF;
      var ctx = dlContext();
      var tabLabel = (TABS.filter(function (t) { return t.id === S.tab; })[0] || { label: '' }).label;
      document.body.classList.add('pdf-mode');
      var blocks = Array.prototype.filter.call($('#view').children, function (el) { return !el.classList.contains('filters') && el.offsetHeight > 0; });
      var pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      var PW = 297, PH = 210, M = 10, W = PW - 2 * M, top = 24, y = top, page = 1;
      var header = function () {
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(14); pdf.setTextColor(22, 20, 15);
        pdf.text('GCC Projects · ' + tabLabel, M, 13);
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(110, 106, 98);
        pdf.text(ctx.projLabel + '  ·  ' + ctx.rangeLabel + '  ·  ' + ctx.chLabel + '  ·  AED at Rs ' + (S.data.settings.aedRate || '-'), M, 18.5);
        pdf.text('PropertyPistol  ·  page ' + page, PW - M, 13, { align: 'right' });
        pdf.setDrawColor(230, 226, 218); pdf.line(M, 21, PW - M, 21);
      };
      header();
      var chain = Promise.resolve();
      blocks.forEach(function (el) {
        chain = chain.then(function () {
          var w = Math.max(el.scrollWidth, el.offsetWidth);
          return h2c(el, { scale: 2, backgroundColor: '#f6f5f2', useCORS: true, logging: false, width: w, windowWidth: Math.max(document.documentElement.clientWidth, w + 80) });
        }).then(function (cv) {
          var mmPerPx = W / cv.width, hmm = cv.height * mmPerPx;
          var avail = PH - M - y;
          if (hmm > avail && y > top && hmm <= PH - M - top) { pdf.addPage(); page++; header(); y = top; avail = PH - M - y; }
          if (hmm <= avail) {
            pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, W, hmm); y += hmm + 4; return;
          }
          // Taller than a page: slice it across pages.
          var sliceTop = 0;
          while (sliceTop < cv.height) {
            if (PH - M - y < 20) { pdf.addPage(); page++; header(); y = top; }
            var pxAvail = Math.floor((PH - M - y) / mmPerPx), hpx = Math.min(pxAvail, cv.height - sliceTop);
            var part = document.createElement('canvas'); part.width = cv.width; part.height = hpx;
            part.getContext('2d').drawImage(cv, 0, sliceTop, cv.width, hpx, 0, 0, cv.width, hpx);
            pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, W, hpx * mmPerPx);
            y += hpx * mmPerPx + 4; sliceTop += hpx;
          }
        });
      });
      return chain.then(function () {
        document.body.classList.remove('pdf-mode');
        pdf.save(ctx.base + '-' + tabLabel.replace(/[^A-Za-z0-9]+/g, '-') + '.pdf');
        toast('PDF downloaded.');
      });
    }).catch(function (err) { document.body.classList.remove('pdf-mode'); toast(err.message || 'The PDF download failed.'); });
  }

  function bind() {
    $('#loginForm').addEventListener('submit', onLogin);
    $('#alertBtn').addEventListener('click', function () { showAlerts(true); });
    $('#alertModal').addEventListener('click', function (e) {
      if (e.target === $('#alertModal')) { closeAlerts(); return; }
      var b = e.target.closest('[data-alert]'); if (!b) return;
      var w = b.getAttribute('data-alert');
      if (w === 'close') closeAlerts();
      else if (w === 'go') { var a = S._alerts[+b.getAttribute('data-i')]; closeAlerts(); S.tab = 'campaigns'; S.filter.preset = 'last7'; setProj(a.p); window.scrollTo(0, 0); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#alertModal').hidden) closeAlerts(); });
    $('#dlBtn').addEventListener('click', function (e) { e.stopPropagation(); var m = $('#dlMenu'); m.hidden = !m.hidden; $('#dlBtn').setAttribute('aria-expanded', String(!m.hidden)); });
    document.addEventListener('click', function (e) {
      var dl = e.target.closest('[data-dl]'), menu = $('#dlMenu');
      if (menu && !menu.hidden && !e.target.closest('#dlMenu')) { menu.hidden = true; $('#dlBtn').setAttribute('aria-expanded', 'false'); }
      if (!dl) return;
      menu.hidden = true;
      if (dl.getAttribute('data-dl') === 'xlsx') downloadExcel(); else downloadPDF();
    });
    $('#logout').addEventListener('click', logout);
    document.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-tab]');
      if (tb) { e.preventDefault(); S.tab = tb.getAttribute('data-tab'); render(); window.scrollTo(0, 0); return; }
      var pr = e.target.closest('[data-preset]');
      if (pr) { S.filter.preset = pr.getAttribute('data-preset'); if (S.filter.preset === 'custom') { var r = range(); S.filter.from = S.filter.from || r.from; S.filter.to = S.filter.to || r.to; } render(); return; }
      if (e.target.closest('[data-alert="open"]')) { showAlerts(true); return; }
      var gc = e.target.closest('[data-gridcur]');
      if (gc) { S.gridCur = gc.getAttribute('data-gridcur'); render(); return; }
      var pj = e.target.closest('tr[data-proj]');
      if (pj) { setProj(pj.getAttribute('data-proj')); window.scrollTo(0, 0); return; }
      var mt = e.target.closest('[data-metric]');
      if (mt) { S.metric[GRAN[S.tab]] = mt.getAttribute('data-metric'); render(); return; }
      var row = e.target.closest('tr[data-period]');
      if (row) { S.sel[GRAN[S.tab]] = row.getAttribute('data-period'); render(); var rp = $('.report'); if (rp) rp.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      var a = e.target.closest('[data-act]');
      if (!a) return;
      var act = a.getAttribute('data-act');
      if (act === 'stepPeriod') {
        var g = GRAN[S.tab], ps = S._periods || [], i = ps.indexOf(S.sel[g]) + (+a.getAttribute('data-dir'));
        if (i >= 0 && i < ps.length) { S.sel[g] = ps[i]; render(); }
      } else if (act === 'exportPeriods' && S._export) {
        downloadCSV(S._export);
      } else if (act === 'exportGrid' && S._grid) {
        downloadCSV(S._grid);
      } else if (act === 'pick') pickFile(a.getAttribute('data-kind'));
      else if (act === 'publish') publish();
      else if (act === 'goPublish') { S.tab = 'uploads'; render(); var b = $('[data-act="publish"]'); if (b) b.scrollIntoView({ block: 'center' }); }
      else if (act === 'download') { var out = clone(S.data); out.updatedAt = new Date().toISOString(); download('data.json', JSON.stringify(out)); }
      else if (act === 'discard') {
        if (!window.confirm('Discard all unpublished changes on this browser?')) return;
        store.del('gcc.draft'); S.data = S.published ? clone(S.published) : normalise(null); S.uploadMsg = {}; render();
      } else if (act === 'delEntry') {
        var id = a.closest('tr').getAttribute('data-id');
        S.data.manual = S.data.manual.filter(function (x) { return String(x.id) !== id; }); saveDraft(); render();
      } else if (act === 'resetPlan') {
        var rp = C.projectById(S.data, S.proj); if (rp) { rp.plan = C.emptyPlan(); saveDraft(); render(); }
      } else if (act === 'addProject') {
        var an = ($('#npName').value || '').trim(), ac = ($('#npCity').value || '').trim(), ak = ($('#npKw').value || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
        if (!an) { toast('Enter the project name.'); return; }
        var aid = C.slug(an + ' ' + ac);
        if (C.projectById(S.data, aid)) { toast('That project already exists.'); return; }
        if (!ak.length) ak = [C.campaignKey(an).replace(/-/g, ' ')];
        S.data.projects.push({ id: aid, name: an, city: ac, keywords: ak, plan: C.emptyPlan() });
        var mv = rematchCampaigns();
        saveDraft(); toast('Project added' + (mv ? ', ' + mv + ' campaign' + (mv > 1 ? 's' : '') + ' matched' : '') + '. Re-upload the CRM file to pick up its leads, then publish.'); render();
      } else if (act === 'rematch') {
        var n = rematchCampaigns();
        saveDraft(); toast(n ? n + ' campaign' + (n > 1 ? 's' : '') + ' moved to a different project.' : 'No campaign changed project.'); render();
      }
    });
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'fFrom' || t.id === 'fTo') { S.filter.preset = 'custom'; S.filter.from = $('#fFrom').value; S.filter.to = $('#fTo').value; if (S.filter.from && S.filter.to && S.filter.from > S.filter.to) { var x = S.filter.from; S.filter.from = S.filter.to; S.filter.to = x; } render(); return; }
      if (t.id === 'fCh') { S.filter.ch = t.value; render(); return; }
      if (t.id === 'projSel') { setProj(t.value); return; }
      if (t.id === 'pSel') { S.sel[GRAN[S.tab]] = t.value; render(); return; }
      if (t.matches('[data-edit]')) {
        var id = t.closest('tr').getAttribute('data-id'), k = t.getAttribute('data-edit');
        S.data.manual.forEach(function (m) { if (String(m.id) === id) m[k] = k === 'note' ? t.value : Math.max(0, Math.round(+t.value || 0)); });
        saveDraft(); return;
      }
      var curP = C.projectById(S.data, S.proj);
      if (t.matches('[data-target]') && curP) {
        var p = t.getAttribute('data-target').split('|');
        curP.plan.rows[p[0]][p[1]] = Math.max(0, +t.value || 0); saveDraft(); render(); return;
      }
      if (t.matches('[data-plan]') && curP) {
        var key = t.getAttribute('data-plan'), pl = curP.plan;
        if (t.value) pl[key] = t.value;
        if (pl.end < pl.start) { var y = pl.start; pl.start = pl.end; pl.end = y; }
        saveDraft(); render(); return;
      }
      if (t.matches('[data-alertrule]')) {
        var ak = t.getAttribute('data-alertrule'), av = +t.value;
        if (!(av >= 0)) { toast('Enter a number.'); render(); return; }
        S.data.settings.alerts = Object.assign({}, S.data.settings.alerts || {}); S.data.settings.alerts[ak] = av;
        saveDraft(); updateAlertBtn(); toast('Alert rule saved. Publish so the view-only login uses it too.'); return;
      }
      if (t.matches('[data-kw]')) {
        var kp = C.projectById(S.data, t.getAttribute('data-kw'));
        if (kp) kp.keywords = t.value.split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
        saveDraft(); toast('Keywords saved. Click "Re-match campaigns now" to apply them to campaigns.'); return;
      }
      if (t.matches('[data-camp]')) {
        var cc = S.data.campaigns[t.getAttribute('data-camp')];
        if (cc) { cc.p = t.value; cc.pFixed = true; }
        saveDraft(); toast('Campaign moved.'); render(); return;
      }
      if (t.matches('[data-map]')) { S.data.settings.mapping[t.getAttribute('data-map')] = t.value; saveDraft(); toast('Mapping saved.'); render(); return; }
      if (t.matches('[data-setting]')) {
        var sk = t.getAttribute('data-setting');
        if (t.type === 'checkbox') S.data.settings[sk] = t.checked;
        else if (sk === 'aedRate') { var rv = +t.value; if (!(rv > 0)) { toast('Enter a rate above 0.'); render(); return; } S.data.settings.aedRate = rv; }
        else S.data.settings[sk] = t.value.trim();
        saveDraft(); toast('Setting saved.'); render();
      }
    });
    document.addEventListener('submit', function (e) {
      if (e.target.id !== 'entryForm') return;
      e.preventDefault();
      var f = new FormData(e.target);
      var d = f.get('d'), ch = f.get('ch'), pid = f.get('p');
      if (!d || !pid) return;
      var rec = { d: d, p: pid, ch: ch, sv: Math.max(0, Math.round(+f.get('sv') || 0)), eoi: Math.max(0, Math.round(+f.get('eoi') || 0)), bk: Math.max(0, Math.round(+f.get('bk') || 0)), note: String(f.get('note') || '').trim() };
      var ex = S.data.manual.filter(function (m) { return m.d === d && m.ch === ch && m.p === pid; })[0];
      if (ex) { Object.assign(ex, rec); toast('Updated ' + C.fmtDay(d) + ', ' + projName(pid) + ', ' + CH[ch].label + '.'); }
      else { rec.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); S.data.manual.push(rec); toast('Saved ' + C.fmtDay(d) + ', ' + projName(pid) + ', ' + CH[ch].label + '.'); }
      saveDraft(); render();
    });
    ['dragover', 'drop'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var z = e.target.closest && e.target.closest('[data-drop]');
        if (!z) { if (ev === 'drop' || ev === 'dragover') e.preventDefault(); return; }
        e.preventDefault();
        if (ev === 'dragover') { z.classList.add('over'); return; }
        z.classList.remove('over');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleFile(z.getAttribute('data-drop'), f);
      });
    });
    document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('[data-drop]'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
  }

  function init() {
    if (window.Chart) {
      window.Chart.defaults.font.family = '"IBM Plex Sans", system-ui, sans-serif';
      window.Chart.defaults.font.size = 12;
      window.Chart.defaults.color = '#6d6960';
    }
    bind();
    var role = store.get('gcc.role', true);
    if (role === 'admin' || role === 'client') start(role); else showLogin('');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__gcc = { S: S, sha256: sha256, render: render };
})();
