let selectedBike = '';
const picker = document.getElementById('bikePicker');
function bikePath(path,id=selectedBike) {
  return id ? path+'?bike='+encodeURIComponent(id) : path;
}
function bikeCache() {
  return accountStorageKey('rhody_bike_management'+(selectedBike ? ':'+selectedBike : ''));
}
async function loadGarage() {
  selectedBike = '';
  picker.replaceChildren(new Option('Primary motorcycle',''));
  const account = currentAuthUser?.email;
  try {
    const list = await apiRequest('/api/v1/bikes');
    if (account !== currentAuthUser?.email) return;
    for (const bike of list) picker.add(new Option(bike.name,bike.id));
  } catch (e) { showToast(e.message,'error'); }
}
async function chooseBike(id) {
  const account = currentAuthUser?.email;
  picker.disabled = true;
  try {
    const { data } = await apiRequest(bikePath('/api/user/bike-management',id));
    if (account !== currentAuthUser?.email) return;
    selectedBike = id;
    picker.value = id;
    bikeManagementData = data;
    renderBikeManagement();
    renderDashboardBike();
    populateSettingsForm();
    renderYoutubeDynamicHub();
  } catch (e) {
    picker.value = selectedBike;
    showToast(e.message,'error');
  } finally { picker.disabled = false; }
}
picker.onchange = () => chooseBike(picker.value);
document.getElementById('addBike').onsubmit = async event => {
  event.preventDefault();
  const field = event.target.elements.model;
  const account = currentAuthUser?.email;
  try {
    const bike = await apiRequest('/api/v1/bikes',{ method:'POST',body:JSON.stringify({name:field.value}) });
    if (account !== currentAuthUser?.email) return;
    picker.add(new Option(bike.name,bike.id));
    field.value = '';
    await chooseBike(bike.id);
  } catch (e) { showToast(e.message,'error'); }
};

const schedule = document.getElementById('serviceSchedule');
function renderSchedule() {
  const fields = schedule.elements;
  const components = bikeManagementData.components || {};
  const component = components[fields.part.value] || {};
  fields.source.value = component.source || '';
  fields.interval.value = component.source ? component.intervalKm : '';
  fields.last.value = component.lastServiceOdo ?? '';
  const odometer = Number(bikeManagementData.specs.currentOdometer);
  const lines = [];
  for (const option of fields.part.options) {
    const part = components[option.value];
    if (!part?.source || !Number.isFinite(part.intervalKm)) continue;
    const due = Number(part.lastServiceOdo) + part.intervalKm;
    const status = !odometer ? 'Set current odometer' : odometer >= due ? 'Due by distance' : (due-odometer)+' km remaining';
    lines.push(option.text+' · '+status+' · '+part.source);
  }
  schedule.querySelector('output').textContent = lines.join('\n') || 'No manual intervals entered.';
}
schedule.elements.part.onchange = renderSchedule;
schedule.onsubmit = async event => {
  event.preventDefault();
  const fields = schedule.elements;
  const key = fields.part.value;
  const part = { source:fields.source.value.trim(), intervalKm:fields.interval.valueAsNumber,
    lastServiceOdo:fields.last.valueAsNumber, name:fields.part.selectedOptions[0].text };
  if (!part.source) return showToast('Include the manual edition or page.', 'error');
  if (bikeManagementData.specs.currentOdometer && part.lastServiceOdo > bikeManagementData.specs.currentOdometer)
    return showToast('Update the odometer before entering a later service.', 'error');
  const id = selectedBike, owner = currentAuthUser.id;
  try {
    const { data } = await apiRequest(bikePath('/api/user/bike-management'), {
      method:'POST',body:JSON.stringify({components:{[key]:part}})
    });
    if (id !== selectedBike || currentAuthUser?.id !== owner) return;
    bikeManagementData.components = data.components;
    renderBikeManagement();
    saveBikeManagementToStorage(false);
  } catch (e) { showToast(e.message,'error'); }
};

async function loadIncidents() {
  const list = document.getElementById('recentIncidents');
  const owner = currentAuthUser?.id;
  list.textContent = 'Loading incident history…';
  try {
    const { recentCrashes } = await apiRequest('/api/telemetry/advanced-metrics');
    if (currentAuthUser?.id !== owner) return;
    list.textContent = recentCrashes.map(event => {
      const location = event.fixTimestamp ? 'GPS '+new Date(event.fixTimestamp).toLocaleString()+' ±'+event.accuracyMeters+' m' :
        'No verified location';
      return new Date(event.timestamp).toLocaleString()+' · '+event.impactG+' g · '+location+' · '+(event.samples?.length || 0)+' samples';
    }).join('\n') || 'No recorded incidents.';
  } catch { list.textContent = 'Incident history unavailable. Reopen Guardian to retry.'; }
}
