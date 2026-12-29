const $ = s => document.querySelector(s);

async function api(url, method = 'GET', body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (res.status === 401) { location.href = '/'; throw new Error('Please log in'); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}
const item = t => Object.assign(document.createElement('li'), { textContent: t });
const report = e => ($('#msg').textContent = e.message);

async function load() {
  const me = await api('/api/me');
  $('#hello').textContent = 'Welcome, ' + me.name;
  $('#info').textContent = `${me.email} (role: ${me.role})`;
  $('#sessions').replaceChildren(...me.sessions.map(s =>
    item(`${s.current ? 'This device: ' : ''}${s.device} | IP ${s.ip} | ${new Date(s.created).toLocaleString()}`)));
  if (me.role !== 'admin') return;
  $('#admin').hidden = false;
  const users = await api('/api/admin/users');
  $('#users').replaceChildren(...users.map(u => {
    const li = item(`${u.name} | ${u.email} | ${u.role}${u.verified ? '' : ' (not verified)'} `);
    if (u.email !== me.email) {
      const b = document.createElement('button');
      const role = u.role === 'admin' ? 'user' : 'admin';
      b.textContent = 'Make ' + role;
      b.onclick = () => api('/api/admin/users/' + u._id, 'PATCH', { role }).then(load).catch(report);
      li.append(b);
    }
    return li;
  }));
}
for (const [id, url] of [['#logout', '/api/logout'], ['#logoutAll', '/api/logout-all']])
  $(id).onclick = () => api(url, 'POST').then(() => (location.href = '/')).catch(report);
load().catch(report);
