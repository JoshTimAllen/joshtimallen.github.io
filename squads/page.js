const $ = id => document.getElementById(id);

/* ---------- Loadout builder. Names, rules and stat points are the game's own (Role.cs, TriggerNames.cs). ---------- */
{
  const items = {
    crescendum: ['Crescendum', 'blade', 'A long, curved sword of pure Pulse, the energy everything here runs on. It hits hard from further away. Time your cuts to keep the combo going, and hold to charge.'],
    morphing: ['Morphing Blade', 'blade', 'A short, light blade that comes out of any limb: first the hand, then the elbow, then a kick from the foot. Very fast, but it guards less.'],
    horizon: ['Horizon', 'horizon', 'Stretches the Crescendum on the same side far across the street. Let go right on the flash for the full reach.'],
    gun: ['Gun', 'gun', ''],
    sniper: ['Sniper Rifle', 'sniper', ''],
    gauntlet: ['Gauntlet', 'gauntlet', 'A cube of light splits into Stars over your hand. You decide how many, how far apart, which way and when they leave. The hardest weapon in the game: eight training trials unlock it.'],
    marble: ['Marble', 'star', 'The plain Star. It flies straight and fast and hits the hardest.'],
    magnetar: ['Magnetar', 'star', 'Stars that are pulled to whoever you look at. They are slow, so they can be outrun or led into a wall.'],
    vector: ['Vector', 'star', 'Stars that bend. They leave to one side, then turn in around cover or past a guard.'],
    nova: ['Nova', 'star', 'Stars that burst on whatever they touch and open walls. They are slow and sink on the way.'],
    shield: ['Shield', 'guard', 'A barrier of light with nothing to hold. Move it to any side, or close it all around you at half the strength. A blade gets past it.'],
    adamantine: ['Adamantine', 'guard', 'A solid shield in your hand. It covers only your front, but it takes more and stops blades too. It is heavy, so you run slower.'],
    escudo: ['Escudo', 'wall', 'Raises a thick wall out of the ground, tougher than any building wall. It stops every shot and everybody, friends too.'],
    cape: ['Dusk Cape', 'cape', 'Keeps you off every radar. You can still be seen, and your hits do 30% less damage while it is on.'],
    spring: ['Spring', 'move', 'Launches you high into the air. Land on a roof, or drop in from above.'],
    warp: ['Warp', 'move', 'Jumps you a short way ahead in an instant. It costs a lot of Pulse.']
  };
  const types = {
    gun: { gun: ['Pulse Rifle', 'The all-round type. Rapid fire that stays accurate in short bursts.'], pistol: ['Pistol', 'The light type. One solid shot for each pull, and you stay quick on your feet.'], shotgun: ['Shotgun', 'The close type. Eight Stars at once, terrible from near and weak from far.'], smg: ['Submachine Gun', 'The quick type. A stream of small Stars you can fire on the run.'] },
    sniper: { hawkeye: ['Hawkeye', 'The balanced type. It reaches further than anything else. Load it longer and it hits harder, for more Pulse.'], shootingstar: ['Shooting Star', 'The heavy type. One big, slow Star that flies across the city, bursts on walls and breaks right through shields.'], zapper: ['Zapper', 'The light type. Electric shots, faster than anyone can dodge. It loads the quickest but does less.'] }
  };
  const roles = {
    Fighter: ['Goes in first, blade in hand, and wins the fight up close.', [65, 0, 0, 10, 40, 15, 20]],
    Slinger: ['Keeps the pressure on with guns, always on the move.', [0, 10, 55, 30, 20, 5, 30]],
    Vertex: ['Shapes cubes of Stars and decides when they fly.', [0, 35, 35, 55, 10, 5, 10]],
    Sniper: ['Takes the high ground and waits for one good shot.', [0, 70, 55, 15, 0, 0, 10]],
    Trapper: ['A blade, a cape and walls. You choose where the fight happens.', [45, 0, 0, 30, 25, 25, 25]],
    'All-rounder': ['Blade and gun together. Rare, because most people master one thing.', [25, 15, 25, 20, 20, 20, 25]]
  };
  const statNames = ['Attack', 'Focus', 'Accuracy', 'Energy', 'Speed', 'Agility', 'Defence'];
  const presets = {
    Fighter: [['crescendum', 'crescendum', 'horizon', 'spring'], ['morphing', 'shield', 'warp', '']],
    Slinger: [['gun:gun', 'marble', 'vector', ''], ['gun:pistol', 'magnetar', 'shield', 'cape']],
    Vertex: [['gauntlet', 'marble', 'magnetar', 'vector'], ['gauntlet', 'nova', 'shield', 'spring']],
    Sniper: [['sniper:hawkeye', 'sniper:hawkeye', 'spring', ''], ['sniper:zapper', 'shield', 'cape', 'warp']],
    Trapper: [['morphing', 'morphing', 'spring', 'warp'], ['escudo', 'cape', 'shield', '']],
    'All-rounder': [['crescendum', 'horizon', 'gun:gun', 'marble'], ['adamantine', 'gun:smg', 'marble', 'spring']]
  };
  const copy = s => s.map(a => a.slice());
  let sets = copy(presets.Fighter), cur = [0, 0];
  const valid = id => { const [a, b] = id.split(':'); return id === '' || (items[a] && (types[a] ? !!types[a][b] : !b)); };
  try { const s = JSON.parse(localStorage.getItem('projectb-loadout')); if (s && s.length === 2 && s.every(a => a.length === 4 && a.every(valid))) sets = s; } catch {}

  const base = id => id.split(':')[0], kind = id => id ? items[base(id)][1] : '';
  const label = id => id.includes(':') ? types[base(id)][id.split(':')[1]][0] : items[id][0];
  const icon = id => 'icons/' + (id.includes(':') ? id.split(':')[1] : id === 'sniper' ? 'hawkeye' : id) + '.webp';
  const pic = id => `<img src="${icon(id)}" alt="" width="160" height="160">`;

  function roleOf() {
    const k = sets.flat().map(kind), has = x => k.includes(x);
    const blade = has('blade'), gun = has('gun') || has('sniper') || has('gauntlet');
    if (!k.some(Boolean)) return '';
    if (blade && gun) return 'All-rounder';
    if (blade || !gun) return has('cape') && has('wall') ? 'Trapper' : 'Fighter';
    return has('gauntlet') ? 'Vertex' : has('gun') ? 'Slinger' : 'Sniper';
  }
  function notes() {
    for (const [i, side] of ['main', 'sub'].entries()) {
      const k = sets[i].map(kind);
      if ((k.includes('gun') || k.includes('gauntlet')) && !k.includes('star')) return `Your ${k.includes('gun') ? 'gun' : 'Gauntlet'} in the ${side} hand has nothing to fire. Add Marble, Magnetar, Vector or Nova on the same side.`;
      if (k.includes('horizon') && !sets[i].includes('crescendum')) return `Horizon in the ${side} hand needs a Crescendum on the same side.`;
    }
    for (const [i, side] of ['main', 'sub'].entries()) for (const id of sets[i]) {
      const n = id ? sets[i].filter(x => x === id).length : 0;
      if (n > 1 && kind(id) !== 'guard') return `${n} × ${label(id)} in the ${side} hand work as one that is ${[25, 45, 60][n - 2]}% stronger.`;
    }
    return '';
  }
  function draw() {
    const here = sets[cur[0]][cur[1]], role = roleOf(), flat = JSON.stringify(sets);
    $('presets').innerHTML = Object.keys(presets).map(p => `<button type="button" data-p="${p}" aria-pressed="${JSON.stringify(presets[p]) === flat}">${p}</button>`).join('');
    $('sets').innerHTML = ['Main', 'Sub'].map((name, i) => `<div><h3>${name}</h3><div class="slots">${sets[i].map((id, j) =>
      `<button type="button" data-s="${i}${j}" aria-pressed="${cur[0] === i && cur[1] === j}" aria-label="${name} ${j + 1}: ${id ? label(id) : 'empty'}">${id ? pic(id) + label(id) : '<span class="none">Empty</span>'}</button>`).join('')}</div></div>`).join('');
    $('tiles').innerHTML = Object.keys(items).map(id => `<button type="button" data-i="${id}" class="${sets.flat().some(x => x && base(x) === id) ? 'in' : ''}">${pic(id)}${items[id][0]}</button>`).join('');
    const t = here && types[base(here)];
    $('big').style.visibility = here ? '' : 'hidden'; if (here) $('big').src = icon(here);
    $('itemName').textContent = here ? label(here) : 'Empty slot';
    $('itemText').textContent = here ? (t ? t[here.split(':')[1]][1] : items[here][2]) : 'Pick something for it. You can also leave it empty.';
    $('types').innerHTML = (t ? Object.keys(t).map(k => `<button type="button" data-t="${k}" aria-pressed="${here.endsWith(':' + k)}">${t[k][0]}</button>`).join('') : '') + (here ? '<button type="button" data-x="1">Take out</button>' : '');
    $('note').textContent = notes();
    $('youAre').textContent = !role ? 'You are' : role === 'All-rounder' ? 'You are an' : 'You are a';
    $('role').textContent = role || 'Nobody yet';
    $('roleText').textContent = role ? roles[role][0] : 'Put something in a slot and the game will name you.';
    const pts = role ? roles[role][1] : statNames.map(() => 0);
    $('stats').innerHTML = statNames.map((s, i) => `<div><span>${s}</span><i style="--w:${pts[i] / 70 * 100}%"></i><span>${pts[i]}</span></div>`).join('');
    try { localStorage.setItem('projectb-loadout', flat); } catch {}
  }
  // Buttons are drawn again after each change, so the focus goes back to the same one.
  const act = (box, fn) => $(box).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const key = Object.entries(b.dataset)[0], scroll = $('presets').scrollLeft;
    fn(b.dataset); draw();
    $('presets').scrollLeft = scroll;
    ($(box).querySelector(`[data-${key[0]}="${key[1]}"]`) || $('sets').querySelector('[aria-pressed=true]')).focus({ preventScroll: true });
  });
  act('presets', d => { sets = copy(presets[d.p]); cur = [0, 0]; });
  act('sets', d => { cur = [+d.s[0], +d.s[1]]; });
  act('types', d => { const [i, j] = cur; sets[i][j] = d.x ? '' : base(sets[i][j]) + ':' + d.t; });
  act('tiles', d => {
    const id = d.i, [i, j] = cur;
    if (sets[i][j] && base(sets[i][j]) === id) { sets[i][j] = ''; return; }
    // One Shield and one Adamantine at most: a second one moves the first.
    if (items[id][1] === 'guard') sets = sets.map(a => a.map(x => x === id ? '' : x));
    sets[i][j] = types[id] ? id + ':' + Object.keys(types[id])[0] : id;
  });
  draw();
}

/* ---------- Places ---------- */
{
  const places = [['crossing', 'Downtown crossing', 'A wide crossing between glass towers'], ['plaza', 'The plaza', 'A chequered plaza with trees, tables and towers around it'], ['shrine', 'Shrine path', 'A white path through a row of red torii gates'], ['field', 'Campus track', 'A running track beside a main road and low blocks'], ['hillside', 'Hillside homes', 'A road curving up between wooden houses'], ['farm', 'Farms', 'A field of yellow wheat below a farmhouse'], ['forest', 'Forest road', 'A road climbing through fir trees'], ['hills', 'Above the hills', 'Fir trees and small houses on a hill above the city']];
  const rail = $('rail');
  rail.innerHTML = places.map(([f, n, a]) => `<figure><img src="img/${f}.webp" width="1100" height="619" loading="lazy" alt="${a}"><figcaption>${n}</figcaption></figure>`).join('');
  const go = d => rail.scrollBy({ left: d * (rail.firstElementChild.offsetWidth + 14), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('prev').onclick = () => go(-1); $('next').onclick = () => go(1);
  rail.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } });
}

/* ---------- Squads: uniform colours, roles and weapons from the game (SquadLooks.cs, BotCharacter.cs) ---------- */
{
  const F = 'Fighter', G = 'Slinger', V = 'Vertex', S = 'Sniper', T = 'Trapper', A = 'All-rounder';
  const squads = [
    ['Vanguard', '#5B4A3C', '#E8DEC4', 'Pressure without a break, close and from the middle.', ['Mara', F, 'crescendum'], ['Lumi', V, 'magnetar'], ['Dax', G, 'nova']],
    ['Nightfall', '#23233A', '#9A8CFF', 'One hides, one shoots from far, one jumps in between.', ['Fenn', F, 'morphing'], ['Sable', T, 'morphing'], ['Kestrel', S, 'hawkeye']],
    ['Longwatch', '#5D6440', '#D9D2A0', 'One runs in while two snipers cover them.', ['Haru', A, 'crescendum'], ['Wren', S, 'hawkeye'], ['Teo', S, 'shootingstar']],
    ['Redline', '#3A1418', '#FF5A3C', 'A brawl right in front, with cover from behind.', ['Juno', F, 'morphing'], ['Petra', G, 'smg'], ['Nadia', S, 'shootingstar']],
    ['Hailstorm', '#7E93A8', '#EAF6FF', 'Two rifles from two sides, and a blade for whoever is left.', ['Bram', F, 'crescendum'], ['Yara', G, 'gun'], ['Ilse', G, 'gun']],
    ['Bulwark', '#6E6A64', '#FF9A3D', 'A bodyguard, a cube of Stars, and walls to shut the street.', ['Ryoka', F, 'crescendum'], ['Corvin', T, 'crescendum'], ['Osric', V, 'gauntlet']],
    ['Switchback', '#1F6B66', '#F2E14C', 'Always moving, never where they were.', ['Aiko', A, 'morphing'], ['Nico', T, 'morphing'], ['Tamsin', V, 'magnetar']],
    ['Glasshouse', '#C9CFC6', '#2FA77E', 'They take a place, wall it up, and let the others come.', ['Vera', T, 'crescendum'], ['Hugo', G, 'shotgun'], ['Silas', S, 'shootingstar']],
    ['Barrage', '#A3542A', '#FFD27A', 'Everything explodes, from three sides.', ['Livia', V, 'gauntlet'], ['Roscoe', G, 'nova'], ['Inez', V, 'magnetar']],
    ['Quicksilver', '#8A8FA0', '#C79BFF', 'Three blades at once, over in a moment one way or the other.', ['Tobin', F, 'morphing'], ['Zadie', F, 'morphing'], ['Otis', F, 'crescendum']],
    ['Stillwater', '#1E2F55', '#9FE3E0', 'They wait, keep their distance, and make one long cut.', ['Ansel', F, 'crescendum'], ['Greta', F, 'crescendum'], ['Rune', S, 'zapper']],
    ['Ghostlight', '#767C78', '#B9FFB0', 'Nobody has seen them until it is too late.', ['Marlow', T, 'crescendum'], ['Cleo', T, 'morphing'], ['Piper', T, 'morphing']],
    ['Compass', '#B59A6A', '#6FC4FF', 'All of them can do everything, so they do what you can not.', ['Jonah', A, 'crescendum'], ['Maeve', A, 'morphing'], ['Bastian', A, 'morphing']]
  ];
  const names = { crescendum: 'Crescendum', magnetar: 'Magnetar', nova: 'Nova', morphing: 'Morphing Blade', hawkeye: 'Hawkeye', shootingstar: 'Shooting Star', smg: 'Submachine Gun', gun: 'Pulse Rifle', gauntlet: 'Gauntlet', shotgun: 'Shotgun', zapper: 'Zapper' };
  const light = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  // White on dark cloth, ink on light cloth: whichever is easier to read.
  $('flags').innerHTML = squads.map(([n, c, b, how, ...who]) => `<li style="--c:${c};--b:${b};--t:${1.05 / (light(c) + .05) > (light(c) + .05) / .0535 ? '#fff' : '#080b22'}"><h3>${n}</h3><p>${how}</p><div class="crew">${who.map(([p, r, w]) => `<span><img src="icons/${w}.webp" alt="${names[w]}" title="${names[w]}" width="160" height="160" loading="lazy"><span><b>${p}</b>${r}</span></span>`).join('')}</div></li>`).join('');
}

/* ---------- The round: the step that the model of the map shows lights up ---------- */
{
  const steps = [...document.querySelectorAll('.steps li')], rings = [...document.querySelectorAll('.circles span')]; let last = -1;
  window.World?.onPhase(i => { if (i === last) return; last = i; const s = [0, 1, 1, 2][i]; steps.forEach((e, k) => e.classList.toggle('on', k === s)); rings.forEach((e, k) => e.classList.toggle('on', k === i - 1)); });
}

/* ---------- The cut. Times and reach follow BladeCombat.FarReach: 0.28 s to draw back, flash 0.34 s later. ---------- */
{
  const cv = $('stage'), box = cv.parentElement, FLASH = .62, EARLY = .57, LATE = .69, SPAN = 1.4, foes = [6, 15, 24, 33, 40];
  const reach = (t, far) => t < EARLY ? 0 : t <= LATE ? far : Math.max(9, far * .72 + (9 - far * .72) * (t - LATE) / .7);
  let far = 42, down = 0, streak = 0;
  // The scene is only built once it comes near the screen, so ask for it each time.
  const scene = () => window.World?.cut;
  function press() { if (down) return; down = performance.now(); $('hold').classList.add('on'); $('hold').textContent = 'Let go on the flash'; $('tick').style.display = 'none'; scene()?.press(); }
  function release(cancel) {
    if (!down) return;
    const t = (performance.now() - down) / 1000; down = 0;
    $('hold').classList.remove('on'); $('hold').textContent = 'Hold to draw';
    if (cancel) { $('verdict').textContent = 'The draw was interrupted. Hold again.'; scene()?.cancel(); return; }
    const m = reach(t, far), off = Math.round(Math.abs(t - FLASH) * 1000), hit = foes.map((f, i) => i).filter(i => foes[i] <= m);
    scene()?.release(m, hit);
    const out = hit.length === 0 ? 'nobody' : hit.length === 5 ? 'all five' : ['', 'one rival', 'two rivals', 'three rivals', 'four rivals'][hit.length];
    streak = m === far ? streak + 1 : 0;
    $('verdict').textContent = m === far ? `On the flash. ${far} m, and it takes out ${out}.${streak > 1 ? ` ${streak} in a row.` : ''}` : m ? `${off} ms late. It reaches ${m.toFixed(1)} m and takes out ${out}.` : `${off} ms too early. That is only a normal cut.`;
    $('tick').style.cssText = `display:block;left:${Math.min(100, t / SPAN * 100)}%`;
  }
  for (const el of [$('hold'), box]) {
    el.addEventListener('pointerdown', e => { if (e.button) return; try { el.setPointerCapture(e.pointerId); } catch {} press(); });
    el.addEventListener('pointerup', () => release());
    el.addEventListener('pointercancel', () => release(true));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  const isHold = e => e.target === $('hold') && (e.key === ' ' || e.key === 'Enter'), isR = e => e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey;
  const seen = () => { const b = box.getBoundingClientRect(); return b.bottom > 60 && b.top < innerHeight - 60; };
  addEventListener('keydown', e => { if (isHold(e) || (isR(e) && seen())) { e.preventDefault(); if (!e.repeat) press(); } });
  addEventListener('keyup', e => { if (isHold(e) || isR(e)) { if (isHold(e)) e.preventDefault(); release(); } });
  addEventListener('blur', () => release(true));
  const points = ten => { far = ten ? 42 : 18; streak = 0; $('p10').setAttribute('aria-pressed', ten); $('p0').setAttribute('aria-pressed', !ten); scene()?.reach(far); };
  $('p0').onclick = () => points(false); $('p10').onclick = () => points(true);
}

/* ---------- Depth while scrolling: cut-out fighters and photos move at their own speed, place cards turn ---------- */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const deep = [...document.querySelectorAll('[data-depth]')], cards = [...$('rail').children]; let due = 0;
  const turn = () => { const r = $('rail').getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; for (const c of cards) { const m = c.offsetLeft - $('rail').scrollLeft + c.offsetWidth / 2, k = Math.max(-1, Math.min(1, (m - r.width / 2) / (r.width / 2))); c.style.setProperty('--k', k.toFixed(3)); c.style.setProperty('--a', Math.abs(k).toFixed(3)); } };
  const move = () => { due = 0; for (const e of deep) { const b = e.parentElement.getBoundingClientRect(); if (b.bottom > -200 && b.top < innerHeight + 200) e.style.setProperty('--y', ((b.top + b.height / 2 - innerHeight / 2) * e.dataset.depth).toFixed(1) + 'px'); } turn(); };
  const ask = () => { due ||= requestAnimationFrame(move); };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); $('rail').addEventListener('scroll', ask, { passive: true }); ask();
}
