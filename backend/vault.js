const crypto = require('node:crypto');

// Retain legacy reads during rollout. Never silently decode a sealed value without its key.
function key() {
  const hex = process.env.RHODY_DATA_KEY;
  if (hex === undefined) return null;
  if (!/^[a-f0-9]{64}$/i.test(hex)) throw new Error('Invalid RHODY_DATA_KEY configuration');
  return Buffer.from(hex, 'hex');
}

function seal(value, context) {
  const secret = key();
  if (!secret) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
  cipher.setAAD(Buffer.from(context));
  const bytes = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return { rhodySealed: 1, payload: Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64') };
}

function open(value, context) {
  if (value?.rhodySealed !== 1) return value;
  const secret = key();
  if (!secret) throw new Error('Storage key unavailable');
  const bytes = Buffer.from(value.payload, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', secret, bytes.subarray(0,12));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
}

function wrap(record, kind) {
  const { id, riderEmail, timestamp, ...details } = record;
  return key() ? { id, riderEmail, timestamp, protectedData: seal(details, [kind,riderEmail,id].join('/')) } : record;
}

function unwrap(record, kind) {
  if (!record.protectedData) return record;
  const { id, riderEmail, timestamp, protectedData } = record;
  return { id, riderEmail, timestamp, ...open(protectedData, [kind,riderEmail,id].join('/')) };
}
module.exports = { seal, open, wrap, unwrap };
