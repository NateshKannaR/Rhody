const test = require('node:test');
const assert = require('node:assert/strict');
const fix = require('../backend/public/fix');
const { ledger, validFill } = require('../backend/public/fuel');
const series = require('../backend/public/ride');
const fill = { date: '2026-03-10', odo: 100, cost: 200, litres: 2, full: true };
const gps = { latitude: 0, longitude: 0, accuracyMeters: 5, fixTimestamp: 1000 };

test('GPS accepts zero coordinates but rejects old, future, incomplete and inaccurate samples', () => {
  assert.deepEqual(fix(gps, 1000), gps);
  for (const invalid of [{latitude:91},{longitude:null},{accuracyMeters:26},{fixTimestamp:1001}])
    assert.equal(fix({...gps,...invalid},1000),null);
  assert.equal(fix(gps,11001),null);
});
test('economy includes partial stops after the first full tank', () => {
  assert.equal(validFill({...fill,litres:0}),false);
  const result = ledger([fill,{...fill,odo:220},{...fill,odo:150,full:false}], [fill]);
  assert.equal(result.economy,30);
  assert.equal(result.spend.get('2026-03'),800);
  assert.equal(ledger([fill],[]).economy,null);
});
test('acceleration uses seconds and SI units and skips duplicates and long gaps', () => {
  const rows = series([{timestamp:0,speedMps:10},{timestamp:1000,speedKmh:18},{timestamp:1000},{timestamp:8000,speedMps:10}]);
  assert.equal(rows.length,3);
  assert.equal(rows[1].accel,-5);
  assert.equal(rows[2].accel,null);
});

test('isolated MongoDB API workflows', { skip: !process.env.TEST_MONGO }, async t => {
  process.env.RHODY_DATA_KEY = require('node:crypto').randomBytes(32).toString('hex');
  process.env.MONGODB_URI = process.env.TEST_MONGO;
  process.env.MONGODB_DB = 'rhody_test_' + crypto.randomUUID().replaceAll('-','');
  const app = require('../backend/server');
  const server = app.listen(0,'127.0.0.1');
  await require('events').once(server,'listening');
  t.after(async () => {
    server.close();
    await app.locals.finishTest();
  });
  async function call(path, token, body, expected=200, headers={}, method=body?'POST':'GET') {
    const response = await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method, headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...headers},
      body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status,expected,path+' '+(result.error || response.status));
    return result;
  }
  const metrics = 'telemetry/advanced-metrics';
  await call(metrics,null,undefined,401);
  const register = async (email,extra={}) => (await call('auth/register',null,{email,password:'test-pass-902',name:'Rider',...extra},201)).token;
  const a = await register('r@example.org');
  const b = await register('b@example.org');
  const g = await register('g@example.org',{role:'parent',wardCodeOrEmail:'r@example.org'});
  await call(metrics,g,undefined,403);
  await call('auth/login',null,{email:'r@example.org',password:'incorrect'},401);
  await t.test('owner-only incident history, no fabricated coordinates or simulated dispatch',async()=>{
    const impact = {impactG:4,rollAngle:75};
    await call('emergency/crash-event',a,{...impact,simulation:true},400);
    const {event} = await call('emergency/crash-event',a,{...impact,...gps},201);
    assert.equal(event.mapsUrl,null);
    const recent = await call('emergency/crash-event',a,{...impact,...gps,fixTimestamp:Date.now()},201);
    assert.equal(recent.event.latitude,0);
    assert.equal((await call(metrics,a)).recentCrashes.length,2);
    assert.equal((await call(metrics+'?riderEmail=r@example.org',b)).recentCrashes.length,0);
  });
  await t.test('guardian consent, access scope and revocation',async()=>{
    const status = ()=>call('parent/rider-status',g);
    await call('user/bike-management',a,{documents:{dl:{number:'ABC'}}});
    assert.equal((await call('user/bike-management',a)).data.documents.dl.number,'ABC');
    assert.equal((await status()).authorized,false);
    const requestId = (await call('rider/guardian-requests',a)).requests[0].id;
    const respond = 'rider/respond-guardian-request';
    await call(respond,b,{requestId,action:'approved'},404);
    await call(respond,a,{requestId,action:'approved'});
    const data = await status();
    assert.equal(data.authorized,true);
    assert.equal(data.bike.documents.dl,undefined);
    assert.equal(data.notifications.length,2);
    const path = 'trips/notification/live';
    await call(path,a,{status:'RECORDING'});
    await call(path,a,{status:'FINISHED'});
    await call(path,a,{status:'FINISHED'});
    const updates = (await status()).notifications;
    assert.equal(updates.filter(n=>n.type==='trip_start').length,1);
    assert.equal(updates.filter(n=>n.type==='trip_end').length,1);
    await call(respond,a,{requestId,action:'revoked'});
    assert.equal((await status()).authorized,false);
  });
  await t.test('link requires a separate secret, expires on revoke and cannot cross owners', async()=>{
    const path = 'trips/1/share';
    const link = await call(path,a,{});
    const headers = {'X-Ride-Link':link.token};
    await call('trips/1/live',a,{...gps,fixTimestamp:Date.now(),currentSpeedKmh:10});
    await call('trips/1/live',b,undefined,404);
    await call('v1/shared-ride',null,undefined,404);
    await call(path,b,undefined,200,{},'DELETE');
    const shared = await call('v1/shared-ride',null,undefined,200,headers);
    assert.equal(shared.currentSpeedKmh,10);
    assert.equal(shared.userEmail,undefined);
    await call(path,a,undefined,200,{},'DELETE');
    await call('v1/shared-ride',null,undefined,404,headers);
  });
  await t.test('groups require approval and separate location opt-in, stop on end',async()=>{
    const group = await call('v1/groups',a,{meeting:'East gate'},201);
    const path = 'v1/groups/'+group.id;
    const ride = 'trip_'+crypto.randomUUID();
    await call(path,b,undefined,404);
    await call(path,b,{action:'join'});
    assert.deepEqual(await call(path,b),{pending:true});
    await call(path,b,{action:'share',ride},404);
    const target = (await call(path,a)).members[1].id;
    await call(path,b,{action:'approve',target},404);
    await call(path,a,{action:'approve',target});
    assert.equal((await call(path,b)).members[1].sharing,false);
    await call(path,b,{action:'share',ride});
    await call('trips/'+ride+'/live',b,{...gps,fixTimestamp:Date.now()});
    assert.equal((await call(path,a)).members[1].position.longitude,0);
    await call(path,b,{action:'share',ride:null});
    assert.equal((await call(path,a)).members[1].position,undefined);
    await call(path,a,{action:'end'});
    await call(path,b,undefined,404);
  });
  await t.test('secondary motorcycles isolate service and fuel by owner and motorcycle',async()=>{
    const {id} = await call('v1/bikes',a,{name:'Roadster'},201);
    const path = 'user/bike-management?bike='+id;
    await call(path,b,undefined,404);
    await call(path,b,{serviceHistory:[]},404);
    await call(path,a,{serviceHistory:[{odo:10}]});
    await call('v1/fuel?bike='+id,a,fill,201);
    assert.equal((await call(path,a)).data.serviceHistory.length,1);
    assert.equal((await call(path,a)).data.fuelLogs.length,1);
    assert.equal((await call('user/bike-management',a)).data.fuelLogs.length,0);
  });
  await t.test('fuel validation and duplicate protection',async()=>{
    await call('v1/fuel',a,{...fill,cost:-1},400);
    await call('v1/fuel',a,fill,201);
    await call('v1/fuel',a,fill,409);
    assert.equal((await call('user/bike-management',b)).data.fuelLogs.length,0);
  });
  await t.test('repeat upload preserves one ride and one point batch',async()=>{
    const payload = {trip:{title:'Test',startTime:1000},points:[{timestamp:1000,latitude:0,longitude:0}]};
    const {tripId} = await call('trips/sync',a,payload);
    assert.equal((await call('trips/sync',a,payload)).tripId,tripId);
    assert.equal((await call('trips/'+tripId,a)).points.length,1);
    await call('trips/'+tripId,b,undefined,404);
  });
});

test('storage encryption binds records to their account and accepts legacy reads', () => {
  const vault = require('../backend/vault');
  process.env.RHODY_DATA_KEY = require('node:crypto').randomBytes(32).toString('hex');
  const original = { number: 'private-number' };
  const envelope = vault.seal(original,'owner');
  assert.ok(!JSON.stringify(envelope).includes(original.number));
  assert.deepEqual(vault.open(envelope,'owner'),original);
  assert.throws(()=>vault.open(envelope,'other'));
  assert.deepEqual(vault.open(original,'owner'),original);
});

test('closed course review requires a stop and rejects gaps',()=>{
  const points = [0,22,45,62,80,101].map((speedKmh,i)=>({speedKmh,timestamp:1000*i}));
  assert.equal(series.courseSplits(points).hundred,5);
  assert.equal(series.courseSplits(points.slice(1)).sixty,undefined);
  assert.equal(series.courseSplits([points[0],points[5]]).hundred,undefined);
});
