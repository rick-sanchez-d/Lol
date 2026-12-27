const social = (action, extra = {}) => api('social', { action, ...extra });
const run = async f => { try { await f(); } catch (x) { msg.textContent = x.message; } };
const btn = (label, call) => `<button class="link" onclick="${call}">${label}</button>`;
const box = () => document.getElementById('soc');
let person = '', theirCards = [];
pages.people = () => `${nav()}<h1>Find players</h1><input id="who" placeholder="Exact username" aria-label="Username"><p><button onclick="openProfile(document.getElementById('who').value.trim().toLowerCase())">Search</button></p><div id="soc"></div>`;
function openProfile(n) { run(async () => {
  const p = await social('profile', { name: n }); person = p.username; theirCards = p.cards; show('people');
  const opts = l => l.map(c => `<option value="${esc(c.url)}">${esc(c.title)} (${c.power})</option>`).join('');
  box().innerHTML = `${p.avatar ? `<img class="av" src="${p.avatar}" alt="">` : ''}<h2>${esc(p.name)}</h2><p>@${esc(p.username)}. ${p.wins} wins, ${p.losses} losses.</p><p>${esc(p.bio)}</p>
  <nav>${p.blocked ? btn('Unblock', "act2('unblock')") : (p.friend ? btn('Private chat', 'openChat(person)') : btn('Add friend', "act2('friend')")) + btn('Block', "act2('block')")}</nav>
  <h2>Offer a trade</h2><select id="mine" aria-label="Your card">${opts(me.cards.slice(0, 100))}</select><p>for</p><select id="theirs" aria-label="Their card">${opts(p.cards)}</select><p><button onclick="offer()">Send trade offer</button></p><div class="cards">${p.cards.slice(0, 12).map(card).join('')}</div>`;
}); }
function act2(a) { run(async () => { await social(a, { name: person }); openProfile(person); msg.textContent = 'Done.'; }); }
function offer() { run(async () => { await social('trade', { name: person, mine: document.getElementById('mine').value, theirs: document.getElementById('theirs').value }); msg.textContent = 'Trade offer sent.'; }); }
let items=[], admin=false, folder='All', query='', friends=[], seen;
const when = t => t ? new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '';
function take(d) {
  items = d.items; admin = d.admin; if (d.me) me = d.me;
  unread = items.filter(x => !x.read).length;
  const bell = document.getElementById('bell'); bell.hidden = false; bell.querySelector('b').textContent = unread || '';
  const ids = items.map(x => x.id);
  if (seen && items.some(x => !x.read && !seen.includes(x.id))) msg.textContent = 'You have new mail.';
  seen = ids;
  offerGift();
}
const mailDo = async (what, extra = {}) => take(await api('mail', { do: what, ...extra }));
pages.inbox = () => `${nav()}<h1>Inbox</h1><input placeholder="Search mail" aria-label="Search mail" oninput="query=this.value.toLowerCase();list()"><nav>${['All','News','Gifts','Requests','Starred','Friends', ...(admin ? ['Admin'] : [])].map(f => btn(f, `folder='${f}';list()`)).join('')}</nav><div id="soc">Loading…</div>`;
function list() {
  const el = box(); if (!el) return;
  if (folder === 'Friends') return el.innerHTML = friends.map(f => `<p>@${esc(f)} ${btn('Profile', `openProfile('${esc(f)}')`)}${btn('Chat', `openChat('${esc(f)}')`)}</p>`).join('') || '<p>No friends yet. Find players under People.</p>';
  if (folder === 'Admin') return el.innerHTML = `<h2>Send to all players</h2><form onsubmit="send(event)"><input name="title" placeholder="Subject" maxlength="80" required><textarea name="body" placeholder="Message" maxlength="1000" rows="5" required></textarea><input name="coins" type="number" min="0" max="100000" placeholder="Gift coins (optional)"><input name="card" placeholder="Gift card: exact name (optional)"><label><input type="checkbox" name="pin" style="width:auto"> Pin to top</label><button>Send to everyone</button></form>`;
  const pick = { All: () => true, News: x => x.kind === 'news', Gifts: x => x.gift, Requests: x => x.kind !== 'news', Starred: x => x.star }[folder];
  const shown = items.filter(x => pick(x) && (x.subject + x.body + x.from).toLowerCase().includes(query));
  el.innerHTML = `<p>${btn('Mark all read', "run(async()=>{await mailDo('readall');list()})")}${items.some(x => x.gift && !x.claimed) ? btn('Claim all gifts', 'claimGift()') : ''}</p>` + (shown.map(x => `<button class="row ${x.read ? '' : 'new'}" onclick="openMail('${x.id}')"><span class="dot">${esc(x.from[0].toUpperCase())}</span><span class="t"><b>${esc(x.from)}</b><em>${x.pin ? '📌 ' : ''}${x.star ? '★ ' : ''}${x.gift && !x.claimed ? '🎁 ' : ''}${esc(x.subject)}</em>${esc(x.body)}</span><small>${when(x.at)}</small></button>`).join('') || '<p>Nothing here yet.</p>');
}
function openMail(id) { run(async () => {
  await mailDo('read', { id }); const x = items.find(i => i.id === id); if (!x) return list();
  const c = `'${x.id}'`;
  box().innerHTML = `${btn('Back', 'list()')}<article class="paper"><h2>${esc(x.subject)}</h2><small>From ${esc(x.from)} ${when(x.at)}</small><p style="white-space:pre-wrap">${esc(x.body)}</p>
  ${x.art.length ? `<div class="cards">${x.art.map(card).join('')}</div>` : ''}${x.gift ? (x.claimed ? '<p>Gift claimed.</p>' : `<button onclick="claimGift(${c})">Claim gift${x.coins ? ' + ' + x.coins + ' coins' : ''}</button>`) : ''}
  ${x.kind === 'news' || x.kind === 'note' ? '' : `${btn('Accept', `answer(${c},true,'${x.kind}')`)}${btn('Decline', `answer(${c},false)`)}`}
  <p>${btn(x.star ? 'Unstar' : 'Star', `run(async()=>{await mailDo('star',{id:${c}});openMail(${c})})`)}${x.kind === 'news' || x.kind === 'note' ? btn('Delete', `run(async()=>{await mailDo('hide',{id:${c}});list()})`) : ''}${admin && x.kind === 'news' ? btn('Recall for everyone', `run(async()=>{await mailDo('recall',{id:${c}});list()})`) : ''}</p></article>`;
}); }
function claimGift(id) { run(async () => { const before = me.coins; await mailDo(id ? 'claim' : 'claimall', { id }); list(); msg.textContent = 'Gift claimed. Check your cards.'; }); }
function send(e) { e.preventDefault(); const f = e.target; run(async () => { await mailDo('send', Object.fromEntries(new FormData(f))); f.reset(); msg.textContent = 'Sent to all players.'; }); }
function openInbox() { run(async () => {
  show('inbox'); friends = (await social('inbox')).friends; take(await api('mail')); show('inbox'); list();
}); }
function answer(id, yes, kind) { run(async () => {
  await social('answer', { id, yes }); me = await api('me');
  if (yes && kind === 'battle') { show('duel'); return pvp({ action: 'accept' }); }
  openInbox();
}); }
let chatWith = '';
function drawDm(d) { const l = document.getElementById('dm'); if (l) l.innerHTML = d.chat.map(m => `<p style="text-align:${m.from === chatWith ? 'left' : 'right'}">${esc(m.msg)}</p>`).join('') || 'Say hello.'; }
function openChat(n) { run(async () => {
  chatWith = n; const d = await social('chat', { name: n }); show('inbox');
  box().innerHTML = `<h2>@${esc(n)}</h2><div id="dm" style="max-height:45vh;overflow:auto"></div><input id="line" maxlength="300" aria-label="Message"><p><button onclick="say()">Send</button></p>`; drawDm(d);
}); }
function say() { run(async () => { const i = document.getElementById('line'); drawDm(await social('say', { name: chatWith, msg: i.value })); i.value = ''; }); }
setInterval(() => { if (document.getElementById('dm') && !document.hidden) social('chat', { name: chatWith }).then(drawDm).catch(() => {}); }, 5000);
function upgrade(url) { run(async () => { me = await api('upgrade', { url }); show('home'); msg.textContent = 'Card upgraded. More HP and power.'; }); }

const check = () => { if (me && !document.hidden) api('mail').then(take).catch(() => {}); if (!me) { document.getElementById('bell').hidden = true; seen = undefined; } };
setInterval(check, 20000); setTimeout(check, 1500);
document.getElementById('bell').onclick = openInbox;
const setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.theme2 = t; } catch {} };
try { setTheme(localStorage.theme2 || 'light'); } catch {}
document.getElementById('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
let toastTimer; new MutationObserver(() => { clearTimeout(toastTimer); toastTimer = setTimeout(() => msg.textContent = '', 4000); }).observe(msg, { childList: true });

// Christmas gift pop-up
const later = new Set();
function offerGift() {
  const x = items.find(i => i.gift && !i.claimed && !later.has(i.id));
  if (!x || document.getElementById('gift') || document.getElementById('dm') || app.querySelector('.arena')) return;
  const el = document.createElement('div'); el.id = 'gift';
  el.innerHTML = `<div class="rays"></div><div class="pop"><h1>${esc(x.subject)}</h1><p>From admin</p><div class="duo">${x.art.map(card).join('')}</div>${x.coins ? `<p>${x.coins} coins</p>` : ''}<button id="now">Claim</button> <button class="link" id="wait">Claim later</button></div>`;
  document.body.append(el); beep(880);
  el.querySelector('#wait').onclick = () => { later.add(x.id); el.remove(); msg.textContent = 'Saved in Inbox, under Gifts.'; };
  el.querySelector('#now').onclick = () => run(async () => { await mailDo('claim', { id: x.id }); el.remove(); show('home'); msg.textContent = 'Gift claimed. Merry Christmas!'; beep(1320); });
}
// Sound and vibration
let sound = true, audio;
function beep(hz) { if (!sound) return; try { audio ||= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.3); } catch {} }
document.getElementById('theme').insertAdjacentHTML('beforebegin', '<button class="link" id="mute" aria-label="Sound">🔊</button>');
document.getElementById('mute').onclick = e => { sound = !sound; e.target.textContent = sound ? '🔊' : '🔇'; };
// Skill cut-ins, damage numbers, VS intro
let lastFx = '', wasFighting = false;
const kind = n => /time|world|warudo/i.test(n) ? 'time' : /fire|flame|flash|amaterasu|sun/i.test(n) ? 'fire' : /thunder|lightning|chidori|godspeed/i.test(n) ? 'volt' : /ice|freeze|water/i.test(n) ? 'ice' : /slash|sword|rapier|blade|cleave/i.test(n) ? 'slash' : 'burst';
function overlay(cls, html, ms) { const el = document.createElement('div'); el.className = 'fx ' + cls; el.innerHTML = html; document.body.append(el); setTimeout(() => el.remove(), ms); }
const plainArena = arena;
arena = (d, before) => {
  plainArena(d, before);
  const f = d.fight, all = [...f.me, ...f.foe], key = f.log.join() + all.map(c => c.hp);
  if (key === lastFx) return; lastFx = key;
  if (f.log[0] === 'Fight!') return overlay('vs', `<b>${esc(f.me[f.a].title)}</b><h1>VS</h1><b>${esc(f.foe[f.b].title)}</b>`, 1500);
  let wait = 0;
  f.log.forEach(line => {
    const c = all.find(x => line.startsWith(x.title + ' used ')); if (!c) return;
    const rest = line.slice(c.title.length + 6), cut = rest.lastIndexOf(': '), name = rest.slice(0, cut).replace('Ultimate: ', ''), hit = rest.slice(cut + 2);
    setTimeout(() => { overlay(kind(name), `<img src="${esc(c.url)}" alt=""><h1>${esc(name)}</h1><p>${esc(hit)}</p>`, 1300); beep(kind(name) === 'time' ? 110 : 440); navigator.vibrate?.(80); }, wait);
    wait += 1350;
  });
};
// Lobby, card filters, duel friends, chat bubbles
const plainHome = pages.home;
pages.home = () => nav() + `<div class="lobby">${[['battle','⚔️','Play match'],['duel','🤝','Live duel'],['packs','🎴','Summon'],['spin','🎁','Boxes']].map(([p, i, l]) => `<button onclick="show('${p}')"><span>${i}</span>${l}</button>`).join('')}</div><div class="chips"><b>🪙 ${me.coins}</b><b>⭐ Level ${me.level}</b><b>💎 ${me.points}</b><b>⏳ <i id="reset"></i></b></div><input placeholder="Search your cards" aria-label="Search your cards" oninput="sift(this.value)">` + plainHome().replace(nav(), '');
function sift(q) { app.querySelectorAll('.cards>div').forEach(e => e.hidden = !e.textContent.toLowerCase().includes(q.toLowerCase())); }
setInterval(() => { const el = document.getElementById('reset'); if (el) { const s = 86400 - Math.floor(Date.now() / 1000) % 86400; el.textContent = `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`; } }, 1000);
const lastShow = show;
show = p => { lastShow(p); if (p === 'duel') run(async () => { const f = (await social('inbox')).friends; app.querySelector('#pvp')?.insertAdjacentHTML('beforebegin', '<h2>Friends</h2>' + (f.map(n => `<button class="row" onclick="challenge('${esc(n)}')"><span class="dot">${esc(n[0].toUpperCase())}</span><span class="t"><b>${esc(n)}</b></span>⚔️</button>`).join('') || '<p>Add friends under People.</p>')); }); };
function challenge(n) { run(async () => { await api('pvp', { action: 'challenge', opponent: n }); msg.textContent = 'Challenge sent to ' + n + '.'; }); }
drawChat = l => { const el = document.getElementById('chat'); if (!el) return; el.innerHTML = l.map(m => `<p class="bub ${m.user === me.username ? 'mine' : ''}"><small>${esc(m.name)}</small><br>${esc(m.msg)}</p>`).join('') || 'No messages yet.'; el.scrollTop = el.scrollHeight; };
document.body.insertAdjacentHTML('beforeend', '<div id="snow" aria-hidden="true">' + Array.from({ length: 24 }, (_, i) => `<i style="left:${i * 37 % 100}%;animation-delay:-${i % 9}s;animation-duration:${7 + i % 5}s">❄</i>`).join('') + '</div>');
if (me) show('home');

// Profile picture upload
function pick(el) { const f = el.files[0]; if (!f) return; const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), s = Math.min(im.width, im.height); c.width = c.height = 160; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 160, 160); avatar = c.toDataURL('image/jpeg', 0.7); msg.textContent = 'Picture ready. Tap Save profile.'; URL.revokeObjectURL(im.src); }; im.onerror = () => msg.textContent = 'That picture could not be read.'; im.src = URL.createObjectURL(f); }
// Profiles with favourite card and big 3
const rankName = l => l >= 20 ? 'Legend' : l >= 10 ? 'Champion' : l >= 5 ? 'Elite' : 'Rookie';
const hero = p => `<div class="hero">${p.avatar ? `<img class="av" src="${p.avatar}" alt="">` : '<div class="av"></div>'}<h2>${esc(p.name)}</h2><p>${rankName(p.level)}, level ${p.level}</p><div class="chips"><b>${p.wins} wins</b><b>${p.losses} losses</b><b>${Math.round(100 * p.wins / (p.wins + p.losses || 1))}% win rate</b></div>${p.wins >= 10 ? '<p>🏅 10 wins badge</p>' : ''}</div>`;
const showcase = (fav, deck) => `<h2>Favourite card</h2>${fav ? `<div class="fav">${card(fav)}</div>` : '<p>No favourite yet.</p>'}<h2>Big 3</h2>${deck.length ? `<div class="big3">${deck.map(card).join('')}</div>` : '<p>No deck saved.</p>'}`;
openProfile = n => run(async () => {
  if (n === me.username) return show('profile');
  const p = await social('profile', { name: n }); person = p.username; show('people');
  box().innerHTML = hero(p) + `<p>${esc(p.bio)}</p><nav>${p.blocked ? btn('Unblock', "act2('unblock')") : (p.friend ? btn('Chat and trade', 'openChat(person)') : btn('Add friend', "act2('friend')")) + btn('Block', "act2('block')")}</nav>` + showcase(p.fav, p.deck);
});
const plainProfile = pages.profile;
pages.profile = () => nav() + hero(me) + showcase(me.cards.find(c => c.url === me.favorite), me.deck.map(u => me.cards.find(c => c.url === u)).filter(Boolean)) + plainProfile().replace(nav(), '') + settings();
// Private chat with trading
openChat = n => run(async () => {
  chatWith = n; const d = await social('chat', { name: n }), p = await social('profile', { name: n }), req = (await social('inbox')).inbox.filter(x => x.from === n && x.type === 'trade'); me = await api('me'); show('inbox');
  const opt = l => l.map(c => `<option value="${esc(c.url)}">${esc(c.title)} (${c.power})</option>`).join('');
  box().innerHTML = `<h2>Private chat: ${esc(n)}</h2>${req.map(x => `<div class="paper">Offers ${esc(x.giveName)} for your ${esc(x.wantName)}<br>${btn('Accept trade', `trade('${x.id}',true)`)}${btn('Decline', `trade('${x.id}',false)`)}</div>`).join('')}<details class="paper"><summary>Trade cards</summary><label>You give<select id="mine">${opt(me.cards)}</select></label><label>You get<select id="theirs">${opt(p.cards)}</select></label>${btn('Send offer', 'person=chatWith;offer()')}</details><div id="dm" class="paper" style="max-height:40vh;overflow:auto"></div><input id="line" maxlength="300" aria-label="Message" placeholder="Message" onkeydown="if(event.key==='Enter')say()"><p><button onclick="say()">Send</button></p>`; drawDm(d);
});
drawDm = d => { const l = document.getElementById('dm'); if (l) l.innerHTML = d.chat.map(m => `<p class="bub ${m.from === me.username ? 'mine' : ''}">${esc(m.msg)}</p>`).join('') || 'Say hello.'; };
function trade(id, yes) { run(async () => { await social('answer', { id, yes }); openChat(chatWith); }); }
// Settings, stored on this device
let prefs = {}; try { prefs = JSON.parse(localStorage.prefs || '{}'); } catch {}
const OPTIONS = { calm: 'Turn off animations', nosnow: 'Hide snow', nofx: 'Skip skill cut-ins', big: 'Larger text', compact: 'Compact cards', contrast: 'High contrast', quiet: 'Mute sounds' };
const COLORS = { Mint: '#5ef2d6', Gold: '#ffd54a', Pink: '#ff8ad4', Blue: '#6cb8ff' };
function applyPrefs() { for (const k in OPTIONS) document.body.classList.toggle(k, !!prefs[k]); document.documentElement.style.setProperty('--gold', COLORS[prefs.color] || ''); sound = !prefs.quiet; }
function setPref(k, v) { prefs[k] = v; try { localStorage.prefs = JSON.stringify(prefs); } catch {} applyPrefs(); }
const settings = () => `<div class="paper"><h2>Settings</h2>${Object.entries(OPTIONS).map(([k, l]) => `<label class="opt">${l}<input type="checkbox" ${prefs[k] ? 'checked' : ''} onchange="setPref('${k}',this.checked)"></label>`).join('')}<p>Accent colour</p>${Object.keys(COLORS).map(c => btn(c, `setPref('color','${c}')`)).join('')}</div>`;
applyPrefs();
const fxArena = arena;
arena = (d, before) => { const keep = overlay; if (prefs.nofx) overlay = () => {}; fxArena(d, before); setTimeout(() => overlay = keep, prefs.nofx ? 8000 : 0);
  const f = d.fight; app.querySelectorAll('.arena>div').forEach((el, i) => { const c = i ? f.foe[f.b] : f.me[f.a]; el.insertAdjacentHTML('beforeend', `<p>Power ${c.power} ${c.stun ? '💫 Stunned' : ''}${c.burn ? ' 🔥 Burn' : ''}${c.bleed ? ' 🩸 Bleed' : ''}${c.charged ? ' ⚡ Charged' : ''}${c.combo > 1 ? ' Combo x' + c.combo : ''}</p>`); }); };
const plainTake = take;
take = d => { plainTake(d); let n = document.getElementById('notice'); if (!n) { n = document.createElement('p'); n.id = 'notice'; n.className = 'paper'; app.before(n); } n.textContent = d.notice; n.hidden = !d.notice; };

// Divisions, 7-day track, matchmaking, chat selling
const division = p => 10 - Math.min(9, Math.floor(p / 100));
const ranks = () => `<div class="bubbles"><b>${division(me.ai)}<small>AI division</small></b><b>${division(me.pvp)}<small>PvP division</small></b><b>${me.cards.length}<small>Cards</small></b></div>${[['AI', me.ai], ['PvP', me.pvp]].map(([n, p]) => `<small>${n}: ${p >= 900 ? 'top division' : 100 - p % 100 + ' points to next division'}</small><div class="bar"><i style="width:${p >= 900 ? 100 : p % 100}%"></i></div>`).join('')}`;
const track = () => `<div class="paper"><h2>7-day login</h2><div class="week">${[1, 2, 3, 4, 5, 6, 7].map(d => `<b class="${d <= me.login7.n ? 'done' : ''}">Day ${d}<br>${d === 7 ? '⭐T5' : 'T' + (d % 2 ? 1 : 2)}<br>${d * 100}🪙</b>`).join('')}</div>${me.login7.n < 7 && me.login7.last !== me.today ? '<button onclick="claim7()">Claim today</button>' : me.login7.n < 7 ? '<small>Come back tomorrow.</small>' : '<small>Track complete.</small>'}</div>`;
function claim7() { run(async () => { me = await api('login7', {}); show('home'); msg.textContent = 'You got ' + me.got.title + '!'; beep(1100); }); }
const dashHome = pages.home;
pages.home = () => dashHome().replace('<div class="lobby">', ranks() + track() + '<div class="lobby">');
let searching = false;
const duelPage = pages.duel;
pages.duel = () => duelPage().replace('<form', `<div class="paper"><h2>Matchmaking</h2><p>PvP division ${division(me.pvp)}</p><button onclick="findMatch()">Find match</button> <button class="link" onclick="stopFind()">Cancel</button><p id="seek"></p></div><form`);
async function findMatch() {
  if (searching) return; searching = true; let s = 0;
  while (searching && document.getElementById('seek')) {
    try { const d = await api('pvp', { action: 'find' }); if (d.fight) { searching = false; lastPvp = ''; return drawPvp(d); } } catch (e) { msg.textContent = e.message; break; }
    const el = document.getElementById('seek'); if (el) el.textContent = `Searching for an opponent… ${s += 2}s`;
    await new Promise(r => setTimeout(r, 2000));
  }
  searching = false;
}
function stopFind() { searching = false; api('pvp', { action: 'cancel' }); const el = document.getElementById('seek'); if (el) el.textContent = ''; }
const chatOpen = openChat;
openChat = n => { chatOpen(n); run(async () => {
  for (let i = 0; i < 40 && !document.querySelector('#dm'); i++) await new Promise(r => setTimeout(r, 200));
  const inbox = (await social('inbox')).inbox.filter(x => x.from === n && x.type === 'sale'), el = document.getElementById('dm'); if (!el) return;
  el.classList.add('wa');
  el.insertAdjacentHTML('beforebegin', inbox.map(x => `<div class="paper">Sells ${esc(x.giveName)} for ${x.price} coins<br>${btn('Buy', `trade('${x.id}',true)`)}${btn('No thanks', `trade('${x.id}',false)`)}</div>`).join('') + `<details class="paper"><summary>Sell a card</summary><select id="sellcard" aria-label="Card to sell">${me.cards.map(c => `<option value="${esc(c.url)}">${esc(c.title)}</option>`).join('')}</select><input id="price" type="number" min="1" placeholder="Price in coins">${btn('Offer for sale', 'sell()')}</details>`);
}); };
function sell() { run(async () => { await social('sell', { name: chatWith, mine: document.getElementById('sellcard').value, price: document.getElementById('price').value }); msg.textContent = 'Sale offer sent.'; }); }
drawDm = d => { const l = document.getElementById('dm'); if (l) l.innerHTML = d.chat.map(m => `<p class="bub ${m.from === me.username ? 'mine' : ''}">${esc(m.msg)} <small>${m.at ? new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}${m.from === me.username ? ' ✓' : ''}</small></p>`).join('') || 'Say hello.'; };

// v5 dashboard: sidebar, top bar and card grid
const dot = (n, max) => Array.from({ length: 12 }, (_, i) => `<span>${[5, 4, 3, 2, 1, 0].map(r => `<u class="${r < Math.round(6 * ((n + i * 7) % (max + 1)) / (max || 1)) ? 'on' : ''}"></u>`).join('')}</span>`).join('');
const head = t => `<h3>${t}</h3>`;
pages.home = () => {
  const games = me.wins + me.losses, rate = games ? Math.round(100 * me.wins / games) : 0, top = me.cards.slice(0, 7), max = top[0]?.power || 1;
  const t5 = me.cards.filter(c => c.tier === '5').length, share = n => Math.round(100 * n / (me.cards.length || 1));
  const line = (n, label, cls) => `<div class="line"><b>${n}<small>%</small></b><span>${label}</span><div class="bar ${cls}"><i style="width:${n}%"></i></div></div>`;
  return nav() + `<div class="top">${me.avatar ? `<img src="${me.avatar}" alt="">` : `<i>${esc(me.name[0].toUpperCase())}</i>`}<p><b>${esc(me.name)}</b><small>@${esc(me.username)}</small></p><input placeholder="Search your cards" aria-label="Search your cards" oninput="sift(this.value)"><button onclick="openInbox()" aria-label="Inbox">🔔${unread ? `<sup>${unread}</sup>` : ''}</button></div>
  <div class="title"><div><h1>Game overview</h1><small>Take control of your squad today</small></div><span>${new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
  <div class="dash">
  <section class="tall">${head('🪙 Coins')}<strong>${me.coins.toLocaleString()}</strong><div class="circles"><b>${me.wins}<small>wins</small></b><b>${me.cards.length}<small>cards</small></b><b>${me.points}<small>points</small></b></div>${line(rate, 'Win rate', 'a')}${line(share(t5), 'Tier 5 cards', 'b')}${line(me.level * 100 / 30 | 0, 'Level progress', 'c')}</section>
  <section>${head('♡ PvP division')}<strong>${division(me.pvp)}</strong><small>${me.pvp} points</small></section>
  <section>${head('⚔ AI division')}<strong>${division(me.ai)}</strong><small>${me.ai} points</small></section>
  <section>${head('％ Collection')}<strong>${me.cards.length}</strong><div class="dots" aria-hidden="true">${dot(me.cards.length, 11)}</div></section>
  <section class="dark">${head('☾ Strongest cards')}<p><strong>${max}</strong> <small>top power</small></p><div class="chart">${top.map((c, i) => `<div><i class="${i ? '' : 'hot'}" style="height:${Math.round(100 * c.power / max)}%"></i><small>${esc(c.title.split(' ')[0])}</small></div>`).join('')}</div></section>
  </div><div class="quick">${[['battle', 'Play match'], ['duel', 'Matchmaking'], ['packs', 'Summon'], ['spin', 'Boxes']].map(([p, l]) => `<button onclick="show('${p}')">${l}</button>`).join('')}</div>` + track() + plainHome().replace(nav(), '');
};
const v5show = show;
show = p => { v5show(p); document.body.dataset.page = p; document.body.classList.remove('menu'); document.querySelectorAll('.dock button').forEach(b => b.classList.toggle('here', b.dataset.p === p)); };
document.querySelector('header').insertAdjacentHTML('afterbegin', '<button class="link" id="burger" aria-label="Menu">☰</button>');
document.getElementById('burger').onclick = () => document.body.classList.toggle('menu');

// Private chat bubbles with coin sending
drawDm = d => { const l = document.getElementById('dm'); if (!l) return; l.innerHTML = d.chat.map(m => `<p class="bub ${m.from === chatWith ? '' : 'mine'}">${esc(m.msg)}<small>${m.at ? new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</small></p>`).join('') || 'Say hello.';
  if (!document.getElementById('amt')) l.parentElement.insertAdjacentHTML('beforeend', '<p><input id="amt" type="number" min="1" max="500" placeholder="Coins to send (500 a day)" aria-label="Coins"></p><p><button onclick="sendCoins()">Send coins</button></p>'); };
function sendCoins() { run(async () => { drawDm(await social('coins', { name: chatWith, amount: document.getElementById('amt').value })); me = await api('me'); msg.textContent = 'Coins sent.'; }); }
document.head.insertAdjacentHTML('beforeend', '<style>.bub{max-width:78%;width:fit-content;padding:8px 12px;border-radius:16px;background:#fff;color:#111;margin:6px 0}.bub.mine{margin-left:auto;background:#d9fdd3}.bub small{display:block;opacity:.6;font-size:11px;text-align:right}.stars figure{box-shadow:0 0 18px #ffd54a}body.night{filter:invert(.9) hue-rotate(180deg)}body.night img{filter:invert(1) hue-rotate(180deg)}body.saver img{visibility:hidden}</style>');
// Card lab
let lab = { q: '', tier: '', sort: 'power' };
pages.lab = () => { const c = me.cards, tiersList = [1, 2, 3, 4, 5, 6]; return `${nav()}<h1>Card lab</h1><p>${c.length} cards. Total power ${c.reduce((a, x) => a + x.power, 0)}.</p><p>${tiersList.map(t => `Tier ${t}: ${c.filter(x => x.tier === String(t)).length}`).join(', ')}</p><p>${c[0] ? 'Strongest: <b>' + esc(c[0].title) + '</b>' : ''}</p>
<nav><button onclick="bestDeck()">Auto best deck</button><button onclick="spotlight()">Random card</button><button onclick="copyList()">Copy my list</button><button onclick="document.body.classList.toggle('night')">Night mode</button><button onclick="document.body.classList.toggle('saver')">Hide pictures</button></nav>
<input placeholder="Search" aria-label="Search" oninput="lab.q=this.value.toLowerCase();labList()"><select aria-label="Tier" onchange="lab.tier=this.value;labList()"><option value="">All tiers</option>${tiersList.map(t => `<option>${t}</option>`).join('')}</select><select aria-label="Sort" onchange="lab.sort=this.value;labList()"><option value="power">Power</option><option value="title">Name</option><option value="level">Level</option><option value="copies">Copies</option></select>
<h2>Compare</h2>${[1, 2].map(i => `<select id="cmp${i}" aria-label="Card ${i}" onchange="compare()">${c.slice(0, 100).map(x => `<option value="${esc(x.url)}">${esc(x.title)}</option>`).join('')}</select>`).join('')}<p id="cmp"></p><div class="cards" id="lablist"></div>`; };
function labList() { const k = lab.sort; document.getElementById('lablist').innerHTML = me.cards.filter(c => c.title.toLowerCase().includes(lab.q) && (!lab.tier || c.tier === lab.tier)).sort((a, b) => k === 'title' ? a.title.localeCompare(b.title) : b[k] - a[k]).slice(0, 30).map(c => card(c)).join(''); }
function compare() { const [a, b] = [1, 2].map(i => me.cards.find(c => c.url === document.getElementById('cmp' + i).value)); if (a && b) document.getElementById('cmp').textContent = `${a.title}: ${a.power} power, ${a.power * 5} HP. ${b.title}: ${b.power} power, ${b.power * 5} HP.`; }
function bestDeck() { run(async () => { me = await api('deck', { deck: me.cards.slice(0, 3).map(c => c.url) }); msg.textContent = 'Your 3 strongest cards are now your deck.'; }); }
function spotlight() { const c = me.cards[Math.floor(Math.random() * me.cards.length)]; if (c) document.getElementById('lablist').innerHTML = card(c); }
function copyList() { run(async () => { await navigator.clipboard.writeText(me.cards.map(c => `${c.title} (tier ${c.tier}) x${c.copies}`).join('\n')); msg.textContent = 'Copied.'; }); }
document.addEventListener('click', e => { if (e.target.id === 'labbtn') { show('lab'); labList(); compare(); } });
new MutationObserver(() => { const n = document.querySelector('#app nav'); if (n && !n.querySelector('#labbtn') && me) n.insertAdjacentHTML('beforeend', '<button type="button" id="labbtn">Card lab</button>'); }).observe(document.getElementById('app'), { childList: true });
