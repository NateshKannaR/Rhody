// A timestamp is the sensor sample time in epoch milliseconds, never the upload time.
function qualifiedFix(sample, now = Date.now()) {
  if (!sample) return null;
  const { latitude, longitude, accuracyMeters, fixTimestamp } = sample;
  if (![latitude, longitude, accuracyMeters, fixTimestamp].every(Number.isFinite)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180
      || accuracyMeters <= 0 || accuracyMeters > 25
      || fixTimestamp > now || now - fixTimestamp > 10000) return null;
  return { latitude, longitude, accuracyMeters, fixTimestamp };
}
if (typeof module !== 'undefined') module.exports = qualifiedFix;
