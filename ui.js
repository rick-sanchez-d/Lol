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
}
const mailDo = async (what, extra = {}) => take(await api('mail', { do: what, ...extra }));
pages.inbox = () => `${nav()}<h1>Inbox</h1><input placeholder="Search mail" aria-label="Search mail" oninput="query=this.value.toLowerCase();list()"><nav>${['All','News','Gifts','Requests','Starred','Friends', ...(admin ? ['Admin'] : [])].map(f => btn(f, `folder='${f}';list()`)).join('')}</nav><div id="soc">Loading…</div>`;
function list() {
  const el = box(); if (!el) return;
  if (folder === 'Friends') return el.innerHTML = friends.map(f => `<p>@${esc(f)} ${btn('Profile', `openProfile('${esc(f)}')`)}${btn('Chat', `openChat('${esc(f)}')`)}</p>`).join('') || '<p>No friends yet. Find players under People.</p>';
  if (folder === 'Admin') return el.innerHTML = `<h2>Send to all players</h2><form onsubmit="send(event)"><input name="title" placeholder="Subject" maxlength="80" required><textarea name="body" placeholder="Message" maxlength="1000" rows="5" required></textarea><input name="coins" type="number" min="0" max="100000" placeholder="Gift coins (optional)"><label><input type="checkbox" name="pin" style="width:auto"> Pin to top</label><button>Send to everyone</button></form>`;
  const pick = { All: () => true, News: x => x.kind === 'news', Gifts: x => x.coins, Requests: x => x.kind !== 'news', Starred: x => x.star }[folder];
  const shown = items.filter(x => pick(x) && (x.subject + x.body + x.from).toLowerCase().includes(query));
  el.innerHTML = `<p>${btn('Mark all read', "run(async()=>{await mailDo('readall');list()})")}${items.some(x => x.coins && !x.claimed) ? btn('Claim all gifts', 'claimGift()') : ''}</p>` + (shown.map(x => `<button class="row ${x.read ? '' : 'new'}" onclick="openMail('${x.id}')"><span class="dot">${esc(x.from[0].toUpperCase())}</span><span class="t"><b>${esc(x.from)}</b><em>${x.pin ? '📌 ' : ''}${x.star ? '★ ' : ''}${x.coins && !x.claimed ? '🎁 ' : ''}${esc(x.subject)}</em>${esc(x.body)}</span><small>${when(x.at)}</small></button>`).join('') || '<p>Nothing here yet.</p>');
}
function openMail(id) { run(async () => {
  await mailDo('read', { id }); const x = items.find(i => i.id === id); if (!x) return list();
  const c = `'${x.id}'`;
  box().innerHTML = `${btn('Back', 'list()')}<article class="paper"><h2>${esc(x.subject)}</h2><small>From ${esc(x.from)} ${when(x.at)}</small><p style="white-space:pre-wrap">${esc(x.body)}</p>
  ${x.coins ? (x.claimed ? '<p>Gift claimed.</p>' : `<button onclick="claimGift(${c})">Claim ${x.coins} coins</button>`) : ''}
  ${x.kind === 'news' ? '' : `${btn('Accept', `answer(${c},true,'${x.kind}')`)}${btn('Decline', `answer(${c},false)`)}`}
  <p>${btn(x.star ? 'Unstar' : 'Star', `run(async()=>{await mailDo('star',{id:${c}});openMail(${c})})`)}${x.kind === 'news' ? btn('Delete', `run(async()=>{await mailDo('hide',{id:${c}});list()})`) : ''}${admin && x.kind === 'news' ? btn('Recall for everyone', `run(async()=>{await mailDo('recall',{id:${c}});list()})`) : ''}</p></article>`;
}); }
function claimGift(id) { run(async () => { const before = me.coins; await mailDo(id ? 'claim' : 'claimall', { id }); list(); msg.textContent = `Claimed ${me.coins - before} coins.`; }); }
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
const setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.theme = t; } catch {} };
try { setTheme(localStorage.theme || 'dark'); } catch {}
document.getElementById('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
let toastTimer; new MutationObserver(() => { clearTimeout(toastTimer); toastTimer = setTimeout(() => msg.textContent = '', 4000); }).observe(msg, { childList: true });
