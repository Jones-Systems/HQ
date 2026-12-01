/* Strata gallery: theme and palette switching, board rendering, the selection glide and the live demos. */
(() => {
  const qs = new URLSearchParams(location.search);
  const root = document.documentElement;
  const PALETTES = [['slate', 'Slate'], ['graphite', 'Warm Graphite'], ['harbor', 'Harbor'], ['sage', 'Sage']];
  let theme = qs.get('theme') === 'dark' ? 'dark' : 'light';
  let palette = PALETTES.some(([id]) => id === qs.get('palette')) ? qs.get('palette') : 'graphite';
  const screen = qs.get('screen');
  const apply = () => {
    root.dataset.theme = theme;
    if (theme === 'dark') root.dataset.palette = palette; else delete root.dataset.palette;
  };
  apply();
  if (qs.get('motion') === 'reduce') root.dataset.hqMotion = 'reduce';
  if (screen) root.classList.add('is-single');
  if (screen === 'tokens') root.classList.add('is-tokens');

  /* ---------- boards ---------- */
  document.getElementById('boards').innerHTML = G.boards.map((b) => `
    <div class="g-cap hq-root"><h2>${b.title}</h2><span>${b.sub}</span><a class="hq-link" data-screen="${b.id}" href="?screen=${b.id}">Open at 1440×900</a></div>
    <section class="board${screen === b.id ? ' is-current' : ''}" id="${b.id}" aria-label="${b.title}">${b.html()}</section>`).join('');
  if (G.tokenList) document.getElementById('tokens').innerHTML = G.tokenList();

  /* ---------- gallery controls ---------- */
  document.getElementById('controls').innerHTML =
    G.seg([['Light', theme === 'light', 'data-set-theme="light"'], ['Dark', theme === 'dark', 'data-set-theme="dark"']], { label: 'Theme' }) +
    G.seg(PALETTES.map(([id, name]) => [name, id === palette, `data-set-palette="${id}"`]), { label: 'Dark palette' }) +
    G.choice('switch', 'Reduce motion', { on: root.dataset.hqMotion === 'reduce', cls: 'g-motion' }) +
    `<span class="g-index">${G.boards.map((b) => `<a class="hq-chip hq-chip--toggle" data-screen="${b.id}" href="?screen=${b.id}">${b.id}</a>`).join('')}</span>`;
  const sync = () => {
    const next = new URLSearchParams();
    next.set('theme', theme);
    if (theme === 'dark') next.set('palette', palette);
    if (root.dataset.hqMotion === 'reduce') next.set('motion', 'reduce');
    history.replaceState(null, '', `?${next}`);
  };

  /* ---------- selection glide: one filled plane per group, moved to the selected sibling ---------- */
  const SELECTED = '[aria-checked="true"], [aria-selected="true"], [aria-current="page"]';
  const place = (host) => {
    const pill = host.querySelector(':scope > .hq-glide');
    if (!pill) return;
    const cur = [...host.children].find((el) => el.matches(SELECTED));
    if (!cur) { pill.style.setProperty('--gw', '0px'); pill.style.setProperty('--gh', '0px'); return; }
    pill.style.setProperty('--gx', `${cur.offsetLeft}px`);
    pill.style.setProperty('--gy', `${cur.offsetTop}px`);
    pill.style.setProperty('--gw', `${cur.offsetWidth}px`);
    pill.style.setProperty('--gh', `${cur.offsetHeight}px`);
  };
  const placeAll = () => document.querySelectorAll('.hq-glide-host').forEach(place);
  placeAll();
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll('.hq-glide-host').forEach((h) => h.classList.add('is-ready'))));
  window.addEventListener('resize', placeAll);

  /* ---------- still frame: ?screen=<id> pauses the loop demos at a representative moment so renders are
     repeatable (headless capture does not advance compositor animations). &live=1 keeps them moving. ---------- */
  if (screen && qs.get('live') !== '1') {
    const AT = { 'lp-glide': 0.475, 'lp-drag': 0.6, 'lp-slot': 0.6, 'lp-flip-a': 0.45, 'lp-flip-b': 0.45, 'lp-flash': 0.45, 'lp-reveal': 0.6, 'lp-hide': 0.6, 'hq-toast-timer': 0.35, 'hq-indeterminate': 0.42 };
    requestAnimationFrame(() => document.getAnimations().forEach((a) => {
      const name = a.animationName || '';
      if (!name.startsWith('lp-') && !(name in AT)) return;
      const duration = Number(a.effect.getComputedTiming().duration) || 0;
      a.pause();
      a.currentTime = duration * (AT[name] ?? 0.5);
    }));
  }

  /* ---------- interactions ---------- */
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  document.addEventListener('click', (event) => {
    const target = event.target;
    const link = target.closest('a[data-screen]');
    if (link) {
      event.preventDefault();
      const next = new URLSearchParams({ screen: link.dataset.screen, theme, live: '1' });
      if (theme === 'dark') next.set('palette', palette);
      location.search = `?${next}`;
      return;
    }
    const item = target.closest('.hq-glide-host[data-live] > button');
    if (item && !item.hasAttribute('data-noglide') && !item.disabled) {
      const attr = ['aria-checked', 'aria-selected', 'aria-current'].find((a) => item.hasAttribute(a));
      for (const sib of item.parentElement.children) if (sib.hasAttribute(attr)) sib.setAttribute(attr, 'false');
      item.setAttribute(attr, attr === 'aria-current' ? 'page' : 'true');
      place(item.parentElement);
      if (item.dataset.setTheme) { theme = item.dataset.setTheme; apply(); sync(); }
      if (item.dataset.setPalette) { palette = item.dataset.setPalette; theme = 'dark'; apply(); sync(); location.reload(); }
      if (item.dataset.density) item.closest('[data-density-host]').dataset.hqDensity = item.dataset.density;
      return;
    }
    const toggle = target.closest('.hq-chip--toggle[aria-pressed], .hq-btn[aria-pressed][data-toggle]');
    if (toggle) { toggle.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
    const busyBtn = target.closest('[data-demo="busy"]');
    if (busyBtn && busyBtn.getAttribute('aria-busy') !== 'true') {
      const rest = busyBtn.innerHTML;
      busyBtn.setAttribute('aria-busy', 'true');
      busyBtn.innerHTML = `<span class="hq-spinner" aria-hidden="true"></span>${busyBtn.dataset.busy}`;
      setTimeout(() => {
        busyBtn.removeAttribute('aria-busy'); busyBtn.dataset.state = 'done';
        busyBtn.innerHTML = `<svg class="i hq-check-draw" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>${busyBtn.dataset.done}`;
        setTimeout(() => { delete busyBtn.dataset.state; busyBtn.innerHTML = rest; }, 1100);
      }, 1500);
      return;
    }
    const opener = target.closest('[data-open]');
    if (opener) {
      const layer = document.querySelector(opener.dataset.open);
      layer.hidden = false;
      layer.querySelectorAll('[data-enter]').forEach((el) => { el.classList.remove(el.dataset.exit); restart(el, el.dataset.enter); });
      return;
    }
    const closer = target.closest('[data-close]');
    if (closer) {
      const layer = closer.closest('[data-layer]');
      layer.querySelectorAll('[data-enter]').forEach((el) => { el.classList.remove(el.dataset.enter); el.classList.add(el.dataset.exit); });
      setTimeout(() => { layer.hidden = true; }, 170);
      return;
    }
    const replay = target.closest('[data-replay]');
    if (replay) document.querySelectorAll(replay.dataset.replay).forEach((el) => restart(el, el.dataset.enter));
  });
  document.addEventListener('change', (event) => {
    if (event.target.closest('.g-motion')) {
      if (event.target.checked) root.dataset.hqMotion = 'reduce'; else delete root.dataset.hqMotion;
      sync();
    }
  });
})();
