const fs = require('fs'), path = require('path'), crypto = require('crypto');
const bcrypt = require('bcryptjs');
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
    const list = async () => (await db('ZREVRANGE', 'players', 0, 199, 'WITHSCORES')).filter((x, i) => !(i % 2));
    const edit = (name, f) => locked('lock:' + name, async () => { const u = await load(name); if (!u) stop('No such player.'); f(u); await save(u); });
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
    } else if (b.do === 'config') {
      const cfg = JSON.parse(await db('GET', 'event')) || {};
      cfg[b.key] = b.key === 'notice' ? text(b.value, 120) : !cfg[b.key];
      await db('SET', 'event', JSON.stringify(cfg));
    } else if (b.do === 'clearchat') await db('DEL', 'chat');
    else if (b.do === 'say') await db('RPUSH', 'chat', JSON.stringify({ name: 'ADMIN', user: 'admin', msg: text(b.value, 200) }));
    else if (b.do === 'all') {
      const n = Math.max(0, Math.min(100000, Math.floor(Number(b.value) || 0)));
      for (const name of await list()) await edit(name, u => u.coins += n);
    } else if (b.do !== 'load') {
      const name = text(b.name, 20).toLowerCase(), v = text(b.value, 500), n = Math.max(0, Math.min(1000000, Math.floor(Number(v) || 0)));
      const card = () => [...byUrl.values()].filter(c => c.title.toLowerCase() === v.toLowerCase()).pop() || stop('No card has that exact name.');
      const hash = b.do === 'password' && (v.length >= 8 ? await bcrypt.hash(v, 10) : stop('Use 8 characters or more.'));
      const note = (u, body) => u.inbox = [...(u.inbox || []).slice(-19), { id: crypto.randomBytes(6).toString('hex'), at: Date.now(), type: 'note', from: 'Admin', subject: 'Message from admin', body }];
      const gift = (u, tier, count) => { const list = [...byUrl.values()].filter(c => c.tier === tier); for (let i = 0; i < count; i++) { const c = list[crypto.randomInt(list.length)].url; u.owned[c] = (u.owned[c] || 0) + 1; } };
      const acts = {
        addpoints: u => u.points=(u.points||0)+n,
        takepoints: u => u.points=Math.max(0,(u.points||0)-n),
        doublecoins: u => u.coins*=2,
        halvecoins: u => u.coins=Math.floor(u.coins/2),
        zerocoins: u => u.coins=0,
        addxp: u => u.pxp=(u.pxp||0)+n,
        addwins: u => u.wins+=n,
        addlosses: u => u.losses+=n,
        addai: u => u.ai=(u.ai||0)+n,
        addpvp: u => u.pvp=(u.pvp||0)+n,
        promote: u => u.pvp=(u.pvp||0)+100,
        demote: u => u.pvp=Math.max(0,(u.pvp||0)-100),
        setbio: u => u.bio=v.slice(0,160),
        clearbio: u => u.bio='',
        clearavatar: u => u.avatar='',
        resetname: u => u.name=u.username,
        givetier1: u => gift(u,'1',1),
        givetier2: u => gift(u,'2',1),
        givetier3: u => gift(u,'3',1),
        givetier4: u => gift(u,'4',1),
        givetier5: u => gift(u,'5',1),
        givefive5s: u => gift(u,'5',5),
        starterpack: u => (gift(u,'1',4),gift(u,'2',1)),
        fivecopies: u => u.owned[card().url]=(u.owned[card().url]||0)+5,
        dropduplicates: u => Object.keys(u.owned).forEach(k=>u.owned[k]=1),
        upgradeall: u => Object.keys(u.owned).forEach(k=>(u.xp||={})[k]=Math.min(2900,((u.xp||{})[k]||0)+100)),
        resetcardlevels: u => u.xp={},
        wipecards: u => (u.owned={},u.deck=[],u.favorite='',gift(u,'1',3)),
        autodeck: u => u.deck=Object.keys(u.owned).filter(k=>byUrl.has(k)).sort((a,b)=>byUrl.get(b).tier-byUrl.get(a).tier).slice(0,3),
        clearfavorite: u => u.favorite='',
        clearfriends: u => u.friends=[],
        clearblocked: u => u.blocked=[],
        unlocklogin: u => u.login&&(u.login.last=''),
        finishlogin: u => u.login={n:7,last:''},
        resetmissions: u => delete u.day,
        resetdailycoins: u => u.claimed='',
        resetstreak: u => u.streak=0,
        warn: u => note(u,'Warning: '+(v||'Please follow the rules.')),
        giftcoins: u => (u.coins+=n,note(u,'You received '+n+' coins.')),
        welcome: u => note(u,v||'Welcome to Card Summoners!'),
        coins: u => u.coins += n, take: u => u.coins = Math.max(0, u.coins - n), setcoins: u => u.coins = n, points: u => u.points = n, level: u => u.pxp = Math.max(0, Math.min(30, n) - 1) * 100,
        aipoints: u => u.ai = n, pvppoints: u => u.pvp = n, wins: u => u.wins = n, losses: u => u.losses = n, streak: u => u.streak = n,
        give: u => { const c = card().url; u.owned[c] = (u.owned[c] || 0) + 1; note(u, 'You received ' + v + '.'); },
        remove: u => { const c = card().url; delete u.owned[c]; u.deck = u.deck.filter(x => x !== c); },
        max: u => { const c = card().url; if (!u.owned[c]) stop('Player does not own it.'); (u.xp ||= {})[c] = 2900; },
        message: u => { if (!v) stop('Type a message.'); note(u, v); },
        ban: u => { u.banned = true; u.version++; }, unban: u => u.banned = false, mute: u => u.muted = true, unmute: u => u.muted = false,
        rename: u => u.name = v || u.username, clearprofile: u => { u.bio = ''; u.avatar = ''; u.name = u.username; },
        logout: u => u.version++, password: u => { u.hash = hash; u.version++; },
        resetdaily: u => { u.claimed = ''; delete u.day; }, resetlogin: u => delete u.login, resetboxes: u => delete u.box50,
        resetranks: u => { u.ai = 0; u.pvp = 0; }, cleardeck: u => u.deck = [], clearinbox: u => u.inbox = []
      };
      if (b.do === 'delete') {
        const u = await load(name); if (!u) stop('No such player.');
        for (const k of ['user:', 'fight:', 'invite:', 'in:', 'reset:']) await db('DEL', k + name);
        await db('DEL', 'email:' + u.email); await db('ZREM', 'board', name); await db('ZREM', 'players', name);
      } else if (b.do !== 'view') { if (!acts[b.do]) stop('Unknown command.'); await edit(name, acts[b.do]); }
    }
    if (!['load', 'view'].includes(b.do)) { await db('RPUSH', 'audit', JSON.stringify({ at: Date.now(), do: b.do, name: text(b.name || b.key, 20) })); await db('LTRIM', 'audit', -40, -1); }
    let detail;
    if (b.do === 'view') { const u = await load(text(b.name, 20).toLowerCase()); if (!u) stop('No such player.'); detail = { email: u.email, coins: u.coins, points: u.points || 0, ai: u.ai || 0, pvp: u.pvp || 0, wins: u.wins, losses: u.losses, friends: (u.friends || []).join(', '), cards: Object.keys(u.owned).map(x => byUrl.get(x)?.title).filter(Boolean).join(', ') }; }
    const players = (await Promise.all((await list()).map(load))).filter(Boolean).map(u => ({ name: u.username, coins: u.coins, wins: u.wins, banned: !!u.banned, div: 10 - Math.min(9, Math.floor((u.pvp || 0) / 100)), cards: Object.keys(u.owned).length }));
    res.json({ detail, players, news: (await news()).reverse(), event: JSON.parse(await db('GET', 'event')) || {}, chat: (await db('LRANGE', 'chat', 0, -1)).map(x => JSON.parse(x)).slice(-15), audit: (await db('LRANGE', 'audit', 0, -1)).map(x => JSON.parse(x)).reverse() });
  }));
};
