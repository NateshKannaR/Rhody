function drivingSummary(rows) {
  const changes = rows.map(r=>r.accel).filter(Number.isFinite);
  const braking = changes.filter(a=>a<-.5);
  const variation = values => {
    if (values.length < 3) return 'insufficient samples';
    const mean = values.reduce((sum,a)=>sum+a,0)/values.length;
    const spread = Math.sqrt(values.reduce((sum,a)=>sum+(a-mean)**2,0)/values.length);
    return spread.toFixed(2)+' m/s² standard deviation ('+values.length+' samples)';
  };
  return 'Acceleration variation: '+variation(changes)+'. Deceleration below −0.5 m/s²: '+variation(braking)+
    '. Estimates use changes in GPS speed. Road grade, traffic and GPS noise affect both.';
}

function answerRideQuestion(question) {
  const q = question.toLowerCase();
  if (/week|seven days|7 days/.test(q)) {
    const now = Date.now();
    const week = allTripsCache.filter(t=>{
      const age = now-new Date(t.startTime).getTime();
      return age >= 0 && age < 7*86400000;
    });
    return 'Last seven days · '+week.length+' recorded rides · '+week.reduce((n,t)=>n+t.distance,0).toFixed(1)+' km.';
  }
  if (/service|mainten|oil|chain|brake pad|tyre/.test(q)) {
    const history = [...(bikeManagementData.serviceHistory || [])].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const topic = q.match(/oil|chain|brake pad|tyre/)?.[0];
    const record = history.find(r=>!topic || String(r.workDone).toLowerCase().includes(topic));
    return record ? 'Latest matching entry · '+[record.date,record.workDone,record.odo+' km'].join(' · ')+'. Check your owner’s manual for intervals.'
      : 'No matching service record for this motorcycle.';
  }
  if (/fuel|economy|mileage/.test(q)) return document.getElementById('fuelStats').textContent;
  if (/bike|motorcycle|odometer/.test(q)) {
    const specs = bikeManagementData.specs;
    return (specs.makeModel || 'Model unavailable')+' · '+(specs.currentOdometer ? specs.currentOdometer+' km reported' : 'odometer unavailable');
  }
  if (/brak|smooth|accel|decel|pattern/.test(q)) return drivingSummary(rideSeries(completedSamples));
  if (/ride|trip|distance|duration/.test(q)) {
    const t = activeAnalysisTrip;
    return t ? t.title+' · '+t.distance.toFixed(1)+' km · '+Math.round(t.duration/60)+' min.' : 'Select a ride first.';
  }
  return 'Try asking about weekly distance, this ride, braking, fuel, the odometer or service history.';
}

const queryForm = document.getElementById('copilotQuery');
queryForm.onsubmit = event => {
  event.preventDefault();
  queryForm.querySelector('output').textContent = answerRideQuestion(queryForm.elements.question.value);
};
const compareSelect = document.getElementById('compareRide');
function refreshComparison() {
  compareSelect.replaceChildren(new Option('Compare with another ride',''));
  for (const trip of allTripsCache) {
    if (trip._id !== activeAnalysisTrip?._id) compareSelect.add(new Option(trip.title,trip._id));
  }
  document.getElementById('comparison').textContent = '';
  queryForm.reset();
  queryForm.querySelector('output').textContent = '';
}
compareSelect.onchange = async () => {
  const id = compareSelect.value;
  const output = document.getElementById('comparison');
  const first = activeAnalysisTrip;
  output.textContent = '';
  if (!id || !first) return;
  output.textContent = 'Loading samples…';
  try {
    const second = normalizeRide(await apiRequest('/api/trips/'+encodeURIComponent(id)));
    if (id !== compareSelect.value || first !== activeAnalysisTrip) return;
    output.textContent = [[first,completedSamples],[second,second.points]].map(([trip,points]) =>
      trip.title+' · '+trip.distance.toFixed(1)+' km · '+Math.round(trip.duration/60)+' min\n'+drivingSummary(rideSeries(points))
    ).join('\n\n');
  } catch { output.textContent = 'Could not load comparison. Select a ride to retry.'; }
};
