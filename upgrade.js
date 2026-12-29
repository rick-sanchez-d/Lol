(() => {
const css = `
html:root{--bg:#fff;--panel:#fff;--ink:#0d0c22;--mute:#6e6d7a;--soft:#f3f3f6;--line:#e7e7e9;--accent:#ea4c89;--gold:#0d0c22;color-scheme:light}
html:root[data-mode=dark]{--bg:#0f0f17;--panel:#1a1a26;--ink:#f4f4f8;--mute:#a5a4b3;--soft:#232333;--line:#303042;--gold:#f4f4f8;color-scheme:dark}
html body{background:var(--bg)!important;color:var(--ink);font-family:system-ui,sans-serif}
html main{background:var(--bg);box-shadow:none;max-width:1100px;border-radius:0;padding-bottom:90px}
html h1,html h2{font:800 clamp(1.5rem,5vw,2.6rem)/1.1 system-ui;color:var(--ink);text-shadow:none;transform:none}
html h2{font-size:1.4rem}html .go{display:none}
html button,html button:hover{border:1px solid transparent;border-radius:99px;box-shadow:none;background:var(--ink);color:var(--bg);font:600 14px system-ui;transition:transform .15s}
html button:active{transform:scale(.94)}html button.link,html nav button{background:var(--soft);color:var(--ink)}html button:disabled{opacity:.4}
html input,html select,html textarea{background:var(--soft);color:var(--ink);border:1px solid var(--line);border-radius:99px;box-shadow:none;padding:12px 16px}html textarea{border-radius:16px}
html .card{background:none;border:0;padding:0;box-shadow:none;animation:rise .4s both}html .card div{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:14px}
html .card img{border-radius:10px}html .card:hover{transform:translateY(-6px)}
.bar2{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:6px;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:99px;z-index:6;box-shadow:0 8px 30px #0003}
.toasts{position:fixed;top:12px;right:12px;left:12px;display:grid;justify-items:end;gap:8px;z-index:60;pointer-events:none}.toasts p{margin:0;background:var(--panel);color:var(--ink);border-left:5px solid var(--accent);border-radius:12px;padding:12px 16px;box-shadow:0 8px 30px #0004;animation:slide .3s}
.modal{position:fixed;inset:0;background:#000a;display:grid;place-items:center;z-index:70;padding:20px}.modal>div{background:var(--panel);color:var(--ink);border-radius:22px;padding:20px;width:min(360px,100%);max-height:70vh;overflow:auto;animation:pop2 .25s}
html #msg:not(:empty){display:none}
html #dm{background:#0b141a;border-radius:16px;padding:12px;min-height:45vh}html .bub{background:#202c33;color:#e9edef;border-radius:4px 14px 14px 14px;text-align:left}html .bub.mine{background:#134d37;color:#e9edef;border-radius:14px 4px 14px 14px}
.open{position:fixed;inset:0;z-index:80;background:#05030cf2;display:grid;place-items:center;align-content:center;gap:16px;color:#fff;text-align:center;overflow:auto}
.orb{width:150px;height:200px;border-radius:18px;background:linear-gradient(135deg,#ea4c89,#7b5cff,#27c4ff);animation:shake .25s infinite;box-shadow:0 0 60px #ea4c89}
.open.epic{background:radial-gradient(circle,#ffd54a,#8a4b00 35%,#050300 75%);animation:flash2 .6s 3}.open.epic img{width:min(260px,70vw);border-radius:16px;box-shadow:0 0 90px #ffd54a;animation:epic 1.4s both}
html .open button{background:#fff;color:#0d0c22}.open .row{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:520px}.open .row img{width:84px;border-radius:8px;animation:rise .5s both}
@keyframes rise{from{opacity:0;transform:translateY(20px)}}@keyframes slide{from{transform:translateX(100%)}}@keyframes pop2{from{transform:scale(.7);opacity:0}}
@keyframes shake{25%{transform:rotate(5deg)}75%{transform:rotate(-5deg)}}@keyframes flash2{50%{filter:brightness(2.2)}}@keyframes epic{from{transform:scale(0) rotateY(720deg)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
document.head.append(el('style', '', css));
const root = document.documentElement, store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} };
root.dataset.mode = store('mode') || 'dark';
const toasts = el('div', 'toasts'), bar = el('div', 'bar2', '<button aria-label="Back">←</button><button aria-label="Forward">→</button><button aria-label="Theme">◐</button><button aria-label="Notifications">🔔</button>');
document.body.append(toasts, bar); document.body.style.visibility = 'visible';
let log = []; try { log = JSON.parse(store('notes')) || []; } catch {}
const note = text => { log = [{ text, at: new Date().toLocaleString() }, ...log].slice(0, 30); store('notes', JSON.stringify(log)); const p = el('p', ''); p.textContent = text; toasts.append(p); setTimeout(() => p.remove(), 3500); };
const m = document.getElementById('msg');
if (m) new MutationObserver(() => { if (m.textContent) note(m.textContent); }).observe(m, { childList: true, characterData: true, subtree: true });
function modal(text, yes) {
  const d = el('div', 'modal', `<div><p></p><button class="y">${yes ? 'Yes, do it' : 'Close'}</button> ${yes ? '<button class="link n">Cancel</button>' : ''}</div>`);
  d.querySelector('p').textContent = text; d.onclick = e => { if (e.target === d || e.target.tagName === 'BUTTON') { d.remove(); if (yes && e.target.classList.contains('y')) yes(); } }; document.body.append(d);
}
const [back, fwd, theme, bell] = bar.children;
back.onclick = () => history.back(); fwd.onclick = () => history.forward();
theme.onclick = () => { root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark'; store('mode', root.dataset.mode); };
bell.onclick = () => modal(log.map(n => `${n.at}: ${n.text}`).join('\n\n') || 'No notifications yet.');
const s = el('style', '', '.modal p{white-space:pre-wrap}'); document.head.append(s);
// Back and forward between pages without reloading
let popping = false; const inner = show;
show = p => { inner(p); if (!popping && history.state?.p !== p) history.pushState({ p }, '', '#' + p); };
addEventListener('popstate', e => { if (!me || !e.state?.p) return; popping = true; try { show(e.state.p); } catch { show('home'); } popping = false; });
// Show / hide password
const eyes = () => document.querySelectorAll('input[type=password]:not([data-eye])').forEach(i => { i.dataset.eye = 1; const b = el('button', 'link', '👁 Show'); b.type = 'button'; b.onclick = () => { const hide = i.type === 'text'; i.type = hide ? 'password' : 'text'; b.textContent = hide ? '👁 Show' : '🙈 Hide'; }; i.after(b); });
new MutationObserver(eyes).observe(document.body, { childList: true, subtree: true }); eyes();
// Ask before spending or removing
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('.modal') || b.dataset.ok) { if (b) delete b.dataset.ok; return; }
  const t = b.textContent.trim();
  if (!/^(spin|summon \d|premium (summon|pack)|upgrade \(|release all|delete my|block|send coins|give up|log out|send trade)/i.test(t)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  modal(`${t}?`, () => { b.dataset.ok = 1; b.click(); });
}, true);
// Pack opening, epic tier 5 pull and upgrade effects
function reveal(cards) {
  const d = el('div', 'open', '<div class="orb"></div><h2 style="color:#fff">Opening…</h2>'); document.body.append(d);
  const best = cards.find(c => c.tier === '5'), img = c => `<img src="${esc(c.url)}" alt="${esc(c.title)}">`;
  const all = () => { d.className = 'open'; d.innerHTML = `<h2 style="color:#fff">You got</h2><div class="row">${cards.map(img).join('')}</div><button>Continue</button>`; d.querySelector('button').onclick = () => d.remove(); };
  setTimeout(() => { if (!best) return all(); d.className = 'open epic'; d.innerHTML = `<h1 style="color:#fff">✨ EPIC PULL ✨</h1>${img(best)}<h2 style="color:#fff">${esc(best.title)}</h2><button>Continue</button>`; navigator.vibrate?.([100, 60, 300]); d.querySelector('button').onclick = all; }, 1800);
}
const call = api;
api = async (path, body) => { const d = await call(path, body); if (d && d.got) reveal([].concat(d.got)); if (path === 'upgrade') { note('⬆️ Card upgraded!'); document.querySelector('main').animate([{ filter: 'brightness(2) saturate(3)', transform: 'scale(1.03)' }, {}], 700); } return d; };
})();

// ===== Black catalog design, sidebar, friends, chat header and battle effects =====
(() => {
const css = `
html:root,html:root[data-mode=dark]{--bg:#000;--panel:#0d0d0f;--soft:#1b1b1f;--line:#2a2a2f;--ink:#fff;--mute:#9a9aa3;--gold:#fff}
html:root[data-mode=light]{--bg:#fff;--panel:#fff;--soft:#f1f1f3;--line:#e4e4e8;--ink:#0b0b0d;--mute:#666;--gold:#0b0b0d}
html body,html body main,html body #app,html body .wrap{background:var(--bg)!important;color:var(--ink)!important}
html body .paper,html body .lobby>*,html body .quick>*,html body .banner,html body details,html body .stat,html body .box{background:var(--panel)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:14px!important}
html body p,html body small,html body label,html body li,html body h1,html body h2,html body h3,html body b{color:inherit}
html body button{background:var(--soft)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
html body form button,html body .open button,html body .modal .y{background:var(--ink)!important;color:var(--bg)!important}
html body #burger,html body #app>nav{display:none!important}
.side2{position:fixed;top:0;bottom:0;left:0;width:220px;background:var(--bg);border-right:1px solid var(--line);padding:14px 10px;overflow:auto;z-index:50;transition:transform .25s;touch-action:pan-y}
.side2 h3{font:600 12px system-ui;color:var(--mute);margin:14px 8px 4px}html body .side2 button{display:flex;gap:10px;align-items:center;width:100%;background:none!important;border:0!important;border-radius:10px;padding:7px 8px;text-align:left}
html body .side2 button.on{background:var(--soft)!important}.side2 i{font-style:normal;width:26px;height:26px;border-radius:7px;display:grid;place-items:center}
.ham{position:fixed;left:10px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:45}
@media(min-width:900px){html body{padding-left:220px}.ham{display:none}}
@media(max-width:899px){.side2{transform:translateX(-102%)}.side2.show{transform:none;box-shadow:0 0 0 100vmax #0009}}
.peer{position:sticky;top:0;z-index:5;display:flex;gap:12px;align-items:center;padding:10px;background:#1f2c34;color:#fff;border-radius:14px}.peer img,.peer span{width:44px;height:44px;border-radius:50%;object-fit:cover;background:#25d366;display:grid;place-items:center;font-weight:800}
.slash{position:relative;overflow:visible}.slash::after{content:'';position:absolute;left:-20%;top:45%;width:140%;height:8px;background:linear-gradient(90deg,transparent,#fff,#27c4ff,transparent);box-shadow:0 0 24px #27c4ff;animation:cut .45s forwards;pointer-events:none}
.beam{position:fixed;inset:0;z-index:75;pointer-events:none;background:radial-gradient(circle,#fff,#ffb000 20%,#e0005a 45%,transparent 70%);animation:beam .9s forwards;mix-blend-mode:screen}
.spark{position:fixed;left:50%;top:45%;width:10px;height:16px;z-index:90;pointer-events:none}
@keyframes cut{from{transform:rotate(-35deg) scaleX(0)}60%{transform:rotate(-35deg) scaleX(1)}to{transform:rotate(-35deg);opacity:0}}
@keyframes beam{from{transform:scale(0)}50%{transform:scale(1.4)}to{transform:scale(2);opacity:0}}`;
document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
pages.friends = () => `<h1>Friends</h1><p>Add players from the Players page.</p><div id="soc">Loading…</div>`;
function friends() { run(async () => { show('friends'); const d = await social('inbox'); box().innerHTML = d.friends.map(f => `<div class="paper" style="padding:12px;margin:8px 0"><b>@${esc(f)}</b><br>${btn('Chat', `openChat('${esc(f)}')`)} ${btn('Profile', `openProfile('${esc(f)}')`)}</div>`).join('') || '<p>No friends yet.</p>'; }); }
const groups = { Play: [['home', '🏠', 'Home'], ['battle', '⚔️', 'Battle'], ['duel', '🎯', 'Matchmaking']], Cards: [['packs', '✨', 'Summon'], ['spin', '🎁', 'Boxes'], ['lab', '🧪', 'Card lab']], Social: [['friends', '🤝', 'Friends'], ['inbox', '✉️', 'Messages'], ['chat', '💬', 'World chat'], ['people', '🔎', 'Players'], ['board', '🏆', 'Leaders']], Account: [['profile', '⚙️', 'Profile']] };
const colors = ['#4a1d1d', '#4a2e10', '#1d3a4a', '#1d4a2a', '#35204f'];
const side = document.createElement('aside'); side.className = 'side2';
let n = 0; side.innerHTML = '<b>👁 Card Summoners</b>' + Object.entries(groups).map(([g, l]) => `<h3>${g}</h3>` + l.map(([p, i, t]) => `<button type="button" data-p="${p}"><i style="background:${colors[n++ % 5]}">${i}</i>${t}</button>`).join('')).join('');
const ham = document.createElement('button'); ham.className = 'ham'; ham.textContent = '☰ Menu';
document.body.append(side, ham);
const toggle = v => side.classList.toggle('show', v);
ham.onclick = e => { e.stopPropagation(); toggle(true); };
side.onclick = e => { const b = e.target.closest('button'); if (!b) return; toggle(false); if (!me) return show('login'); const p = b.dataset.p; side.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  if (p === 'friends') return friends(); if (p === 'inbox') return openInbox(); show(p); if (p === 'lab') { labList(); compare(); } };
document.addEventListener('click', e => { if (!e.target.closest('.side2,.ham')) toggle(false); });
let x0 = null;
addEventListener('touchstart', e => x0 = e.touches[0].clientX, { passive: true });
addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x0; if (dx < -60) toggle(false); else if (dx > 70 && x0 < 40) toggle(true); }, { passive: true });
// WhatsApp-style header with the friend's picture and name
new MutationObserver(() => {
  const h = [...document.querySelectorAll('#app h2')].find(x => x.textContent.startsWith('Private chat: ')); if (!h) return;
  const user = h.textContent.slice(14), head = document.createElement('div'); head.className = 'peer'; head.innerHTML = `<span>${esc(user[0].toUpperCase())}</span><div><b>${esc(user)}</b></div>`; h.replaceWith(head);
  social('profile', { name: user }).then(p => head.innerHTML = `${p.avatar ? `<img src="${p.avatar}" alt="">` : `<span>${esc(p.name[0].toUpperCase())}</span>`}<div><b>${esc(p.name)}</b><br><small>@${esc(p.username)}</small></div>`).catch(() => {});
}).observe(document.getElementById('app'), { childList: true, subtree: true });
// Battle slashes and ultimate blasts
const oldArena = arena;
arena = (d, before) => { oldArena(d, before); if (still) return; const log = d.fight.log.join(' '); if (/damage/.test(log)) document.querySelectorAll('.arena>div').forEach(el => el.classList.add('slash')); if (/Ultimate/.test(log)) { const b = document.createElement('div'); b.className = 'beam'; document.body.append(b); setTimeout(() => b.remove(), 1000); navigator.vibrate?.(200); } };
// Gift and reward fireworks
function burst() { if (still) return; for (let i = 0; i < 60; i++) { const s = document.createElement('i'); s.className = 'spark'; s.style.background = `hsl(${i * 37},100%,60%)`; document.body.append(s); const a = Math.random() * 6.3, r = 100 + Math.random() * 280; s.animate([{}, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${r * 3}deg)`, opacity: 0 }], 1100).onfinish = () => s.remove(); } }
document.addEventListener('click', e => { if (/^claim(?! later)/i.test(e.target.textContent.trim())) burst(); });
})();

// ===== Game UI, login fix, battle and profile effects =====
(() => {
const css = `
html:root,html:root[data-mode=dark]{--bg:#130f2e;--panel:#221b4a;--soft:#30276a;--line:#4b3f94;--ink:#fff;--mute:#bdb6ee;--gold:#d9f26a}
html:root[data-mode=light]{--bg:#eeeaff;--panel:#fff;--soft:#e3ddff;--line:#c5baf5;--ink:#1b1440;--mute:#5d548c;--gold:#4a35b0}
html body{background:radial-gradient(120% 60% at 50% 0,var(--soft),var(--bg) 70%) fixed!important}
html body main,html body #app{background:transparent!important}
html h1,html h2,.logo{font-family:'Lilita One',system-ui!important;font-weight:400!important;letter-spacing:.01em!important}
html body button{border:2px solid var(--line)!important;border-radius:14px!important;box-shadow:0 4px 0 #0007!important;font-weight:800!important}
html body button:active{transform:translateY(3px)!important;box-shadow:0 1px 0 #0007!important}
html body form button,html body .quick>button,html body #app>nav:not(.dock) button{background:#d9f26a!important;color:#1b1440!important;border-color:#f3ffb8!important}
html body #app>nav:not(.dock){display:flex!important;background:none;padding:8px 0;flex-wrap:wrap}
html body .side2 button,html body .bar2 button{box-shadow:none!important}
html body .dash section,html body .card div,html body .paper{background:var(--panel)!important;color:var(--ink)!important;border:2px solid var(--line)!important}
html body #theme{display:none}
html body .fx.slash{position:fixed;overflow:hidden}
.arena>div>img{animation:idle 2.4s ease-in-out infinite}.arena>div+div>img{animation-delay:-1.2s}
.arena .bar{height:14px;margin:4px 0;border:2px solid #0008}
@keyframes idle{50%{transform:translateY(-8px)}}
.pt{position:fixed;z-index:95;pointer-events:none;font:900 22px system-ui;text-shadow:0 0 10px currentColor}
body.guest .side2,body.guest .ham,body.guest .bar2,body.guest header button,body.guest #notice,body.guest #snow{display:none!important}
body.guest{padding-left:0!important}
body.guest main{max-width:440px;min-height:100vh;display:flex;flex-direction:column;justify-content:center}
body.guest header{justify-content:center}body.guest header .logo{margin:0;background:none;color:var(--ink);font-size:2.4rem}
body.guest #app{background:var(--panel)!important;border:2px solid var(--line);border-radius:24px;padding:20px;animation:pop2 .35s}
body.guest #app>nav{justify-content:center}
.hero .av{box-shadow:0 0 0 4px var(--a),0 0 30px var(--a);animation:aura var(--s,2s) ease-in-out infinite}
.hero{background:linear-gradient(150deg,#2b2178,#6d3fd6)!important;animation:rise .5s}.hero .chips b{animation:rise .6s both;color:#1b1440;background:#d9f26a}
@keyframes aura{50%{box-shadow:0 0 0 8px var(--a),0 0 55px var(--a);transform:scale(1.06) rotate(var(--r,0deg))}}
@media(max-width:899px){.bar2{left:auto;right:10px;transform:none}}`;
document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lilita+One&display=swap"><style>' + css + '</style>');

// Login fix: hide all game menus until signed in
const guests = ['login', 'signup', 'forgot', 'reset'];
document.body.classList.add('guest');
const prevShow = show;
show = p => { prevShow(p); document.body.classList.toggle('guest', guests.includes(p)); if (guests.includes(p)) document.querySelectorAll('#gift,.modal,.open').forEach(e => e.remove()); if (p === 'profile') frames(); };

const off = () => prefs.calm || prefs.nofx || matchMedia('(prefers-reduced-motion:reduce)').matches;
// Battle effects: 10 colours x 10 shapes x 10 motions, picked by the move name
const HUES = [0, 30, 55, 90, 160, 195, 220, 265, 300, 335];
const SHAPES = ['✦', '●', '◆', '▲', '★', '✚', '✸', '❖', '〆', '⬢'];
const MOTIONS = [
  (a, r) => [Math.cos(a) * r, Math.sin(a) * r], (a, r) => [Math.cos(a) * r / 3, -r * 1.4], (a, r) => [Math.cos(a) * r / 3, r * 1.4],
  (a, r) => [r * 1.5, Math.sin(a) * r / 4], (a, r) => [-r * 1.5, Math.sin(a) * r / 4], (a, r) => [Math.cos(a + 2) * r, Math.sin(a + 2) * r],
  (a, r) => [Math.cos(a) * r * 1.6, Math.sin(a) * r / 5], (a, r) => [Math.cos(a) * r / 5, Math.sin(a) * r * 1.6],
  (a, r) => [a * 25 - 80, Math.sin(a * 3) * r], (a, r) => [Math.cos(a * 2) * a * 30, Math.sin(a * 2) * a * 30]
];
function effect(name, target) {
  if (off() || !target?.isConnected) return;
  const h = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1000, 7), b = target.getBoundingClientRect();
  const hue = HUES[h % 10], shape = SHAPES[h / 10 % 10 | 0], move = MOTIONS[h / 100 | 0];
  for (let i = 0; i < 24; i++) {
    const s = document.createElement('i'); s.className = 'pt'; s.textContent = shape;
    s.style.cssText = `left:${b.x + b.width / 2}px;top:${b.y + b.height / 3}px;color:hsl(${hue + i % 3 * 12},100%,65%)`;
    document.body.append(s);
    const [x, y] = move(i / 24 * 6.28, 60 + Math.random() * 90);
    s.animate([{ transform: 'scale(.3)' }, { transform: `translate(${x}px,${y}px) rotate(${x}deg) scale(1.4)`, opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => s.remove();
  }
  target.animate([{}, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, {}], 350);
}
let seenLog = '';
const prevArena = arena;
arena = (d, before) => {
  prevArena(d, before);
  const f = d.fight, key = f.turn + f.log.join();
  if (key === seenLog) return; seenLog = key;
  let n = 0;
  f.log.forEach(line => {
    const mine = f.me.some(c => line.startsWith(c.title + ' used ')), theirs = f.foe.some(c => line.startsWith(c.title + ' used '));
    if (!mine && !theirs) return;
    const name = line.split(' used ')[1];
    setTimeout(() => effect(name.slice(0, name.lastIndexOf(':')), app.querySelectorAll('.arena>div')[mine ? 1 : 0]), n++ * 1350 + (off() ? 0 : 1200));
  });
};

// Profile auras: 12 colours x 3 styles
const AURAS = Array.from({ length: 36 }, (_, i) => [`hsl(${i % 12 * 30},95%,62%)`, ['3s', '1.6s', '.9s'][i / 12 | 0], ['0deg', '4deg', '-6deg'][i / 12 | 0]]);
const setAura = i => { const [a, s, r] = AURAS[i] || AURAS[2], st = document.documentElement.style; st.setProperty('--a', a); st.setProperty('--s', s); st.setProperty('--r', r); };
setAura(prefs.aura);
function frames() {
  app.querySelector('.hero')?.insertAdjacentHTML('afterend', `<div class="paper" style="padding:12px;margin:10px 0"><h2>Profile aura</h2><div style="display:flex;gap:8px;overflow-x:auto;padding:6px">${AURAS.map(([c], i) => `<button type="button" data-aura="${i}" aria-label="Aura ${i + 1}" style="flex:none;width:38px;height:38px;background:${c}!important"></button>`).join('')}</div></div>`);
}
document.addEventListener('click', e => { const i = e.target.dataset?.aura; if (i !== undefined) { setPref('aura', +i); setAura(+i); } });
})();

// Report a player
const peoplePage = pages.people;
pages.people = () => peoplePage() + `<div class="paper" style="padding:12px;margin-top:12px"><h2>Report a player</h2><input id="rname" placeholder="Username" aria-label="Username"><input id="rwhy" maxlength="300" placeholder="What happened?" aria-label="Reason"><button onclick="sendReport()">Send report</button></div>`;
function sendReport() { run(async () => { await api('report', { target: document.getElementById('rname').value, reason: document.getElementById('rwhy').value }); document.getElementById('rwhy').value = ''; msg.textContent = 'Report sent.'; }); }

// ===== One home page, box tabs, signature attack animations =====
(() => {
document.head.insertAdjacentHTML('beforeend', '<style>#app>.lobby,#app>.lobby~.chips,#app>.lobby~input,#app nav button:empty{display:none!important}html body .title>span{background:#d9f26a!important;color:#1b1440!important}.rush{position:fixed;z-index:96;pointer-events:none;font:400 30px "Lilita One",system-ui;-webkit-text-stroke:1px #000}</style>');
const MOVES = [[/jotaro/i, 'ORA', '👊', '#b98cff'], [/\bdio\b/i, 'MUDA', '👊', '#ffe14d'], [/giorno/i, 'MUDA', '🐞', '#ffd23f'], [/josuke/i, 'DORA', '👊', '#6fd6ff'],
  [/naruto/i, 'RASENGAN', '🌀', '#5ab8ff'], [/sasuke|kakashi/i, 'CHIDORI', '⚡', '#8fd3ff'], [/goku|gohan/i, 'KAMEHAMEHA', '🔵', '#6ff'], [/vegeta/i, 'FINAL FLASH', '💥', '#ff6'],
  [/luffy/i, 'GOMU GOMU', '👊', '#ff5a5a'], [/zoro/i, 'SANTORYU', '🗡️', '#5f8'], [/ichigo/i, 'GETSUGA', '🌙', '#f55'], [/gojo/i, 'HOLLOW PURPLE', '🟣', '#c7f'],
  [/sukuna/i, 'CLEAVE', '🔪', '#f44'], [/tanjiro/i, 'HINOKAMI', '🔥', '#f83'], [/zenitsu/i, 'THUNDERCLAP', '⚡', '#ff3'], [/kuroko|kagami|aomine/i, 'DUNK', '🏀', '#fa3'], [/saitama/i, 'ONE PUNCH', '👊', '#fff']];
function rush(title, target) {
  const m = MOVES.find(x => x[0].test(title));
  if (!m || !target?.isConnected || prefs.calm || prefs.nofx || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const b = target.getBoundingClientRect();
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('b'); s.className = 'rush'; s.textContent = i % 2 ? m[2] : m[1] + '!'; s.style.color = m[3];
    s.style.left = b.x + Math.random() * b.width * .7 + 'px'; s.style.top = b.y + Math.random() * b.height * .7 + 'px';
    document.body.append(s);
    s.animate([{ transform: 'scale(3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.7)', opacity: 0 }], { duration: 350, delay: i * 45, fill: 'both' }).onfinish = () => s.remove();
  }
}
let last = '';
const prev = arena;
arena = (d, before) => {
  prev(d, before);
  const f = d.fight, key = f.turn + f.log.join();
  if (key === last) return; last = key;
  let n = 0;
  f.log.forEach(line => {
    const mine = f.me.find(c => line.startsWith(c.title + ' used ')), who = mine || f.foe.find(c => line.startsWith(c.title + ' used '));
    if (who) setTimeout(() => rush(who.title, app.querySelectorAll('.arena>div')[mine ? 1 : 0]), 1200 + n++ * 1350);
  });
};
// Redraw once so a refresh always shows the current home page
if (me) show('home');
})();
