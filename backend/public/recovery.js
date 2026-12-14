// Save completed, unsynced rides only with explicit device-storage consent.
async function rideStore(mode, action) {
  const db = await new Promise((resolve,reject)=>{
    const open = indexedDB.open('rhody-recovery',1);
    open.onupgradeneeded = () => open.result.createObjectStore('rides');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx = db.transaction('rides',mode);
      const operation = action(tx.objectStore('rides'));
      tx.oncomplete = () => resolve(operation.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
async function recoverRides() {
  const id = currentAuthUser?.id;
  const panel = document.getElementById('recovered');
  panel.replaceChildren();
  if (!id) return;
  const range = IDBKeyRange.bound([id], [id,[]]);
  const pending = await rideStore('readonly', store => store.getAll(range)).catch(()=>[]);
  if (id !== currentAuthUser?.id) return;
  for (const ride of pending) {
    const row = document.createElement('div');
    row.textContent = ride.trip.title+' · unsynced ';
    const retry = document.createElement('button');
    retry.textContent = 'Retry upload';
    retry.className = 'text-cyan-300 p-2';
    const discard = document.createElement('button');
    discard.textContent = 'Delete local copy';
    discard.className = 'text-rose-300 p-2';
    async function finish(upload) {
      if (currentAuthUser?.id !== id || isTripRecording) return showToast('Finish recording first.', 'info');
      if (!upload && !confirm('Delete this local ride permanently?')) return;
      retry.disabled = discard.disabled = true;
      try {
        if (upload) await apiRequest('/api/trips/sync',{ method:'POST',body:JSON.stringify(ride) });
        await rideStore('readwrite',store=>store.delete([id,ride.trip._id]));
        row.remove();
        if (upload && currentAuthUser?.id === id) refreshRealTrips();
      } catch {
        retry.disabled = discard.disabled = false;
        showToast('Could not finish. Local copy retained.', 'error');
      }
    }
    retry.onclick = () => finish(true);
    discard.onclick = () => finish(false);
    row.append(retry,discard);
    panel.append(row);
  }
}
