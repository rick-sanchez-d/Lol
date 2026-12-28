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
