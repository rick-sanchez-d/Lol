// Bridge between the turn-based game and the 3D stage
import * as THREE from 'three';
import { makeStage } from './stage3d.js';
import { makeFighter, home } from './fighter3d.js';

const el = document.createElement('div');
el.style.cssText = 'width:100%;height:min(62vh,520px);min-height:300px;border-radius:22px;overflow:hidden;margin-bottom:12px';
let stage, a, b, ready, queue = [], freeze = 0, clock = 0, last = 0, seen = '';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const at = (delay, fn) => queue.push({ t: clock + delay, fn });

async function setup() {
  stage = makeStage(el);
  [a, b] = await Promise.all([makeFighter('/hero.glb', 0x2fbfff, -1), makeFighter('/rival.glb', 0xff3d6a, 1)]);
  stage.scene.add(a.root, b.root);
  const loop = now => {
    requestAnimationFrame(loop);
    let dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!el.isConnected || document.hidden) return;
    if (freeze > 0) { freeze -= dt; dt = 0; } // hit-stop
    clock += dt;
    queue.filter(q => q.t <= clock).forEach(q => { queue.splice(queue.indexOf(q), 1); q.fn(); });
    for (const f of [a, b]) { f.mixer.update(dt); f.root.position.x += (f.goal - f.root.position.x) * (1 - Math.exp(-dt * 12)); }
    stage.frame(dt, a, b);
  };
  requestAnimationFrame(loop);
}

function strike(me, foe, move, result, n) {
  const ult = move.startsWith('Ultimate'), heavy = ult || /critical/.test(result) || parseInt(result) > 0 && !/^Attack/.test(move);
  const anim = !heavy ? 'light' : ult || n % 2 ? 'heavy' : 'kick', impact = anim === 'light' ? .14 : .32;
  me.goal = foe.goal + me.side * 1.05;
  me.play(anim); stage.trail(me);
  at(impact, () => {
    const p = new THREE.Vector3((me.root.position.x + foe.root.position.x) / 2, 1.35, .2);
    if (/dodged/.test(result)) { foe.goal = home(foe.side) + foe.side * .6; return; }
    foe.play('hurt'); stage.burst(p, me.color, heavy ? 120 : 45);
    if (heavy) { freeze = .05; stage.shockwave(p, me.color); if (!calm) stage.jolt(ult ? 1.6 : 1); }
  });
  at(.85, () => { me.goal = home(me.side); foe.goal = home(foe.side); });
}

function turn(d) {
  const f = d.fight, mine = f.me.map(c => c.title), theirs = f.foe.map(c => c.title);
  queue = []; [a, b].forEach(x => x.goal = home(x.side));
  let n = 0, used = {};
  for (const line of f.log) {
    const title = [...mine, ...theirs].find(t => line.startsWith(t + ' '));
    if (!title) continue;
    // Mirror matches share a title: the player moves first
    const isMine = mine.includes(title) && !(theirs.includes(title) && used[title]);
    const me = isMine ? a : b, foe = isMine ? b : a, rest = line.slice(title.length + 1);
    const m = rest.match(/^used (.*): (.*)$/), delay = .9 + n * 1.35;
    if (m) {
      used[title] = true; const i = n++;
      at(delay, () => /health|stronger/.test(m[2]) ? stage.burst(me.root.position.clone().setY(1), /health/.test(m[2]) ? 0x5dff9a : 0xffd24a, 90, 1.5, -2) : strike(me, foe, m[1], m[2], i));
    } else if (rest === 'defends') { used[title] = true; at(.2, () => me.play('block')); }
    else if (rest === 'steps in') at(0, () => me.play('idle'));
    else if (rest === 'is knocked out') {
      at(delay, () => { me.play('down'); stage.burst(me.root.position.clone().setY(.1), 0x8a8fa8, 90, 2, 1, .14); });
      const team = isMine ? f.me : f.foe;
      if (team.some(c => c.hp)) at(delay + 1.8, () => me.play('idle'));
    }
  }
}

const previous = window.arena;
window.arena = (d, before) => {
  previous(d, before);
  document.querySelector('#app .arena')?.before(el);
  ready ??= setup().catch(e => { console.error('3D stage unavailable', e); el.remove(); });
  const key = JSON.stringify([d.fight.log, d.fight.me.map(c => c.hp), d.fight.foe.map(c => c.hp), d.fight.turn]);
  ready.then(() => { if (a && key !== seen) { seen = key; turn(d); } });
};
