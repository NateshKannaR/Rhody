// Generated only by the public page, with no account, storage or sync hooks.
const samples = Array.from({ length: 121 }, (_, i) => ({
  timestamp: i * 1000, latitude: 45 + .001 * Math.sin(i / 12),
  longitude: 7 + i * .00013, speedKmh: 34 + 12 * Math.sin(i / 6) - (i % 30 === 20 ? 11 : 0),
  altitudeMeters: 401 + 12 * Math.sin(i / 24), leanAngleDeg: 16 * Math.sin(i / 12)
}));
mountReplay(samples, true);
document.querySelector('#loadBike').onclick = function() {
  const viewer = document.createElement('iframe');
  viewer.title = 'Reference motorcycle • Sketchfab';
  viewer.allowFullscreen = true;
  viewer.src = 'https://sketchfab.com/models/99551e910fac4566bb2555700d6d8404/embed?dnt=1';
  this.replaceWith(viewer);
};
let stale;
document.querySelector('#checkIn').onclick = function() {
  clearTimeout(stale);
  const output = document.querySelector('#checkState');
  const pill = output.closest('.status-pill');
  const on = this.textContent === 'Simulate check-in';
  output.textContent = on ? 'Demo • moving · updated just now' : 'Sharing off';
  if (pill) pill.dataset.active = String(on);
  this.textContent = on ? 'Revoke demo access' : 'Simulate check-in';
  if (on) stale = setTimeout(() => {
    output.textContent = 'Demo • offline · last update over 30 seconds ago';
    if (pill) pill.dataset.active = 'false';
  }, 30000);
};
