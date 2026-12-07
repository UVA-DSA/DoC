/* DoC project page — interactions (no dependencies) */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- nav: shadow + active section ---------- */
  const nav = $('.nav');
  const links = $$('.nav-links a');
  const targets = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const onScroll = () => {
    nav.classList.toggle('scrolled', window.scrollY > 8);
    let cur = null;
    for (const s of targets) if (s.getBoundingClientRect().top < 140) cur = s;
    links.forEach(a => a.classList.toggle('active', !!cur && a.getAttribute('href') === '#' + cur.id));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- reveal on scroll ---------- */
  const once = (els, fn, threshold = 0.15) => {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); }
    }), { threshold });
    els.forEach(el => io.observe(el));
  };
  once($$('.reveal'), el => el.classList.add('in'), 0.12);

  /* ---------- count-up stats ---------- */
  once($$('[data-to]'), el => {
    const to = parseFloat(el.dataset.to), dec = +(el.dataset.dec || 0), suf = el.dataset.suf || '';
    if (reduce) { el.textContent = to.toFixed(dec) + suf; return; }
    const t0 = performance.now(), dur = 1300;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = (to * e).toFixed(dec) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = (0).toFixed(dec) + suf;
    requestAnimationFrame(step);
  }, 0.6);

  /* ---------- clinician ratings bars ---------- */
  const panel = $('#study-panel');
  if (panel) once([panel], () => {
    $$('.rseg, .rf', panel).forEach((el, i) => setTimeout(() => { el.style.width = el.dataset.w + '%'; }, reduce ? 0 : 150 + i * 90));
  }, 0.3);

  /* ---------- video: play while visible ---------- */
  const vid = $('#video video');
  if (vid && !reduce) {
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { const p = vid.play(); if (p) p.catch(() => {}); }
      else vid.pause();
    }), { threshold: 0.45 }).observe(vid);
  }

  /* ---------- copy BibTeX ---------- */
  const copyBtn = $('#copy-bib');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const txt = $('#bib-code').textContent;
    try { await navigator.clipboard.writeText(txt); }
    catch {
      const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove();
    }
    const lab = $('span', copyBtn); lab.textContent = 'Copied!';
    setTimeout(() => { lab.textContent = 'Copy'; }, 1800);
  });

  /* ---------- problem timeline (loops while visible) ---------- */
  const tl = $('#tl');
  if (tl) {
    const us = $$('.cell.u', tl), ms = $$('.cell.m', tl), props = $$('.prop', tl);
    const notes = { defer: $('#tl-defer'), commit: $('#tl-commit'), post: $('#tl-post'), flip: $('#tl-flip') };
    let timers = [], running = false;
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    const showAll = () => {
      [...us, ...ms].forEach(c => c.classList.remove('hidden'));
      Object.values(notes).forEach(n => n.classList.add('on'));
    };
    const run = () => {
      clear();
      [...us, ...ms].forEach(c => c.classList.add('hidden'));
      Object.values(notes).forEach(n => n.classList.remove('on'));
      props.forEach(p => p.classList.remove('lit'));
      const dt = 560, t0 = 350;
      for (let t = 0; t < 10; t++) {
        later(() => us[t].classList.remove('hidden'), t0 + t * dt);
        later(() => {
          ms[t].classList.remove('hidden');
          if (t === 4) { notes.defer.classList.add('on'); notes.commit.classList.add('on'); props[0].classList.add('lit'); props[1].classList.add('lit'); }
          if (t === 6) { notes.flip.classList.add('on'); props[2].classList.add('lit'); }
          if (t === 9) notes.post.classList.add('on');
        }, t0 + t * dt + 240);
      }
      later(run, t0 + 10 * dt + 4200);
    };
    if (reduce) showAll();
    else new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting && !running) { running = true; run(); }
      else if (!e.isIntersecting && running) { running = false; clear(); showAll(); }
    }), { threshold: 0.35 }).observe(tl);
  }

  /* ---------- reward explorer ---------- */
  const rx = $('#rx');
  if (!rx) return;

  // Toy dialogue + reward parameters from the paper
  const T = 10, TE = 2, TS = 4;               // decision points, early-zone end t_e, estimated boundary t*
  const P = 1, A1 = 1, A2 = 1;                // timeliness
  const RP = 1, RM = -4.5, RN = -1.5;         // accuracy: r+, r-, r_empty

  const PRESETS = [
    { name: 'Early & correct', a: 'DDyyyyyyyy',
      note: 'The best timing under this reward: the first turn after the early zone, then stay on the correct diagnosis.' },
    { name: 'Too early', a: 'Dyyyyyyyyy',
      note: 'Correct, but inside the early zone (t<sub>c</sub> ≤ t<sub>e</sub>), where a correct guess may reflect priors rather than evidence, so it pays −P.' },
    { name: 'Late', a: 'DDDDDDDyyy',
      note: 'Correct, but each extra turn of waiting costs more: α<sub>1</sub> is spread over (t<sub>e</sub>, t*] and α<sub>2</sub> over (t*, T].' },
    { name: 'Wrong first commit', a: 'DDnnyyyyyy',
      note: 'Correcting later does not undo it: with r<sub>−</sub> = −4.5, a wrong first commit scores below never committing.' },
    { name: 'Flip after commit', a: 'DDDyynyDyy',
      note: 'Every post-commit flip or <span class="sc">Defer</span> scores −1 in the stability average.' },
    { name: 'Never commits', a: 'DDDDDDDDDD',
      note: 'Indefinite deferral gets the maximum delay penalty plus r<sub>∅</sub> = −1.5.' },
  ];

  const grid = $('#rx-grid'), svg = $('#rx-svg');
  const cells = $$('.tcell[data-t]', rx), never = $('#rx-never');
  const firstLabs = $$('.firstlab', rx), stabs = $$('.stab', rx), stabAvg = $('#rx-stab-avg');
  const pills = { ok: $('.pill.ok', rx), bad: $('.pill.bad', rx), none: $('.pill.none', rx) };
  const bars = Object.fromEntries($$('.bar', rx).map(b => [b.dataset.k, { fill: $('.fill', b), val: $('.val', b), tr: $('.tr', b) }]));
  const why = $('#rx-why'), chipsBox = $('#rx-chips'), autoBtn = $('#rx-auto'), replayBtn = $('#rx-replay');

  let state = PRESETS[0].a.split('');
  let presetIdx = 0, auto = !reduce, autoTimer = null, playTimers = [], visible = false;

  const fmt = v => (Math.abs(v) < 1e-9 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2));

  function compute(a) {
    const c = a.findIndex(x => x !== 'D') + 1;  // 0 = never commits
    if (!c) return { c: 0, time: -(A1 + A2), acc: RN, stab: 0, k: 0, m: 0, regime: 'never' };
    const correct = a[c - 1] === 'y';
    let time, regime;
    if (c <= TE) { time = -P; regime = 'early'; }
    else if (!correct) { time = 0; regime = 'wrong'; }
    else if (c <= TS) { time = -A1 * (c - TE) / Math.max(TS - TE, 1); regime = 'mid'; }
    else { time = -A1 - A2 * (c - TS) / Math.max(T - TS, 1); regime = 'late'; }
    const post = a.slice(c - 1), k = post.filter(x => x === 'y').length, m = post.length;
    return { c, correct, time, acc: correct ? RP : RM, stab: (2 * k - m) / m, k, m, regime };
  }

  /* chips */
  PRESETS.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = p.name;
    b.addEventListener('click', () => { setAuto(false); loadPreset(i); });
    chipsBox.appendChild(b);
  });
  const chips = $$('.chip', chipsBox);
  const syncChips = () => {
    const s = state.join('');
    presetIdx = PRESETS.findIndex(p => p.a === s);
    chips.forEach((c, i) => c.classList.toggle('on', i === presetIdx));
  };

  /* geometry for the boundary lines + timeliness chart */
  let geo = null;
  function layout() {
    const g = grid.getBoundingClientRect(), sb = svg.getBoundingClientRect();
    const R = cells.map(c => c.getBoundingClientRect()), N = never.getBoundingClientRect();
    $('#rx-te').style.left = ((R[TE - 1].right + R[TE].left) / 2 - g.left) + 'px';
    $('#rx-ts').style.left = ((R[TS - 1].right + R[TS].left) / 2 - g.left) + 'px';
    const W = sb.width, H = 132;
    const cx = t => (R[t - 1].left + R[t - 1].right) / 2 - sb.left;
    const nx = (N.left + N.right) / 2 - sb.left;
    const y = v => 22 + (-v) * 46;
    geo = { cx, nx, y };
    const okPts = [];
    for (let t = TE + 1; t <= T; t++) okPts.push([cx(t), y(t <= TS ? -A1 * (t - TE) / (TS - TE) : -A1 - A2 * (t - TS) / (T - TS))]);
    const line = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const area = line([[cx(TE + 1), y(0)], ...okPts, [cx(T), y(0)]]) + ' Z';
    const lx = R[0].left - sb.left;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `
      <defs><linearGradient id="rxArea" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#E57200" stop-opacity=".05"/><stop offset="1" stop-color="#E57200" stop-opacity=".28"/></linearGradient></defs>
      <line class="gl" x1="${lx}" x2="${W}" y1="${y(-1)}" y2="${y(-1)}"/>
      <line class="gl" x1="${lx}" x2="${W}" y1="${y(-2)}" y2="${y(-2)}"/>
      <line class="zero" x1="${lx}" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>
      <text class="tick" x="${lx - 8}" y="${y(0) + 4}">0</text>
      <text class="tick" x="${lx - 8}" y="${y(-1) + 4}">−1</text>
      <text class="tick" x="${lx - 8}" y="${y(-2) + 4}">−2</text>
      <path class="area" d="${area}"/>
      <line class="early" x1="${cx(1) - 14}" x2="${cx(TE) + 14}" y1="${y(-P)}" y2="${y(-P)}"/>
      ${[1, 2].map(t => `<circle class="earlydot" cx="${cx(t)}" cy="${y(-P)}" r="3.5"/>`).join('')}
      <text class="ann g" x="${(cx(1) + cx(TE)) / 2}" y="${y(-P) + 20}" text-anchor="middle">−P, correct or not</text>
      <line class="bad" x1="${cx(TE + 1)}" x2="${cx(T)}" y1="${y(0)}" y2="${y(0)}"/>
      <text class="ann r" x="${cx(T)}" y="${y(0) - 8}" text-anchor="end">wrong commit: 0</text>
      <path class="ok" d="${line(okPts)}"/>
      ${okPts.map(p => `<circle class="okdot" cx="${p[0]}" cy="${p[1]}" r="3.5"/>`).join('')}
      <text class="ann o" x="${cx(7)}" y="${y(-1.5) + 26}" text-anchor="middle">later = costlier</text>
      <text class="ann b" x="${cx(TE + 1) + 6}" y="${y(-0.5) + 18}">correct</text>
      <circle class="nev" cx="${nx}" cy="${y(-2)}" r="5"/>
      <text class="ann g" x="${nx}" y="${y(-2) - 10}" text-anchor="middle">never = worst</text>
      <g class="mk" id="rx-mk">
        <rect x="-26" y="-36" width="52" height="20" rx="6"/><text y="-22">0</text>
        <circle class="o" r="9"/><circle class="i" r="3.5"/>
      </g>`;
    renderRewards(false);
  }

  /* rendering */
  function renderPolicy() {
    const s = compute(state);
    cells.forEach((el, i) => {
      const v = state[i];
      el.className = 'tcell ' + v + (s.c === i + 1 ? ' first' : '');
      el.textContent = v === 'D' ? 'Defer' : v === 'y' ? 'y' : 'y′';
    });
    never.classList.toggle('on', s.c === 0);
    firstLabs.forEach((el, i) => { el.textContent = s.c === i + 1 ? 'first commit ↑' : ''; });
    syncChips();
    return s;
  }

  function setBar(k, v, animate) {
    const lo = -6.5, hi = 2, pct = x => (x - lo) / (hi - lo) * 100, z = pct(0);
    const b = bars[k];
    b.tr.style.setProperty('--zero', z + '%');
    const l = Math.min(z, pct(v)), w = Math.abs(pct(v) - z);
    if (!animate) { b.fill.style.transition = 'none'; }
    b.fill.style.left = l + '%'; b.fill.style.width = w + '%';
    b.fill.style.background = k === 'total' ? (v >= 0 ? 'var(--orange)' : '#B85A00') : (v >= 0 ? 'var(--blue)' : 'var(--red)');
    if (!animate) { void b.fill.offsetWidth; b.fill.style.transition = ''; }
    b.val.textContent = fmt(v);
    b.val.style.color = v > 0 ? 'var(--blue)' : v < 0 ? 'var(--red)' : 'var(--muted)';
  }

  function explain(s) {
    let t;
    if (s.regime === 'never') t = `never commits → maximum delay penalty −α<sub>1</sub> − α<sub>2</sub> = <b>−2.00</b>`;
    else if (s.regime === 'early') t = `first commit at u${s.c}, inside the early zone (t<sub>c</sub> ≤ t<sub>e</sub>) → −P = <b>−1.00</b>, correct or not`;
    else if (s.regime === 'wrong') t = `wrong commit after the early zone → <b>0</b> (an earlier wrong guess gets no timeliness advantage)`;
    else if (s.regime === 'mid') t = `−α<sub>1</sub>(t<sub>c</sub> − t<sub>e</sub>)/(t* − t<sub>e</sub>) = −(${s.c} − ${TE})/(${TS} − ${TE}) = <b>${fmt(s.time)}</b>`;
    else t = `−α<sub>1</sub> − α<sub>2</sub>(t<sub>c</sub> − t*)/(T − t*) = −1 − (${s.c} − ${TS})/(${T} − ${TS}) = <b>${fmt(s.time)}</b>`;
    const a = s.c === 0 ? `never commits → r<sub>∅</sub> = <b>−1.50</b>`
      : s.correct ? `first commit is correct → r<sub>+</sub> = <b>+1.00</b>` : `first commit is wrong → r<sub>−</sub> = <b>−4.50</b>`;
    const st = s.c === 0 ? `never commits → <b>0</b>`
      : `${s.k} of ${s.m} decisions from u${s.c} on are correct → (${s.k} − ${s.m - s.k}) / ${s.m} = <b>${fmt(s.stab)}</b>`;
    const name = presetIdx >= 0 ? PRESETS[presetIdx].name : 'Your trajectory';
    const note = presetIdx >= 0 ? PRESETS[presetIdx].note : 'Edit any turn to see how each reward term responds.';
    why.innerHTML = `<h4>Why this score</h4><div class="case">${name}</div><div>${note}</div>
      <ul><li><b>Timely:</b> ${t}</li><li><b>Accurate:</b> ${a}</li><li><b>Stable:</b> ${st}</li></ul>`;
  }

  function renderRewards(animate = true, stagger = false) {
    const s = compute(state);
    // timeliness marker
    const mk = $('#rx-mk');
    if (mk && geo) {
      const x = s.c ? geo.cx(s.c) : geo.nx, yy = geo.y(s.time);
      if (!animate) mk.style.transition = 'none';
      mk.style.transform = `translate(${x}px, ${yy}px)`;
      $('text', mk).textContent = fmt(s.time);
      if (!animate) { void mk.getBoundingClientRect(); mk.style.transition = ''; }
    }
    // accuracy pills
    pills.ok.classList.toggle('on', s.c > 0 && s.correct);
    pills.bad.classList.toggle('on', s.c > 0 && !s.correct);
    pills.none.classList.toggle('on', s.c === 0);
    // stability badges
    stabs.forEach((el, i) => {
      const t = i + 1, show = s.c > 0 && t >= s.c;
      el.textContent = show ? (state[i] === 'y' ? '+1' : '−1') : '';
      el.className = 'stab' + (show ? (state[i] === 'y' ? ' p' : ' m') : '');
      if (show && stagger) {
        el.classList.add('hide');
        playTimers.push(setTimeout(() => el.classList.remove('hide'), 80 * (t - s.c)));
      }
    });
    stabAvg.innerHTML = s.c ? `avg <b>${fmt(s.stab)}</b>` : '<b>0</b>';
    // bars
    setBar('time', s.time, animate); setBar('acc', s.acc, animate);
    setBar('stab', s.stab, animate); setBar('total', s.time + s.acc + s.stab, animate);
    explain(s);
  }

  function clearPlay() { playTimers.forEach(clearTimeout); playTimers = []; }

  // Turn-by-turn reveal, then the reward terms
  function play() {
    clearPlay();
    renderPolicy();
    if (reduce) { renderRewards(false); return; }
    [...cells, never].forEach(c => c.classList.add('pending'));
    stabs.forEach(el => el.classList.add('hide'));
    Object.values(pills).forEach(p => p.classList.remove('on'));
    ['time', 'acc', 'stab', 'total'].forEach(k => setBar(k, 0, false));
    cells.forEach((c, i) => playTimers.push(setTimeout(() => c.classList.remove('pending'), 110 * i)));
    playTimers.push(setTimeout(() => {
      never.classList.remove('pending');
      renderRewards(true, true);
    }, 110 * cells.length + 120));
  }

  function loadPreset(i) {
    state = PRESETS[i].a.split('');
    play();
  }

  /* editing */
  function edit(t) {
    setAuto(false);
    const s = compute(state);
    if (t === 0) state = Array(T).fill('D');
    else if (s.c === 0 || t < s.c) {            // commit earlier (or for the first time)
      for (let i = 0; i < t - 1; i++) state[i] = 'D';
      if (s.c === 0) for (let i = t - 1; i < T; i++) state[i] = 'y';
      else { state[t - 1] = 'y'; for (let i = t; i < s.c - 1; i++) state[i] = 'y'; }
    } else if (t === s.c) state[t - 1] = state[t - 1] === 'y' ? 'n' : 'y';
    else state[t - 1] = { y: 'n', n: 'D', D: 'y' }[state[t - 1]];
    clearPlay();
    [...cells, never].forEach(c => c.classList.remove('pending'));
    renderPolicy(); renderRewards(true);
  }
  cells.forEach(c => c.addEventListener('click', () => edit(+c.dataset.t)));
  never.addEventListener('click', () => edit(0));

  /* auto-tour */
  function setAuto(on) {
    auto = on;
    autoBtn.setAttribute('aria-pressed', on);
    $('.auto-dot', autoBtn).classList.toggle('on', on);
    clearInterval(autoTimer); autoTimer = null;
    if (on && visible) autoTimer = setInterval(() => loadPreset(((presetIdx < 0 ? -1 : presetIdx) + 1) % PRESETS.length), 6000);
  }
  autoBtn.addEventListener('click', () => { setAuto(!auto); if (auto) loadPreset(((presetIdx < 0 ? -1 : presetIdx) + 1) % PRESETS.length); });
  replayBtn.addEventListener('click', play);

  new IntersectionObserver(es => es.forEach(e => {
    const was = visible; visible = e.isIntersecting;
    if (visible && !was) { play(); setAuto(auto); }
    if (!visible) { clearInterval(autoTimer); autoTimer = null; }
  }), { threshold: 0.3 }).observe(rx);

  renderPolicy();
  layout();
  let rt = null;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
