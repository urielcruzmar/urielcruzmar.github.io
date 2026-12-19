/* Portfolio Editor — the portfolio rendered as a game-engine editor.
   Content is read live from ../index.html, so there is a single source of truth.
   Panels: World Outliner, Level Viewport (3D), BP_Career (blueprint graph), Document, Details,
   Content Browser, Output Log and a console. "Play" runs a Traversal Sense demo (pie.js). */
(function () {
  'use strict';

  /* ───────────── helpers ───────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function slug(s) { return String(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
  function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function txt(n) { return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var state = {
    actors: [], byId: {}, folders: [], selected: null, hover: null, expanded: {},
    viewmode: 'lit', statFps: false, statUnit: false, debug: false, gizmo: 'select',
    tab: 'viewport', btab: 'content', pie: false, doc: null, email: 'urielcruz@proton.me',
    fps: 60, frameMs: 16.7, gameMs: 0.5, drawMs: 1
  };

  /* ───────────── log / status / toast ───────────── */
  var logEl = $('#log'), frameNo = 0;
  function log(cat, msg, lvl) {
    var d = new Date();
    var ts = d.getFullYear() + '.' + pad(d.getMonth() + 1, 2) + '.' + pad(d.getDate(), 2) + '-' + pad(d.getHours(), 2) + '.' + pad(d.getMinutes(), 2) + '.' + pad(d.getSeconds(), 2) + ':' + pad(d.getMilliseconds(), 3);
    var line = el('div', 'forbid ll ' + (lvl || ''));
    line.className = 'll ' + (lvl || '');
    var prefix = lvl === 'warn' ? 'Warning: ' : (lvl === 'err' ? 'Error: ' : '');
    line.innerHTML = '<span class="ts">[' + ts + '][' + pad(frameNo++ % 1000, 3) + ']</span><span class="cat">' + esc(cat) + ': </span>' + prefix + esc(msg);
    logEl.appendChild(line);
    while (logEl.children.length > 500) logEl.removeChild(logEl.firstChild);
    var pane = $('#bpane-log');
    pane.scrollTop = pane.scrollHeight;
  }
  var statusT = 0;
  function status(msg) {
    $('#status-msg').textContent = msg;
    clearTimeout(statusT);
    statusT = setTimeout(function () { $('#status-msg').textContent = 'Ready'; }, 4000);
  }
  function toast(title, body) {
    var t = el('div', 'toast', '<b>' + esc(title) + '</b>' + esc(body || ''));
    $('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 3800);
  }

  /* ───────────── data model ───────────── */
  var FOLDERS = [
    { id: 'about', label: 'About', color: '#4fd1c5' },
    { id: 'experience', label: 'Experience', color: '#f0a35e' },
    { id: 'skills', label: 'Skills', color: '#6fa0ff' },
    { id: 'projects', label: 'Projects', color: '#ef6a7e' },
    { id: 'credentials', label: 'Credentials', color: '#b38cf0' },
    { id: 'contact', label: 'Contact', color: '#e8c14a' },
    { id: 'misc', label: 'Misc', color: '#8a94a6' }
  ];

  function techOf(projectLine) {
    var parts = String(projectLine).split(' · ');
    if (parts.length < 2) return [];
    return parts[parts.length - 1].split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function fixSrc(src) { return /^(https?:|data:|\/)/.test(src || '') ? src : (src ? '../' + src : ''); }
  function addActor(o) {
    o.id = slug(o.name);
    o.tags = o.tags || []; o.links = o.links || []; o.fields = o.fields || [];
    o.x = o.x || 0; o.y = o.y || 0; o.w = o.w || 2; o.d = o.d || 2; o.h = o.h || 2;
    state.actors.push(o); state.byId[o.id] = o;
    return o;
  }

  function buildFromDoc(doc) {
    var $d = function (s) { return $(s, doc); }, $$d = function (s) { return $$(s, doc); };

    /* About */
    var heroName = txt($d('.hero-name')) || 'Uriel Cruz', heroRole = txt($d('.hero-role'));
    var metas = $$d('#hero .hero-meta-item').map(txt);
    var heroDesc = txt($d('#hero .hero-desc'));
    var aboutTexts = $$d('#about .about-text').map(txt);
    var focus = $$d('#about .focus-tag').map(txt);
    var langs = $$d('#about .lang-row').map(function (r) { return [txt($('.lang-name', r)), txt($('.lang-level', r))]; });
    var stats = $$d('#about .stat').map(function (s) { return [txt($('.stat-label', s)), txt($('.stat-num', s))]; });
    var mailEl = $d('#contact .btn-primary') || $d('.hero-cta .btn-primary');
    if (mailEl && /^mailto:/.test(mailEl.getAttribute('href') || '')) state.email = mailEl.getAttribute('href').replace('mailto:', '');
    addActor({
      name: 'Uriel_Cruz', cls: 'BP_Character_C', folder: 'about', icon: 'UC', x: -10, y: -2, w: 2, d: 2, h: 4.5,
      fields: [['Display Name', heroName], ['Role', heroRole], ['Location', metas[0] || 'Spain'], ['Email', state.email]].concat(stats.map(function (s) { return [s[0], s[1]]; })),
      tags: focus,
      doc: { title: heroName, sub: heroRole, blocks: [
        { t: 'p', x: heroDesc },
        { t: 'h2', x: 'About' }
      ].concat(aboutTexts.map(function (p) { return { t: 'p', x: p }; })).concat([
        { t: 'h2', x: 'Core focus' }, { t: 'tags', items: focus },
        { t: 'h2', x: 'Languages' }, { t: 'kv', rows: langs }
      ]) }
    });

    /* Experience (DOM order is newest first) */
    var jobs = [];
    $$d('#experience .exp-item').forEach(function (it) {
      if ($('.bg-block', it)) {
        var rows = $$('.bg-row', it).map(function (r) { return [txt($('.bg-row-left b', r)) + ' — ' + txt($('.bg-row-left span', r)), txt($('.bg-row-right', r))]; });
        jobs.push({ early: true, name: 'Early_Background', period: txt($('.exp-date', it)), rows: rows });
        return;
      }
      var comp = it.querySelector('.exp-company'), cc = comp.cloneNode(true);
      $$('.exp-badge', cc).forEach(function (b) { b.remove(); });
      var roles = $$('.exp-role-block', it).map(function (rb) {
        return { title: txt($('.exp-role-title', rb)), date: txt($('.exp-role-date', rb)), bullets: $$('.exp-bullets li', rb).map(txt), project: txt($('.exp-project', rb)), video: ($('.exp-video', rb) || {}).href };
      });
      jobs.push({ name: txt(cc), period: txt($('.exp-date', it)), loc: txt($('.exp-location', it)), current: it.classList.contains('is-current'), roles: roles, link: ($('.exp-company a', it) || {}).href });
    });
    jobs.forEach(function (j) {
      var bl = [];
      if (j.early) {
        bl.push({ t: 'kv', rows: j.rows });
        addActor({ name: j.name, cls: 'BP_EarlyCareer_C', folder: 'experience', job: j,
          fields: [['Period', j.period], ['Entries', String(j.rows.length)]], tags: ['Java', 'SQL', 'Web'],
          doc: { title: 'Early background', sub: 'Before games: software & web development', blocks: bl }, h: 1.6 });
        return;
      }
      var techs = [];
      j.roles.forEach(function (r) {
        bl.push({ t: 'h2', x: r.title + (r.date ? ' · ' + r.date : '') });
        bl.push({ t: 'ul', items: r.bullets });
        if (r.project) bl.push({ t: 'p', x: r.project });
        techOf(r.project).forEach(function (t) { if (techs.indexOf(t) < 0) techs.push(t); });
        if (r.video) bl.push({ t: 'links', items: [{ label: 'Watch trailer', href: r.video }] });
      });
      j.techs = techs;
      var bullets = j.roles.reduce(function (n, r) { return n + r.bullets.length; }, 0);
      addActor({
        name: slug(j.name), display: j.name, cls: j.current ? 'BP_CurrentRole_C' : 'BP_Employment_C', folder: 'experience', job: j,
        h: clamp(1.4 + bullets * 0.42, 1.6, 5.2), current: j.current,
        fields: [['Company', j.name], ['Period', j.period], ['Location', j.loc || '—'], ['Role', j.roles[0] ? j.roles[0].title : '—']],
        tags: techs, links: j.link ? [{ label: 'Open website', href: j.link }] : [],
        doc: { title: j.name, sub: j.period + (j.loc ? ' · ' + j.loc : ''), blocks: bl }
      });
    });

    /* Skills */
    $$d('#skills .skill-card').forEach(function (c) {
      var title = txt($('.skill-card-title', c)), tags = $$('.skill-tag', c).map(txt);
      addActor({ name: 'Skill_' + slug(title), display: title, cls: 'DA_SkillGroup', folder: 'skills', h: 1.2 + tags.length * 0.22,
        fields: [['Group', title], ['Count', String(tags.length)]], tags: tags,
        doc: { title: title, sub: 'Skill group', blocks: [{ t: 'tags', items: tags }] } });
    });

    /* Projects */
    var plug = $d('#projects .plugin-card');
    if (plug) {
      var feats = $$('.plugin-features li', plug).map(txt), ptags = $$('.tech-tag', plug).map(txt);
      var plink = ($('.plugin-link', plug) || {}).href;
      addActor({ name: slug(txt($('.plugin-name', plug))), display: txt($('.plugin-name', plug)), cls: 'BP_Plugin_C', folder: 'projects', h: 4.2, w: 2.6, d: 2.6,
        img: fixSrc((plug.querySelector('img') || {}).getAttribute && plug.querySelector('img').getAttribute('src')),
        fields: [['Status', txt($('.plugin-status', plug))], ['Engine', txt($('.plugin-engine', plug))], ['Type', 'Plugin']], tags: ptags,
        links: plink ? [{ label: 'View on Fab', href: plink }] : [],
        doc: { title: txt($('.plugin-name', plug)), sub: txt($('.plugin-status', plug)) + ' · ' + txt($('.plugin-engine', plug)),
          blocks: [{ t: 'img', src: fixSrc(plug.querySelector('img').getAttribute('src')) }, { t: 'p', x: txt($('.plugin-tagline', plug)) }, { t: 'ul', items: feats }, { t: 'tags', items: ptags }]
            .concat(plink ? [{ t: 'links', items: [{ label: 'View on Fab', href: plink }] }] : []) } });
    }
    $$d('#projects .project-card').forEach(function (c) {
      var name = txt($('.project-name', c)).replace(/[↗]/g, '').trim(), tags = $$('.tech-tag', c).map(txt), href = c.getAttribute('href');
      var img = fixSrc(($('img', c) || { getAttribute: function () { return ''; } }).getAttribute('src'));
      addActor({ name: slug(name), display: name, cls: 'BP_Project_C', folder: 'projects', h: 2.6, img: img,
        fields: [['Category', txt($('.project-cat', c))], ['Engine', tags[0] || '—']], tags: tags, links: href ? [{ label: 'Open', href: href }] : [],
        doc: { title: name, sub: txt($('.project-cat', c)), blocks: [{ t: 'img', src: img }, { t: 'p', x: txt($('.project-desc', c)) }, { t: 'tags', items: tags }]
          .concat(href ? [{ t: 'links', items: [{ label: 'Open project page', href: href }] }] : []) } });
    });

    /* Credentials */
    $$d('#credentials .cred-grid > div').forEach(function (col) {
      var labels = $$('.about-focus-label', col);
      labels.forEach(function (lb) {
        var list = lb.nextElementSibling;
        if (!list || !list.classList.contains('cred-list')) return;
        var items = $$('.cred-row-text', list).map(txt), lab = txt(lb);
        addActor({ name: 'Cred_' + slug(lab), display: lab, cls: 'DA_Credentials', folder: 'credentials', h: 1.4 + items.length * 0.3,
          fields: [['Category', lab], ['Entries', String(items.length)]], tags: [],
          doc: { title: lab, sub: 'Credentials', blocks: [{ t: 'ul', items: items }] } });
      });
    });

    /* Contact */
    var links = $$d('#contact .contact-link').map(function (a) { return { label: txt(a).replace(/^↗\s*/, ''), href: a.getAttribute('href') }; });
    addActor({ name: 'ContactPoint', cls: 'BP_Contact_C', folder: 'contact', h: 5.5, w: 2.4, d: 2.4,
      fields: [['Email', state.email], ['Open to', 'Collaborations, contract work, offers']], tags: [], links: [{ label: 'Email me', href: 'mailto:' + state.email }].concat(links),
      doc: { title: 'Contact', sub: 'Open to collaborations, contract work and offers', blocks: [
        { t: 'kv', rows: [['Email', state.email]] }, { t: 'links', items: [{ label: 'Email me', href: 'mailto:' + state.email }].concat(links) } ] } });

    addActor({ name: 'PlayerStart', cls: 'PlayerStart', folder: 'misc', x: 0, y: 7, w: 1.2, d: 1.2, h: 0.5, icon: '▶',
      fields: [['Tip', 'Press the Play button'], ['Console', 'Press ~ and type help']], tags: ['Start here'],
      doc: { title: 'PlayerStart', sub: 'Where the journey begins', blocks: [
        { t: 'p', x: 'This portfolio is an editor. Click actors in the viewport or the outliner, press Play to try the Traversal Sense demo, or open the console with the ~ key and type help.' }] } });
  }

  function buildFallback() {
    state.email = 'urielcruz@proton.me';
    addActor({ name: 'Uriel_Cruz', cls: 'BP_Character_C', folder: 'about', x: -10, y: -2, w: 2, d: 2, h: 4.5,
      fields: [['Role', 'Technical Designer, Unreal Engine 5'], ['Email', state.email]], tags: ['Unreal Engine 5', 'C++', 'Blueprints', 'GAS'],
      doc: { title: 'Uriel Cruz', sub: 'Technical Designer, Unreal Engine 5', blocks: [
        { t: 'p', x: 'The full content could not be loaded because this page was opened without a web server. Open it from the site, or run a local server.' }] } });
    addActor({ name: 'PlayerStart', cls: 'PlayerStart', folder: 'misc', x: 0, y: 5, w: 1.2, d: 1.2, h: 0.5, icon: '▶',
      fields: [['Tip', 'Press the Play button']], tags: [], doc: { title: 'PlayerStart', sub: '', blocks: [{ t: 'p', x: 'Press Play to try the Traversal Sense demo.' }] } });
  }

  function layout() {
    var col = {}; FOLDERS.forEach(function (f) { col[f.id] = f.color; });
    state.actors.forEach(function (a) { a.color = col[a.folder] || '#8a94a6'; a.display = a.display || a.name; });
    var byFolder = {}; state.actors.forEach(function (a) { (byFolder[a.folder] = byFolder[a.folder] || []).push(a); });
    var exp = (byFolder.experience || []).slice().reverse();   // oldest first
    exp.forEach(function (a, i) { a.x = -8 + i * 3.4; a.y = -9; a.w = 2.3; a.d = 2.3; });
    (byFolder.skills || []).forEach(function (a, i) { a.x = -4.5 + (i % 3) * 3.4; a.y = 0.5 + Math.floor(i / 3) * 3.4; a.w = 2.3; a.d = 2.3; });
    (byFolder.projects || []).forEach(function (a, i) { a.x = -9 + i * 3.6; a.y = 10; a.w = a.w > 2.3 ? a.w : 2.4; a.d = a.d > 2.3 ? a.d : 2.4; });
    (byFolder.credentials || []).forEach(function (a, i) { a.x = 10; a.y = -3 + i * 3.4; a.w = 2.2; a.d = 2.2; });
    var c = (byFolder.contact || [])[0]; if (c) { c.x = 12.5; c.y = 10; }
    state.folders = FOLDERS.filter(function (f) { return byFolder[f.id]; }).map(function (f) { return { id: f.id, label: f.label, color: f.color, actors: byFolder[f.id] }; });
    state.folders.forEach(function (f) { if (state.expanded[f.id] == null) state.expanded[f.id] = true; });
  }

  /* ───────────── outliner ───────────── */
  var treeEl = $('#tree');
  function renderTree() {
    var q = norm($('#outliner-search').value);
    treeEl.innerHTML = '';
    var shown = 0;
    state.folders.forEach(function (f) {
      var acts = f.actors.filter(function (a) { return !q || norm(a.name + a.cls + f.label).indexOf(q) >= 0; });
      if (!acts.length) return;
      var open = q ? true : state.expanded[f.id];
      var fr = el('div', 'row folder', '<span class="caret">' + (open ? '▼' : '▶') + '</span><span class="ico folder">▣</span><span class="name">' + esc(f.label) + '</span><span class="cls">' + acts.length + '</span>');
      fr.setAttribute('role', 'treeitem');
      fr.addEventListener('click', function () { state.expanded[f.id] = !state.expanded[f.id]; renderTree(); });
      fr.addEventListener('dblclick', function () { openFolder(f.id); });
      treeEl.appendChild(fr);
      if (!open) return;
      acts.forEach(function (a) {
        shown++;
        var r = el('div', 'row indent1' + (state.selected === a ? ' sel' : ''), '<span class="ico" style="background:' + a.color + '"></span><span class="name">' + esc(a.display) + '</span><span class="cls">' + esc(a.cls) + '</span>');
        r.setAttribute('role', 'treeitem');
        r.dataset.id = a.id;
        r.addEventListener('click', function () { select(a, 'outliner'); });
        r.addEventListener('dblclick', function () { focusActor(a); openDoc(a); });
        treeEl.appendChild(r);
      });
    });
    $('#outliner-count').textContent = state.actors.length + ' actors' + (state.selected ? ' (1 selected)' : '');
  }
  $('#outliner-search').addEventListener('input', renderTree);

  /* ───────────── details ───────────── */
  var detailsEl = $('#details');
  function renderDetails() {
    var a = state.selected;
    if (!a) {
      detailsEl.innerHTML =
        '<div class="dsec"><h4>World Settings</h4>' +
        row('Project', 'Uriel Cruz — Portfolio') + row('Role', 'Technical Designer, UE5') + row('Actors', String(state.actors.length)) + row('Email', state.email) + '</div>' +
        '<div class="d-empty"><b>Nothing selected.</b><br>Click an actor in the viewport or the outliner.<br><br>Press <code>~</code> and try <code>help</code>, <code>open grip</code> or <code>play</code>.</div>';
      return;
    }
    var h = '<div class="dsec"><h4>Actor</h4>' + row('Name', a.display) + row('Class', a.cls) + row('Folder', (state.folders.filter(function (f) { return f.id === a.folder; })[0] || {}).label || a.folder) + '</div>';
    h += '<div class="dsec"><h4>Transform</h4>' + row('Location', a.x.toFixed(1) + ', ' + a.y.toFixed(1) + ', 0.0') + row('Scale', a.w.toFixed(1) + ' × ' + a.d.toFixed(1) + ' × ' + a.h.toFixed(1)) + '</div>';
    if (a.fields.length) h += '<div class="dsec"><h4>Portfolio</h4>' + a.fields.map(function (f) { return row(f[0], f[1]); }).join('') + '</div>';
    if (a.tags.length) h += '<div class="dsec"><h4>Tags</h4><div class="dtags">' + a.tags.map(function (t) { return '<span class="dtag">' + esc(t) + '</span>'; }).join('') + '</div></div>';
    h += '<div class="dact"><button class="dbtn primary" id="d-open">Open document</button><button class="dbtn" id="d-focus">Focus (F)</button>' +
      a.links.map(function (l) { return '<a class="dbtn" target="_blank" rel="noopener noreferrer" href="' + esc(l.href) + '">' + esc(l.label) + '</a>'; }).join('') + '</div>';
    detailsEl.innerHTML = h;
    $('#d-open').addEventListener('click', function () { openDoc(a); });
    $('#d-focus').addEventListener('click', function () { focusActor(a); });
  }
  function row(k, v) { return '<div class="drow"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span></div>'; }

  /* ───────────── document ───────────── */
  var docEl = $('#doc');
  function blocksHtml(blocks) {
    return blocks.map(function (b) {
      if (b.t === 'h2') return '<h2>' + esc(b.x) + '</h2>';
      if (b.t === 'p') return b.x ? '<p>' + esc(b.x) + '</p>' : '';
      if (b.t === 'ul') return '<ul>' + b.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
      if (b.t === 'tags') return '<div class="tags">' + b.items.map(function (i) { return '<span class="tag">' + esc(i) + '</span>'; }).join('') + '</div>';
      if (b.t === 'kv') return '<div class="kv">' + b.rows.map(function (r) { return '<span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span>'; }).join('') + '</div>';
      if (b.t === 'img') return b.src ? '<img src="' + esc(b.src) + '" alt="">' : '';
      if (b.t === 'links') return '<p>' + b.items.map(function (l) { return '<a target="_blank" rel="noopener noreferrer" href="' + esc(l.href) + '">' + esc(l.label) + '</a>'; }).join(' · ') + '</p>';
      return '';
    }).join('');
  }
  function openDoc(a) {
    state.doc = a;
    docEl.innerHTML = '<h1>' + esc(a.doc.title) + '</h1><div class="sub">' + esc(a.doc.sub || '') + '</div>' + blocksHtml(a.doc.blocks);
    docEl.scrollTop = 0;
    if (a !== state.selected) select(a, 'doc');
    setTab('document');
    log('LogPortfolio', 'Opened document: ' + a.display);
  }
  function openFolder(id) {
    var f = state.folders.filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    state.selected = null; renderTree(); renderDetails(); renderContent();
    var html = '<h1>' + esc(f.label) + '</h1><div class="sub">' + f.actors.length + ' actors in this folder</div>';
    f.actors.slice().sort(function (a, b) { return id === 'experience' ? b.x - a.x : 0; }).forEach(function (a) {
      html += '<div class="block"><h1 style="font-size:18px">' + esc(a.doc.title) + '</h1><div class="sub">' + esc(a.doc.sub || '') + '</div>' + blocksHtml(a.doc.blocks) + '</div>';
    });
    docEl.innerHTML = html; docEl.scrollTop = 0;
    setTab('document');
    log('LogPortfolio', 'Opened folder: ' + f.label);
  }

  /* ───────────── content browser ───────────── */
  var contentEl = $('#content');
  function renderContent() {
    contentEl.innerHTML = '';
    state.actors.forEach(function (a) {
      var t = el('div', 'tile' + (state.selected === a ? ' sel' : ''));
      var th = el('div', 'th' + (a.img ? '' : ' noimg'));
      if (a.img) th.style.backgroundImage = 'url("' + a.img + '")';
      else { th.style.background = 'linear-gradient(135deg,' + a.color + ',#222)'; th.textContent = a.icon || a.display.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase(); }
      t.appendChild(th);
      t.appendChild(el('div', 'tn', esc(a.display)));
      t.appendChild(el('div', 'tt', esc(a.cls)));
      t.addEventListener('click', function () { select(a, 'content'); });
      t.addEventListener('dblclick', function () { focusActor(a); openDoc(a); });
      contentEl.appendChild(t);
    });
  }

  /* ───────────── selection ───────────── */
  function select(a, from) {
    state.selected = a;
    renderTree(); renderDetails(); renderContent(); updateBlueprintHighlight();
    if (a) { log('LogEditor', 'Selected actor: ' + a.display + ' (' + a.cls + ')'); status('Selected ' + a.display); }
    var row = a && $('.row[data-id="' + a.id + '"]');
    if (row && from !== 'outliner') row.scrollIntoView({ block: 'nearest' });
  }

  /* ───────────── tabs ───────────── */
  function setTab(t) {
    state.tab = t;
    $$('#center-tabs .tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === t); });
    $$('.tabpane').forEach(function (p) { p.classList.toggle('active', p.id === 'pane-' + t); });
    if (t === 'blueprint') bpFit();
    if (t === 'viewport') resize();
  }
  $$('#center-tabs .tab').forEach(function (b) { b.addEventListener('click', function () { setTab(b.dataset.tab); }); });
  function setBTab(t) {
    state.btab = t;
    $$('#bottom-tabs .tab[data-btab]').forEach(function (b) { b.classList.toggle('active', b.dataset.btab === t); });
    $$('.bpane').forEach(function (p) { p.classList.toggle('active', p.id === 'bpane-' + t); });
    $('#bottom').classList.remove('collapsed');
  }
  $$('#bottom-tabs .tab[data-btab]').forEach(function (b) { b.addEventListener('click', function () { setBTab(b.dataset.btab); }); });
  $('#log-clear').addEventListener('click', function () { logEl.innerHTML = ''; });
  $('#drawer-btn').addEventListener('click', function () { $('#bottom').classList.toggle('collapsed'); setTimeout(resize, 150); });

  /* ───────────── blueprint ───────────── */
  var bp = { tx: 20, ty: 20, s: 1, nodes: {} };
  var bpWrap = $('#bp-wrap'), bpWorld = $('#bp-world');
  function applyBp() { bpWorld.style.transform = 'translate(' + bp.tx + 'px,' + bp.ty + 'px) scale(' + bp.s + ')'; }
  function buildBlueprint() {
    bpWorld.innerHTML = '';
    var NW = 270, SP = 390, Y = 120, wires = [];
    var jobs = state.actors.filter(function (a) { return a.folder === 'experience'; }).sort(function (a, b) { return a.x - b.x; });
    var wireSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    wireSvg.setAttribute('class', 'bp-wires'); wireSvg.setAttribute('width', 4000); wireSvg.setAttribute('height', 700);
    bpWorld.appendChild(wireSvg);

    function pinRow(cls, name, val, side) {
      return '<div class="pin ' + cls + (side === 'out' ? ' out' : '') + '"><span class="pdot"></span><span class="pname">' + esc(name) + '</span>' + (val != null ? '<span class="pval">' + esc(val) + '</span>' : '') + '</div>';
    }
    var start = el('div', 'node event');
    start.style.cssText = 'left:30px;top:' + Y + 'px;width:210px';
    start.innerHTML = '<div class="nh">Event BeginPlay<small>career</small></div><div class="pin exec out"><span class="pname">then</span><span class="pdot"></span></div>';
    bpWorld.appendChild(start);
    var prevOut = { x: 30 + 210 - 14.5, y: Y + 39 };

    jobs.forEach(function (a, i) {
      var x = 300 + i * SP, y = Y, job = a.job || {}, role = (job.roles && job.roles[0]) || {};
      var n = el('div', 'node ' + (a.current ? 'cur' : 'func'));
      n.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + NW + 'px';
      n.dataset.id = a.id;
      n.innerHTML = '<div class="nh">' + esc(a.current ? 'Set Current Role' : 'Work At') + '<small>' + esc(a.display.length > 22 ? a.display.slice(0, 21) + '…' : a.display) + '</small></div>' +
        '<div class="pin exec" style="justify-content:space-between"><span style="display:flex;gap:7px;align-items:center"><span class="pdot"></span></span><span style="display:flex;gap:7px;align-items:center"><span class="pname">then</span><span class="pdot"></span></span></div>' +
        pinRow('str', 'Company', job.early ? 'Early career' : job.name) +
        pinRow('str', 'Role', job.early ? 'Software & Web Dev' : role.title) +
        pinRow('str', 'Period', job.period) +
        pinRow('arr', 'Tech', (a.tags.length ? a.tags.length + ' items' : '—'));
      n.addEventListener('click', function (e) { e.stopPropagation(); select(a, 'bp'); });
      bpWorld.appendChild(n);
      bp.nodes[a.id] = n;
      wires.push({ x1: prevOut.x, y1: prevOut.y, x2: x + 14.5, y2: y + 39, c: '#ffffff', w: 2.5 });
      prevOut = { x: x + NW - 14.5, y: y + 39 };
      if (a.tags.length) {
        var ay = y + 215, ax = x - 150, AW = 150;
        var an = el('div', 'node arr');
        an.style.cssText = 'left:' + ax + 'px;top:' + ay + 'px;width:' + AW + 'px';
        an.innerHTML = '<div class="nh">Make Array<small>String</small></div>' + a.tags.slice(0, 7).map(function (t, k) { return '<div class="pin str"><span class="pdot"></span><span class="pval" style="max-width:110px">' + esc(t) + '</span></div>'; }).join('') +
          '<div class="pin arr out"><span class="pname">Array</span><span class="pdot"></span></div>';
        bpWorld.appendChild(an);
        var rows = Math.min(a.tags.length, 7);
        wires.push({ x1: ax + AW - 14.5, y1: ay + 28 + rows * 21 + 12, x2: x + 14.5, y2: y + 28 + 21 * 4 + 22, c: '#8a6dff', w: 2 });
      }
    });
    var endX = 300 + jobs.length * SP;
    var end = el('div', 'node func');
    end.style.cssText = 'left:' + endX + 'px;top:' + Y + 'px;width:250px';
    end.innerHTML = '<div class="nh">Print String<small>now</small></div><div class="pin exec" style="justify-content:space-between"><span class="pdot"></span><span class="pname"></span></div><div class="pin str"><span class="pdot"></span><span class="pname">In String</span><span class="pval" style="max-width:120px">Open to collaborations</span></div>';
    bpWorld.appendChild(end);
    wires.push({ x1: prevOut.x, y1: prevOut.y, x2: endX + 14.5, y2: Y + 39, c: '#ffffff', w: 2.5 });

    wireSvg.innerHTML = wires.map(function (w) {
      var dx = Math.max(40, Math.abs(w.x2 - w.x1) * 0.5);
      return '<path d="M' + w.x1 + ' ' + w.y1 + ' C ' + (w.x1 + dx) + ' ' + w.y1 + ', ' + (w.x2 - dx) + ' ' + w.y2 + ', ' + w.x2 + ' ' + w.y2 + '" fill="none" stroke="' + w.c + '" stroke-width="' + w.w + '" stroke-linecap="round"/>';
    }).join('');
    bp.width = endX + 300;
  }
  function bpFit() {
    var r = bpWrap.getBoundingClientRect();
    if (!r.width || !bp.width) return;
    bp.s = 0.85;
    bp.tx = 20; bp.ty = Math.max(20, (r.height - 460 * bp.s) / 2);
    applyBp();
  }
  function updateBlueprintHighlight() {
    Object.keys(bp.nodes).forEach(function (id) { bp.nodes[id].classList.toggle('hl', !!state.selected && state.selected.id === id); });
  }
  (function () {
    var drag = null;
    bpWrap.addEventListener('pointerdown', function (e) { if (e.target.closest('.node')) return; drag = { x: e.clientX, y: e.clientY, tx: bp.tx, ty: bp.ty }; bpWrap.classList.add('dragging'); bpWrap.setPointerCapture(e.pointerId); });
    bpWrap.addEventListener('pointermove', function (e) { if (!drag) return; bp.tx = drag.tx + e.clientX - drag.x; bp.ty = drag.ty + e.clientY - drag.y; applyBp(); });
    bpWrap.addEventListener('pointerup', function () { drag = null; bpWrap.classList.remove('dragging'); });
    bpWrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = bpWrap.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      var ns = clamp(bp.s * (e.deltaY < 0 ? 1.1 : 0.9), 0.3, 1.8);
      bp.tx = mx - (mx - bp.tx) * ns / bp.s; bp.ty = my - (my - bp.ty) * ns / bp.s; bp.s = ns; applyBp();
    }, { passive: false });
  })();

  /* ───────────── viewport (3D) ───────────── */
  var vp = $('#vp'), g = vp.getContext('2d'), W = 0, H = 0, dpr = 1;
  var cam = { yaw: -0.62, pitch: 0.58, zoom: 16, px: 0, py: -10, gx: null, gy: null };
  var faceCache = [];
  function resize() {
    var r = vp.parentNode.getBoundingClientRect();
    if (!r.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.round(r.width); H = Math.round(r.height);
    vp.width = W * dpr; vp.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(vp.parentNode); else window.addEventListener('resize', resize);

  function proj(x, y, z) {
    var c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
    var rx = x * c - y * s, ry = x * s + y * c;
    return { x: W / 2 + cam.px + rx * cam.zoom, y: H * 0.56 + cam.py + (ry * Math.sin(cam.pitch) - z * Math.cos(cam.pitch)) * cam.zoom, d: ry };
  }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function shade(c, f, a) { var h = hex(c); return 'rgba(' + Math.round(clamp(h[0] * f, 0, 255)) + ',' + Math.round(clamp(h[1] * f, 0, 255)) + ',' + Math.round(clamp(h[2] * f, 0, 255)) + ',' + (a == null ? 1 : a) + ')'; }
  function poly(pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); }
  function inPoly(pts, x, y) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      if (((pts[i].y > y) !== (pts[j].y > y)) && (x < (pts[j].x - pts[i].x) * (y - pts[i].y) / (pts[j].y - pts[i].y) + pts[i].x)) inside = !inside;
    }
    return inside;
  }

  function drawActor(a, t) {
    var hw = a.w / 2, hd = a.d / 2, bob = a.current ? Math.sin(t / 500) * 0.12 : 0;
    var z0 = bob, h = a.h + bob;
    var cs = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (p) { return [a.x + p[0], a.y + p[1]]; });
    var bt = cs.map(function (p) { return proj(p[0], p[1], z0); }), tp = cs.map(function (p) { return proj(p[0], p[1], h); });
    var sel = state.selected === a, hov = state.hover === a, vm = state.viewmode;
    var c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), faces = [];
    var base = a.color;
    function stroke(pts, col, w) { poly(pts); g.strokeStyle = col; g.lineWidth = w || 1; g.stroke(); }
    var sides = [];
    for (var i = 0; i < 4; i++) {
      var j = (i + 1) % 4, ex = cs[j][0] - cs[i][0], ey = cs[j][1] - cs[i][1], len = Math.sqrt(ex * ex + ey * ey);
      var nx = ey / len, ny = -ex / len;
      var nry = nx * s + ny * c, nrx = nx * c - ny * s;
      sides.push({ pts: [bt[i], bt[j], tp[j], tp[i]], vis: nry > 0, b: clamp(0.62 + 0.3 * nry - 0.18 * nrx, 0.35, 1.05) });
    }
    if (vm === 'wireframe') {
      g.lineWidth = 1; g.strokeStyle = shade(base, 1.1, sel ? 1 : 0.8);
      poly(tp); g.stroke(); poly(bt); g.stroke();
      for (var k = 0; k < 4; k++) { g.beginPath(); g.moveTo(bt[k].x, bt[k].y); g.lineTo(tp[k].x, tp[k].y); g.stroke(); }
    } else if (vm === 'collision') {
      sides.forEach(function (sd) { if (sd.vis) { poly(sd.pts); g.fillStyle = 'rgba(60,200,120,.14)'; g.fill(); } });
      poly(tp); g.fillStyle = 'rgba(60,200,120,.2)'; g.fill();
      g.strokeStyle = 'rgba(80,230,140,.9)'; g.lineWidth = 1.2; poly(tp); g.stroke(); poly(bt); g.stroke();
      for (var m = 0; m < 4; m++) { g.beginPath(); g.moveTo(bt[m].x, bt[m].y); g.lineTo(tp[m].x, tp[m].y); g.stroke(); }
    } else {
      sides.forEach(function (sd) {
        if (!sd.vis) return;
        poly(sd.pts); g.fillStyle = vm === 'unlit' ? shade(base, 0.9) : shade(base, sd.b * 0.85); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.stroke();
      });
      poly(tp); g.fillStyle = vm === 'unlit' ? shade(base, 0.9) : shade(base, 1.12); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke();
      if (a.current) { poly(tp); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.stroke(); }
    }
    faces.push({ pts: tp, a: a });
    sides.forEach(function (sd) { if (sd.vis) faces.push({ pts: sd.pts, a: a }); });
    if (sel || hov) {
      var all = [tp[0], tp[1], tp[2], tp[3]];
      g.strokeStyle = sel ? '#f0a03c' : 'rgba(255,255,255,.6)'; g.lineWidth = sel ? 2.4 : 1.4;
      poly(tp); g.stroke();
      sides.forEach(function (sd) { if (sd.vis) { poly(sd.pts); g.stroke(); } });
    }
    return faces;
  }

  function drawGizmo(a) {
    var cx = a.x, cy = a.y, cz = a.h / 2, o = proj(cx, cy, cz), L = 2.6;
    var axes = [[1, 0, 0, '#e5484d'], [0, 1, 0, '#44c767'], [0, 0, 1, '#3b82f6']];
    g.lineWidth = 2.5;
    axes.forEach(function (ax) {
      var e = proj(cx + ax[0] * L, cy + ax[1] * L, cz + ax[2] * L);
      g.strokeStyle = ax[3]; g.fillStyle = ax[3];
      if (state.gizmo === 'rotate') {
        g.beginPath();
        for (var k = 0; k <= 32; k++) {
          var ang = k / 32 * Math.PI * 2, r = 1.9, px, py, pz;
          if (ax[2]) { px = cx + Math.cos(ang) * r; py = cy + Math.sin(ang) * r; pz = cz; }
          else if (ax[0]) { px = cx; py = cy + Math.cos(ang) * r; pz = cz + Math.sin(ang) * r; }
          else { px = cx + Math.cos(ang) * r; py = cy; pz = cz + Math.sin(ang) * r; }
          var q = proj(px, py, pz); if (k) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y);
        }
        g.stroke();
      } else {
        g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(e.x, e.y); g.stroke();
        if (state.gizmo === 'scale') g.fillRect(e.x - 4, e.y - 4, 8, 8);
        else { var an = Math.atan2(e.y - o.y, e.x - o.x); g.beginPath(); g.moveTo(e.x + Math.cos(an) * 9, e.y + Math.sin(an) * 9); g.lineTo(e.x + Math.cos(an + 2.5) * 7, e.y + Math.sin(an + 2.5) * 7); g.lineTo(e.x + Math.cos(an - 2.5) * 7, e.y + Math.sin(an - 2.5) * 7); g.closePath(); g.fill(); }
      }
    });
  }

  function renderViewport(t) {
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d1118'); sky.addColorStop(1, '#161d28');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    /* floor */
    var R = 18, fl = [proj(-R, -R, 0), proj(R, -R, 0), proj(R, R, 0), proj(-R, R, 0)];
    poly(fl); g.fillStyle = state.viewmode === 'wireframe' ? 'rgba(0,0,0,0)' : 'rgba(40,50,66,.55)'; g.fill();
    g.lineWidth = 1;
    for (var i = -R; i <= R; i += 2) {
      var a1 = proj(i, -R, 0), a2 = proj(i, R, 0), b1 = proj(-R, i, 0), b2 = proj(R, i, 0);
      g.strokeStyle = i === 0 ? 'rgba(68,199,103,.5)' : 'rgba(255,255,255,' + (i % 4 === 0 ? 0.1 : 0.05) + ')';
      g.beginPath(); g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y); g.stroke();
      g.strokeStyle = i === 0 ? 'rgba(229,72,77,.5)' : 'rgba(255,255,255,' + (i % 4 === 0 ? 0.1 : 0.05) + ')';
      g.beginPath(); g.moveTo(b1.x, b1.y); g.lineTo(b2.x, b2.y); g.stroke();
    }
    /* actors sorted far to near */
    var order = state.actors.slice().sort(function (a, b) { return proj(a.x, a.y, 0).d - proj(b.x, b.y, 0).d; });
    faceCache = [];
    order.forEach(function (a) { faceCache.push.apply(faceCache, drawActor(a, t)); });
    /* labels */
    g.font = '11px "Segoe UI",Arial,sans-serif'; g.textAlign = 'center';
    if (cam.zoom > 11) order.forEach(function (a) {
      var p = proj(a.x, a.y, a.h + 0.5), sel = state.selected === a, label = a.display;
      var wd = g.measureText(label).width + 12;
      g.fillStyle = sel ? 'rgba(240,160,60,.95)' : 'rgba(10,12,16,.78)';
      g.fillRect(p.x - wd / 2, p.y - 15, wd, 17);
      g.fillStyle = sel ? '#111' : '#e8e8e8'; g.fillText(label, p.x, p.y - 2);
    });
    if (state.selected && state.gizmo !== 'select') drawGizmo(state.selected);
  }

  function drawStats() {
    if (!state.statFps && !state.statUnit) return;
    var lines = [];
    if (state.statFps) lines.push('FPS: ' + state.fps.toFixed(1));
    if (state.statUnit) lines.push('Frame: ' + state.frameMs.toFixed(2) + ' ms', 'Game:  ' + state.gameMs.toFixed(2) + ' ms', 'Draw:  ' + state.drawMs.toFixed(2) + ' ms', 'Actors: ' + state.actors.length);
    g.font = '12px "Cascadia Mono",Consolas,monospace'; g.textAlign = 'left';
    var y0 = state.pie ? 130 : 12 + 14, x0 = W - 160;
    if (state.pie) y0 = H - 14 - lines.length * 16;
    g.fillStyle = 'rgba(8,10,14,.7)'; g.fillRect(x0 - 8, y0 - 14, 150, lines.length * 16 + 8);
    lines.forEach(function (ln, i) { g.fillStyle = '#7ddf94'; g.fillText(ln, x0, y0 + i * 16); });
  }

  /* camera interaction */
  (function () {
    var drag = null, moved = 0;
    vp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    vp.addEventListener('pointerdown', function (e) {
      if (state.pie) return;
      drag = { x: e.clientX, y: e.clientY, btn: e.button, yaw: cam.yaw, pitch: cam.pitch, px: cam.px, py: cam.py }; moved = 0;
      vp.setPointerCapture(e.pointerId); vp.classList.add('dragging');
    });
    vp.addEventListener('pointermove', function (e) {
      var r = vp.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
        if (drag.btn === 0) { cam.yaw = drag.yaw + dx * 0.007; cam.pitch = clamp(drag.pitch + dy * 0.004, 0.25, 1.25); cam.gx = null; }
        else { cam.px = drag.px + dx; cam.py = drag.py + dy; cam.gx = null; }
      } else if (!state.pie) {
        state.hover = pick(mx, my);
        vp.style.cursor = state.hover ? 'pointer' : 'grab';
      }
    });
    vp.addEventListener('pointerup', function (e) {
      var r = vp.getBoundingClientRect();
      if (drag && drag.btn === 0 && moved < 5) {
        var a = pick(e.clientX - r.left, e.clientY - r.top);
        if (a) select(a, 'viewport'); else if (state.selected) { state.selected = null; select(null); }
      }
      drag = null; vp.classList.remove('dragging');
    });
    vp.addEventListener('dblclick', function (e) {
      if (state.pie) return;
      var r = vp.getBoundingClientRect(), a = pick(e.clientX - r.left, e.clientY - r.top);
      if (a) { focusActor(a); openDoc(a); }
    });
    vp.addEventListener('wheel', function (e) { if (state.pie) return; e.preventDefault(); cam.zoom = clamp(cam.zoom * (e.deltaY < 0 ? 1.1 : 0.91), 9, 60); cam.gx = null; }, { passive: false });
  })();
  function pick(x, y) {
    for (var i = faceCache.length - 1; i >= 0; i--) if (inPoly(faceCache[i].pts, x, y)) return faceCache[i].a;
    return null;
  }
  function focusActor(a) {
    if (!a) return;
    var save = { px: cam.px, py: cam.py };
    cam.px = 0; cam.py = 0;
    var p = proj(a.x, a.y, a.h / 2);
    cam.gx = -(p.x - W / 2); cam.gy = -(p.y - H * 0.56);
    cam.px = save.px; cam.py = save.py;
    setTab('viewport');
    log('LogEditor', 'Focusing camera on ' + a.display);
  }

  /* ───────────── play in editor ───────────── */
  var pie = window.TraversalDemo.create({ log: function (c, m) { log(c, m); } });
  function startPIE() {
    if (state.pie) return;
    setTab('viewport');
    state.pie = true; pie.start();
    $('#btn-play').classList.add('on'); $('#btn-stop').disabled = false;
    vp.classList.add('pie'); $('#vp-chips').style.display = 'none'; $('#vp-help').style.display = 'none';
    log('LogPlayLevel', 'PIE: Play in editor start time ' + (Math.random() * 0.2).toFixed(3));
    log('LogTraversal', 'Traversal Sense demo loaded. Debug drawing is ' + (state.debug ? 'ON' : 'OFF') + '.');
    toast('Play in Editor', window.matchMedia('(pointer: coarse)').matches ? 'This demo needs a keyboard (A/D, Space, E). Best on desktop.' : 'A/D move · Space jump · E traverse · Esc to exit');
    status('Playing');
  }
  function stopPIE() {
    if (!state.pie) return;
    state.pie = false; pie.stop();
    $('#btn-play').classList.remove('on'); $('#btn-stop').disabled = true;
    vp.classList.remove('pie'); $('#vp-chips').style.display = ''; $('#vp-help').style.display = '';
    log('LogPlayLevel', 'PIE: Play in editor ended');
    status('Ready');
  }
  $('#btn-play').addEventListener('click', function () { state.pie ? stopPIE() : startPIE(); });
  $('#btn-stop').addEventListener('click', stopPIE);

  /* toolbar controls */
  function setDebug(on, silent) {
    state.debug = on; $('#chk-debug').checked = on;
    if (!silent) log('LogConsoleResponse', 'showdebug traversal = ' + (on ? 'On' : 'Off'), 'ok');
  }
  function setViewmode(v) {
    state.viewmode = v; $('#sel-viewmode').value = v; $('#chip-view').textContent = v.charAt(0).toUpperCase() + v.slice(1);
  }
  $('#sel-viewmode').addEventListener('change', function (e) { setViewmode(e.target.value); log('LogConsoleResponse', 'viewmode ' + e.target.value, 'ok'); });
  $('#chk-debug').addEventListener('change', function (e) { setDebug(e.target.checked); });
  $('#chk-fps').addEventListener('change', function (e) { state.statFps = e.target.checked; });
  $$('.gz').forEach(function (b) {
    b.addEventListener('click', function () { setGizmo(b.dataset.gizmo); });
  });
  function setGizmo(m) {
    state.gizmo = m;
    $$('.gz').forEach(function (b) { b.classList.toggle('active', b.dataset.gizmo === m); });
  }

  /* ───────────── console ───────────── */
  var cmdInput = $('#cmd'), hist = [], hpos = -1;
  var ALIASES = { me: 'about', exp: 'experience', work: 'projects', jobs: 'experience', edu: 'credentials', cred: 'credentials', education: 'credentials', hire: 'contact', skill: 'skills' };
  function findTarget(q) {
    q = norm(q); if (!q) return null;
    if (ALIASES[q]) q = ALIASES[q];
    var f = state.folders.filter(function (x) { return norm(x.id) === q || norm(x.label) === q; })[0];
    if (f) { if (f.id === 'about' && f.actors[0]) return { actor: f.actors[0] }; return { folder: f.id }; }
    var a = state.actors.filter(function (x) { return norm(x.id) === q || norm(x.display) === q; })[0] ||
      state.actors.filter(function (x) { return norm(x.id).indexOf(q) === 0 || norm(x.display).indexOf(q) === 0; })[0] ||
      state.actors.filter(function (x) { return norm(x.id).indexOf(q) >= 0 || norm(x.display).indexOf(q) >= 0; })[0];
    return a ? { actor: a } : null;
  }
  function copy(text) { try { navigator.clipboard.writeText(text); return true; } catch (e) { return false; } }
  function go(mode) { location.href = '../index.html' + (mode === 'game' ? '#play' : ''); }

  var CMDS = {
    help: { d: 'List all commands', f: function () {
      log('LogConsoleResponse', 'Available commands:', 'ok');
      Object.keys(CMDS).sort().forEach(function (k) { if (!CMDS[k].hide) log('LogConsoleResponse', '  ' + k + (CMDS[k].u ? ' ' + CMDS[k].u : '') + ' — ' + CMDS[k].d); });
      setBTab('log');
    } },
    list: { d: 'List all actors in the level', f: function () {
      state.folders.forEach(function (f) { log('LogConsoleResponse', f.label + ' (' + f.actors.length + ')'); f.actors.forEach(function (a) { log('LogConsoleResponse', '    ' + a.id + '  [' + a.cls + ']'); }); });
      setBTab('log');
    } },
    open: { u: '<name|folder>', d: 'Select an actor (or folder) and open its document', f: function (args) {
      var t = findTarget(args.join(' '));
      if (!t) { log('LogConsoleResponse', 'No actor or folder matches "' + args.join(' ') + '". Try: list', 'err'); return; }
      if (t.folder) openFolder(t.folder); else { focusActor(t.actor); openDoc(t.actor); }
    } },
    select: { u: '<name>', d: 'Select an actor in the level', f: function (args) {
      var t = findTarget(args.join(' '));
      if (!t || !t.actor) { log('LogConsoleResponse', 'No actor matches "' + args.join(' ') + '". Try: list', 'err'); return; }
      select(t.actor, 'console'); setTab('viewport');
    } },
    focus: { u: '[name]', d: 'Move the camera to an actor', f: function (args) {
      var a = args.length ? (findTarget(args.join(' ')) || {}).actor : state.selected;
      if (!a) { log('LogConsoleResponse', 'Nothing to focus.', 'err'); return; }
      select(a, 'console'); focusActor(a);
    } },
    play: { d: 'Play in editor (Traversal Sense demo)', f: function () { startPIE(); } },
    stop: { d: 'Stop Play in editor', f: function () { stopPIE(); } },
    stat: { u: 'fps|unit|none', d: 'Toggle on-screen statistics', f: function (args) {
      var m = (args[0] || '').toLowerCase();
      if (m === 'fps') { state.statFps = !state.statFps; $('#chk-fps').checked = state.statFps; }
      else if (m === 'unit') state.statUnit = !state.statUnit;
      else if (m === 'none') { state.statFps = false; state.statUnit = false; $('#chk-fps').checked = false; }
      else { log('LogConsoleResponse', 'Usage: stat fps | stat unit | stat none', 'warn'); return; }
      log('LogConsoleResponse', 'stat ' + m, 'ok');
    } },
    showdebug: { u: 'traversal [on|off]', d: 'Toggle traversal debug drawing (try it in Play)', f: function (args) {
      if ((args[0] || '').toLowerCase() !== 'traversal') { log('LogConsoleResponse', 'Usage: showdebug traversal [on|off]', 'warn'); return; }
      var v = (args[1] || '').toLowerCase();
      setDebug(v === 'on' ? true : v === 'off' ? false : !state.debug);
    } },
    viewmode: { u: 'lit|unlit|wireframe|collision', d: 'Change the viewport render mode', f: function (args) {
      var v = (args[0] || '').toLowerCase();
      if (['lit', 'unlit', 'wireframe', 'collision'].indexOf(v) < 0) { log('LogConsoleResponse', 'Usage: viewmode lit|unlit|wireframe|collision', 'warn'); return; }
      setViewmode(v); log('LogConsoleResponse', 'viewmode ' + v, 'ok');
    } },
    email: { d: 'Show and copy the email address', f: function () {
      log('LogConsoleResponse', state.email + (copy(state.email) ? '  (copied to clipboard)' : ''), 'ok'); toast('Email', state.email);
    } },
    links: { d: 'List contact links', f: function () {
      var c = state.byId.ContactPoint; if (!c) return;
      c.links.forEach(function (l) { log('LogConsoleResponse', l.label + ' — ' + l.href); }); setBTab('log');
    } },
    clear: { d: 'Clear the output log', f: function () { logEl.innerHTML = ''; } },
    portfolio: { d: 'Go to the normal portfolio page', f: function () { log('LogConsoleResponse', 'Travelling to the normal portfolio…', 'ok'); setTimeout(function () { go('read'); }, 250); } },
    game: { d: 'Go to the town game', f: function () { log('LogConsoleResponse', 'Loading the town game…', 'ok'); setTimeout(function () { go('game'); }, 250); } },
    time: { d: 'Show the current time', hide: true, f: function () { log('LogConsoleResponse', new Date().toString()); } },
    version: { d: 'Show editor version', hide: true, f: function () { log('LogConsoleResponse', 'Portfolio Editor 1.0 · actors: ' + state.actors.length + ' · data: ../index.html'); } },
    echo: { d: 'Print text', hide: true, f: function (a) { log('LogConsoleResponse', a.join(' ')); } },
    sudo: { d: '', hide: true, f: function () { log('LogConsoleResponse', 'Nice try. This engine has no root, only a Transform.', 'warn'); } },
    iddqd: { d: '', hide: true, f: function () { log('LogConsoleResponse', 'God mode enabled. (It is a portfolio. Nothing can hurt you.)', 'ok'); toast('God mode', 'Unlimited recruiter patience'); } },
    quit: { d: '', hide: true, f: function () { log('LogConsoleResponse', 'There is no quit. Use "portfolio" to leave the editor.', 'warn'); } },
    exit: { d: '', hide: true, f: function () { CMDS.portfolio.f(); } }
  };
  ['about', 'experience', 'skills', 'projects', 'credentials', 'contact'].forEach(function (n) {
    CMDS[n] = { d: 'Shortcut for: open ' + n, hide: true, f: function () { CMDS.open.f([n]); } };
  });
  ALIASES.cv = 'experience';

  function runCommand(line) {
    line = line.trim(); if (!line) return;
    hist.unshift(line); hist = hist.slice(0, 60); hpos = -1;
    log('Cmd', line, 'cmd');
    var parts = line.split(/\s+/), name = parts[0].toLowerCase(), c = CMDS[name];
    if (!c) { log('LogConsoleResponse', 'Command not recognized: ' + line + '  (type help)', 'err'); return; }
    try { c.f(parts.slice(1)); } catch (e) { log('LogConsoleResponse', String(e), 'err'); }
  }
  cmdInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { runCommand(cmdInput.value); cmdInput.value = ''; e.preventDefault(); }
    else if (e.key === 'ArrowUp') { if (hpos < hist.length - 1) cmdInput.value = hist[++hpos]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hpos = Math.max(-1, hpos - 1); cmdInput.value = hpos < 0 ? '' : hist[hpos]; e.preventDefault(); }
    else if (e.key === 'Tab') { e.preventDefault(); complete(); }
    else if (e.key === 'Escape') { cmdInput.blur(); }
    e.stopPropagation();
  });
  function complete() {
    var v = cmdInput.value, parts = v.split(/\s+/);
    if (parts.length <= 1) {
      var m = Object.keys(CMDS).filter(function (k) { return k.indexOf(parts[0].toLowerCase()) === 0; });
      if (m.length === 1) cmdInput.value = m[0] + ' ';
      else if (m.length > 1) log('LogConsoleResponse', m.join('   '));
    } else {
      var q = norm(parts.slice(1).join(' '));
      var names = state.actors.map(function (a) { return a.id; }).concat(state.folders.map(function (f) { return f.id; }));
      var m2 = names.filter(function (n) { return norm(n).indexOf(q) === 0; });
      if (m2.length === 1) cmdInput.value = parts[0] + ' ' + m2[0];
      else if (m2.length > 1) log('LogConsoleResponse', m2.join('   '));
    }
  }
  function openConsole() { setBTab('log'); cmdInput.focus(); cmdInput.select(); }

  /* ───────────── menus ───────────── */
  var menuOpen = null;
  $$('.menu').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target.closest('.dropdown')) return; var open = !m.classList.contains('open'); closeMenus(); if (open) { m.classList.add('open'); menuOpen = m; } });
    m.addEventListener('mouseenter', function () { if (menuOpen && menuOpen !== m) { closeMenus(); m.classList.add('open'); menuOpen = m; } });
  });
  function closeMenus() { $$('.menu').forEach(function (m) { m.classList.remove('open'); }); menuOpen = null; }
  document.addEventListener('click', function (e) { if (!e.target.closest('.menu')) closeMenus(); });
  var ACTS = {
    portfolio: function () { go('read'); }, game: function () { go('game'); },
    email: function () { CMDS.email.f(); },
    deselect: function () { select(null); }, focus: function () { focusActor(state.selected); },
    'tab-viewport': function () { setTab('viewport'); }, 'tab-blueprint': function () { setTab('blueprint'); }, 'tab-document': function () { if (state.doc) setTab('document'); else openDoc(state.byId.Uriel_Cruz || state.actors[0]); },
    log: function () { setBTab('log'); }, content: function () { setBTab('content'); },
    help: function () { CMDS.help.f(); },
    shortcuts: function () { log('LogEditor', 'Shortcuts: ~ console · F focus · Q/W/E/R gizmo · Esc deselect · Alt+P play', 'ok'); setBTab('log'); }
  };
  $$('.dropdown button').forEach(function (b) { b.addEventListener('click', function () { closeMenus(); var f = ACTS[b.dataset.act]; if (f) f(); }); });

  /* ───────────── keyboard ───────────── */
  var PIE_KEYS = { a: 1, d: 1, s: 1, w: 1, e: 1, r: 1, t: 1, ' ': 1, ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1 };
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'select' || tag === 'textarea';
    if (e.key === '`' || e.key === '~' || e.code === 'Backquote') { if (!typing || e.target === cmdInput) { e.preventDefault(); if (document.activeElement === cmdInput) cmdInput.blur(); else openConsole(); } return; }
    if (typing) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.altKey && k === 'p') { e.preventDefault(); state.pie ? stopPIE() : startPIE(); return; }
    if (state.pie) {
      if (k === 'Escape') { stopPIE(); return; }
      if (k === 't') { setDebug(!state.debug); return; }
      if (PIE_KEYS[k]) { e.preventDefault(); pie.key(k, true); }
      return;
    }
    if (k === 'Escape') { if (state.selected) select(null); return; }
    if (k === 'f') { focusActor(state.selected); return; }
    if (k === 'q') setGizmo('select'); else if (k === 'w') setGizmo('move'); else if (k === 'e') setGizmo('rotate'); else if (k === 'r') setGizmo('scale');
  });
  document.addEventListener('keyup', function (e) {
    if (!state.pie) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (PIE_KEYS[k]) pie.key(k, false);
  });
  window.addEventListener('blur', function () { if (state.pie) ['a', 'd', 's', 'w', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].forEach(function (k) { pie.key(k, false); }); });

  /* ───────────── main loop ───────────── */
  var lastT = 0, fpsAcc = 0, fpsN = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden) { lastT = t; return; }
    var dt = lastT ? (t - lastT) / 1000 : 0.016; lastT = t;
    state.frameMs = state.frameMs * 0.9 + dt * 1000 * 0.1;
    fpsAcc += dt; fpsN++; if (fpsAcc >= 0.5) { state.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    if (state.tab !== 'viewport' || !W) return;
    var t0 = performance.now();
    if (state.pie) pie.update(dt);
    var t1 = performance.now();
    if (!state.pie && cam.gx != null) {
      cam.px += (cam.gx - cam.px) * Math.min(1, dt * 7); cam.py += (cam.gy - cam.py) * Math.min(1, dt * 7);
      if (Math.abs(cam.gx - cam.px) < 0.5 && Math.abs(cam.gy - cam.py) < 0.5) cam.gx = null;
    }
    if (state.pie) pie.draw(g, W, H, { debug: state.debug }); else renderViewport(t);
    drawStats();
    var t2 = performance.now();
    state.gameMs = state.gameMs * 0.9 + (t1 - t0) * 0.1; state.drawMs = state.drawMs * 0.9 + (t2 - t1) * 0.1;
  }

  /* ───────────── init ───────────── */
  log('LogInit', 'Portfolio Editor 1.0 starting up');
  log('LogInit', 'Loading level from ../index.html');
  setViewmode('lit');
  fetch('../index.html', { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  }).then(function (html) {
    buildFromDoc(new DOMParser().parseFromString(html, 'text/html'));
    log('LogPortfolio', 'Loaded portfolio data: ' + state.actors.length + ' actors', 'ok');
  }).catch(function (err) {
    log('LogPortfolio', 'Could not load ../index.html (' + err.message + '). Using a minimal fallback level. Serve the site over http(s).', 'warn');
    buildFallback();
  }).then(function () {
    layout(); renderTree(); renderDetails(); renderContent(); buildBlueprint(); resize();
    log('LogEditor', 'Level ready. Press ~ for the console, or try the Play button.', 'ok');
    toast('Welcome', 'Press ~ for the console, or hit Play');
    requestAnimationFrame(frame);
  });
})();
