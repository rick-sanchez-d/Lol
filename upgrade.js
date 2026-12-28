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
.bar2{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:6px;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:99px;z-index:40;box-shadow:0 8px 30px #0003}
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
root.dataset.mode = store('mode') || 'light';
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
