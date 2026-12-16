// Regression cases shared by the layout, purchasing and output paths.
import {boot,suite} from './harness.mjs';
const app=boot(),t=suite(),fn=app.ev;
const near=(x,y)=>Math.abs(x-y)<1e-6;
const rect={params:{w:32,h:96}};
const profile={cover:16,sheetW:20,type:'exposed',minLen:12,maxLen:100.1};
const first=()=>app.layout('R1');

{
  app.make({profile},[{params:{w:32,h:96.1}}]);
  const L=first();
  t.ok(L.pieces.length===4&&L.pieces.every(p=>p.len<=100.1),'a rounded blank never exceeds the profile maximum');
  t.ok(near(L.pieces.reduce((a,p)=>a+p.raw,0),2*(100.1+6)),'the split still covers the run and lap');
  app.make({profile:{...profile,lap:100}},[{params:{w:32,h:96.1}}]);
  t.ok(first().errors.length&&first().pieces.length===0,'impossible laps leave no overlength order');
  app.make({profile:{...profile,maxLen:0.1}},[rect]);
  t.ok(first().issues.some(x=>x.code==='maximum'),'a maximum below one increment does not become unlimited');
  app.make({profile:{...profile,maxLen:12,lap:10}},[{params:{w:16,h:200000}}]);
  t.ok(first().issues.some(x=>x.code==='pieces'),'extreme runs fail before an unbounded allocation');
  app.make({profile:{...profile,maxLen:0},def:{round:0.125},units:{prec:2}},[{params:{w:32,h:96.125}}]);
  const cut=fn('fmtCut');
  for(const fmt of ['frac','ftin','dec','mm','ft']){
    app.P.units.fmt=fmt;
    const text=cut(100.125);
    t.ok(Math.abs(fn('parseLen')(text,fmt==='mm'?'mm':'in')-100.125)<0.00001,'ordered precision survives '+fmt);
    t.ok(fn('reportPages')('today').filter(pg=>/^(Production|Facet)/.test(pg.title)).every(pg=>pg.ops.some(o=>o.s===text)),'both PDF cut tables carry '+fmt);
  }
  app.P.units.csv='frac';
  t.ok(fn('buildCSV')('len').includes('100 1/8,100.125'),'CSV dimensions agree');
}

{
  app.make({def:{allow:{eave:-55,ridge:65}}},[rect]);
  t.ok(first().issues.some(x=>x.code==='offset')&&first().q.count===0,'allowances cannot reverse the metal');
  app.make({def:{allow:{rake:16}}},[rect]);
  t.ok(first().errors.length>0,'collapsed panel width');
  app.make({def:{allow:{rake:20,eave:-55,ridge:65}}},[rect]);
  t.ok(first().errors.length>0,'double inversion has positive area but reversed edges');
  const R=app.make({profile},[rect,{...rect,openings:[{x:30,y:1,w:12,h:24}]}]);
  t.eq(R.pk[0].omitted,['R2'],'invalid opening excluded by name');
  t.ok(near(R.total.slope,32*96/144)&&R.total.count===2,'valid area and valid pieces use one scope');
  t.ok(fn('reportPages')('today').every(pg=>pg.ops.some(o=>o.s==='DRAFT - INCOMPLETE ORDER')),'draft status on every sheet');
  for(const kind of ['loc','len','coil','schedule'])t.ok(fn('buildCSV')(kind).includes('Incomplete order.'),'draft status in '+kind);
  fn('globalThis.savedDownload=download;globalThis.shots=[];download=name=>shots.push(name);confirm=()=>false');
  fn('CMD').csvLen();
  t.eq(fn('shots'),[],'declining the draft cancels download');
  fn('confirm=()=>true;CMD.csvLen();download=savedDownload');
  t.ok(fn('shots')[0].includes('DRAFT'),'draft file is distinguishable');
  const p=app.P,id=p.facets[0].id;
  p.packages[0].facetIds=[id,id];
  p.packages.push({name:'Second',id:'other',facetIds:[id,p.facets[1].id]});
  app.load(p);
  t.eq(app.P.packages.map(k=>k.facetIds.length),[1,1],'a repeated reference cannot double quantities');
  t.ok(!fn('buildCSV')('loc',app.P.packages[0].id).includes('Draft status'),'a valid package can still be issued');
  const dup=fn('checkProject')({...app.P,facets:[app.P.facets[0],app.P.facets[0]]});
  t.ok(dup.facets.length===2&&new Set(dup.packages[0].facetIds).size===2,'duplicate internal IDs preserve both inputs');
}

{
  const R=app.make({profile},[rect,rect]),a=app.P.facets[0].id,b=app.P.facets[1].id;
  app.P.facets[0].params.w=48;
  const changed=fn('compute')();
  t.ok(changed.L.get(a)!==R.L.get(a)&&changed.L.get(b)===R.L.get(b),'editing a facet only recalculates its layout');
  app.P.def.allow.eave=2;
  t.ok(fn('compute')().L.get(b)!==R.L.get(b),'an inherited setting invalidates other layouts');
  const separate=fn('sampleProject')(),analysis=fn('analyzeProject')(separate);
  const before=JSON.stringify(app.P);
  t.ok(fn('production')(analysis.pk).length>0&&fn('reportSheets')('today',null,separate,analysis)[0].title===separate.name,'a second project can be analyzed and printed in isolation');
  t.eq(JSON.stringify(app.P),before,'analysis and printing preserve the open project');
  app.make({profile},[rect]);
  app.$('#inputs').fire('input',{target:{dataset:{b:'m.h',t:'len'},tagName:'INPUT',type:'text',value:'9'}});
  app.flush();
  t.eq([app.P.facets[0].params.h,JSON.parse(app.store.get('panels.autosave')).facets[0].params.h],[9,96],'pending autosave only writes committed state');
}

{
  app.make({profile:{...profile,hand:'right'},def:{ripMin:6}},[{params:{w:167,h:205},layout:{wind:'left'}}]);
  const original=JSON.stringify(app.P),options=fn('compareLayouts')(first());
  t.ok(options.rows.length>0&&options.rows.every(r=>r.start==='right'&&r.rip>=6),'alternatives respect hand, wind and edge limits');
  t.eq(JSON.stringify(app.P),original,'comparing never edits a project');
  const ranked=fn('rankedLayouts')(options.rows,'lf');
  t.ok(ranked.every((r,i)=>!i||r.lf>=ranked[i-1].lf),'material ranking');
  fn('S').tab='compare';fn('ACT').compare();
  t.ok(app.$('#pane').innerHTML.includes('applyLayout'),'compare offers an action');
  fn('ACT').applyLayout({dataset:{i:'0'}});fn('changed')();
  t.ok(near(first().q.lf,ranked[0].lf)&&first().f.layout.start==='right','applying a result reproduces its metrics');
  fn('CMD').undo();
  t.eq(JSON.stringify(app.P),original,'one undo restores the original settings');
}

// Deterministic combinations of cut increments, splitting rules, allowances,
// coil capacities and spare panels. Verify the actual bins, not just totals.
{
  const p=fn('newProject')(),pk=p.packages[0],f=fn('newFacet')(p,pk);
  const prof=p.profiles.find(x=>x.id===p.def.profileId);
  Object.assign(prof,{...profile,maxLen:180.1,minLen:0});
  for(let i=0;i<120;i++){
    f.params.w=73+i%23;f.params.h=160+i*3.125;
    p.def.round=[0.125,0.25,0.5,1][i%4];
    p.def.split=['max','eave','equal'][i%3];
    pk.extraPanels=i%4;
    Object.assign(p.coil,{maxFt:35+i%14,setupFt:i%3,extra:i%8});
    const r=fn('analyzeProject')(p),L=r.L.get(f.id),q=L.q;
    const [row]=fn('coilOrder')(r.pk),schedule=fn('coilSchedule')([row]);
    t.ok(!L.errors.length&&L.pieces.every(x=>x.len<=prof.maxLen&&Number.isInteger(x.len/p.def.round)),'rounded lengths '+i);
    t.ok(near(q.cover-q.slope,q.wAllow+q.wLap+q.wAngle+q.wRip+q.wRound),'waste '+i);
    t.ok(row.each<=p.coil.maxFt+1e-6&&row.bins.every(b=>b.used*row.k+row.setup<=row.each+1e-6),'coil cap including setup '+i);
    t.ok(near(schedule.reduce((s,x)=>s+x.len*x.qty/12,0),fn('ordered')(r.pk[0]).lf),'schedule footage '+i);
    t.eq(schedule.reduce((s,x)=>s+x.qty,0),q.count+pk.extraPanels,'each panel scheduled once '+i);
  }
  p.coil.maxFt=3;
  const rows=fn('coilOrder')(fn('analyzeProject')(p).pk);
  t.ok(rows[0].status==='Over limit'&&!fn('coilNotes')(rows,p.coil).join(' ').includes('No coil is over'),'exception cannot also claim compliance');
  app.load(p);
  t.ok(fn('buildCSV')('coil').includes('Over limit')&&fn('buildCSV')('schedule').includes('EXTRA'),'coil status and spares export');
  t.ok(fn('reportPages')('today').some(pg=>pg.title==='Coil cut schedule'),'multi-roll order includes the cut schedule');
}
{
  app.make({profile:{...profile,maxLen:0},def:{allow:{}}},[{params:{w:160,h:120}}]);
  const coils=()=>fn('coilOrder')(fn('compute')().pk),key=coils()[0].key;
  const list=(field,value)=>app.type('stock.0.'+field,'feetList',value,{key});
  t.ok(list('sizes','10,-1')&&list('partials','10ft'),'stock entries must be positive decimal feet');
  list('sizes','42, 32');list('partials','11, 21');
  app.type('c.setupFt','num','1');
  app.load(JSON.parse(JSON.stringify(app.P)));
  let [r]=coils();
  t.eq([r.partialCount,r.n,r.each,r.ordLf],[2,2,42,84],'partials consume three cuts and supplier sizes cover the rest');
  t.eq(r.bins.map(b=>b.items.length),[1,2,4,3],'the winning assignment is retained');
  t.ok(fn('coilSchedule')([r]).every(x=>x.remaining>=0&&near(x.remaining+x.used+1,x.length)),'each source reconciles after fixed scrap');
  t.ok(fn('buildCSV')('schedule').includes('Partial 2'),'the source is named in the CSV');
  app.type('c.maxFt','numopt','35');
  t.eq([coils()[0].n,coils()[0].each],[3,32],'only stock within capacity is used');
  list('sizes','9');
  t.ok(coils()[0].unavailable&&coils()[0].status.includes('Custom'),'unavailable stock is flagged');
  list('partials','31,31,31,11');
  [r]=coils();
  t.eq([r.n,r.ordLf,r.partialCount],[0,0,4],'no new order when stock covers the job');
  fn('ACT').addPackage();fn('changed')();
  const gs=fn('compute')().pk;
  t.ok(fn('coilOrder')([gs[0]])[0].ignore&&fn('coilOrder')(gs)[0].partialCount===4,'separate estimates cannot both claim a shared roll');
  app.P.def.color='Other';
  t.eq(coils()[0].partialCount,0,'a different color cannot take those rolls');
}
t.done();
