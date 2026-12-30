const express = require('express'), bcrypt = require('bcryptjs'), nodemailer = require('nodemailer');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const rank = t => ({ S: 7 })[t] || Number(t) || 1;
const byUrl = new Map(require('./card.json').map(c => [c.url, c]));
const tiers = {};
for (const c of byUrl.values()) (tiers[rank(c.tier)] ||= []).push(c);
app.use((req, res, next) => require('./console').sync({ db, byUrl, tiers, rank, BOXES }).then(() => next(), () => next()));
app.get('/', (req, res) => {
  // One-time New Year gift for every player
  db('SET', 'ny2027', '1', 'NX').then(first => first && db('RPUSH', 'news', JSON.stringify({ id: 'ny2027', at: Date.now(), subject: 'Happy New Year 2027!', body: 'A gift for every player.', coins: 4000 }))).catch(console.error)
    .finally(() => res.type('html').send(page));
});
// One still frame per card (Sharp reads only the first GIF frame), cached by Vercel
async function still(url, anim) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw Error('Card host answered ' + r.status);
  const input = Buffer.from(await r.arrayBuffer());
  // GIF cards stay animated, but small: 160px wide, low quality, at most 30 frames
  const sharp = require('sharp'), opts = { limitInputPixels: false };
  const frames = (await sharp(input, opts).metadata()).pages || 1;
  const moving = false, keep = Math.min(frames, 12);
  const small = sharp(input, moving ? { ...opts, pages: keep } : opts).resize({ width: 360, withoutEnlargement: true });
  const out = moving ? await small.webp({ quality: 25, effort: 2 }).toBuffer() : await small.flatten().jpeg({ quality: 75 }).toBuffer();
  return Object.assign(out, { type: moving ? 'webp' : 'jpeg', info: `Original ${(input.length / 1e6).toFixed(1)} MB, ${frames} frames. Small version ${(out.length / 1000).toFixed(0)} KB, ${keep} frames.` });
}
app.get('/img', async (req, res) => {
  const url = String(req.query.u);
  if (!byUrl.has(url)) return res.status(404).end();
  try {
    const pic = await still(url, req.query.a === '1');
    res.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000').type(pic.type).send(pic);
  } catch (e) {
    console.error('Card image failed:', url, e.message);
    res.set('Cache-Control', 'no-store');
    res.status(502).end();
  }
});
// Open /gif-test on your site to see whether GIF cards can be converted
app.get('/gif-test', async (req, res) => {
  const url = [...byUrl.keys()].find(u => u.endsWith('1602345207704.gif')) || [...byUrl.keys()].find(u => u.endsWith('.gif'));
  try {
    const jpg = await still(url, true);
    res.type('html').send(`<p>GIF test passed. ${jpg.info}</p><img src="data:image/${jpg.type};base64,${jpg.toString('base64')}">`);
  }
  catch (e) { res.status(500).type('text').send('GIF test failed: ' + e.message + (e.cause ? ' (' + e.cause.message + ')' : '')); }
});

// Storage: Upstash Redis online, data.json when testing on your own computer
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
let local = {};
if (!URL_ && !process.env.VERCEL && fs.existsSync('data.json')) local = JSON.parse(fs.readFileSync('data.json'));
async function db(cmd, key, ...a) {
  if (URL_) {
    const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify([cmd, key, ...a]) });
    const d = await r.json();
    if (d.error) throw Error(d.error);
    return d.result;
  }
  if (process.env.VERCEL) throw Error('Database not connected');
  let e = local[key]; if (e && e.exp < Date.now()) e = undefined;
  let out = e?.v ?? null;
  if (cmd === 'SET') {
    if (a.includes('NX') && e) return null;
    const i = a.indexOf('EX'); local[key] = { v: a[0], exp: i > 0 ? Date.now() + a[i + 1] * 1000 : undefined }; out = 'OK';
  } else if (cmd === 'DEL') delete local[key];
  else if (cmd === 'INCR' || cmd === 'INCRBY') { out = Number(out || 0) + Number(a[0] ?? 1); local[key] = { v: out, exp: e?.exp }; }
  else if (cmd === 'EXPIRE') { if (e) e.exp = Date.now() + a[0] * 1000; }
  else if (cmd === 'ZADD') local[key] = { v: { ...out, [a[1]]: a[0] } };
  else if (cmd === 'ZREM') { if (e) delete e.v[a[0]]; out = 1; }
  else if (cmd === 'ZREVRANGE') out = Object.entries(out || {}).sort((x, y) => y[1] - x[1]).slice(a[0], a[1] + 1).flatMap(([n, s]) => [n, s]);
  else if (cmd === 'RPUSH') local[key] = { v: [...(out || []), a[0]] };
  else if (cmd === 'LTRIM') local[key] = { v: (out || []).slice(a[0]) };
  else if (cmd === 'LRANGE') out = out || [];
  fs.writeFileSync('data.json', JSON.stringify(local));
  return out;
}
const load = async name => JSON.parse(await db('GET', 'user:' + name));
const save = u => db('SET', 'user:' + u.username, JSON.stringify(u));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const text = (v, n) => String(v ?? '').trim().slice(0, n);
const mail_ = v => text(v, 100).toLowerCase();
const stop = (msg, code = 400) => { throw Object.assign(Error(msg), { code, shown: true }); };
const wrap = f => (req, res) => f(req, res).catch(e => {
  if (!e.shown) console.error(e);
  res.status(e.shown ? e.code : 500).json({ error: e.shown ? e.message : 'Server error. Check the database is connected.' });
});
async function limit(req) {
  const key = 'rate:' + req.ip, n = await db('INCR', key);
  if (n === 1) await db('EXPIRE', key, 600);
  if (n > 20) stop('Too many tries. Wait 10 minutes.', 429);
}
const odds = { 1: 55, 2: 25, 3: 12, 4: 5, 5: 2, 6: 0.8, 7: 0.2 };
const any = list => list[crypto.randomInt(list.length)];
function pull(min = 1) {
  const keys = Object.keys(tiers).filter(k => k >= min);
  let r = Math.random() * keys.reduce((a, k) => a + odds[k], 0);
  return any(tiers[keys.find(k => (r -= odds[k]) <= 0) || keys[0]]);
}
const level = xp => Math.min(30, 1 + Math.floor((xp || 0) / 100));
const ABILITIES = [[3, 'Guard'], [5, 'Critical'], [10, 'Comeback'], [15, 'Domination']];
const words = t => String(t).toLowerCase().match(/[a-z0-9]+/g) || [];
const moves = Object.entries(require('./abilities.json')).map(([k, v]) => [words(k), v]);
// Real anime moves for listed characters, generic names for everyone else
function namesFor(title) {
  const w = new Set(words(title)), hit = moves.find(([k]) => k.every(x => w.has(x)));
  return ABILITIES.map((a, i) => hit?.[1][i] || a[1]);
}
const signature = t => moves.find(([k]) => { const w = words(t); return k.every(x => w.includes(x)); })?.[1][4] || String(t).split(' ')[0] + ' Special';
const SCALE = [[2.4, /gogeta|broly|zeno|beerus|whis|goku|vegeta|jiren|saitama|rimuru|anos/i], [2, /frieza|gohan|trunks|piccolo|cell|buu|madara|orochimaru|killer b|kaguya|aizen|yhwach|gojo|sukuna/i], [1.6, /naruto|sasuke|ichigo|meliodas|escanor|dio|jotaro|giorno/i], [1.3, /luffy|zoro|shanks|kaido|itachi|kakashi|asta|yuno|all might|deku|levi/i], [1.15, /polnareff|avdol|trish|jonathan|koichi|killua|todoroki|tanjiro|zenitsu/i]];
const scale = t => SCALE.find(([, r]) => new RegExp('\\b(' + r.source + ')\\b', 'i').test(t))?.[0] || 1;
function info(u, c) {
  const lv = level(u.xp?.[c.url]);
  return { ...c, level: lv, power: Math.round((300 + rank(c.tier) * 40 + (lv - 1) * 8) * scale(c.title)), slots: ABILITIES.filter(a => lv >= a[0]).length, abilities: namesFor(c.title).filter((n, i) => lv >= ABILITIES[i][0]) };
}
function reward(u, team, won) {
  u.xp ||= {};
  team.forEach(c => u.xp[c.url] = (u.xp[c.url] || 0) + (won ? 50 : 20));
  u.pxp = (u.pxp || 0) + (won ? 50 : 20);
  u.points = (u.points || 0) + (won ? 20 : 5);
}
const teamOf = u => u.deck.filter(url => u.owned[url] && byUrl.has(url)).map(url => info(u, byUrl.get(url)));
const today = () => new Date().toISOString().slice(0, 10);
// Daily missions reset at midnight UTC
const day = u => u.day?.date === today() ? u.day : (u.day = { date: today(), win: false, open: false, paid: {} });
const view = u => ({ login7: u.login || { n: 0, last: '' }, today: today(), ai: u.ai || 0, pvp: u.pvp || 0, missions: day(u), username: u.username, name: u.name, bio: u.bio, avatar: u.avatar, coins: u.coins, points: u.points || 0, wins: u.wins, losses: u.losses,
  favorite: u.favorite, deck: u.deck, canClaim: u.claimed !== today(),
  level: level(u.pxp), streak: u.streak || 0,
  cards: Object.keys(u.owned).filter(url => byUrl.has(url)).map(url => ({ ...info(u, byUrl.get(url)), copies: u.owned[url] })).sort((a, b) => b.power - a.power) });

const sid = req => (req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})/)?.[1];
const cookie = { httpOnly: true, sameSite: 'lax', secure: !!process.env.VERCEL };
async function start(res, u) {
  const id = crypto.randomBytes(32).toString('hex');
  await db('SET', 'sess:' + id, JSON.stringify({ name: u.username, v: u.version }), 'EX', 604800);
  res.cookie('sid', id, { ...cookie, maxAge: 6048e5 }).json(view(u));
}
// Signed-in route. A short lock stops double taps from spending coins twice.
const member = f => wrap(async (req, res) => {
  const s = JSON.parse(await db('GET', 'sess:' + sid(req)));
  if (!s) stop('Please log in.', 401);
  if (!await db('SET', 'lock:' + s.name, '1', 'NX', 'EX', 10)) stop('Slow down and try again.', 429);
  try {
    const u = await load(s.name);
    if (!u || u.version !== s.v) stop('Please log in.', 401);
    const cfg = JSON.parse(await db('GET', 'event')) || {};
    if (cfg.maintenance && req.method === 'POST') stop('The game is under maintenance.', 503);
    if (cfg.noPacks && /spin|pack/.test(req.path) && !req.body.look) stop('Packs are closed right now.');
    await f(req, res, u);
  } finally { await db('DEL', 'lock:' + s.name); }
});

app.post('/api/signup', wrap(async (req, res) => {
  await limit(req);
  const username = text(req.body.username, 20).toLowerCase(), email = mail_(req.body.email), pw = String(req.body.password || '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) stop('Username: 3–20 letters, numbers or _.');
  if (!/^\S+@\S+\.\S+$/.test(email)) stop('Enter a valid email.');
  if (pw.length < 8) stop('Password needs at least 8 characters.');
  const u = { username, email, hash: await bcrypt.hash(pw, 10), version: crypto.randomInt(1, 1e9), name: username, bio: '', avatar: '', coins: 500,
    wins: 0, losses: 0, favorite: '', deck: [], claimed: '', owned: Object.fromEntries([1, 1, 1, 1, 2].map(t => [any(tiers[t]).url, 1])) };
  const ref = text(req.body.ref, 20).toLowerCase(), inviter = /^[a-z0-9_]{3,20}$/.test(ref) && ref !== username && await load(ref);
  if (inviter) u.coins += 500;
  if (!await db('SET', 'email:' + email, username, 'NX')) stop('That email already has an account.');
  if (!await db('SET', 'user:' + username, JSON.stringify(u), 'NX')) { await db('DEL', 'email:' + email); stop('Username is taken.'); }
  await db('ZADD', 'players', Date.now(), username);
  if (inviter) await db('RPUSH', 'refs:' + ref, username);
  await start(res, u);
}));
app.post('/api/login', wrap(async (req, res) => {
  await limit(req);
  const who = mail_(req.body.username);
  const u = await load(who.includes('@') ? await db('GET', 'email:' + who) : who);
  if (!u || !await bcrypt.compare(String(req.body.password || ''), u.hash)) stop('Wrong username or password.');
  if (u.banned || u.archived) stop('This account is banned.', 403);
  if (u.until > Date.now()) stop('Suspended until ' + new Date(u.until).toDateString() + '.', 403);
  await db('ZADD', 'players', Date.now(), u.username);
  await start(res, u);
}));
app.post('/api/logout', wrap(async (req, res) => { await db('DEL', 'sess:' + sid(req)); res.clearCookie('sid', cookie).json({}); }));
app.post('/api/forgot', wrap(async (req, res) => {
  await limit(req);
  const email = mail_(req.body.email), name = await db('GET', 'email:' + email);
  if (name) {
    const code = String(crypto.randomInt(100000, 1000000));
    await db('SET', 'reset:' + name, sha(code), 'EX', 600);
    await db('DEL', 'tries:' + name);
    const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = process.env;
    if (host) await nodemailer.createTransport({ host, port: 465, secure: true, auth: { user, pass } })
      .sendMail({ from: user, to: email, subject: 'Your reset code', text: `Your code is ${code}. It expires in 10 minutes.` }).catch(console.error);
    else console.log(`TEST reset code for ${email}: ${code}`);
  }
  res.json({});
}));
app.post('/api/reset', wrap(async (req, res) => {
  await limit(req);
  const name = await db('GET', 'email:' + mail_(req.body.email)), pw = String(req.body.password || '');
  if (pw.length < 8) stop('Password needs at least 8 characters.');
  const want = name && await db('GET', 'reset:' + name);
  if (!want || await db('INCR', 'tries:' + name) > 5) stop('Code expired. Request a new one.');
  if (sha(text(req.body.code, 6)) !== want) stop('Wrong code.');
  const u = await load(name);
  u.hash = await bcrypt.hash(pw, 10); u.version++;
  await save(u); await db('DEL', 'reset:' + name); await start(res, u);
}));
app.get('/api/me', member(async (req, res, u) => res.json(view(u))));
app.post('/api/profile', member(async (req, res, u) => {
  const b = req.body;
  if (b.avatar) {
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.avatar)) stop('That picture could not be used.');
    u.avatar = b.avatar;
  }
  u.name = text(b.name, 30) || u.username; u.bio = text(b.bio, 160);
  u.favorite = u.owned[b.favorite] ? b.favorite : '';
  await save(u); res.json(view(u));
}));
app.post('/api/daily', member(async (req, res, u) => {
  if (u.claimed === today()) stop('Already claimed today.');
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  u.streak = u.claimed === yesterday ? (u.streak || 0) + 1 : 1;
  u.claimed = today(); u.coins += (level(u.pxp) >= 3 ? 300 : 200) + Math.min(u.streak - 1, 6) * 100;
  if (JSON.parse(await db('GET', 'event'))?.double) u.coins += 200; await save(u); res.json(view(u));
}));
app.post('/api/login7', member(async (req, res, u) => {
  const l = u.login ||= { n: 0, last: '' };
  if (l.n >= 7) stop('You finished the 7-day track.');
  if (l.last === today()) stop('Come back tomorrow.');
  const card = l.n === 6 ? any(["https://asapi.shoob.gg/site/api/cardr/60b5b0c08310a4941e099f5a", "https://asapi.shoob.gg/site/api/cardr/624678c0e0f13c186a6649bd", "https://asapi.shoob.gg/site/api/cardr/5de357984ecd7863e16a1dc6", "https://asapi.shoob.gg/site/api/cardr/5f8266dacfcd615c4c3cabf4", "https://asapi.shoob.gg/site/api/cardr/5f8266dacfcd615c4c3cac20"]) : any(tiers[[1, 2, 1, 2, 1, 2][l.n]]).url;
  u.owned[card] = (u.owned[card] || 0) + 1; l.n++; l.last = today(); u.coins += l.n * 100;
  await save(u); res.json({ ...view(u), got: info(u, byUrl.get(card)) });
}));
app.post('/api/pack', member(async (req, res, u) => {
  const premium = !!req.body.premium, cost = premium ? 300 : 100;
  if (premium && level(u.pxp) < 5) stop('Premium packs unlock at player level 5.');
  if (u.coins < cost) stop(`This pack costs ${cost} coins.`);
  u.coins -= cost; u.xp ||= {};
  const got = [pull(premium ? 4 : 1), pull(), pull()];
  day(u).open = true;
  got.forEach(c => { if (u.owned[c.url]) u.xp[c.url] = (u.xp[c.url] || 0) + 100; u.owned[c.url] = (u.owned[c.url] || 0) + 1; });
  await save(u); res.json({ ...view(u), got: got.map(c => info(u, c)) });
}));
app.post('/api/deck', member(async (req, res, u) => {
  const d = [...new Set([].concat(req.body.deck || []))].filter(x => u.owned[x]);
  if (d.length !== 3) stop('Pick exactly 3 cards.');
  u.deck = d; await save(u); res.json(view(u));
}));
// Turn-based fights. The server keeps HP and cooldowns so nobody can edit them.
// Each element beats the next one in the list
const ELEMENTS = ['Fire', 'Wind', 'Earth', 'Water'];
const element = t => ELEMENTS[[...t].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 4];
const edge = (a, d) => { const i = ELEMENTS.indexOf(a.element), j = ELEMENTS.indexOf(d.element); return i < 0 || j < 0 ? 1 : j === (i + 1) % 4 ? 1.25 : i === (j + 1) % 4 ? 0.8 : 1; };
const fighter = c => ({ title: c.title, url: c.url, max: c.power * 5, hp: c.power * 5, atk: c.power, cd: {}, ult: 0,
  power: c.power, element: element(c.title), shield: 0, stun: 0, burn: 0, bleed: 0, combo: 0,
  moves: [['Attack', 1, 0], [signature(c.title), 1.5, 3], ...c.abilities.map((n, i) => [n, [1.2, 1.7, 1.4, 2.4][i], [2, 3, 3, 4][i], i]), ['Charge', 0, 2, 'c'], ['Heal', 0, 99, 'h'], ['Guard Break', 1.2, 3, 'b'], ['Life Drain', 1.1, 4, 'd'], ['Double Strike', 1.35, 3, 'x'], ['Shield', 0, 4, 's'], ['Ultimate: ' + namesFor(c.title)[3], 3, 0, 'u']] });
const ready = (c, k) => !!c.moves[k] && !(c.cd[k] > 0) && (c.moves[k][3] !== 'u' || c.ult >= 100);
function hit(a, d, k, log) {
  const [name, mult, cool, slot] = a.moves[k], say = t => log.push(`${a.title} used ${name}: ${t}`);
  for (const [s, part] of [['burn', 0.05], ['bleed', 0.04]]) if (a[s] > 0) { a[s]--; a.hp = Math.max(1, a.hp - Math.round(a.max * part)); log.push(`${a.title} takes ${s} damage`); }
  if (a.stun) { a.stun = 0; log.push(`${a.title} is stunned and cannot move`); return; }
  if (cool) a.cd[k] = cool + 1;
  if (slot === 'c') { a.charged = true; a.ult = Math.min(100, a.ult + 30); return say('next hit is stronger'); }
  if (slot === 'h') { a.hp = Math.min(a.max, a.hp + Math.round(a.max * 0.3)); return say('health restored'); }
  if (slot === 's') { a.shield = Math.round(a.max * 0.25); return say('shield raised'); }
  const gap = Math.min(1.7, Math.max(0.6, Math.sqrt(a.power / d.power)));
  const dodge = slot !== 'u' && Math.random() < 0.06 / gap, crit = Math.random() < 0.12 * gap;
  const bonus = (a.charged ? 1.6 : 1) * (1 + Math.min(a.combo, 5) * 0.06) * (a.hp < a.max * 0.3 ? 1.2 : 1) * (d.hp < d.max * 0.25 ? 1.25 : 1);
  let dmg = dodge ? 0 : Math.round(a.atk * edge(a, d) * gap * mult * bonus * (0.9 + Math.random() * 0.2) * (crit ? 1.5 : 1) * (d.guard && slot !== 'b' ? 0.5 : 1));
  const blocked = Math.min(d.shield || 0, dmg); if (blocked) { dmg -= blocked; d.shield = 0; log.push(`${d.title}'s shield blocks ${blocked}`); }
  if (slot === 'u' && !dodge && d.hp - dmg < d.max * 0.1) dmg = d.hp;
  a.ult = slot === 'u' ? 0 : Math.min(100, a.ult + 25); d.ult = Math.min(100, d.ult + 15);
  d.hp = Math.max(0, d.hp - dmg); a.charged = false; a.combo = dodge ? 0 : a.combo + 1;
  if (slot === 0) d.atk = Math.round(d.atk * 0.9);
  if (slot === 2) a.hp = Math.min(a.max, a.hp + Math.round(a.max * 0.2));
  if (slot === 'd') a.hp = Math.min(a.max, a.hp + Math.round(dmg * 0.5));
  if (edge(a, d) !== 1 && !dodge) log.push(edge(a, d) > 1 ? `${a.element} is strong against ${d.element}` : `${a.element} is weak against ${d.element}`);
  say(dodge ? 'dodged!' : dmg + ' damage' + (crit ? ', critical hit!' : ''));
  if (dodge) return;
  if (/time|freeze|void/i.test(name) && Math.random() < 0.5) { d.stun = 1; log.push(`${d.title} is stunned`); }
  if (/fire|flame|flash|amaterasu/i.test(name)) d.burn = 3;
  if (/slash|sword|rapier|blade|cleave/i.test(name)) d.bleed = 3;
  if (d.guard && d.hp && Math.random() < 0.25) { const back = Math.round(dmg * 0.4); a.hp = Math.max(1, a.hp - back); log.push(`${d.title} counters for ${back}`); }
}
const tick = c => { for (const k in c.cd) if (c.cd[k] > 0) c.cd[k]--; };
app.post('/api/fight/start', member(async (req, res, u) => {
  const old = await db('GET', 'fight:' + u.username);
  if (old) return res.json({ fight: JSON.parse(old) });
  const mine = teamOf(u);
  if (mine.length !== 3) stop('Save a deck of 3 cards first.');
  const name = '';
  let theirs, ranked = true;
  if (name) {
    const foe = name !== u.username && /^[a-z0-9_]{3,20}$/.test(name) && await load(name);
    if (!foe) stop('No other player has that username.');
    theirs = teamOf(foe);
    if (theirs.length !== 3) stop('That player has not saved a deck yet.');
    ranked = !!await db('SET', `duel:${u.username}:${name}:${today()}`, '1', 'NX', 'EX', 86400);
  } else theirs = mine.map(c => info({ xp: {} }, require('./console').foe(c, mine, tiers, rank, any, stop)));
  const boost = 0.8 + Math.min(9, Math.floor((u.ai || 0) / 100)) * 0.06;
  const f = { me: mine.map(fighter), foe: theirs.map(c => fighter({ ...c, power: Math.round(c.power * boost) })), a: 0, b: 0, ranked, opp: name || 'Computer', log: ['Fight!'] };
  await db('SET', 'fight:' + u.username, JSON.stringify(f), 'EX', 1800);
  res.json({ fight: f });
}));
app.post('/api/fight/act', member(async (req, res, u) => {
  const f = JSON.parse(await db('GET', 'fight:' + u.username));
  if (!f) stop('That fight has ended. Start a new one.');
  const { move, swap, quit } = req.body;
  let me = f.me[f.a], foe = f.foe[f.b];
  const log = [];
  me.guard = false;
  if (!quit) {
    if (swap !== undefined) {
      if (!f.me[swap]?.hp) stop('That character cannot fight.');
      f.a = Number(swap); me = f.me[f.a]; log.push(`${me.title} steps in`);
    } else if (move === 'defend') { me.guard = true; me.combo = 0; log.push(`${me.title} defends`); }
    else {
      if (!ready(me, move)) stop('That move is not ready.');
      hit(me, foe, move, log);
    }
    if (foe.hp) {
      const open = foe.moves.map((m, i) => i).filter(i => ready(foe, i));
      hit(foe, me, foe.ult >= 100 ? foe.moves.length - 1 : any(open), log);
    } else { log.push(`${foe.title} is knocked out`); if (f.b < 2) f.b++; }
    f.me.forEach(tick); f.foe.forEach(tick);
    if (!me.hp) { log.push(`${me.title} is knocked out`); const n = f.me.findIndex(c => c.hp); if (n >= 0) f.a = n; }
  }
  f.log = log;
  const won = f.foe.every(c => !c.hp), over = quit || won || f.me.every(c => !c.hp);
  if (!over) { await db('SET', 'fight:' + u.username, JSON.stringify(f), 'EX', 1800); return res.json({ fight: f }); }
  if (f.ranked) {
    won ? u.wins++ : u.losses++; u.coins += won ? 60 : 15;
    reward(u, f.me, won); if (won) day(u).win = true;
    u.ai = Math.max(0, (u.ai || 0) + (won ? 30 : -15));
    await save(u); await db('ZADD', 'board', u.wins, u.username);
  }
  await db('DEL', 'fight:' + u.username);
  res.json({ ...view(u), fight: f, over: true, won });
}));
// Live PvP: both players pick a move, then the server plays the turn
const nap = ms => new Promise(r => setTimeout(r, ms));
async function locked(key, f) {
  for (let i = 0; !await db('SET', key, '1', 'NX', 'EX', 10); i++) { if (i > 30) stop('Server busy, try again.', 429); await nap(100); }
  try { return await f(); } finally { await db('DEL', key); }
}
function play(m) {
  const log = [];
  m.side.forEach((p, i) => {
    const pick = p.pick || {};
    p.miss = p.pick ? 0 : p.miss + 1;
    if (pick.swap !== undefined) { p.a = pick.swap; log.push(`${m.names[i]} sends ${p.team[p.a].title}`); }
    p.team[p.a].guard = !p.pick || pick.move === 'defend';
  });
  const first = crypto.randomInt(2);
  for (const i of [first, 1 - first]) {
    const me = m.side[i].team[m.side[i].a], foe = m.side[1 - i].team[m.side[1 - i].a], k = m.side[i].pick?.move;
    if (me.hp && foe.hp && Number.isInteger(k)) hit(me, foe, k, log);
  }
  m.side.forEach(p => {
    p.team.forEach(tick); delete p.pick;
    if (!p.team[p.a].hp) { log.push(`${p.team[p.a].title} is knocked out`); p.a = Math.max(0, p.team.findIndex(c => c.hp)); }
  });
  const dead = m.side.map(p => p.miss >= 3 || p.team.every(c => !c.hp));
  if (dead[0] || dead[1]) { m.over = true; m.winner = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0; }
  m.log = log; m.turn++; m.until = Date.now() + 30000;
}
async function makeMatch(other, u) {
    const from = other.username, me = u.username;
    const id = crypto.randomBytes(8).toString('hex');
    const pair = [from, me].sort().join(':');
    const ranked = !!await db('SET', `pvpday:${pair}:${today()}`, '1', 'NX', 'EX', 86400);
    const side = p => ({ team: teamOf(p).map(fighter), a: 0, miss: 0 });
    const m = { names: [from, me], side: [side(other), side(u)], turn: 1, until: Date.now() + 30000, log: ['Fight!'], ranked, paid: [] };
    await db('SET', 'pvp:' + id, JSON.stringify(m), 'EX', 3600);
    for (const n of m.names) await db('SET', 'in:' + n, id, 'EX', 3600);
}
app.post('/api/pvp', wrap(async (req, res) => {
  const sess = JSON.parse(await db('GET', 'sess:' + sid(req)));
  const u = sess && await load(sess.name);
  if (!u || u.version !== sess.v) stop('Please log in.', 401);
  const me = u.username, { action, opponent, move, swap } = req.body;
  const cfg = JSON.parse(await db('GET', 'event')) || {};
  if ((cfg.noPvp || cfg.maintenance) && ['find', 'challenge', 'accept'].includes(action)) stop('PvP is closed right now.');
  if (action === 'cancel') { await locked('qlock', async () => { const q = JSON.parse(await db('GET', 'queue')) || []; await db('SET', 'queue', JSON.stringify(q.filter(x => x.n !== me))); }); return res.json({}); }
  if (action === 'find' && !await db('GET', 'in:' + me)) {
    if (teamOf(u).length !== 3) stop('Save a deck of 3 cards first.');
    await locked('qlock', async () => {
      if (await db('GET', 'in:' + me)) return;
      const now = Date.now(), q = (JSON.parse(await db('GET', 'queue')) || []).filter(x => now - x.seen < 8000);
      const div = Math.floor((u.pvp || 0) / 100), mine = q.find(x => x.n === me) || { n: me, since: now };
      mine.seen = now; mine.div = div;
      const foe = q.find(x => x.n !== me && (Math.abs(x.div - div) <= 1 || now - mine.since > 20000));
      const other = foe && await load(foe.n);
      if (other && teamOf(other).length === 3) { await makeMatch(other, u); await db('SET', 'queue', JSON.stringify(q.filter(x => x.n !== me && x.n !== foe.n))); }
      else await db('SET', 'queue', JSON.stringify([...q.filter(x => x.n !== me), mine]));
    });
  }
  if (action === 'challenge') {
    const name = text(opponent, 20).toLowerCase();
    const foe = name !== me && /^[a-z0-9_]{3,20}$/.test(name) && await load(name);
    if (!foe) stop('No other player has that username.');
    if (teamOf(u).length !== 3 || teamOf(foe).length !== 3) stop('You both need a saved deck of 3 cards.');
    if ((foe.blocked || []).includes(me)) stop('Player not available.');
    await db('SET', 'invite:' + name, me, 'EX', 90);
    await locked('lock:' + name, async () => { const o = await load(name); o.inbox = (o.inbox || []).filter(x => !(x.from === me && x.type === 'battle')).slice(-19); o.inbox.push({ id: crypto.randomBytes(6).toString('hex'), type: 'battle', from: me }); await save(o); });
    return res.json({ sent: name });
  }
  if (action === 'accept') {
    const from = await db('GET', 'invite:' + me);
    if (!from) stop('That challenge expired.');
    await makeMatch(await load(from), u);
    await db('DEL', 'invite:' + me);
  }
  const id = await db('GET', 'in:' + me);
  if (!id) return res.json({ invite: await db('GET', 'invite:' + me) });
  const m = await locked('mlock:' + id, async () => {
    const m = JSON.parse(await db('GET', 'pvp:' + id));
    if (!m) return null;
    const i = m.names.indexOf(me), p = m.side[i];
    let changed = false;
    if (!m.over && action === 'quit') { m.over = true; m.winner = 1 - i; changed = true; }
    if (!m.over && action === 'move' && !p.pick) {
      if (swap !== undefined) { if (!p.team[swap]?.hp) stop('That character cannot fight.'); p.pick = { swap: Number(swap) }; }
      else if (move === 'defend') p.pick = { move };
      else { const c = p.team[p.a]; if (!ready(c, move)) stop('That move is not ready.'); p.pick = { move: Number(move) }; }
      changed = true;
    }
    if (!m.over && (m.side.every(x => x.pick) || Date.now() > m.until)) { play(m); changed = true; }
    if (changed) await db('SET', 'pvp:' + id, JSON.stringify(m), 'EX', 3600);
    return m;
  });
  if (!m) { await db('DEL', 'in:' + me); return res.json({}); }
  const i = m.names.indexOf(me), mine = m.side[i], foe = m.side[1 - i], won = m.winner === i;
  const out = { fight: { me: mine.team, foe: foe.team, a: mine.a, b: foe.a, opp: m.names[1 - i], log: m.log, ranked: m.ranked, live: true, waiting: !!mine.pick, turn: m.turn }, over: !!m.over, won };
  if (m.over) await locked('lock:' + me, async () => {
    if (await db('GET', 'in:' + me) !== id) return;
    const fresh = await load(me);
    if (m.ranked && m.winner >= 0) {
      won ? fresh.wins++ : fresh.losses++; fresh.coins += won ? 80 : 20;
      reward(fresh, mine.team, won); if (won) day(fresh).win = true;
      fresh.pvp = Math.max(0, (fresh.pvp || 0) + (won ? 30 : -15));
      await save(fresh); await db('ZADD', 'board', fresh.wins, me);
    }
    await db('DEL', 'in:' + me);
  });
  res.json(out);
}));
// Release a card for 5 coins
app.post('/api/release', member(async (req, res, u) => {
  const url = String(req.body.url);
  if (!u.owned[url]) stop('You do not own that card.');
  if (u.owned[url] === 1) {
    if (u.deck.includes(url)) stop('That card is in your deck. Change your deck first.');
    if (Object.keys(u.owned).length <= 3) stop('Keep at least 3 cards.');
    delete u.owned[url];
    if (u.favorite === url) u.favorite = '';
  } else u.owned[url]--;
  u.coins += 5; await save(u); res.json(view(u));
}));
// Boxes change every 4 days: 4 tier 5 cards hidden among 46 lower cards
const PERIOD = 4 * 864e5, BOXES = ['Legends', 'Dragon', 'Phoenix', 'Tiger', 'Wolf', 'Serpent'], COST = 3000;
// Literal paths so Vercel bundles the files. A missing file no longer stops the server.
const extra = (res, file) => { try { res.type('js').send(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('Missing file:', e.message); res.status(404).end(); } };
app.get('/upgrade.js', (req, res) => extra(res, path.join(__dirname, 'upgrade.js')));
app.get('/boxadmin.js', (req, res) => extra(res, path.join(__dirname, 'boxadmin.js')));
app.get('/extras.js', (req, res) => extra(res, path.join(__dirname, 'extras.js')));
require('./features.js')(app, { db, member, stop, save, view, load, any, rank, byUrl, info });
app.get('/manifest.json', (req, res) => res.json({ name: 'Card Summoners', short_name: 'Summoners', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#ea4c89',
  icons: [{ src: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 1 1%22%3E%3Crect width=%221%22 height=%221%22 fill=%22%23ea4c89%22/%3E%3C/svg%3E', sizes: 'any', type: 'image/svg+xml' }] }));
app.post('/api/boxcfg', wrap(async (req, res) => {
  const aid = (req.headers.cookie || '').match(/asid=([a-f0-9]{64})/)?.[1];
  if (!aid || !await db('GET', 'admin:' + aid)) stop('Log in to the admin page first.', 401);
  const b = req.body, id = Number(b.id), names = String(b.cards).split(',').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 4);
  if (!BOXES[id] || !text(b.title, 30)) stop('Choose a box and give it a name.');
  const found = names.map(n => { const hit = [...byUrl.values()].filter(c => c.title.toLowerCase() === n); return (hit.find(c => c.tier === '5') || hit[0])?.url; });
  if (!found.length || found.includes(undefined)) stop('One of those card names was not found.');
  const cfg = JSON.parse(await db('GET', 'boxcfg')) || {};
  cfg[id] = { name: text(b.title, 30), featured: found, until: Date.now() + Math.min(60, Math.max(1, Number(b.days) || 4)) * 864e5, ver: Date.now() };
  await db('SET', 'boxcfg', JSON.stringify(cfg));
  res.json({ count: found.length });
}));
function boxFor(period, id) {
  const pick = (tier, n, only) => (tiers[tier] || []).filter(c => !only || only.test(c.title)).map(c => [sha(period + ':' + id + c.url), c.url]).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(0, n).map(x => x[1]);
  const featured = pick(5, 5, require('./console').POPULAR);
  return { featured, standard: [...pick(4, 15), ...pick(3, 30), ...pick(2, 60), ...pick(1, 140)] };
}
app.post('/api/spin', member(async (req, res, u) => {
  const period = Math.floor(Date.now() / PERIOD), asked = Number(req.body.id) || 0, id = BOXES[asked] ? asked : BOXES.findIndex(Boolean);
  if (!BOXES[id]) stop('No boxes are open right now.');
  const custom = (JSON.parse(await db('GET', 'boxcfg')) || {})[id], live = custom && custom.until > Date.now() ? custom : null;
  const p = boxFor(period, id);
  if (live) p.featured = live.featured.filter(x => byUrl.has(x));
  const all = [...new Set([...p.featured, ...p.standard])].slice(0, 250);
  const tierOf = x => rank(byUrl.get(x).tier), counts = {};
  all.forEach(x => counts[tierOf(x)] = (counts[tierOf(x)] || 0) + 1);
  const luck = { 1: 60, 2: 27, 3: 10, 4: 2.5, 5: 0.5, 6: 0.2, 7: 0.05 };
  const draw = left => { const w = left.map(x => luck[tierOf(x)] / counts[tierOf(x)]); let r = Math.random() * w.reduce((a, b) => a + b, 0); return left[w.findIndex(v => (r -= v) <= 0)] || left[0]; };
  if (u.box4?.period !== period) u.box4 = { period };
  u.xp ||= {};
  const key = live ? id + ':' + live.ver : id, gone = u.box4[key] || []; let got;
  if (!req.body.look) {
    if (gone.length >= all.length) stop('This box is finished. New cards arrive when the timer ends.');
    if (u.coins < COST) stop(`A spin costs ${COST} coins.`);
    u.coins -= COST;
    const urls = [];
    while (urls.length < 10 && gone.length < all.length) {
      const url = draw(all.filter(x => !gone.includes(x)));
      gone.push(url); urls.push(url);
      if (u.owned[url]) u.xp[url] = (u.xp[url] || 0) + 100;
      u.owned[url] = (u.owned[url] || 0) + 1;
    }
    day(u).open = true; u.box4[key] = gone; got = urls.map(x => info(u, byUrl.get(x)));
    await save(u);
  }
  const hours = Math.ceil(((live ? live.until : (period + 1) * PERIOD) - Date.now()) / 36e5);
  res.json({ ...view(u), got, box: { id, name: `${live ? live.name : BOXES[id] + ' Box'} (${Math.floor(hours / 24)}d ${hours % 24}h left)`, cost: COST, left: all.filter(x => !gone.includes(x)).length,
    names: BOXES, featured: p.featured.map(x => ({ ...byUrl.get(x), taken: gone.includes(x) })), pool: all } });
}));
app.post('/api/release-dupes', member(async (req, res, u) => {
  let n = 0;
  for (const k in u.owned) { n += u.owned[k] - 1; u.owned[k] = 1; }
  if (!n) stop('You have no duplicates.');
  u.coins += n * 5; await save(u); res.json({ ...view(u), released: n });
}));
app.post('/api/delete', member(async (req, res, u) => {
  if (!await bcrypt.compare(String(req.body.password || ''), u.hash)) stop('Wrong password.');
  await db('ZREM', 'board', u.username); await db('ZREM', 'players', u.username);
  for (const k of ['user:', 'fight:', 'invite:', 'in:', 'reset:']) await db('DEL', k + u.username);
  await db('DEL', 'email:' + u.email);
  res.clearCookie('sid', cookie).json({});
}));
app.post('/api/missions', member(async (req, res, u) => {
  const d = day(u);
  let got = 0;
  for (const [k, coins] of [['win', 150], ['open', 50]]) if (d[k] && !d.paid[k]) { d.paid[k] = true; got += coins; }
  if (!got) stop('Nothing to claim yet.');
  u.coins += got; await save(u); res.json(view(u));
}));
// Global chat: the last 50 messages
const chatLog = async () => (await db('LRANGE', 'chat', 0, -1)).map(m => JSON.parse(m));
app.get('/api/chat', wrap(async (req, res) => {
  if (!await db('GET', 'sess:' + sid(req))) stop('Please log in.', 401);
  res.json(await chatLog());
}));
app.post('/api/chat', member(async (req, res, u) => {
  if (u.muted) stop('You are muted.');
  const msg = text(req.body.msg, 200);
  if (!msg) stop('Type a message first.');
  if (!await db('SET', 'chatwait:' + u.username, '1', 'NX', 'EX', 2)) stop('Wait a moment before sending again.');
  await db('RPUSH', 'chat', JSON.stringify({ name: u.name, user: u.username, msg }));
  await db('LTRIM', 'chat', -50, -1);
  res.json(await chatLog());
}));
app.get('/api/board', wrap(async (req, res) => {
  const r = await db('ZREVRANGE', 'board', 0, 9, 'WITHSCORES');
  res.json(r.reduce((a, v, i) => i % 2 ? a : [...a, { name: v, wins: Number(r[i + 1]) }], []));
}));
require('./console')({ app, db, load, save, wrap, stop, text, locked, byUrl });
require('./admin')({ app, db, load, save, wrap, stop, text, locked, byUrl });
require('./social')({ app, db, member, load, save, view, stop, locked, text, info, byUrl });
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
if (require.main === module || process.env.LOCAL) app.listen(process.env.PORT || 3000, () => console.log('Open http://localhost:3000'));
module.exports = app;
