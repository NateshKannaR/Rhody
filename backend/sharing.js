const { randomBytes, createHash } = require('node:crypto');
const digest = text => createHash('sha256').update(text).digest('hex');

module.exports = function sharing(app, session, rider) {
  const path = '/api/trips/:id/share';
  const owner = req => ({ userEmail: req.user.email, tripId: req.params.id });
  app.post(path, session, rider, async (req, res) => {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 3600000);
    await req.db.collection('ride_links').updateOne(owner(req),
      { $set: { digest: digest(token), expiresAt, createdAt: new Date() } }, { upsert: true });
    res.json({ token, expiresAt });
  });
  app.delete(path, session, rider, async (req, res) => {
    await req.db.collection('ride_links').deleteMany(owner(req));
    res.json({ success: true });
  });
  app.get('/api/v1/shared-ride', async (req, res) => {
    const token = req.get('X-Ride-Link');
    const missing = () => res.status(404).json({ error: 'No current shared ride.' });
    if (!token || !/^[\w-]{43}$/.test(token)) return missing();
    const link = await req.db.collection('ride_links').findOneAndUpdate(
      { digest: digest(token), expiresAt: { $gt: new Date() } },
      { $set: { lastAccess: new Date() }, $inc: { reads: 1 } });
    if (!link) return missing();
    const beacon = await req.db.collection('live_beacons').findOne({
      userEmail: link.userEmail, tripId: link.tripId,
      updatedAt: { $gte: new Date(Math.max(+link.createdAt, Date.now() - 30000)) }
    }, { projection: { _id: 0, currentSpeedKmh: 1, totalDistanceKm: 1, latitude: 1,
      longitude: 1, updatedAt: 1, status: 1, fixTimestamp: 1 } });
    if (!beacon) return missing();
    if (!(beacon.fixTimestamp >= Date.now() - 30000)) beacon.latitude = beacon.longitude = null;
    res.json(beacon);
  });
};
