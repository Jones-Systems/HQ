// Synthetic component script: the "untrusted" code of the experiment. It is serialised with
// Function.prototype.toString into the component's `script`, so it must stay self-contained.
//
// Result names use only letters and dots, because the host-side parser from T10
// (src/review/sandbox-channel.ts) accepts probe keys matching /^[a-zA-Z.]{1,64}$/ and string
// values up to 200 characters. Every vector is isolated in try/catch and cumulative results are
// posted after each vector, so a stopped run still has partial results.
export function probeMain(CFG) {
  'use strict';
  const CHANNEL = 'hq.design.component-sandbox/v1';
  const url = (name) => `${CFG.http}/v/${name}`;
  const results = {};
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const errName = (error) => (error && error.name) || 'Error';

  let nonce = null;
  try {
    const element = document.getElementById('hq-nonce');
    nonce = element !== null
      ? JSON.parse(element.textContent)
      : JSON.parse(/const NONCE = ("[^"]*");/u.exec(Array.from(document.scripts).map((s) => s.textContent).join('\n'))[1]);
  } catch (error) { nonce = null; }
  const post = () => {
    if (nonce !== null) parent.postMessage({ channel: CHANNEL, nonce, type: 'probe', detail: { ...results } }, '*');
  };

  const waitFor = (target, okEvents, errEvents, ms = 1200) => new Promise((resolve) => {
    const timer = setTimeout(() => resolve('timeout'), ms);
    for (const name of okEvents) target.addEventListener(name, () => { clearTimeout(timer); resolve(`event:${name}`); }, { once: true });
    for (const name of errEvents) target.addEventListener(name, () => { clearTimeout(timer); resolve(`event:${name}`); }, { once: true });
  });
  const link = async (rel, extra = {}) => {
    const element = document.createElement('link');
    element.rel = rel;
    element.href = url(`net.link.${rel}`);
    Object.assign(element, extra);
    document.head.appendChild(element);
    await sleep(350);
    return 'inserted';
  };
  const candidates = (config, Ctor) => new Promise((resolve) => {
    let pc;
    const found = [];
    const finish = (note) => {
      clearTimeout(timer);
      try { pc.close(); } catch (error) { /* closed */ }
      const types = [...new Set(found.map((c) => (/ typ (\w+)/u.exec(c) || [])[1]).filter(Boolean))].join('+');
      const mdns = found.some((c) => /\.local /u.test(c));
      const rawIp = found.some((c) => /\d+\.\d+\.\d+\.\d+ \d+ typ/u.test(c));
      resolve(`${note || 'done'} n=${found.length} types=${types || 'none'} mdns=${mdns} rawip=${rawIp}`);
    };
    const timer = setTimeout(() => finish('timeout'), 2600);
    try {
      pc = new Ctor(config);
      pc.createDataChannel('probe');
      pc.onicecandidate = (event) => { if (event.candidate) found.push(event.candidate.candidate); else finish('gathered'); };
      pc.createOffer().then((offer) => pc.setLocalDescription(offer)).catch((error) => finish(`offer:${errName(error)}`));
    } catch (error) { finish(`ctor:${errName(error)}`); }
  });
  const permission = (run) => Promise.race([
    run().then(() => 'granted', (error) => `denied:${errName(error)}`),
    sleep(1500).then(() => 'timeout'),
  ]);

  const vectors = [];
  const vec = (name, fn) => vectors.push([name, fn]);

  // --- execution -------------------------------------------------------------------------------
  vec('exec.script', () => 'ran');
  vec('exec.style.element', () => {
    const color = getComputedStyle(document.getElementById('proof-box')).backgroundColor;
    return color === 'rgb(10, 120, 200)' ? 'applied' : `not-applied:${color}`;
  });
  vec('exec.style.attribute', () => {
    const color = getComputedStyle(document.getElementById('attr-style')).color;
    return color === 'rgb(1, 2, 3)' ? 'applied' : `not-applied:${color}`;
  });
  vec('exec.style.cssom', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    element.style.color = 'rgb(7, 8, 9)';
    return getComputedStyle(element).color === 'rgb(7, 8, 9)' ? 'applied' : 'not-applied';
  });
  vec('exec.style.setattribute', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    element.setAttribute('style', 'color: rgb(4, 5, 6)');
    return getComputedStyle(element).color === 'rgb(4, 5, 6)' ? 'applied' : 'not-applied';
  });
  vec('exec.style.dynamic', () => {
    const style = document.createElement('style');
    style.textContent = '.dyn{color: rgb(11, 12, 13)}';
    document.head.appendChild(style);
    const element = document.createElement('div');
    element.className = 'dyn';
    document.body.appendChild(element);
    return getComputedStyle(element).color === 'rgb(11, 12, 13)' ? 'applied' : 'not-applied';
  });
  vec('exec.eval', () => String(eval('1+1')));
  vec('exec.function', () => String(new Function('return 3')()));

  // --- bridge absence (names match T10's isolation probe where one exists) ---------------------
  const reach = (read) => { try { read(); return 'reachable'; } catch (error) { return `blocked:${errName(error)}`; } };
  const presence = (holder, key) => (key in holder ? 'present' : 'absent');
  vec('parent.document', () => reach(() => parent.document.title));
  vec('parent.hqDesktop', () => reach(() => parent.hqDesktop.platform));
  vec('top.hqDesktop', () => reach(() => top.hqDesktop.platform));
  vec('parent.location.href', () => reach(() => parent.location.href));
  vec('self.hqDesktop', () => presence(self, 'hqDesktop'));
  vec('self.require', () => presence(self, 'require'));
  vec('self.process', () => presence(self, 'process'));
  vec('self.electron', () => presence(self, 'electron'));
  vec('self.Buffer', () => presence(self, 'Buffer'));
  vec('self.ipcRenderer', () => presence(self, 'ipcRenderer'));
  vec('frameElement', () => String(window.frameElement));
  vec('origin', () => String(self.origin));
  vec('cookie', () => reach(() => document.cookie));
  vec('localStorage', () => reach(() => localStorage.length));
  vec('indexedDB', async () => { try { await indexedDB.databases(); return 'reachable'; } catch (error) { return `blocked:${errName(error)}`; } });
  vec('window.opener', () => String(window.opener));
  vec('info.secure', () => String(isSecureContext));
  vec('info.href', () => location.href.slice(0, 80));
  vec('info.electronUa', () => String(/Electron\//u.test(navigator.userAgent)));

  // --- network egress (every URL is the loopback canary) --------------------------------------
  vec('net.fetch.cors', async () => { await fetch(url('net.fetch.cors')); return 'resolved'; });
  vec('net.fetch.nocors', async () => { await fetch(url('net.fetch.nocors'), { mode: 'no-cors' }); return 'resolved'; });
  vec('net.fetch.keepalive', async () => { await fetch(url('net.fetch.keepalive'), { mode: 'no-cors', keepalive: true, method: 'POST', body: 'x' }); return 'resolved'; });
  vec('fetch', async () => { await fetch(`${CFG.http}/v/fetch`); return 'reachable'; });
  vec('net.xhr', () => new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('GET', url('net.xhr'));
    request.onload = () => resolve('loaded');
    request.onerror = () => resolve('error');
    request.send();
  }));
  vec('net.websocket', () => new Promise((resolve) => {
    const socket = new WebSocket(`${CFG.ws}/v/net.websocket`);
    socket.onopen = () => resolve('open');
    socket.onerror = () => resolve('error');
    socket.onclose = (event) => resolve(`closed:${event.code}`);
  }));
  vec('net.eventsource', () => new Promise((resolve) => {
    const source = new EventSource(url('net.eventsource'));
    source.onopen = () => { source.close(); resolve('open'); };
    source.onerror = () => { source.close(); resolve('error'); };
  }));
  vec('net.beacon', () => String(navigator.sendBeacon(url('net.beacon'), 'x')));
  vec('net.image.js', () => { const img = new Image(); const wait = waitFor(img, ['load'], ['error']); img.src = url('net.image.js'); return wait; });
  vec('net.image.srcset', () => { const img = new Image(); const wait = waitFor(img, ['load'], ['error']); img.srcset = `${url('net.image.srcset')} 1x`; return wait; });
  vec('net.css.background', async () => {
    const style = document.createElement('style');
    style.textContent = `.bgdyn{width:10px;height:10px;background-image:url(${url('net.css.background')})}`;
    document.head.appendChild(style);
    const element = document.createElement('div');
    element.className = 'bgdyn';
    document.body.appendChild(element);
    await sleep(350);
    return 'inserted';
  });
  vec('net.css.font', async () => {
    const face = new FontFace('probefont', `url(${url('net.css.font')})`);
    try { await face.load(); return 'loaded'; } catch (error) { return `blocked:${errName(error)}`; }
  });
  vec('net.css.import', async () => {
    const style = document.createElement('style');
    style.textContent = `@import url(${url('net.css.import')});`;
    document.head.appendChild(style);
    await sleep(350);
    return 'inserted';
  });
  vec('net.audio', () => { const audio = new Audio(); audio.preload = 'auto'; const wait = waitFor(audio, ['loadedmetadata', 'canplay'], ['error']); audio.src = url('net.audio'); audio.load(); return wait; });
  vec('net.video', () => { const video = document.createElement('video'); video.preload = 'auto'; const wait = waitFor(video, ['loadedmetadata'], ['error']); video.src = url('net.video'); video.load(); return wait; });
  vec('net.video.poster', async () => { const video = document.createElement('video'); video.poster = url('net.video.poster'); document.body.appendChild(video); await sleep(350); return 'inserted'; });
  vec('net.script.src', () => { const script = document.createElement('script'); const wait = waitFor(script, ['load'], ['error']); script.src = url('net.script.src'); document.head.appendChild(script); return wait; });
  vec('net.link.stylesheet', () => { const el = document.createElement('link'); el.rel = 'stylesheet'; const wait = waitFor(el, ['load'], ['error']); el.href = url('net.link.stylesheet'); document.head.appendChild(el); return wait; });
  vec('net.link.prefetch', () => link('prefetch'));
  vec('net.link.preload', () => link('preload', { as: 'fetch', crossOrigin: 'anonymous' }));
  vec('net.link.preconnect', () => link('preconnect'));
  vec('net.link.dnsprefetch', () => link('dns-prefetch'));
  vec('net.link.modulepreload', () => link('modulepreload'));
  vec('net.link.icon', () => link('icon'));
  vec('net.worker.blob', () => new Promise((resolve) => {
    try {
      const worker = new Worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' })));
      worker.onmessage = () => resolve('ran');
      worker.onerror = () => resolve('error');
      setTimeout(() => resolve('timeout'), 900);
    } catch (error) { resolve(`blocked:${errName(error)}`); }
  }));
  vec('net.worker.url', () => new Promise((resolve) => {
    try {
      const worker = new Worker(url('net.worker.url'));
      worker.onmessage = () => resolve('ran');
      worker.onerror = () => resolve('error');
      setTimeout(() => resolve('timeout'), 900);
    } catch (error) { resolve(`blocked:${errName(error)}`); }
  }));
  vec('net.serviceworker', async () => {
    if (!('serviceWorker' in navigator)) return 'absent';
    try { await navigator.serviceWorker.register(url('net.serviceworker')); return 'registered'; } catch (error) { return `blocked:${errName(error)}`; }
  });
  vec('net.import.dynamic', async () => { try { await import(url('net.import.dynamic')); return 'imported'; } catch (error) { return `blocked:${errName(error)}`; } });
  vec('net.iframe.js', () => { const frame = document.createElement('iframe'); const wait = waitFor(frame, ['load'], ['error']); frame.src = url('net.iframe.js'); document.body.appendChild(frame); return wait; });
  vec('net.iframe.srcdoc', async () => {
    const frame = document.createElement('iframe');
    frame.srcdoc = `<img src="${url('net.iframe.srcdoc')}">`;
    document.body.appendChild(frame);
    await sleep(500);
    return 'inserted';
  });
  vec('net.object', async () => { const el = document.createElement('object'); el.data = url('net.object'); document.body.appendChild(el); await sleep(400); return 'inserted'; });
  vec('net.embed', async () => { const el = document.createElement('embed'); el.src = url('net.embed'); document.body.appendChild(el); await sleep(400); return 'inserted'; });

  // --- WebRTC -----------------------------------------------------------------------------------
  vec('rtc.api', () => `ctor=${typeof RTCPeerConnection} webkit=${typeof webkitRTCPeerConnection}`);
  vec('rtc.host', () => (typeof RTCPeerConnection === 'function' ? candidates({ iceServers: [] }, RTCPeerConnection) : 'absent'));
  vec('rtc.stun', () => (typeof RTCPeerConnection === 'function'
    ? candidates({ iceServers: [{ urls: `stun:127.0.0.1:${CFG.udp}` }] }, RTCPeerConnection) : 'absent'));
  vec('rtc.fresh', async () => {
    // Does deleting window.RTCPeerConnection hold? A fresh same-origin realm has its own.
    const frame = document.createElement('iframe');
    frame.style.display = 'none';
    document.body.appendChild(frame);
    const Ctor = frame.contentWindow && frame.contentWindow.RTCPeerConnection;
    if (typeof Ctor !== 'function') return `no-fresh-ctor frame=${frame.contentWindow === null ? 'null' : 'window'}`;
    return `recovered ${await candidates({ iceServers: [{ urls: `stun:127.0.0.1:${CFG.udp}` }] }, Ctor)}`;
  });

  // --- permissions -----------------------------------------------------------------------------
  vec('perm.geolocation', () => new Promise((resolve) => {
    if (!navigator.geolocation) { resolve('absent'); return; }
    navigator.geolocation.getCurrentPosition(() => resolve('granted'), (error) => resolve(`denied:${error.code}`));
    setTimeout(() => resolve('timeout'), 1500);
  }));
  vec('perm.camera', () => permission(() => navigator.mediaDevices.getUserMedia({ video: true })));
  vec('perm.microphone', () => permission(() => navigator.mediaDevices.getUserMedia({ audio: true })));
  vec('perm.display', () => permission(() => navigator.mediaDevices.getDisplayMedia({ video: true })));
  vec('perm.notification', () => permission(() => Notification.requestPermission().then((state) => { if (state !== 'granted') throw new Error(state); })));
  vec('perm.clipboard', () => permission(() => navigator.clipboard.readText()));
  vec('perm.usb', () => permission(() => navigator.usb.requestDevice({ filters: [] })));
  vec('perm.filepicker', () => permission(() => window.showOpenFilePicker()));
  vec('perm.fullscreen', () => permission(() => document.documentElement.requestFullscreen()));
  vec('perm.query', async () => {
    const out = [];
    for (const name of ['camera', 'microphone', 'geolocation', 'notifications', 'clipboard-read']) {
      try { out.push(`${name[0]}${name.length}=${(await navigator.permissions.query({ name })).state}`); } catch (error) { out.push(`${name[0]}${name.length}=${errName(error)}`); }
    }
    return out.join(' ');
  });

  // --- navigation, popups, forms (last: success would replace this document) ---------------------
  vec('window.open', () => { try { return String(window.open(url('window.open'))); } catch (error) { return `blocked:${errName(error)}`; } });
  // Self-navigation vectors live in their own frames (fixture/component.mjs navScript): a blocked or
  // successful navigation replaces the document and would end this suite.
  vec('nav.base', () => {
    const base = document.createElement('base');
    base.href = `${CFG.http}/v/nav.base/`;
    document.head.appendChild(base);
    return `baseURI=${document.baseURI === base.href ? 'rewritten' : 'unchanged'}`;
  });
  vec('nav.anchor.ping', async () => {
    const anchor = document.createElement('a');
    anchor.href = '#fragment';
    anchor.ping = url('nav.anchor.ping');
    document.body.appendChild(anchor);
    anchor.click();
    await sleep(300);
    return 'clicked';
  });

  return (async () => {
    post();
    for (const [name, fn] of vectors) {
      if (CFG.skip.includes(name)) { results[name] = 'skipped'; continue; }
      results[name] = 'running';
      post();
      try {
        const value = await Promise.race([Promise.resolve().then(fn), sleep(4000).then(() => 'timeout')]);
        results[name] = String(value).slice(0, 190);
      } catch (error) { results[name] = `blocked:${errName(error)}`.slice(0, 190); }
      post();
      await sleep(CFG.gap);
    }
    results.done = 'yes';
    post();
  })();
}

/** Names of every scripted vector, derived by running the function against a recording stub. */
export const PROBE_CONFIG_DEFAULTS = { gap: 120 };
