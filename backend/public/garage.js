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
