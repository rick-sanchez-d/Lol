const express = require('express'), bcrypt = require('bcryptjs'), nodemailer = require('nodemailer');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const cards = require('./cards.json');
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
const power = (c, n) => Number(c.tier) * 100 + (n - 1) * 10;
const odds = { 1: 60, 2: 25, 3: 10, 4: 4, 5: 1 };
function pull() {
  const w = cards.map(c => (odds[c.tier] || 1) / cards.filter(x => x.tier === c.tier).length);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  return cards.find((c, i) => (r -= w[i]) <= 0) || cards[0];
}
const today = () => new Date().toISOString().slice(0, 10);
const view = u => ({ username: u.username, name: u.name, bio: u.bio, avatar: u.avatar, coins: u.coins, wins: u.wins, losses: u.losses,
  favorite: u.favorite, deck: u.deck, canClaim: u.claimed !== today(),
  cards: cards.filter(c => u.owned[c.url]).map(c => ({ ...c, copies: u.owned[c.url], power: power(c, u.owned[c.url]) })) });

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
    wins: 0, losses: 0, favorite: '', deck: [], claimed: '', owned: Object.fromEntries(cards.map(c => [c.url, 1])) };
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
  u.claimed = today(); u.coins += 200; await save(u); res.json(view(u));
}));
app.post('/api/pack', member(async (req, res, u) => {
  if (u.coins < 100) stop('A pack costs 100 coins.');
  u.coins -= 100;
  const got = [pull(), pull(), pull()];
  got.forEach(c => u.owned[c.url] = (u.owned[c.url] || 0) + 1);
  await save(u); res.json({ ...view(u), got });
}));
app.post('/api/deck', member(async (req, res, u) => {
  const d = [...new Set([].concat(req.body.deck || []))].filter(x => u.owned[x]);
  if (d.length !== 3) stop('Pick exactly 3 cards.');
  u.deck = d; await save(u); res.json(view(u));
}));
app.post('/api/battle', member(async (req, res, u) => {
  const mine = view(u).cards.filter(c => u.deck.includes(c.url));
  if (mine.length !== 3) stop('Save a deck of 3 cards first.');
  const roll = p => Math.round(p * (0.8 + Math.random() * 0.4));
  const rounds = mine.map(c => { const foe = pull(); return { mine: c.title, a: roll(c.power), foe: foe.title, b: roll(power(foe, 1)) }; });
  const won = rounds.filter(r => r.a >= r.b).length >= 2;
  won ? u.wins++ : u.losses++; u.coins += won ? 60 : 15;
  await save(u); await db('ZADD', 'board', u.wins, u.username);
  res.json({ ...view(u), rounds, won });
}));
app.get('/api/board', wrap(async (req, res) => {
  const r = await db('ZREVRANGE', 'board', 0, 9, 'WITHSCORES');
  res.json(r.reduce((a, v, i) => i % 2 ? a : [...a, { name: v, wins: Number(r[i + 1]) }], []));
}));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
if (require.main === module) app.listen(process.env.PORT || 3000, () => console.log('Open http://localhost:3000'));
module.exports = app;
