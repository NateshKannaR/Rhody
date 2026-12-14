const { randomUUID } = require('node:crypto');
const collection = 'garage_profiles';

// Existing Android clients and the primary bike keep the original collection.
function storage(db, userEmail, id) {
  return id ? { collection:db.collection(collection), where:{ userEmail, _id:id } }
    : { collection:db.collection('bike_management'), where:{ userEmail } };
}
async function scope(req,res,next) {
  const id = req.query.bike;
  if (id !== undefined && (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)))
    return res.status(400).json({ error:'Invalid motorcycle.' });
  const { collection, where } = storage(req.db,req.user.email,id);
  if (id && !await collection.findOne(where,{ projection:{ _id:1 } }))
    return res.status(404).json({ error:'Motorcycle unavailable.' });
  req.bike = { collection, where, id };
  next();
}

function install(app,session,rider) {
  app.get('/api/v1/bikes',session,rider,async (req,res)=>{
    const bikes = await req.db.collection(collection).find({ userEmail:req.user.email },
      { projection:{ 'data.specs.makeModel':1 } }).toArray();
    res.json(bikes.map(b => ({ id:b._id, name:b.data.specs.makeModel })));
  });
  app.post('/api/v1/bikes',session,rider,async (req,res)=>{
    const name = req.body?.name;
    if (typeof name !== 'string' || !name.trim() || name.length>80 || /[<>]/.test(name))
      return res.status(400).json({ error:'Enter a motorcycle name up to 80 characters.' });
    const id = randomUUID();
    await req.db.collection(collection).insertOne({ _id:id, userEmail:req.user.email,
      data:{ isConfigured:true, specs:{ makeModel:name.trim() } } });
    res.status(201).json({id,name:name.trim()});
  });
}
module.exports = { install, scope, storage };
