// Calendar days use local midnight so daylight saving changes don't split rides.
function renderActivity(rides) {
  const byId = id => document.getElementById(id);
  const count = Number(byId('activityRange').querySelector('[aria-pressed=true]').dataset.days);
  const today = new Date();
  const days = new Map();
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.set(+date, {date, km: 0, trips: 0});
  }
  const recent = rides.filter(r => r.startTime != null && Number.isFinite(+new Date(r.startTime)))
    .sort((a,b) => new Date(b.startTime) - new Date(a.startTime));
  const distance = ride => Math.max(0, Number(ride.distance) || 0);
  let total = 0, trips = 0;
  for (const ride of recent) {
    const day = days.get(new Date(ride.startTime).setHours(0,0,0,0));
    if (!day) continue;
    day.km += distance(ride);
    day.trips++;
    total += distance(ride);
    trips++;
  }
  const km = value => value.toLocaleString(undefined, {maximumFractionDigits: 2}) + ' km';
  const dateLabel = date => date.toLocaleDateString(undefined, {month:'short', day:'numeric'});
  byId('activityTotal').textContent = km(total) + '  ·  ' + trips + (trips === 1 ? ' ride' : ' rides');
  const bars = byId('activityBars');
  bars.replaceChildren();
  const peak = Math.max(.001, ...Array.from(days.values(), day => day.km));
  const detail = byId('activityDay');
  detail.textContent = trips ? 'Select a day to see its distance' : 'No rides in this period';
  for (const {date, km: value, trips: runs} of days.values()) {
    const bar = document.createElement('button');
    const label = dateLabel(date) + ' · ' + km(value) + ' · ' + runs + (runs === 1 ? ' ride' : ' rides');
    bar.setAttribute('aria-label', label);
    bar.style.setProperty('--height', (100 * value / peak) + '%');
    if (runs) bar.className = 'ridden';
    bar.textContent = count === 7 ? date.toLocaleDateString(undefined,{weekday:'short'}) : '';
    bar.onfocus = bar.onpointerenter = bar.onclick = () => {
      bars.querySelector('[aria-pressed=true]')?.removeAttribute('aria-pressed');
      bar.setAttribute('aria-pressed', 'true');
      detail.textContent = label;
    };
    bars.append(bar);
  }
  const links = byId('rideLinks');
  links.replaceChildren();
  if (!recent.length) links.textContent = 'Your recorded rides will appear here.';
  for (const ride of recent.slice(0,3)) {
    const link = document.createElement('button');
    const date = new Date(ride.startTime);
    link.textContent = dateLabel(date) + ' · ' + date.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
    const metric = document.createElement('strong');
    metric.textContent = km(distance(ride)) + ' →';
    link.append(metric);
    link.onclick = () => {
      switchMainView('analysis');
      loadTripForAnalysis(ride._id || ride.id);
    };
    links.append(link);
  }
}
document.querySelectorAll('#activityRange button').forEach(button => {
  button.onclick = () => {
    for (const item of button.parentNode.children) item.setAttribute('aria-pressed', String(item === button));
    renderActivity(allTripsCache);
  };
});

// Shortcuts stay within the active view and preserve recorder and form state.
for (const [view, sections] of Object.entries({
  Dashboard: {'Motorcycle':'#bikeOverview','Maintenance':'#maintenance','Fuel':'#fuelStats','Video guides':'#youtubeVideoGrid'},
  Trips: {'Sensors':'#rideSensors', 'Live map':'#tripsLiveMap', 'History':'#tripArchive'},
  Analysis: {'Replay':'#rideReplay', 'Route':'#analysisMap', 'Speed chart':'#analysisChartCanvas'},
  Settings: {'Profile':'[data-i18n="sec_rider_profile"]', 'Specs':'[data-i18n="sec_machine_specs"]',
    'Documents':'[data-i18n="sec_legal_vault"]', 'Emergency':'[data-i18n="sec_emergency_sos"]'}
})) {
  const page = document.getElementById('view' + view);
  const nav = page.querySelector('.dashboard-links') || document.createElement('nav');
  nav.className = 'section-jumps';
  nav.setAttribute('aria-label', view + ' sections');
  for (const [name, selector] of Object.entries(sections)) {
    const target = page.querySelector(selector);
    if (!target) continue;
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = () => {
      const panel = target.closest('section, .glass-panel') || target;
      panel.tabIndex = -1;
      panel.focus({preventScroll:true});
      const offset = document.querySelector('header').offsetHeight + 16;
      window.scrollBy({top:panel.getBoundingClientRect().top - offset,
        behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    };
    nav.append(button);
  }
  if (view !== 'Dashboard') {
    const title = page.querySelector('.page-title');
    const row = document.createElement('div');
    row.className = 'view-heading';
    title.before(row);
    row.append(title, nav);
  }
}

const accountMenu = document.getElementById('accountTools');
const toolsToggle = document.getElementById('toolsToggle');
function closeAccountTools() {
  toolsToggle.setAttribute('aria-expanded', 'false');
  document.getElementById('langDropdownMenu').classList.add('hidden');
}
toolsToggle.addEventListener('click', () => {
  toolsToggle.setAttribute('aria-expanded', String(toolsToggle.getAttribute('aria-expanded') !== 'true'));
});
document.addEventListener('click', event => {
  if (!toolsToggle.contains(event.target) && !event.target.closest('#langSelectorWrapper')) closeAccountTools();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toolsToggle.getAttribute('aria-expanded') === 'true') {
    closeAccountTools();
    toolsToggle.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!accountMenu.contains(event.target) && event.target !== toolsToggle) closeAccountTools();
});

// Reuse the actual column names when a history table stacks on a phone.
for (const table of document.querySelectorAll('main table')) {
  const headers = table.tHead?.rows[0]?.cells;
  const body = table.tBodies[0];
  if (!headers || !body) continue;
  const labelRows = () => {
    for (const row of body.rows) {
      for (const cell of row.cells) {
        if (cell.colSpan === 1) cell.dataset.column = headers[cell.cellIndex]?.textContent || '';
      }
    }
  };
  labelRows();
  new MutationObserver(labelRows).observe(body, {childList:true});
}
