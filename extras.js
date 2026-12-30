(() => {
  const ref = new URLSearchParams(location.search).get('ref');
  if (ref) sessionStorage.setItem('ref', ref);
  document.addEventListener('submit', e => { const r = sessionStorage.getItem('ref'); if (r && e.target.dataset.a === 'signup' && !e.target.elements.ref) e.target.insertAdjacentHTML('beforeend', `<input type="hidden" name="ref" value="${esc(r)}">`); }, true);
  let page = 'hub', data;
  const btn = (label, call) => `<button onclick="extra(${call})">${label}</button>`;
  function draw() {
    const box = document.getElementById('xbox'); if (!box || !data) return;
    const a = data.auction;
    if (page === 'auction') box.innerHTML = a ? `<div style="max-width:220px"><img src="${pic(a.card.url)}" alt="${esc(a.card.title)}" style="width:100%;border-radius:14px"></div><h2>${esc(a.card.title)}</h2><p>Ends ${new Date(a.ends).toLocaleTimeString()}. ${a.top ? `${esc(a.top)} leads with ${a.bid} coins.` : 'No bids yet.'} You have ${data.coins} coins.</p><input id="bid" type="number" value="${a.min}" min="${a.min}" aria-label="Your bid"> ${btn('Place bid', "'bid',{bid:+document.getElementById('bid').value}")} ${btn('Refresh', "'view'")}<p><small>If you are outbid, your coins return when you next open this page. Winners collect their card here.</small></p>` : '<p>No tier S cards available.</p>';
    else box.innerHTML = `<h2>Invite friends</h2><p>Your link: <b>${esc(location.origin)}/?ref=${esc(data.username)}</b></p><p>Friends start with 500 extra coins. You get 1000 coins when a friend wins 5 fights, a tier 5 card at 3 friends and a tier S card at 10. Joined: ${data.refs}. Rewarded: ${data.paid}.</p>${btn('Claim invite rewards', "'invite'")}
      <h2>Free coins</h2>${btn('Open chest', "'chest'")} ${btn(data.wheel ? 'Wheel used today' : 'Spin daily wheel', "'wheel'")}
      <h2>Your record</h2><p>Win rate ${Math.round(100 * data.wins / Math.max(1, data.wins + data.losses))}%. Collection ${data.cards.length} of ${data.total}.</p>
      <h2>Trade up</h2>${data.cards.filter(c => c.copies >= 4 && !/^[S67]$/.test(c.tier) && +c.tier < 5).map(c => btn(`3 × ${esc(c.title)}`, `'trade',{url:'${esc(c.url)}'}`)).join(' ') || '<p>Needs 4 copies of one card below tier 5.</p>'}
      <h2>Achievements</h2><p>250 coins each.</p>${btn('Claim achievements', "'goals'")}<ul>${data.goals.map(g => `<li>${g.done ? '✅ ' : ''}${g.name}: ${g.have}/${g.n}</li>`).join('')}</ul>`;
  }
  window.extra = async (action, body = {}) => {
    try { msg.textContent = ''; data = await api('x/' + action, body); me = data; draw(); if (data.won.length) msg.textContent = 'You won the auction: ' + data.won.join(', '); }
    catch (x) { msg.textContent = x.message; }
  };
  for (const [p, title] of [['hub', 'Rewards'], ['auction', 'Tier S auction']]) pages[p] = () => { page = p; setTimeout(() => extra('view')); return `${nav()}<h1>${title}</h1><div id="xbox">Loading…</div>`; };
})();
