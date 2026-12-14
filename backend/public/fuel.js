function validFill(fill) {
  return fill && typeof fill.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(fill.date)
    && Number.isFinite(Date.parse(fill.date)) && new Date(fill.date).toISOString().startsWith(fill.date)
    && [fill.odo, fill.litres, fill.cost].every(Number.isFinite)
    && fill.odo >= 0 && fill.litres > 0 && fill.cost >= 0 && typeof fill.full === 'boolean';
}

function ledger(fills, services) {
  const rows = fills.filter(validFill).sort((a,b) => a.odo - b.odo);
  let start = null, litres = 0, economy = null;
  const spend = new Map();
  for (const row of [...rows, ...services]) {
    if (typeof row.date !== 'string' || !Number.isFinite(row.cost)) continue;
    const month = row.date.slice(0,7);
    spend.set(month, (spend.get(month) || 0) + row.cost);
  }
  for (const row of rows) {
    litres += row.litres;
    if (!row.full) continue;
    if (start !== null && row.odo > start) economy = (row.odo - start) / litres;
    start = row.odo;
    litres = 0;
  }
  return { rows, economy, spend };
}
if (typeof module !== 'undefined') module.exports = { ledger, validFill };

function renderFuelEconomyStats() {
  const { rows, economy, spend } = ledger(bikeManagementData.fuelLogs || [], bikeManagementData.serviceHistory || []);
  document.getElementById('fuelStats').textContent = economy === null ? 'Log two full tanks and every fill between them to estimate economy.'
    : economy.toFixed(2) + ' km/L • latest full-to-full estimate';
  document.getElementById('fuelHistory').textContent = rows.reverse().map(r =>
    r.date + '   ·   ' + r.odo + ' km   ·   ' + r.litres + ' L   ·   ₹' + r.cost + (r.full ? '   Full' : '   Partial')).join('\n') || 'No fills recorded';
  document.getElementById('monthlySpend').textContent = [...spend].sort().reverse().map(([m,total]) => m + '   ₹' + total.toFixed(2)).join('   /   ');
}

function openFuelLogModal() {
  const dialog = document.getElementById('fillDialog');
  const form = dialog.querySelector('form');
  form.reset();
  form.elements.date.value = new Date().toLocaleDateString('sv-SE');
  form.elements.odo.value = bikeManagementData.specs.currentOdometer || '';
  dialog.showModal();
}
function closeFuelLogModal() { document.getElementById('fillDialog').close(); }

async function submitFuelRecord(event) {
  event.preventDefault();
  const fields = event.target.elements;
  const fill = { date: fields.date.value, odo: fields.odo.valueAsNumber,
    litres: fields.litres.valueAsNumber, cost: fields.cost.valueAsNumber, full: fields.full.checked };
  const error = document.getElementById('fillError');
  fields.save.disabled = true;
  try {
    const { data } = await apiRequest(bikePath('/api/v1/fuel'), { method: 'POST', body: JSON.stringify(fill) });
    bikeManagementData.fuelLogs = data.fuelLogs;
    bikeManagementData.specs.currentOdometer = data.specs.currentOdometer;
    saveBikeManagementToStorage(false);
    renderBikeManagement();
    closeFuelLogModal();
  } catch (e) { error.textContent = e.message; }
  finally { fields.save.disabled = false; }
}
