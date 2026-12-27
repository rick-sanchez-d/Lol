const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = ({ app, db, load, save, wrap, stop, text, locked, byUrl }) => {
  const page = fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8');
  app.get('/admin', (req, res) => res.set('X-Frame-Options', 'DENY').type('html').send(page));
  const eq = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());
  const aid = req => (req.headers.cookie || '').match(/asid=([a-f0-9]{64})/)?.[1];
  const opts = { httpOnly: true, sameSite: 'strict', secure: !!process.env.VERCEL };
  app.post('/api/admin', wrap(async (req, res) => {
    const b = req.body, { ADMIN_EMAIL: email, ADMIN_PASSWORD: pass } = process.env;
    if (b.do === 'login') {
      const key = 'arate:' + req.ip, n = await db('INCR', key);
      if (n === 1) await db('EXPIRE', key, 600);
      if (n > 5) stop('Too many tries. Wait 10 minutes.', 429);
      if (!email || !pass) stop('Set ADMIN_EMAIL and ADMIN_PASSWORD in Vercel first.');
      if (!eq(String(b.email).trim().toLowerCase(), email.trim().toLowerCase()) || !eq(b.password, pass)) stop('Wrong email or password.', 401);
      const id = crypto.randomBytes(32).toString('hex');
      await db('SET', 'admin:' + id, '1', 'EX', 7200);
      return res.cookie('asid', id, { ...opts, maxAge: 72e5 }).json({ ok: true });
    }
    if (!aid(req) || !await db('GET', 'admin:' + aid(req))) stop('Please log in.', 401);
    if (b.do === 'logout') { await db('DEL', 'admin:' + aid(req)); return res.clearCookie('asid', opts).json({}); }
    const news = async () => (await db('LRANGE', 'news', 0, -1)).map(x => JSON.parse(x));
    if (b.do === 'send') {
      if (!text(b.title, 80) || !text(b.body, 1000)) stop('Add a subject and a message.');
      const card = b.card && [...byUrl.values()].filter(c => c.title.toLowerCase() === text(b.card, 80).toLowerCase()).pop();
      if (b.card && !card) stop('No card has that exact name.');
      await db('RPUSH', 'news', JSON.stringify({ id: crypto.randomBytes(6).toString('hex'), at: Date.now(), subject: text(b.title, 80), body: text(b.body, 1000), pin: !!b.pin,
        coins: Math.min(100000, Math.max(0, Math.floor(Number(b.coins) || 0))), cards: card ? [card.url] : undefined }));
      await db('LTRIM', 'news', -50, -1);
    } else if (b.do === 'recall') {
      const keep = (await news()).filter(n => n.id !== b.id);
      await db('DEL', 'news');
      for (const n of keep) await db('RPUSH', 'news', JSON.stringify(n));
    } else if (b.do === 'event') await db('SET', 'event', JSON.stringify({ double: !!b.double, notice: text(b.notice, 120) }));
    else if (b.do === 'coins' || b.do === 'ban') {
      const name = text(b.name, 20).toLowerCase();
      await locked('lock:' + name, async () => {
        const u = await load(name); if (!u) stop('No such player.');
        if (b.do === 'coins') u.coins = Math.max(0, u.coins + Math.max(-100000, Math.min(100000, Math.floor(Number(b.coins) || 0))));
        else { u.banned = !u.banned; u.version++; }
        await save(u);
      });
    }
    const names = (await db('ZREVRANGE', 'players', 0, 49, 'WITHSCORES')).filter((x, i) => !(i % 2));
    const players = (await Promise.all(names.map(load))).filter(Boolean).map(u => ({ name: u.username, coins: u.coins, wins: u.wins, banned: !!u.banned }));
    res.json({ players, news: (await news()).reverse(), event: JSON.parse(await db('GET', 'event')) || {} });
  }));
};
