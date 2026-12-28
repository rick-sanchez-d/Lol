const fs = require('fs'), path = require('path'), crypto = require('crypto');
// Private messages are stored encrypted (AES-256-GCM)
const secret = require('crypto').createHash('sha256').update(process.env.CHAT_KEY || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || 'local').digest();
function seal(msg, chat) {
  const nc = require('crypto'), iv = nc.randomBytes(12), c = nc.createCipheriv('aes-256-gcm', secret, iv).setAAD(Buffer.from(chat));
  const data = Buffer.concat([c.update(msg, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
function unseal(value, chat) {
  try {
    const b = Buffer.from(value, 'base64'), d = require('crypto').createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12)).setAAD(Buffer.from(chat)).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return '(message cannot be read)'; }
}
module.exports = ({ app, db, member, load, save, view, stop, locked, text, info, byUrl }) => {
  const ui = fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8');
  app.get('/ui.js', (req, res) => res.type('js').send(ui));
  const has = (list, n) => (list || []).includes(n);
  const other = async (u, name) => {
    name = text(name, 20).toLowerCase();
    const o = name !== u.username && /^[a-z0-9_]{3,20}$/.test(name) && await load(name);
    if (!o || has(o.blocked, u.username)) stop('Player not available.');
    return o;
  };
  const change = (name, f) => locked('lock:' + name, async () => { const o = await load(name); f(o); await save(o); });
  const notify = (name, item) => change(name, o => {
    o.inbox = (o.inbox || []).filter(x => !(x.from === item.from && x.type === item.type)).slice(-19);
    o.inbox.push({ at: Date.now(), id: crypto.randomBytes(6).toString('hex'), ...item });
  });
  const cardsOf = u => Object.keys(u.owned).filter(x => byUrl.has(x)).map(x => info(u, byUrl.get(x))).sort((a, b) => b.power - a.power).slice(0, 60);
  const dm = (a, b) => 'dm:' + [a, b].sort().join(':');
  const take = (u, url) => { if (--u.owned[url] < 1) { delete u.owned[url]; u.deck = u.deck.filter(x => x !== url); if (u.favorite === url) u.favorite = ''; } };
  const give = (u, url) => u.owned[url] = (u.owned[url] || 0) + 1;

  app.post('/api/upgrade', member(async (req, res, u) => {
    const url = String(req.body.url);
    if (!u.owned[url] || !byUrl.has(url)) stop('You do not own that card.');
    const lv = info(u, byUrl.get(url)).level, cost = lv * 20;
    if (lv >= 30) stop('Maximum level reached.');
    if ((u.points || 0) < cost) stop(`You need ${cost} points. Win fights to earn more.`);
    u.points -= cost; u.xp ||= {}; u.xp[url] = lv * 100;
    await save(u); res.json(view(u));
  }));
  app.post('/api/social', member(async (req, res, u) => {
    const { action, name, id, mine, theirs, msg } = req.body;
    u.friends ||= []; u.blocked ||= []; u.inbox ||= [];
    if (action === 'inbox') return res.json({ inbox: u.inbox.map(x => ({ ...x, giveName: byUrl.get(x.give)?.title, wantName: byUrl.get(x.want)?.title })), friends: u.friends });
    if (action === 'answer') {
      const item = u.inbox.find(x => x.id === id);
      if (!item) stop('That request is gone.');
      u.inbox = u.inbox.filter(x => x !== item);
      if (req.body.yes) {
        const o = await other(u, item.from);
        if (item.type === 'friend') {
          if (!has(u.friends, o.username)) u.friends.push(o.username);
          await change(o.username, x => { x.friends = [...new Set([...(x.friends || []), u.username])]; });
        } else if (item.type === 'sale') {
          await change(o.username, x => {
            if (!x.owned[item.give]) stop('That card is no longer for sale.');
            if (u.coins < item.price) stop('Not enough coins.');
            take(x, item.give); give(u, item.give); u.coins -= item.price; x.coins += item.price;
          });
        } else if (item.type === 'trade') {
          await change(o.username, x => {
            if (!x.owned[item.give] || !u.owned[item.want]) stop('One of those cards is no longer owned.');
            take(x, item.give); give(x, item.want); take(u, item.want); give(u, item.give);
          });
        }
      }
      await save(u); return res.json({ ok: true });
    }
    if (action === 'unblock') { u.blocked = u.blocked.filter(x => x !== name); await save(u); return res.json({ ok: true }); }
    if (action === 'block') {
      const n = text(name, 20).toLowerCase();
      u.blocked = [...new Set([...u.blocked, n])]; u.friends = u.friends.filter(x => x !== n); u.inbox = u.inbox.filter(x => x.from !== n);
      await save(u); return res.json({ ok: true });
    }
    const o = await other(u, name);
    if (action === 'profile') return res.json({ username: o.username, name: o.name, bio: o.bio, avatar: o.avatar, wins: o.wins, losses: o.losses,
      level: Math.min(30, 1 + Math.floor((o.pxp || 0) / 100)), fav: o.owned[o.favorite] && byUrl.has(o.favorite) ? info(o, byUrl.get(o.favorite)) : null,
      deck: (o.deck || []).filter(x => o.owned[x] && byUrl.has(x)).map(x => info(o, byUrl.get(x))), friend: has(u.friends, o.username), blocked: has(u.blocked, o.username), cards: cardsOf(o) });
    if (has(u.blocked, o.username)) stop('Unblock this player first.');
    if (action === 'friend') await notify(o.username, { type: 'friend', from: u.username });
    else if ((action === 'trade' || action === 'sell') && JSON.parse(await db('GET', 'event'))?.noTrade) stop('Trading is closed right now.');
    else if (action === 'sell') {
      const price = Math.floor(Number(req.body.price));
      if (!u.owned[mine] || !(price > 0 && price <= 100000)) stop('Choose a card and a price.');
      await notify(o.username, { type: 'sale', from: u.username, give: mine, price });
    } else if (action === 'trade') {
      if (!u.owned[mine] || !o.owned[theirs]) stop('Choose a card you own and one they own.');
      await notify(o.username, { type: 'trade', from: u.username, give: mine, want: theirs });
    } else if (['chat', 'say', 'coins'].includes(action)) {
      if (!has(u.friends, o.username)) stop('Add each other as friends to chat.');
      const key = dm(u.username, o.username);
      let line = text(msg, 300);
      if (action === 'coins') {
        const n = Math.floor(Number(req.body.amount)), date = new Date().toISOString().slice(0, 10);
        if (u.gifted?.date !== date) u.gifted = { date, total: 0 };
        if (!(n >= 1) || u.gifted.total + n > 500) stop(`You can send ${500 - u.gifted.total} more coins today.`);
        if (u.coins < n) stop('Not enough coins.');
        u.coins -= n; u.gifted.total += n; await save(u);
        await change(o.username, x => x.coins += n);
        line = `🪙 Sent ${n} coins`;
      }
      if (action !== 'chat') {
        if (!line) stop('Type a message.');
        await db('RPUSH', key, JSON.stringify({ at: Date.now(), from: u.username, e: seal(line, key) })); await db('LTRIM', key, -50, -1);
      }
      return res.json({ chat: (await db('LRANGE', key, 0, -1)).map(x => JSON.parse(x)).map(m => ({ at: m.at, from: m.from, msg: m.e ? unseal(m.e, key) : m.msg })) });
    } else stop('Unknown action.');
    res.json({ ok: true });
  }));

  // Mail: admin announcements plus player requests
  const boss = u => !!process.env.ADMIN_USER && u.username === process.env.ADMIN_USER.trim().toLowerCase();
  const news = async () => (await db('LRANGE', 'news', 0, -1)).map(x => JSON.parse(x));
  const box = async u => {
    const m = u.mail || {}, on = (k, id) => has(m[k], id);
    const xmas = { id: 'xmas2026', at: Date.parse('2026-12-25'), pin: true, subject: 'Merry Christmas! 2 epic cards', body: 'A Christmas gift from the admin: Polnareff and Koichi.', cards: ['https://asapi.shoob.gg/site/api/cardr/60b5b0c08310a4941e09a3bc', 'https://asapi.shoob.gg/site/api/cardr/60b5b0c08310a4941e09a31c'] };
    const all = [...[xmas, ...(await news())].map(n => ({ ...n, kind: 'news', from: 'Card Summoners' })),
      ...(u.inbox || []).map(x => ({ id: x.id, at: x.at, kind: x.type, from: x.from, note: x,
        subject: x.type === 'friend' ? 'Friend request' : x.type === 'trade' ? 'Trade offer' : 'Duel challenge',
        ...(x.type === 'note' ? { subject: x.subject } : x.type === 'sale' ? { subject: 'Card for sale' } : {}),
        body: x.type === 'note' ? x.body : x.type === 'sale' ? `Sells ${byUrl.get(x.give)?.title} for ${x.price} coins.` : x.type === 'trade' ? `Offers ${byUrl.get(x.give)?.title} for your ${byUrl.get(x.want)?.title}.` : x.type === 'friend' ? 'Wants to be your friend.' : 'Wants to duel you.' }))];
    return { notice: JSON.parse(await db('GET', 'event'))?.notice || '', admin: boss(u), items: all.filter(x => !on('hide', x.id)).map(x => ({ ...x, read: on('read', x.id), star: on('star', x.id), claimed: on('got', x.id), gift: !!(x.coins || x.cards || x.points), art: (x.cards || []).map(c => byUrl.get(c)).filter(Boolean) }))
      .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0)) };
  };
  app.get('/api/mail', async (req, res) => {
    try {
      const sid = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})/)?.[1];
      const s = JSON.parse(await db('GET', 'sess:' + sid)), u = s && await load(s.name);
      if (!u || u.version !== s.v) return res.status(401).json({ error: 'Please log in.' });
      res.json(await box(u));
    } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load mail.' }); }
  });
  app.post('/api/mail', member(async (req, res, u) => {
    const { do: what, id, title, body, coins, pin, card } = req.body;
    const m = u.mail ||= {};
    for (const k of ['read', 'star', 'hide', 'got']) m[k] ||= [];
    const add = (k, v) => { if (!m[k].includes(v)) m[k] = [...m[k], v].slice(-200); };
    if (what === 'send' || what === 'recall') {
      if (!boss(u)) stop('Only the admin can do that.', 403);
      if (what === 'send') {
        if (!text(title, 80) || !text(body, 1000)) stop('Add a subject and a message.');
        const found = card && [...byUrl.values()].filter(c => c.title.toLowerCase() === text(card, 80).toLowerCase()).pop();
        if (card && !found) stop('No card has that exact name.');
        await db('RPUSH', 'news', JSON.stringify({ cards: found ? [found.url] : undefined, id: crypto.randomBytes(6).toString('hex'), at: Date.now(), subject: text(title, 80), body: text(body, 1000),
          coins: Math.min(100000, Math.max(0, Math.floor(Number(coins) || 0))), pin: !!pin }));
        await db('LTRIM', 'news', -50, -1);
      } else {
        const keep = (await news()).filter(n => n.id !== id);
        await db('DEL', 'news');
        for (const n of keep) await db('RPUSH', 'news', JSON.stringify(n));
      }
    } else {
      const items = (await box(u)).items;
      if (what === 'readall') items.forEach(x => add('read', x.id));
      else if (what === 'read') add('read', String(id));
      else if (what === 'star') m.star.includes(id) ? m.star = m.star.filter(x => x !== id) : add('star', String(id));
      else if (what === 'hide') add('hide', String(id));
      else if (what === 'claim' || what === 'claimall') { for (const x of items.filter(x => x.gift && !x.claimed && (what === 'claimall' || x.id === id))) { if (!await db('SET', `gift:${x.id}:${u.email}`, '1', 'NX')) { add('got', x.id); continue; } [x].forEach(x => { u.coins += x.coins || 0; u.points = (u.points || 0) + (x.points || 0); (x.cards || []).forEach(c => u.owned[c] = (u.owned[c] || 0) + 1); add('got', x.id); add('read', x.id); }); } }
      else stop('Unknown action.');
      await save(u);
    }
    if (what === 'send' || what === 'recall') await save(u);
    res.json({ ...(await box(u)), me: view(u) });
  }));
};
