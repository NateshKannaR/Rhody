const groupPanel = document.getElementById('groupRide');
const groupPath = '/api/v1/groups';
let groupId, groupTimer;
function resetGroup() {
  clearInterval(groupTimer);
  groupId = null;
  groupPanel.querySelector('output').replaceChildren();
  groupPanel.querySelector('form').hidden = false;
}
function groupButton(label, handler) {
  const button = document.createElement('button');
  button.textContent = label;
  button.className = 'text-cyan-300 p-2 underline';
  button.onclick = handler;
  return button;
}
async function groupAction(action, options={}) {
  const id = groupId;
  try {
    await apiRequest(groupPath+'/'+id, {method:'POST',body:JSON.stringify({action,...options})});
    if (groupId !== id) return;
    if (['leave','end'].includes(action)) {
      sessionStorage.removeItem(accountStorageKey('ride_group'));
      resetGroup();
    } else refreshGroup();
  } catch (e) { showToast(e.message,'error'); }
}
async function refreshGroup() {
  const id = groupId;
  if (!id) return;
  const output = groupPanel.querySelector('output');
  try {
    const group = await apiRequest(groupPath+'/'+id);
    if (id !== groupId) return;
    output.replaceChildren();
    const line = text => {
      const item = document.createElement('p');
      item.textContent = text;
      output.append(item);
      return item;
    };
    if (group.pending) line('Waiting for host approval.');
    else {
      line('Meet at '+group.meeting+' · expires '+new Date(group.expiresAt).toLocaleTimeString());
      line('Invite code · '+id);
      for (const member of group.members) {
        const p = member.position;
        const row = line(member.name+' · '+(p ? p.totalDistanceKm.toFixed(1)+' km · '+new Date(p.fixTimestamp).toLocaleTimeString() :
          member.sharing ? 'No current GPS update' : member.approved ? 'Private' : 'Requested'));
        if (p) {
          const map = document.createElement('a');
          map.textContent = ' View fix ↗';
          map.href = 'https://www.google.com/maps?q='+p.latitude+','+p.longitude;
          map.target = '_blank';
          map.rel = 'noreferrer';
          row.append(map);
        }
        if (!member.approved) row.append(groupButton('Approve',()=>groupAction('approve',{target:member.id})));
      }
      output.append(groupButton('Share current ride',()=>isTripRecording ?
        groupAction('share',{ride:activeTripId}) : showToast('Start recording before sharing.','info')),
        groupButton('Stop sharing',()=>groupAction('share',{ride:null})));
    }
    output.append(groupButton(group.owner?'End for everyone':'Leave',()=>groupAction(group.owner?'end':'leave')));
  } catch (e) {
    if (groupId !== id) return;
    if (e.status === 404) resetGroup();
    else output.textContent = 'Updates unavailable. Retrying…';
  }
}
function openGroup(id) {
  resetGroup();
  if (!id) return;
  groupId = id;
  sessionStorage.setItem(accountStorageKey('ride_group'),id);
  groupPanel.querySelector('form').hidden = true;
  refreshGroup();
  groupTimer = setInterval(()=>{ if (!document.hidden && currentView==='parenting') refreshGroup(); },10000);
}
groupPanel.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  const value = event.target.elements.valueText.value.trim();
  try {
    if (event.submitter.value === 'create') {
      const group = await apiRequest(groupPath,{method:'POST',body:JSON.stringify({meeting:value})});
      openGroup(group.id);
    } else {
      if (!/^[a-f0-9-]{36}$/.test(value)) return showToast('Enter a group invite code.','error');
      await apiRequest(groupPath+'/'+value,{method:'POST',body:JSON.stringify({action:'join'})});
      openGroup(value);
    }
    event.target.reset();
  } catch (e) { showToast(e.message,'error'); }
};
