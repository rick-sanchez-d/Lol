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
app.get('/', (req, res) => res.type('html').send(page));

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
  else if (cmd === 'INCR') { out = Number(out || 0) + 1; local[key] = { v: out, exp: e?.exp }; }
  else if (cmd === 'EXPIRE') { if (e) e.exp = Date.now() + a[0] * 1000; }
  else if (cmd === 'ZADD') local[key] = { v: { ...out, [a[1]]: a[0] } };
  else if (cmd === 'ZREVRANGE') out = Object.entries(out || {}).sort((x, y) => y[1] - x[1]).slice(a[0], a[1] + 1).flatMap(([n, s]) => [n, s]);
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
function info(u, c) {
  const lv = level(u.xp?.[c.url]);
  return { ...c, level: lv, power: rank(c.tier) * 100 + (lv - 1) * 10, slots: ABILITIES.filter(a => lv >= a[0]).length, abilities: namesFor(c.title).filter((n, i) => lv >= ABILITIES[i][0]) };
}
function fight(mine, theirs) {
  let lost = false;
  const rounds = mine.map((c, i) => {
    const f = theirs[i], used = [], has = (x, n) => x.slots > n;
    let a = c.power * (0.8 + Math.random() * 0.4), b = f.power * (0.8 + Math.random() * 0.4);
    if (has(c, 0)) b *= 0.9;
    if (has(f, 0)) a *= 0.9;
    if (has(c, 1) && Math.random() < 0.2) { a *= 1.5; used.push(c.abilities[1]); }
    if (has(f, 1) && Math.random() < 0.2) b *= 1.5;
    if (has(c, 2) && lost) { a *= 1.25; used.push(c.abilities[2]); }
    if (has(c, 3) && c.power > f.power) { a *= 1.15; used.push(c.abilities[3]); }
    lost = a < b;
    return { mine: c.title, a: Math.round(a), foe: f.title, b: Math.round(b), used };
  });
  return { rounds, won: rounds.filter(r => r.a >= r.b).length >= 2 };
}
function reward(u, team, won) {
  u.xp ||= {};
  team.forEach(c => u.xp[c.url] = (u.xp[c.url] || 0) + (won ? 50 : 20));
  u.pxp = (u.pxp || 0) + (won ? 50 : 20);
}
const teamOf = u => u.deck.filter(url => u.owned[url] && byUrl.has(url)).map(url => info(u, byUrl.get(url)));
const today = () => new Date().toISOString().slice(0, 10);
const view = u => ({ username: u.username, name: u.name, bio: u.bio, avatar: u.avatar, coins: u.coins, wins: u.wins, losses: u.losses,
  favorite: u.favorite, deck: u.deck, canClaim: u.claimed !== today(),
  level: level(u.pxp),
  cards: Object.keys(u.owned).filter(url => byUrl.has(url)).map(url => ({ ...info(u, byUrl.get(url)), copies: u.owned[url] })).sort((a, b) => b.power - a.power) });

const sid = req => (req.headers.cookie || '').match(/sid=([a-f0-9]{64})/)?.[1];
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
    await f(req, res, u);
  } finally { await db('DEL', 'lock:' + s.name); }
});

app.post('/api/signup', wrap(async (req, res) => {
  await limit(req);
  const username = text(req.body.username, 20).toLowerCase(), email = mail_(req.body.email), pw = String(req.body.password || '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) stop('Username: 3–20 letters, numbers or _.');
  if (!/^\S+@\S+\.\S+$/.test(email)) stop('Enter a valid email.');
  if (pw.length < 8) stop('Password needs at least 8 characters.');
  const u = { username, email, hash: await bcrypt.hash(pw, 10), version: 1, name: username, bio: '', avatar: '', coins: 500,
    wins: 0, losses: 0, favorite: '', deck: [], claimed: '', owned: Object.fromEntries([1, 1, 1, 1, 2].map(t => [any(tiers[t]).url, 1])) };
  if (!await db('SET', 'email:' + email, username, 'NX')) stop('That email already has an account.');
  if (!await db('SET', 'user:' + username, JSON.stringify(u), 'NX')) { await db('DEL', 'email:' + email); stop('Username is taken.'); }
  await start(res, u);
}));
app.post('/api/login', wrap(async (req, res) => {
  await limit(req);
  const who = mail_(req.body.username);
  const u = await load(who.includes('@') ? await db('GET', 'email:' + who) : who);
  if (!u || !await bcrypt.compare(String(req.body.password || ''), u.hash)) stop('Wrong username or password.');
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
  u.claimed = today(); u.coins += level(u.pxp) >= 3 ? 300 : 200; await save(u); res.json(view(u));
}));
app.post('/api/pack', member(async (req, res, u) => {
  const premium = !!req.body.premium, cost = premium ? 300 : 100;
  if (premium && level(u.pxp) < 5) stop('Premium packs unlock at player level 5.');
  if (u.coins < cost) stop(`This pack costs ${cost} coins.`);
  u.coins -= cost; u.xp ||= {};
  const got = [pull(premium ? 4 : 1), pull(), pull()];
  got.forEach(c => { if (u.owned[c.url]) u.xp[c.url] = (u.xp[c.url] || 0) + 100; u.owned[c.url] = (u.owned[c.url] || 0) + 1; });
  await save(u); res.json({ ...view(u), got: got.map(c => info(u, c)) });
}));
app.post('/api/deck', member(async (req, res, u) => {
  const d = [...new Set([].concat(req.body.deck || []))].filter(x => u.owned[x]);
  if (d.length !== 3) stop('Pick exactly 3 cards.');
  u.deck = d; await save(u); res.json(view(u));
}));
app.post('/api/battle', member(async (req, res, u) => {
  const mine = teamOf(u);
  if (mine.length !== 3) stop('Save a deck of 3 cards first.');
  const { rounds, won } = fight(mine, mine.map(() => info({}, pull())));
  won ? u.wins++ : u.losses++; u.coins += won ? 60 : 15;
  reward(u, mine, won);
  await save(u); await db('ZADD', 'board', u.wins, u.username);
  res.json({ ...view(u), rounds, won });
}));
app.post('/api/duel', member(async (req, res, u) => {
  const name = text(req.body.opponent, 20).toLowerCase();
  if (name === u.username) stop('You cannot duel yourself.');
  const foe = /^[a-z0-9_]{3,20}$/.test(name) && await load(name);
  if (!foe) stop('No player has that username.');
  const mine = teamOf(u), theirs = teamOf(foe);
  if (mine.length !== 3) stop('Save your deck on the Battle page first.');
  if (theirs.length !== 3) stop('That player has not saved a deck yet.');
  const { rounds, won } = fight(mine, theirs);
  // Coins and leaderboard count only the first duel against each player per day
  const ranked = !!await db('SET', `duel:${u.username}:${name}:${today()}`, '1', 'NX', 'EX', 86400);
  if (ranked) {
    won ? u.wins++ : u.losses++; u.coins += won ? 50 : 10;
    reward(u, mine, won);
    await save(u); await db('ZADD', 'board', u.wins, u.username);
  }
  res.json({ ...view(u), rounds, won, ranked });
}));
app.get('/api/board', wrap(async (req, res) => {
  const r = await db('ZREVRANGE', 'board', 0, 9, 'WITHSCORES');
  res.json(r.reduce((a, v, i) => i % 2 ? a : [...a, { name: v, wins: Number(r[i + 1]) }], []));
}));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
if (require.main === module) app.listen(process.env.PORT || 3000, () => console.log('Open http://localhost:3000'));
module.exports = app;
