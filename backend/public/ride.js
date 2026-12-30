function rideSeries(points) {
  const rows = [];
  for (const p of points) {
    const time = typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : p.timestamp;
    const prev = rows.at(-1);
    if (!Number.isFinite(time) || (prev && time <= prev.time)) continue;
    const speed = Number.isFinite(p.speedKmh) ? p.speedKmh :
      Number.isFinite(p.speedMps) ? p.speedMps * 3.6 : null;
    const dt = prev && (time - prev.time) / 1000;
    const accel = dt && dt <= 5 && Number.isFinite(prev.speed) && Number.isFinite(speed)
      ? (speed - prev.speed) / 3.6 / dt : null;
    rows.push({ time, speed, accel, lean: p.leanAngleDeg, altitude: p.altitudeMeters,
      lat: p.latitude, lng: p.longitude });
  }
  return rows;
}
if (typeof module !== 'undefined') module.exports = rideSeries;

let stopReplay = () => {};
function mountReplay(points, demo = false) {
  stopReplay();
  const root = document.getElementById('rideReplay');
  const rows = rideSeries(points);
  if (rows.length < 2) {
    root.textContent = 'Select a ride with at least two timed samples to replay.';
    return;
  }
  root.innerHTML = `
    <div class="trace"><svg viewBox="0 0 600 210" aria-label="GPS route, north up">
      <polyline class="route-glow" fill="none" stroke="rgba(56,214,199,0.14)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline class="route-line" fill="none" stroke="#38d6c7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle class="route-start" r="4.5" fill="#10b981"/>
      <circle class="route-end" r="4.5" fill="#f59e0b"/>
      <circle class="route-marker" r="7" fill="white" stroke="#0891b2" stroke-width="3"/>
    </svg><div class="readout"><strong></strong><output></output></div></div>
    <div class="timeline"><button>Play</button><input type="range" min="0" step="100" value="0" aria-label="Elapsed time">
    <select aria-label="Playback speed"><option value=".5">½×</option><option selected value="1">1×</option><option value="4">4×</option><option value="16">16×</option></select>
    <button class="report">Report ↓</button></div>
    <details><summary>Copilot · ride summary</summary><p></p><div class="events"></div></details>`;
  const get = selector => root.querySelector(selector);
  const start = rows[0].time, duration = rows.at(-1).time - start;
  const slider = get('input'), button = get('button'), marker = get('.route-marker');
  slider.max = duration;
  slider.step = 1;
  let north = -90, south = 90, west = 180, east = -180;
  const valid = r => Number.isFinite(r.lat) && Number.isFinite(r.lng) && Math.abs(r.lat)<=90 && Math.abs(r.lng)<=180;
  for (const r of rows) if (valid(r)) {
    north = Math.max(north,r.lat); south = Math.min(south,r.lat);
    west = Math.min(west,r.lng); east = Math.max(east,r.lng);
  }
  const cos = Math.cos((north + south) * Math.PI / 360);
  const scale = Math.min(550 / Math.max(.000001,(east-west)*cos),170 / Math.max(.000001,north-south));
  const x = r => 300 + (r.lng-(east+west)/2)*scale*cos;
  const y = r => 105 - (r.lat-(north+south)/2)*scale;
  const validRows = rows.filter(valid);
  const pathPts = validRows.filter((_,i) => i % Math.ceil(Math.max(1, validRows.length)/4000) === 0)
    .map(r => x(r)+','+y(r)).join(' ');
  get('.route-glow').setAttribute('points', pathPts);
  get('.route-line').setAttribute('points', pathPts);
  if (validRows.length) {
    get('.route-start').setAttribute('cx', x(validRows[0]));
    get('.route-start').setAttribute('cy', y(validRows[0]));
    get('.route-end').setAttribute('cx', x(validRows.at(-1)));
    get('.route-end').setAttribute('cy', y(validRows.at(-1)));
  } else {
    get('.route-start').style.display = 'none';
    get('.route-end').style.display = 'none';
  }
  const fmt = (n, unit) => Number.isFinite(n) ? n.toFixed(1) + unit : '—';
  function show(ms) {
    slider.value = ms;
    let lo = 0, hi = rows.length;
    while (hi-lo>1) {
      const mid = Math.floor((lo+hi)/2);
      if (rows[mid].time-start <= ms) lo = mid;
      else hi = mid;
    }
    const r = rows[lo];
    marker.style.display = valid(r) ? '' : 'none';
    if (valid(r)) {
      marker.setAttribute('cx',x(r)); marker.setAttribute('cy',y(r));
    }
    get('strong').textContent = fmt(r.speed,' km/h');
    get('output').textContent = [
      (demo ? 'SIMULATION' : 'RECORDED') + '   /   ' + Math.floor(ms/1000) + ' s',
      'Elevation   ' + fmt(r.altitude,' m'), 'Lean estimate   ' + fmt(r.lean,'°'),
      'Acceleration estimate   ' + fmt(r.accel,' m/s²'), valid(r) ? 'GPS route · north up' : 'Location unavailable'
    ].join('\n');
  }
  let timer;
  stopReplay = () => { clearInterval(timer); timer = null; button.textContent = 'Play'; };
  slider.oninput = () => show(+slider.value);
  button.onclick = () => {
    if (timer) return stopReplay();
    if (+slider.value >= duration) show(0);
    button.textContent = 'Pause';
    let previous = performance.now();
    timer = setInterval(() => {
      if (document.hidden || !root.getClientRects().length) return stopReplay();
      const now = performance.now();
      const ms = +slider.value + (now-previous)*Number(get('select').value);
      previous = now;
      show(Math.min(ms,duration));
      if (ms >= duration) stopReplay();
    },50);
  };
  const usable = rows.filter(r => Number.isFinite(r.accel));
  const events = usable.filter(r => Math.abs(r.accel) >= 2.5);
  const summary = rows.length + ' samples over ' + (duration/1000).toFixed(1) + ' seconds. ' +
    (usable.length ? events.length + ' of ' + usable.length + ' speed changes reached ±2.5 m/s². GPS noise can exaggerate changes. Gaps over five seconds are excluded.'
      : 'Too few consecutive speed readings to estimate acceleration.');
  get('p').textContent = summary;
  for (const event of events.slice(0,12)) {
    const jump = document.createElement('button');
    jump.textContent = (event.accel < 0 ? 'Deceleration ' : 'Acceleration ') + ((event.time-start)/1000).toFixed(1) + ' s';
    jump.onclick = () => { stopReplay(); show(event.time-start); };
    get('.events').append(jump);
  }
  get('.report').onclick = () => {
    const a = document.createElement('a');
    a.download = demo ? 'simulation.txt' : 'ride-report.txt';
    a.href = URL.createObjectURL(new Blob([demo ? 'DEMO\n' : new Date(start).toISOString()+'\n',summary,
      '\nElapsed s, km/h, elevation m, estimated lean deg, estimated m/s²\n',
      rows.map(r=>[(r.time-start)/1000,r.speed,r.altitude,r.lean,r.accel].map(v=>Number.isFinite(v)?v:'').join(',')).join('\n')]));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  show(0);
}

// First observed crossings after a stop. Do not interpolate gaps or create synthetic samples.
function courseSplits(points) {
  let start, previous, distance, sixty, hundred, trap;
  for (const p of points) {
    const time = typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : p.timestamp;
    const speed = p.speedKmh ?? p.speedMps * 3.6;
    if (!Number.isFinite(time) || !Number.isFinite(speed) || time <= previous ||
        speed < 0 || (Number.isFinite(p.accuracyMeters) && p.accuracyMeters > 25)) {
      start = undefined;
      continue;
    }
    if (time-previous > 2500) start = undefined;
    previous = time;
    if (speed <= 1) {
      if (sixty) break;
      start = time;
      distance = p.cumulativeDistanceMeters;
    }
    if (start == null) continue;
    if (speed >= 60) sixty ??= (time-start)/1000;
    if (speed >= 100) hundred ??= (time-start)/1000;
    if (p.cumulativeDistanceMeters-distance >= 400) {
      trap = speed;
      break;
    }
  }
  return { sixty, hundred, trap };
}
if (typeof module !== 'undefined') module.exports.courseSplits = courseSplits;
