// Referrals, tier S auction and rewards
module.exports = (app, { db, member, stop, save, view, load, any, rank, byUrl, info }) => {
  const HOURS5 = 5 * 36e5, crypto = require('crypto'), all = [...byUrl.values()];
  const S = all.filter(c => rank(c.tier) === 7);
  const slot = () => Math.floor(Date.now() / HOURS5);
  const lot = s => S[crypto.createHash('sha256').update('lot' + s).digest().readUInt32BE(0) % S.length];
  const give = (u, c) => u.owned[c.url] = (u.owned[c.url] || 0) + 1;
  const get = async k => JSON.parse(await db('GET', k));
  const GOALS = [...[1, 10, 50, 100, 500].map(n => [`Win ${n} fights`, u => u.wins, n]), ...[10, 50, 100, 250, 500].map(n => [`Own ${n} different cards`, u => Object.keys(u.owned).length, n]),
    ...[3, 7, 30].map(n => [`${n}-day streak`, u => u.streak || 0, n]), ...[1, 3, 10].map(n => [`Invite ${n} players`, u => (u.refPaid || []).length, n]), ...[1000, 10000, 50000, 100000].map(n => [`Hold ${n} coins`, u => u.coins, n])];

  async function state(u) {
    const s = slot(); let dirty = false, won = [];
    const credit = Number(await db('GET', 'credit:' + u.username)) || 0; // refunds from being outbid
    if (credit) { await db('INCRBY', 'credit:' + u.username, -credit); u.coins += credit; dirty = true; }
    for (const old of [...(u.bids || [])]) if (old < s) {
      const a = await get('auc:' + old);
      if (a?.top === u.username) { give(u, lot(old)); won.push(lot(old).title); }
      u.bids = u.bids.filter(x => x !== old); dirty = true;
    }
    if (dirty) await save(u);
    const a = await get('auc:' + s);
    return { ...view(u), won, auction: S.length ? { card: info(u, lot(s)), bid: a?.bid || 0, top: a?.top || '', min: a ? a.bid + 100 : 2000, ends: (s + 1) * HOURS5 } : null,
      refs: (await db('LRANGE', 'refs:' + u.username, 0, -1)).length, paid: (u.refPaid || []).length,
      goals: GOALS.map(([name, f, n], i) => ({ name, have: Math.min(n, f(u)), n, done: (u.goals || []).includes(i) })),
      chest: u.chest || 0, wheel: u.wheel === new Date().toISOString().slice(0, 10), total: all.length };
  }

  const actions = {
    async view() {},
    async bid(u, body) {
      if (!await db('SET', 'aclock', '1', 'NX', 'EX', 10)) stop('Another bid is in progress. Try again.', 429);
      try {
        const s = slot(), a = await get('auc:' + s), bid = Number(body.bid), min = a ? a.bid + 100 : 2000;
        if (!S.length) stop('No tier S cards to auction.');
        if (!Number.isInteger(bid) || bid < min) stop(`Bid at least ${min} coins.`);
        if (a?.top === u.username) stop('You already lead.');
        if (u.coins < bid) stop('Not enough coins.');
        u.coins -= bid; (u.bids ||= []).includes(s) || u.bids.push(s); await save(u);
        await db('SET', 'auc:' + s, JSON.stringify({ top: u.username, bid }), 'EX', 2592000);
        if (a) await db('INCRBY', 'credit:' + a.top, a.bid);
      } finally { await db('DEL', 'aclock'); }
    },
    async invite(u) { // pays once the invited player has won 5 fights
      u.refPaid ||= []; let n = 0;
      for (const name of await db('LRANGE', 'refs:' + u.username, 0, -1)) {
        if (u.refPaid.includes(name) || !((await load(name))?.wins >= 5)) continue;
        u.refPaid.push(name); u.coins += 1000; n++;
        if (u.refPaid.length === 3) give(u, any(all.filter(c => rank(c.tier) === 5)));
        if (u.refPaid.length === 10 && S.length) give(u, any(S));
      }
      if (!n) stop('No rewards yet. Friends need 5 wins.');
      await save(u);
    },
    async goals(u) {
      u.goals ||= []; let n = 0;
      GOALS.forEach(([, f, need], i) => { if (!u.goals.includes(i) && f(u) >= need) { u.goals.push(i); n++; } });
      if (!n) stop('No finished achievements to claim.');
      u.coins += n * 250; await save(u);
    },
    async chest(u) {
      if (Date.now() - (u.chest || 0) < 4 * 36e5) stop('The chest opens every 4 hours.');
      u.chest = Date.now(); u.coins += 50 + crypto.randomInt(151); await save(u);
    },
    async wheel(u) {
      const today = new Date().toISOString().slice(0, 10);
      if (u.wheel === today) stop('Come back tomorrow.');
      u.wheel = today; u.coins += any([50, 100, 100, 200, 200, 500, 1000]); await save(u);
    },
    async trade(u, body) { // 3 spare copies make one card of the next tier, up to 5
      const c = byUrl.get(String(body.url)), t = c && rank(c.tier);
      if (!c || !(u.owned[c.url] >= 4) || t >= 5) stop('You need 3 spare copies of a card below tier 5.');
      const pool = all.filter(x => rank(x.tier) === t + 1); if (!pool.length) stop('No higher tier available.');
      u.owned[c.url] -= 3; give(u, any(pool)); await save(u);
    }
  };
  for (const [name, f] of Object.entries(actions)) app.post('/api/x/' + name, member(async (req, res, u) => { await f(u, req.body); res.json(await state(u)); }));
};
