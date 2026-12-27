const social = (action, extra = {}) => api('social', { action, ...extra });
const run = async f => { try { await f(); } catch (x) { msg.textContent = x.message; } };
const btn = (label, call) => `<button class="link" onclick="${call}">${label}</button>`;
const box = () => document.getElementById('soc');
let person = '', theirCards = [];
pages.people = () => `${nav()}<h1>Find players</h1><input id="who" placeholder="Exact username" aria-label="Username"><p><button onclick="openProfile(document.getElementById('who').value.trim().toLowerCase())">Search</button></p><div id="soc"></div>`;
pages.inbox = () => `${nav()}<h1>Inbox</h1><div id="soc">Loading…</div>`;
function openProfile(n) { run(async () => {
  const p = await social('profile', { name: n }); person = p.username; theirCards = p.cards; show('people');
  const opts = l => l.map(c => `<option value="${esc(c.url)}">${esc(c.title)} (${c.power})</option>`).join('');
  box().innerHTML = `${p.avatar ? `<img class="av" src="${p.avatar}" alt="">` : ''}<h2>${esc(p.name)}</h2><p>@${esc(p.username)}. ${p.wins} wins, ${p.losses} losses.</p><p>${esc(p.bio)}</p>
  <nav>${p.blocked ? btn('Unblock', "act2('unblock')") : (p.friend ? btn('Private chat', 'openChat(person)') : btn('Add friend', "act2('friend')")) + btn('Block', "act2('block')")}</nav>
  <h2>Offer a trade</h2><select id="mine" aria-label="Your card">${opts(me.cards.slice(0, 100))}</select><p>for</p><select id="theirs" aria-label="Their card">${opts(p.cards)}</select><p><button onclick="offer()">Send trade offer</button></p><div class="cards">${p.cards.slice(0, 12).map(card).join('')}</div>`;
}); }
function act2(a) { run(async () => { await social(a, { name: person }); openProfile(person); msg.textContent = 'Done.'; }); }
function offer() { run(async () => { await social('trade', { name: person, mine: document.getElementById('mine').value, theirs: document.getElementById('theirs').value }); msg.textContent = 'Trade offer sent.'; }); }
function openInbox() { run(async () => {
  show('inbox'); const d = await social('inbox');
  box().innerHTML = (d.inbox.map(x => `<p><b>@${esc(x.from)}</b> ${x.type === 'friend' ? 'sent a friend request' : x.type === 'trade' ? `offers ${esc(x.giveName)} for your ${esc(x.wantName)}` : 'wants a duel. Open Duel to accept.'}<br>${btn('Accept', `answer('${x.id}',true)`)} ${btn('Decline', `answer('${x.id}',false)`)}</p>`).join('') || '<p>No requests.</p>')
    + '<h2>Friends</h2>' + (d.friends.map(f => `<p>@${esc(f)} ${btn('Profile', `openProfile('${esc(f)}')`)} ${btn('Chat', `openChat('${esc(f)}')`)}</p>`).join('') || '<p>No friends yet.</p>');
}); }
function answer(id, yes) { run(async () => { await social('answer', { id, yes }); me = await api('me'); openInbox(); }); }
let chatWith = '';
function drawDm(d) { const l = document.getElementById('dm'); if (l) l.innerHTML = d.chat.map(m => `<p style="text-align:${m.from === chatWith ? 'left' : 'right'}">${esc(m.msg)}</p>`).join('') || 'Say hello.'; }
function openChat(n) { run(async () => {
  chatWith = n; const d = await social('chat', { name: n }); show('inbox');
  box().innerHTML = `<h2>@${esc(n)}</h2><div id="dm" style="max-height:45vh;overflow:auto"></div><input id="line" maxlength="300" aria-label="Message"><p><button onclick="say()">Send</button></p>`; drawDm(d);
}); }
function say() { run(async () => { const i = document.getElementById('line'); drawDm(await social('say', { name: chatWith, msg: i.value })); i.value = ''; }); }
setInterval(() => { if (document.getElementById('dm') && !document.hidden) social('chat', { name: chatWith }).then(drawDm).catch(() => {}); }, 5000);
function upgrade(url) { run(async () => { me = await api('upgrade', { url }); show('home'); msg.textContent = 'Card upgraded. More HP and power.'; }); }
