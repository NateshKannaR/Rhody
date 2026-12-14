const { randomUUID } = require('node:crypto');

module.exports = function groups(app, session, rider) {
  const path = '/api/v1/groups';
  const active = req => ({ _id: req.params.id, expiresAt: { $gt: new Date() }, endedAt: null });
  const unavailable = res => res.status(404).json({ error: 'Group unavailable or access ended.' });
  const member = (req, approved) => ({
    id: req.user._id.toString(), name: req.user.name || 'Rider', approved, ride: null
  });
  app.post(path, session, rider, async (req,res) => {
    const meeting = req.body?.meeting;
    if (typeof meeting !== 'string' || !meeting.trim() || meeting.length > 120)
      return res.status(400).json({ error: 'Enter a meeting point (up to 120 characters).' });
    const owner = member(req,true);
    const group = { _id: randomUUID(), owner: owner.id, meeting: meeting.trim(),
      expiresAt: new Date(Date.now()+21600000), members: [owner] };
    await req.db.collection('ride_groups').insertOne(group);
    res.status(201).json({ id: group._id });
  });

  app.post(path+'/:id', session, rider, async (req,res) => {
    const { action, target, ride } = req.body || {};
    const id = req.user._id.toString();
    const query = active(req);
    let change;
    if (action === 'join') {
      query['members.id'] = { $ne: id };
      query['members.19'] = { $exists:false };
      change = { $push: { members: member(req,false) } };
    } else if (action === 'approve' && typeof target === 'string') {
      query.owner = id;
      query['members.id'] = target;
      change = { $set: { 'members.$.approved': true } };
    } else if (action === 'share' && (ride === null || (typeof ride === 'string' && /^trip_[a-f0-9-]{36}$/.test(ride)))) {
      query.members = { $elemMatch: { id, approved:true } };
      change = { $set: { 'members.$.ride': ride, 'members.$.since': new Date() } };
    } else if (action === 'leave') {
      query.owner = { $ne: id };
      query['members.id'] = id;
      change = { $pull: { members: { id } } };
    } else if (action === 'end') {
      query.owner = id;
      change = { $set: { endedAt: new Date(), 'members.$[].ride': null } };
    } else return res.status(400).json({ error:'Invalid group action.' });
    const result = await req.db.collection('ride_groups').updateOne(query,change);
    if (!result.matchedCount) return unavailable(res);
    res.json({success:true});
  });

  app.get(path+'/:id', session, rider, async (req,res) => {
    const id = req.user._id.toString();
    const group = await req.db.collection('ride_groups').findOne({ ...active(req), 'members.id': id });
    if (!group) return unavailable(res);
    if (!group.members.find(m => m.id === id).approved) return res.json({ pending:true });
    const owner = group.owner === id;
    const members = await Promise.all(group.members.filter(m => owner || m.approved).map(async m => {
      const row = { name:m.name, approved:m.approved, sharing:!!m.ride };
      if (owner) row.id = m.id;
      if (m.ride && m.approved) {
        const beacon = await req.db.collection('live_beacons').findOne({
          _id:m.id+':'+m.ride, updatedAt:{ $gte:new Date(Math.max(+m.since,Date.now()-30000)) },
          fixTimestamp:{ $gte:Date.now()-30000 }
        }, { projection:{ _id:0, latitude:1, longitude:1, totalDistanceKm:1, fixTimestamp:1 } });
        if (beacon) row.position = beacon;
      }
      return row;
    }));
    res.json({owner, members, meeting:group.meeting, expiresAt:group.expiresAt});
  });
};
