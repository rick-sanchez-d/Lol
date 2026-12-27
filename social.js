const fs = require('fs'), path = require('path'), crypto = require('crypto');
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
    o.inbox.push({ id: crypto.randomBytes(6).toString('hex'), ...item });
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
      friend: has(u.friends, o.username), blocked: has(u.blocked, o.username), cards: cardsOf(o) });
    if (has(u.blocked, o.username)) stop('Unblock this player first.');
    if (action === 'friend') await notify(o.username, { type: 'friend', from: u.username });
    else if (action === 'trade') {
      if (!u.owned[mine] || !o.owned[theirs]) stop('Choose a card you own and one they own.');
      await notify(o.username, { type: 'trade', from: u.username, give: mine, want: theirs });
    } else if (action === 'chat' || action === 'say') {
      if (!has(u.friends, o.username)) stop('Add each other as friends to chat.');
      const key = dm(u.username, o.username);
      if (action === 'say') {
        if (!text(msg, 300)) stop('Type a message.');
        await db('RPUSH', key, JSON.stringify({ from: u.username, msg: text(msg, 300) })); await db('LTRIM', key, -50, -1);
      }
      return res.json({ chat: (await db('LRANGE', key, 0, -1)).map(m => JSON.parse(m)) });
    } else stop('Unknown action.');
    res.json({ ok: true });
  }));
};
