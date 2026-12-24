// Regressions from the December 2026 review: metal, openings, edge numbers, trim and the autosave.
import {boot, suite} from './harness.mjs';

const app = boot(), t = suite(), ev = app.ev;
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const sides = () => ev('newSides')(), blank = () => ({ type: null, allow: null });
const F = mark => app.P.facets.find(f => f.mark === mark);
const span = L => [Math.min(...L.pieces.map(p => p.ca)), Math.max(...L.pieces.map(p => p.cb))];
const edges = mark => app.layout(mark).edges.map(e => [e.type, e.val]);

// ===== allowances that carry the metal out sideways =====
{
  const rect = { params: { w: 240, h: 144 } };
  app.make({ def: { allow: { rake: -6 } } }, [rect]);
  let L = app.layout('R1');
  t.ok(near(span(L)[0], -6) && near(span(L)[1], 246), 'a rake let out six inches has metal out to there');
  t.ok(near(L.pieces.reduce((a, p) => a + (p.cb - p.ca) * p.raw, 0), 252 * 144), 'and as much of it as the outline drawn');
  t.ok(near(L.q.cover - L.q.slope, L.q.wAllow + L.q.wLap + L.q.wAngle + L.q.wRip + L.q.wRound), 'the causes of waste still add up');
  app.make({ def: { allow: {} } }, [{ ...rect, edges: [blank(), { type: null, allow: -6 }, blank(), blank()] }]);
  t.ok(near(span(app.layout('R1'))[0], 0) && near(span(app.layout('R1'))[1], 246), 'one side alone goes out alone');
  app.make({ def: { allow: { base: 6 } } }, [{ kind: 'wall', ...rect, layout: { dir: 'edge', dirEdge: 0 } }]);
  L = app.layout('W1');
  t.ok(near(L.pieces.reduce((a, p) => a + (p.cb - p.ca) * p.raw, 0), 240 * 150), 'horizontal wall panels cover the base extension');
  app.make({ def: { allow: { hip: -3 } } }, [{ template: 'tri', params: { w: 240, h: 120 } }]);
  L = app.layout('R1');
  t.ok(near(span(L)[0], Math.min(...L.off.map(p => p[0]))), 'a hip let out has metal to its corner');
  app.make({ def: { allow: { eave: 4 } } }, [{ template: 'tri', params: { w: 240, h: 120 } }]);
  t.ok(span(app.layout('R1')).every((x, i) => near(x, [0, 240][i])), 'an eave overhang alone still makes no strip past a hip');
  app.make({ def: { allow: { rake: 2 } } }, [rect]);
  t.ok(near(span(app.layout('R1'))[0], 2), 'an inset still cuts back');
}

// ===== an opening against a stepped edge =====
{
  const wall = x => ({ kind: 'wall', template: 'custom', pts: [[0, 0], [120, 0], [120, 24], [240, 24], [240, 144], [0, 144]], openings: [{ x, y: 24, w: 36, h: 84, sides: sides() }] });
  app.make({ def: { allow: { base: 2 } } }, [wall(160)]);
  let L = app.layout('W1');
  t.ok(!L.errors.length && L.pieces.every(p => p.len >= 12), 'a door on the upper step leaves no sliver under it');
  t.ok(near(L.cut[0][0][1], 22) && L.sides[0][0].on, 'its bottom follows that edge out');
  app.make({ def: { allow: { base: 2 } } }, [wall(100)]);
  L = app.layout('W1');
  t.ok(near(L.cut[0][0][1], 24) && !L.sides[0][0].on, 'one only partly on the step keeps its own allowance');
}

// ===== mirroring =====
for (const [template, params, x, want] of [['para', { w: 240, h: 144, skew: 60 }, 100, 104], ['tri', { w: 240, h: 144, apex: 300 }, 180, 36], ['rect', { w: 240, h: 144 }, 20, 184]]) {
  app.make({}, [{ template, params, openings: [{ x, y: 20, w: template === 'tri' ? 24 : 36, h: 24, sides: sides() }] }]);
  app.select('R1'); ev('copyFacet')(true); ev('changed')();
  t.eq([F('R2').openings[0].x, app.layout('R2').errors], [want, []], `${template}: an opening mirrors with the outline`);
}

// ===== edges named by number =====
{
  const slant = () => { app.make({}, [{ template: 'custom', pts: [[0, 0], [100, 0], [200, 0], [240, 144], [0, 144]], layout: { dir: 'edge', dirEdge: 2 } }]); app.select('R1'); return app.layout('R1').theta; };
  let th = slant();
  ev('ACT').delRow({ dataset: { i: '1' } }); ev('changed')();
  t.ok(near(app.layout('R1').theta, th) && F('R1').layout.dirEdge === 1, 'the panel direction follows its edge when a corner goes');
  th = slant();
  F('R1').pts.splice(1, 0, [50, 0]); ev('shiftJoins')(app.P, F('R1'), 1, 1);
  t.ok(near(app.layout('R1').theta, th), 'and when one comes');
  app.make({}, [{ template: 'custom', pts: [[0, 0], [240, 0], [240, 144], [0, 144], [-20, 70]] }, {}]);
  F('R2').join = ev('joinOf')({ own: 0, to: F('R1').id, edge: 0 });
  app.select('R1'); ev('ACT').delRow({ dataset: { i: '0' } });
  t.eq(F('R2').join.edge, 3, 'taking out the first corner makes the last edge of the two that met there');

  const own = [blank(), blank(), { type: 'headwall', allow: 3 }, { type: 'valley', allow: 5 }];
  app.make({}, [{ template: 'trap', params: { w: 240, h: 144, top: 60 }, edges: own, layout: { dir: 'edge', dirEdge: 3 } }]);
  app.select('R1'); app.type('m.top', 'len', '0');
  t.eq([edges('R1')[2], F('R1').layout.dirEdge], [['valley', 5], 2], 'with the ridge gone the left hip keeps its own settings');
  app.type('m.top', 'len', '60');
  t.eq([edges('R1')[2], edges('R1')[3], F('R1').layout.dirEdge], [['ridge', 0], ['valley', 5], 3], 'and keeps them when it is back');
  ev('CMD').undo(); ev('CMD').undo();
  t.eq(edges('R1').slice(2), [['headwall', 3], ['valley', 5]], 'undo brings back all of it');
  ev('applyField')({ dataset: { b: 'm.top', t: 'len' }, value: "0" });
  app.type('m.top', 'len', `0'-6"`);
  t.eq(edges('R1').slice(2), [['headwall', 3], ['valley', 5]], 'a zero on the way to another length costs nothing');

  app.load(ev('sampleProject')());
  const hung = app.P.facets.filter(f => f.join).map(f => f.mark), turn = ev('roofNow')().at.get(F('R2').id).a;
  t.ok(F('R2').join.own === 2, 'the sample hangs its second side from the ridge');
  app.select('R2'); app.type('f.template', 'sel', 'tri');
  t.ok(!F('R2').join && near(Math.cos(F('R2').turn * Math.PI / 180), Math.cos(turn), 1e-4), 'a stitch along a ridge the new template lacks is let go, facing as it did');
  t.eq(app.P.facets.filter(f => f.join && f.mark !== 'R2').map(f => f.mark), hung.filter(m => m !== 'R2'), 'the rest stay stitched');
  app.load(ev('sampleProject')());
  app.select('R2'); app.type('f.template', 'sel', 'custom');
  t.ok(F('R2').join && F('R2').join.own === 2 && !ev('roofNow')().notes.length, 'going custom keeps every stitch');
}

// ===== changing template =====
{
  app.make({}, [{ kind: 'wall', template: 'gable', params: { w: 240, h: 144, h2: 192 } }]); app.select('W1');
  for (const s of ['shed', 'gable', 'shed']) { app.type('f.template', 'sel', s); t.eq([F('W1').params.h, F('W1').params.h2], [144, 192], `to ${s}: both heights stay`); }
  app.make({}, [{ template: 'para', params: { w: 240, h: 144, skew: -60 }, openings: [{ x: 100, y: 40, w: 36, h: 36, sides: sides() }] }]);
  app.select('R1'); app.type('f.template', 'sel', 'custom');
  t.eq([F('R1').pts[0], F('R1').openings[0].x], [[60, 0], 160], 'openings move with the outline');
  app.make({}, [{ template: 'custom', pts: [[0, 0], [240, 0], [240, 144], [0, 144]], edges: [blank(), blank(), blank(), { type: 'sidewall', allow: 2 }] }]);
  app.select('R1'); ev('ACT').addRow(); ev('changed')();
  t.eq(edges('R1').slice(3), [['sidewall', 2], ['sidewall', 2]], 'a point added splits the last edge into two like it');
  app.make({}, [{ template: 'custom', pts: [[0, 0], [240, 0], [240, 144], [0, 144]] }]);
  app.select('R1'); ev('ACT').addRow(); ev('changed')();
  t.eq(app.layout('R1').edges.length, 5, 'and one with no settings has none to copy');
}

// ===== double-click on a corner =====
{
  const pent = () => { app.make({}, [{ template: 'custom', pts: [[0, 0], [120, 0], [240, 0], [240, 144], [0, 144]] }]); app.select('R1'); ev('S').tab = 'layout'; };
  // As a browser sends them: the capture leaves the drawing itself as the target of all but the press.
  const press = d => { app.$('#cv').fire('pointerdown', { target: { dataset: d }, clientX: 5, clientY: 5, pointerId: 1, preventDefault() {} }); app.$('#cv').fire('pointerup', {}); };
  app.$('#cv').setPointerCapture = () => {};
  pent(); press({ v: '1' }); press({ v: '1' }); app.$('#cv').fire('dblclick', { target: { dataset: {} } });
  t.eq(F('R1').pts, [[0, 0], [240, 0], [240, 144], [0, 144]], 'a double-click takes the corner out');
  pent(); press({ v: '1' }); press({ v: '2' }); app.$('#cv').fire('dblclick', { target: { dataset: {} } });
  t.eq(F('R1').pts.length, 5, 'two corners pressed in turn are both kept');
  press({}); press({}); app.$('#cv').fire('dblclick', { target: { dataset: {} } });
  t.eq(F('R1').pts.length, 5, 'and a double-click on the open drawing does nothing');
}

// ===== trim on the stitched roof =====
{
  const lines = () => ev('reportPages')('x').flatMap(p => p.ops).filter(o => o.k === 'text').map(o => o.s).join(' ');
  app.load(ev('sampleProject')());
  const was = { ...ev('roofNow')().trim };
  ev('newFacet')(app.P, app.P.packages[0], { pitch: 4, params: { ...ev('newParams')(), w: 1200 } }); ev('changed')();
  t.eq({ ...ev('roofNow')().trim }, was, 'a facet standing on its own adds no trim to the roof');
  t.ok(/ridge 12\.0 ft/.test(lines()) && /Not stitched to the roof, and not shown: R5/.test(lines()), 'nor to the sheet that says it is not shown');
  app.load(ev('sampleProject')());
  F('R2').openings.push({ x: -50, y: 0, w: 60, h: 24, sides: sides() }); ev('changed')();
  const now = ev('roofNow')().trim;
  t.ok(app.layout('R2').errors.length && now.eave < was.eave && near(now.ridge, was.ridge) && near(now.hip, was.hip), 'one with errors is left out, and the seams its neighbors share with it still count once');
  t.ok(/Left out of the trim[^.]*: R2\./.test(lines()), 'and the sheet says so');
}

// ===== lengths =====
{
  const p = ev('parseLen');
  for (const s of ['-', '"', "'", `-'`]) t.ok(Number.isNaN(p(s)), `${s} is not a length`);
  t.eq(['126.', '126.5', '.5', `5'`, `10'6`, `-6"`, `0`].map(s => p(s)), [126, 126.5, 0.5, 60, 126, -6, 0], 'and these are');
}

// ===== two tabs, one autosave =====
{
  const tab = boot();
  tab.flush(); tab.store.set('panels.autosave', 'NEWER');
  tab.fireWindow('beforeunload');
  t.eq(tab.store.get('panels.autosave'), 'NEWER', 'closing a tab with nothing to save leaves the other tab\'s work');
  tab.ev('P').name = 'Edited'; tab.ev('changed')(); tab.fireWindow('beforeunload');
  t.ok(tab.store.get('panels.autosave').includes('Edited'), 'and one with an edit still waiting saves it on the way out');
}

// ===== balance, which is meant to split a facet narrower than a panel =====
app.make({}, [{ params: { w: 14, h: 144 }, layout: { balance: true } }]);
t.eq(app.layout('R1').q.count, 2, 'balancing a facet under one panel wide makes two rips of it');

// ===== version =====
{
  const v = ev('APP_VERSION');
  t.ok(/^\d{4}-\d{2}-\d{2}\.[1-9]\d*$/.test(v), 'the version is a date and the build of that day');
  t.eq(app.$('#ver').textContent, 'v' + v, 'it is in the title bar');
  t.ok(ev('reportPages')('x').every(p => p.ops.some(o => o.k === 'text' && o.s.includes('v' + v))), 'and on every sheet');
}
t.done();
