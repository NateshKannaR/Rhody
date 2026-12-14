const qualifiedFix = require('./public/fix');
const { randomUUID } = require('node:crypto');

async function record(req, res) {
  const { impactG, rollAngle, speedKmh } = req.body || {};
  if (![impactG, rollAngle].every(Number.isFinite) || impactG < 0 || Math.abs(rollAngle) > 180
      || (speedKmh != null && (!Number.isFinite(speedKmh) || speedKmh < 0)) || req.body.simulation) {
    return res.status(400).json({ error: 'Expected measured impact and tilt.' });
  }
  const fix = qualifiedFix(req.body);
  const riderEmail = req.user.email;
  const event = {
    id: randomUUID(), riderEmail, riderName: req.user.name,
    impactG, rollAngle, speedKmh: speedKmh ?? null,
    timestamp: new Date().toISOString(),
    latitude: null, longitude: null, ...fix,
    mapsUrl: fix ? 'https://www.google.com/maps?q=' + fix.latitude + ',' + fix.longitude : null
  };
  await req.db.collection('crash_events').insertOne(event);
  await req.db.collection('parent_notifications').insertOne({
    id: event.id, riderEmail, type: 'sos', severity: 'critical',
    title: 'Possible crash • unverified',
    message: fix ? 'Last GPS fix ' + new Date(fix.fixTimestamp).toISOString() + ' ±' + fix.accuracyMeters + ' m'
      : 'Location unavailable. Contact the rider.',
    timestamp: event.timestamp, location: fix, mapsUrl: event.mapsUrl
  });
  res.status(201).json({ success: true, event });
}

async function metrics(req, res) {
  const riderEmail = req.user.email;
  const recentCrashes = await req.db.collection('crash_events')
    .find({ riderEmail }, { projection: { _id: 0 } }).sort({ timestamp: -1 }).limit(5).toArray();
  res.json({ success: true, riderEmail, recentCrashes, crosswindRadar: null,
    apexCornering: { leftMaxDeg: null, rightMaxDeg: null, recentCorner: null },
    elevationProfile: { currentAltM: null, peakAltM: null, climbGainM: null, gradePercent: null, status: 'STANDBY' }
  });
}
module.exports = { record, metrics };
