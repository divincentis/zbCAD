// The whole roof: where stitched facets stand, what the seams between them say about the
// dimensions, the stitches as they are made, moved and saved, and the drawing of it all.
import {boot, suite} from './harness.mjs';
const t = suite(), app = boot(), ev = app.ev;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const DATE = 'Dec 23, 2026';
const roof = () => { ev('compute')(); return ev('roofNow')(); };
const by = m => app.P.facets.find(f => f.mark === m);
const join = (a, ai, b, bi) => ev('stitch')(app.P, roof(), by(a).id, ai, by(b).id, bi);
const auto = () => { ev('compute')(); return ev('autoStitch')(app.P, ev('R')); };
const corners = m => { const r = roof(), id = by(m).id; return r.solids.get(id).pts.map(p => ev('toWorld')(r.at.get(id), p)); };
const box = r => r.groups[0].box, size = r => { const b = box(r); return [b[3] - b[0], b[4] - b[1], b[5] - b[2]].map(v => +v.toFixed(3)); };
const K = p => Math.hypot(12, p) / 12;
const rect = (w, run, pitch, x = {}) => ({ pitch, params: { w, h: run * K(pitch) }, ...x });
const wall = (w, h, x = {}) => ({ kind: 'wall', params: { w, h }, ...x });
const poly = (pitch, pts) => ({ template: 'custom', custom: 'xy', inputMode: 'plan', pitch, pts });

// Four sides, and a wing 240 wide coming 200 out of the front with a lower ridge.
const crossGable = () => app.make({}, [
  poly(6, [[0, 0], [120, 0], [240, 120], [360, 0], [480, 0], [480, 168], [0, 168]]),
  rect(480, 168, 6),
  poly(6, [[120, 0], [320, 0], [320, 120], [0, 120]]),
  poly(6, [[0, 0], [200, 0], [320, 120], [0, 120]]),
]);
const house = () => app.make({}, [rect(480, 168, 6), rect(480, 168, 6), wall(480, 108), wall(480, 108),
  { kind: 'wall', template: 'gable', params: { w: 336, h: 108, h2: 192 } }, { kind: 'wall', template: 'gable', params: { w: 336, h: 108, h2: 192 } }]);

// ===== the sample stands up =====
{
  app.load(ev('sampleProject')());
  const r = roof();
  t.eq([r.groups.length, r.open.size, r.notes], [1, 0, []], 'the sample is one roof with every edge closed and nothing to check');
  t.eq(size(r), [480, 336, 126], '40 x 28 feet in plan, and 9:12 over 14 feet of run high');
  t.ok(near(r.trim.ridge, 12) && near(r.trim.hip, 4 * Math.hypot(168, 168, 126) / 12) && near(r.trim.eave, 136), 'the ridge and each hip are counted once');
  t.ok(near(ev('compute')().total.trim.ridge, 24), 'while the facet totals still count both sides');
  t.eq(r.seams.length, 5, 'three stitches close five seams: the last two hips meet by themselves');
  // The same roof from nothing.
  for (const f of app.P.facets) f.join = null;
  t.eq(roof().groups.length, 4, 'unstitched, each facet stands alone');
  const bs = roof().groups.map(g => g.box);
  t.ok(bs.every((a, i) => bs.every((b, j) => j <= i || a[3] <= b[0] || b[3] <= a[0] || a[4] <= b[1] || b[4] <= a[1])), 'and none is set down on another');
  t.eq([auto(), roof().groups.length, roof().open.size, size(roof())], [3, 1, 0, [480, 336, 126]], 'Auto-stitch puts it back together');
  t.eq(auto(), 0, 'and then has nothing left to do');
}

// ===== valleys =====
{
  crossGable();
  t.eq(app.layout('R1').edges.map(e => e.type).slice(0, 4), ['eave', 'valley', 'valley', 'eave'], 'the notched front has two valleys');
  t.eq([auto(), roof().groups.length], [3, 1], 'a cross gable is found by Auto-stitch');
  const r = roof();
  t.eq([r.open.size, r.notes, size(r)], [0, [], [480, 536, 84]], 'both valleys and both ridges close, at the right overall size');
  t.ok(near(r.trim.valley, 2 * Math.hypot(120, 120, 60) / 12) && near(r.trim.ridge, 40 + 320 / 12), 'valley and ridge trim are counted once');
}

// ===== walls =====
{
  house();
  t.ok(auto() >= 4, 'walls go up under the eaves and rakes they match');
  t.eq([roof().groups.length, size(roof())], [1, [480, 336, 192]], 'a gable house closes up, 9 feet of wall and 7 of roof');
  t.ok(near(roof().trim.corner, 4 * 9), 'each corner between two walls is counted once');
  const f = corners('W1'), top = Math.max(...f.map(p => p[2]));
  t.ok(near(top, 108) && f.every(p => near(p[1], f[0][1])), 'a wall stands plumb under its eave');
  app.make({}, [wall(240, 108), wall(120, 108)]);
  t.eq(join('W2', 3, 'W1', 1).moved != null, true, 'two walls join at a corner');
  t.eq(size(roof()), [240, 120, 108], 'square to each other');
  const kid = app.P.facets.find(f => f.join); kid.join.bend = 0;
  t.eq(size(roof()), [360, 0, 108], 'or in line, when the corner is set flat');
  kid.join = null;
  app.make({}, [wall(240, 108), rect(240, 120, 6)]);
  t.ok(typeof join('W1', 1, 'R1', 0) === 'string' && app.P.facets.every(f => !f.join), 'a plumb corner is refused on an eave, and nothing changes');
  t.ok(typeof join('W1', 1, 'W1', 3) === 'string', 'a facet is not stitched to itself');
}

// ===== what does not fit =====
{
  app.load(ev('sampleProject')());
  by('R3').params.h = 216;
  let r = roof();
  t.ok(r.notes.length && r.notes.some(n => /R3 edge \d \(hip\)/.test(n.m)), 'a hip end taped 6" too long is caught');
  app.load(ev('sampleProject')());
  by('R4').pitch = null;
  t.ok(roof().notes.some(n => /R4 has no pitch/.test(n.m)), 'a missing pitch is named');
  t.ok(ev('R').warn.length === 0, 'and neither is a warning on the order, which it does not change');
  app.load(ev('sampleProject')());
  by('R2').join.edge = 9;
  r = roof();
  t.ok(r.lost.has(by('R2').id) && r.groups.length === 2 && r.notes.some(n => /R2 was stitched along an edge/.test(n.m)), 'a stitch to an edge that is gone leaves the facet standing by itself');
  t.ok(typeof join('R2', 2, 'R1', 2) !== 'string' && roof().groups.length === 1, 'and it can be stitched again');
}

// ===== lining up edges of different lengths =====
{
  app.make({}, [rect(480, 168, 6), rect(240, 168, 6)]);
  join('R2', 2, 'R1', 2);
  const at = () => corners('R2').map(p => p[0]), x = () => [Math.min(...at()), Math.max(...at())].map(v => Math.round(v) - Math.round(Math.min(...corners('R1').map(p => p[0]))));
  t.eq([by('R2').join.to === by('R1').id, by('R2').join.align, x()], [true, 'center', [120, 360]], 'a shorter ridge is centered on a longer one');
  by('R2').join.align = 'start'; const a = x(); by('R2').join.align = 'end'; const b = x();
  t.eq([a, b].sort((p, q) => p[0] - q[0]), [[0, 240], [240, 480]], 'or lined up at either end');
  by('R2').join.align = 'center'; by('R2').join.off = 24;
  t.ok([96, 144].includes(x()[0]), 'and slid along');
  t.ok(roof().notes.some(n => /shorter/.test(n.m)), 'the difference is reported');
  t.ok(near(roof().trim.ridge, 40), 'the ridge is as long as the longer one');
}

// ===== moving, turning and letting go =====
{
  app.load(ev('sampleProject')());
  const shape = () => app.P.facets.map(f => corners(f.mark)).flat(), d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), gaps = ps => ps.map(p => d(p, ps[0])), before = gaps(shape());
  ev('reroot')(app.P, by('R3'), roof());
  t.ok(!by('R3').join && by('R1').join.to === by('R3').id && gaps(shape()).every((v, i) => near(v, before[i], 1e-4)), 'hanging the roof from another facet does not move it');
  t.eq(roof().groups.length, 1, 'and leaves no ring');
  app.select('R1'); ev('ACT').turnRoof();
  t.eq(size(roof()), [336, 480, 126], 'turning any facet turns the whole roof');
  app.load(ev('sampleProject')());
  app.select('R1'); ev('ACT').delFacet(); ev('changed')();
  t.ok(app.P.facets.length === 3 && app.P.facets.every(f => !f.join) && near(by('R2').turn, 180), 'deleting the facet the others hang from leaves them facing as they were');
  ev('CMD').undo();
  t.eq([app.P.facets.length, roof().groups.length], [4, 1], 'one undo brings the roof back');
  app.select('R3'); ev('ACT').dupFacet(); ev('changed')();
  t.ok(!app.P.facets.find(f => f.mark === 'R5').join, 'a copy is not stitched on top of the original');
  // Joining within one group moves what does not hold the other up.
  app.load(ev('sampleProject')());
  join('R1', 1, 'R3', 2);
  t.ok(roof().groups.length === 1 && by('R3').join.edge === 1 && !by('R1').join, 'restitching a facet inside its roof moves that facet');
  // Corners renumber edges.
  crossGable(); auto(); const n = roof().seams.length, f = by('R1');
  app.select('R1'); f.pts.splice(1, 0, [60, 0]); f.edges = []; ev('shiftJoins')(app.P, f, 1, 1);
  t.eq([roof().groups.length, roof().seams.length, roof().notes], [1, n, []], 'adding a corner keeps every stitch on its edge');
  ev('ACT').delRow({ dataset: { i: '1' } });
  t.eq([roof().groups.length, roof().seams.length, roof().notes], [1, n, []], 'and so does taking it out');
}

// ===== clicking =====
{
  app.load(ev('sampleProject')());
  for (const f of app.P.facets) f.join = null;
  ev('S').tab = 'roof'; ev('refresh')();
  t.eq([ev('pickEdge')(by('R1').id, 2), ev('S').pick], [false, { id: by('R1').id, i: 2 }], 'the first edge waits');
  t.ok(ev('pickEdge')(by('R2').id, 2) === true && ev('S').pick === null && by('R2').join && !by('R1').join, 'the second stitches, and the first facet stays put');
  ev('changed')();
  t.ok(/data-b="j.align"/.test(app.$('#inputs').innerHTML) && /2<\/b> of 4 facets stitched/.test(app.$('#info').innerHTML), 'the inputs show the stitch and the tab counts it');
  app.type('j.off', 'len', '-12');
  t.eq(by('R2').join.off, -12, 'and it slides from there');
  ev('ACT').unstitch(); ev('changed')();
  t.ok(!by('R2').join && roof().groups.length === 4, 'Unstitch lets go');
  for (const id of ['roof3d', 'roofPlan']) { ev('ACT')[id](); t.ok(/<polygon class="rf"/.test(app.$('#cv').innerHTML), id + ' draws'); }
  ev('S').tab = 'layout';
}

// ===== files =====
{
  const raw = JSON.parse(JSON.stringify(ev('sampleProject')())), check = ev('checkProject');
  const back = check(raw);
  t.eq(back.facets.map(f => f.join), raw.facets.map(f => f.join), 'stitches survive a save');
  raw.facets[0].join = { own: 2, to: raw.facets[1].id, edge: 2 };
  app.load(raw);
  t.ok(app.P.facets.filter(f => f.join).length === 3 && roof().at.size === 4, 'a ring of stitches in a file is opened at one link');
  const bad = JSON.parse(JSON.stringify(ev('sampleProject')()));
  bad.facets[1].join = { to: 'nobody' }; bad.facets[2].join = 'x'; bad.facets[3].join = { to: bad.facets[0].id, own: 'a', edge: -4, align: 'toString', off: null, bend: 1e9 };
  t.eq(check(bad).facets.map(f => f.join && [f.join.own, f.join.edge, f.join.align, f.join.off, f.join.bend]), [null, null, null, [0, 0, 'center', 0, 90]], 'nonsense in a stitch is dropped or made ordinary');
  const old = JSON.parse(JSON.stringify(ev('sampleProject')())); for (const f of old.facets) { delete f.join; delete f.turn; }
  t.ok(check(old).facets.every(f => f.join === null && f.turn === 0), 'a file from before stitches opens unstitched');
}

// ===== the drawing =====
{
  // A point on the side toward the viewer, before and after a drag; screen y is up here.
  const follows = (dx, dy) => [0, 30, 135, 310].every(az => {
    const a = az * Math.PI / 180, p = [-100 * Math.sin(a), -100 * Math.cos(a), 0], to = ev('orbit')(az, 35, dx, dy);
    const was = ev('roofView')(az, 35).see(p), now = ev('roofView')(to.az, to.el).see(p);
    return dx ? Math.sign(now[0] - was[0]) === Math.sign(dx) : Math.sign(now[1] - was[1]) === -Math.sign(dy);
  });
  t.ok(follows(40, 0) && follows(-40, 0) && follows(0, 40) && follows(0, -40), 'dragging the 3D view carries the near side along with the finger');
  const inside = ev('inPoly'), normal = (s, at) => { const q = ev('rot')([0, -s.s], at.a); return [q[0], q[1], s.c]; };
  // Wherever two facets cover the same spot on the screen, the nearer must be drawn later.
  const wrong = () => {
    const r = roof(); let bad = 0, seen = 0;
    for (let az = 0; az < 360; az += 30) for (const el of [10, 35, 60, 89]) {
      const v = ev('roofView')(az, el), plan = ev('roofPlan')(r, 600, 400, { az, el });
      const fs = plan.hits.map(q => { const at = r.at.get(q.id), s = r.solids.get(q.id), w = s.pts.map(p => ev('toWorld')(at, p)); return { w, scr: w.map(v.see), n: normal(s, at) }; });
      fs.forEach((a, i) => fs.slice(i + 1).forEach(b => {
        const xs = a.scr.map(p => p[0]), ys = a.scr.map(p => p[1]);
        for (let k = 0; k < 40; k++) {
          const q = [Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * ((k * 0.618) % 1), Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * ((k * 0.414 + 0.1) % 1)];
          if (!inside(q, a.scr) || !inside(q, b.scr)) continue;
          // Distance toward the eye of the point each facet shows at q.
          const c = az * Math.PI / 180, e = el * Math.PI / 180, x = [Math.cos(c), -Math.sin(c), 0], y = [Math.sin(c) * Math.sin(e), Math.cos(c) * Math.sin(e), Math.cos(e)], base = [0, 1, 2].map(m => x[m] * q[0] + y[m] * q[1]);
          const dep = f => { const den = ev('dot3')(f.n, v.eye); return Math.abs(den) < 0.02 ? null : ev('dot3')(ev('sub3')(f.w[0], base), f.n) / den; }, da = dep(a), db = dep(b);
          if (da == null || db == null || Math.abs(da - db) < 2) continue;
          seen++; if (da > db) bad++;
        }
      }));
    }
    return [bad, seen > 50];
  };
  app.load(ev('sampleProject')()); t.eq(wrong(), [0, true], '3D: nothing far is drawn over anything near on a hip roof');
  crossGable(); auto(); t.eq(wrong(), [0, true], 'nor on a cross gable');
  house(); auto(); t.eq(wrong(), [0, true], 'nor on a house with walls');

  app.load(ev('sampleProject')());
  const pages = ev('reportPages')(DATE), titles = pages.map(p => p.title), text = p => p.ops.filter(o => o.k === 'text').map(o => o.s);
  const plan = pages[titles.indexOf('Roof plan')], d3 = pages[titles.indexOf('Roof in 3D')];
  t.ok(plan && d3 && titles.indexOf('Roof plan') < titles.indexOf('Facet R1: Front'), 'a stitched roof has its sheets, ahead of the facets');
  t.ok(['480', '336', 'R1-11', 'R4-10'].every(x => text(plan).includes(x)), 'the plan has the overall size and the panel IDs');
  t.ok(text(d3).some(x => /ridge 12\.0 ft/.test(x)), 'the 3D sheet has the trim, counted once');
  t.ok([plan, d3].every(p => p.ops.every(o => (o.pts || [[o.x ?? o.x1, o.y ?? o.y1]]).every(([x, y]) => x >= 0 && x <= 792 && y >= 0 && y <= 612))), 'all of it on the sheet');
  t.ok(!/undefined|NaN/.test(ev('buildPDF')(DATE)), 'and the PDF knows every color');
  for (const f of app.P.facets) f.join = null;
  t.ok(!ev('reportPages')(DATE).some(p => /^Roof/.test(p.title)), 'an unstitched project has the sheets it always had');
  // A package is drawn without the facets of the others.
  app.load(ev('sampleProject')());
  const p = app.P; p.packages.push({ id: 'k900', name: 'Ends', prefix: '', extraPanels: 0, facetIds: p.packages[0].facetIds.splice(2) }); app.load(p);
  const part = ev('reportPages')(DATE, app.P.packages[0].id).find(x => x.title === 'Roof plan');
  t.ok(part && text(part).some(x => /^R2/.test(x)) && !text(part).some(x => /^R3/.test(x)), 'a package\'s roof plan holds that package alone');
}
t.done();
