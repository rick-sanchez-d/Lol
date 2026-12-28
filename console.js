// Admin console: roles, reports, bans, moderation, cards, boxes, gifts, audit
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const rid = () => crypto.randomBytes(6).toString('hex');
module.exports = ({ app, db, load, save, wrap, stop, text, locked, byUrl }) => {
  const get = async (k, d) => JSON.parse(await db('GET', k)) || d;
  const set = (k, v) => db('SET', k, JSON.stringify(v));
  const rows = async k => (await db('LRANGE', k, 0, -1)).map(x => JSON.parse(x));
  const push = async (k, v, n) => { await db('RPUSH', k, JSON.stringify(v)); await db('LTRIM', k, -n, -1); };
  const cookie = (req, n) => (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + n + '=([a-f0-9]{64})'))?.[1];
  const player = async req => { const s = await get('sess:' + cookie(req, 'sid')), u = s && await load(s.name); return u && u.version === s.v && !u.banned ? u : null; };
  const edit = (name, f) => locked('lock:' + name, async () => { const u = await load(name); if (!u) stop('No such player.'); f(u); await save(u); });
  app.get('/admin', (req, res) => res.set('X-Frame-Options', 'DENY').type('html').send(fs.readFileSync(path.join(__dirname, 'console.html'), 'utf8')));
  app.get('/admin-classic', (req, res) => res.set('X-Frame-Options', 'DENY').type('html').send(fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8')));

  app.post('/api/report', wrap(async (req, res) => {
    const u = await player(req); if (!u) stop('Please log in.', 401);
    const target = text(req.body.target, 20).toLowerCase(), reason = text(req.body.reason, 300);
    if (!reason || !await load(target)) stop('Enter a real username and a reason.');
    if (!await db('SET', 'rwait:' + u.username, '1', 'NX', 'EX', 30)) stop('Wait a moment before reporting again.');
    await locked('lock:reports', async () => set('reports', [{ id: rid(), at: Date.now(), by: u.username, target, reason, state: 'open' }, ...await get('reports', [])].slice(0, 200)));
    res.json({ ok: true });
  }));

  app.post('/api/console', wrap(async (req, res) => {
    const b = req.body, a = b.do, aid = cookie(req, 'asid');
    const owner = !!(aid && await db('GET', 'admin:' + aid)), me = owner ? null : await player(req);
    if (!owner && me?.role !== 'mod') stop('Please log in.', 401);
    const by = owner ? 'owner' : me.username, name = text(b.name, 20).toLowerCase();
    const modOk = ['load', 'claim', 'resolve', 'dismiss', 'suspend', 'unsuspend', 'mute', 'unmute', 'delchat'];
    if (!owner && !modOk.includes(a)) stop('Only the owner can do that.', 403);
    if (!owner && ['suspend', 'mute'].includes(a) && (await load(name))?.role === 'mod') stop('Only the owner can act on a moderator.', 403);

    if (['claim', 'resolve', 'dismiss'].includes(a)) await locked('lock:reports', async () => {
      const list = await get('reports', []), r = list.find(x => x.id === b.id); if (!r) stop('No such report.');
      if (!owner && r.handler && r.handler !== by) stop('Another moderator claimed this.');
      r.state = { claim: 'claimed', resolve: 'resolved', dismiss: 'dismissed' }[a]; r.handler = by; await set('reports', list);
    });
    const acts = {
      mod: u => u.role = 'mod', unmod: u => delete u.role, mute: u => u.muted = true, unmute: u => u.muted = false,
      ban: u => { u.banned = true; u.version++; }, unban: u => u.banned = false,
      suspend: u => { u.until = Date.now() + Math.min(365, Math.max(1, Number(b.days) || 1)) * 864e5; u.version++; }, unsuspend: u => delete u.until,
      archive: u => { u.archived = true; u.version++; }, restore: u => delete u.archived
    };
    if (acts[a]) await edit(name, acts[a]);
    if (a === 'delchat') await locked('lock:chat', async () => {
      const all = await rows('chat'), gone = all[Number(b.id)];
      if (!gone || gone.msg !== b.msg) stop('Chat changed. Try again.');
      all.splice(Number(b.id), 1); await db('DEL', 'chat');
      for (const m of all) await db('RPUSH', 'chat', JSON.stringify(m));
      await push('trash', gone, 50);
    });

    if (a === 'cards') {
      const add = String(b.lines).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 100).map(line => {
        const p = line.split(',').map(x => x.trim()), title = text(p[0], 60), tier = p[1], url = p.slice(2).join(',');
        if (!title || !/^[1-7]$/.test(tier) || !/^https:\/\/[^\s"'<>\\]+$/.test(url) || /\.gif($|\?)/i.test(url)) stop('Bad line (name, tier 1-7, https link, no GIF): ' + line.slice(0, 80));
        if (byUrl.has(url)) stop('That link is already a card: ' + title);
        return { title, tier, url };
      });
      await set('cards:custom', [...await get('cards:custom', []), ...add]);
    }
    if (a === 'cardarchive') await set('cards:custom', (await get('cards:custom', [])).map(c => c.url === b.url ? { ...c, archived: !c.archived } : c));
    const find = names => String(names || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 10).map(n => [...byUrl.values()].filter(c => c.title.toLowerCase() === n).pop()?.url || stop('No card named ' + n));
    if (a === 'box') {
      const title = text(b.title, 30), featured = find(b.featured).slice(0, 4), extra = await get('boxnames', []);
      if (!title || !featured.length) stop('Add a box name and 1 to 4 card names.');
      const id = 6 + extra.length;
      await set('boxnames', [...extra, title]);
      await set('boxcfg', { ...await get('boxcfg', {}), [id]: { name: title, featured, until: Date.now() + Math.min(60, Math.max(1, Number(b.days) || 7)) * 864e5, ver: Date.now() } });
    }
    if (a === 'gift') {
      const subject = text(b.title, 80), body = text(b.body, 1000), cap = v => Math.min(100000, Math.max(0, Math.floor(Number(v) || 0))), cards = find(b.cards);
      if (!subject || !body) stop('Add a subject and a message.');
      await push('news', { id: rid(), at: Date.now(), subject, body, coins: cap(b.coins), points: cap(b.points), cards: cards.length ? cards : undefined }, 50);
    }
    if (a !== 'load') await push('audit2', { at: Date.now(), by, do: a, target: name || text(b.title || b.id || b.url, 60) }, 300);

    const names = (await db('ZREVRANGE', 'players', 0, 199, 'WITHSCORES')).filter((x, i) => !(i % 2));
    const users = (await Promise.all(names.map(load))).filter(Boolean);
    const boxcfg = await get('boxcfg', {});
    res.json({ owner, by,
      players: users.map(u => ({ name: u.username, role: u.role || 'player', banned: !!u.banned, muted: !!u.muted, archived: !!u.archived, until: u.until > Date.now() ? u.until : 0 })),
      pulls: users.reduce((n, u) => n + Object.values(u.owned).reduce((x, y) => x + y, 0), 0),
      cardTotal: byUrl.size, custom: await get('cards:custom', []), boxes: Object.values(boxcfg),
      reports: await get('reports', []), chat: (await rows('chat')).map((m, i) => ({ ...m, i })), audit: (await rows('audit2')).reverse() });
  }));
};
// Loads admin-made cards and boxes into the game
module.exports.sync = async ({ db, byUrl, tiers, rank, BOXES }) => {
  for (const c of JSON.parse(await db('GET', 'cards:custom')) || []) {
    const t = rank(c.tier), pool = tiers[t] ||= [], i = pool.findIndex(x => x.url === c.url);
    byUrl.set(c.url, c);
    if (c.archived) { if (i >= 0) pool.splice(i, 1); } else if (i < 0) pool.push(c);
  }
  (JSON.parse(await db('GET', 'boxnames')) || []).forEach((n, i) => BOXES[6 + i] = n);
};
