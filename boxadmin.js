const box = document.createElement('section');
box.innerHTML = '<h2>Edit spin boxes</h2><p>Up to 4 exact card names, separated by commas.</p><form id="bx"><select name="id">' + [1,2,3,4,5,6].map((n, i) => `<option value="${i}">Box ${n}</option>`).join('') + '</select> <input name="title" placeholder="New box name" maxlength="30" required> <input name="cards" placeholder="Card 1, Card 2" required> <input name="days" type="number" min="1" max="60" value="4" aria-label="Days until it expires"> <button>Save box</button></form><p id="bxm" role="status"></p>';
document.body.append(box);
box.querySelector('form').onsubmit = async e => {
  e.preventDefault(); if (!confirm('Replace this box now?')) return;
  const r = await fetch('/api/boxcfg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
  const d = await r.json(); document.getElementById('bxm').textContent = d.error || `Saved ${d.count} featured card(s).`;
};
