const $ = id => document.getElementById(id);
const say = t => ($('msg').textContent = t);
let email = '';

async function api(url, body) {
  const res = await fetch(url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.message), data);
  return data;
}
const show = id => { document.querySelectorAll('form').forEach(f => (f.hidden = f.id !== id)); };

document.querySelectorAll('form').forEach(form => form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  email = data.email || email;
  try {
    const r = await api('/api/auth/' + form.id, { ...data, email });
    say(r.message);
    if (form.id === 'login') location.href = 'dashboard.html';
    if (form.id === 'register') show('verify');
    if (form.id === 'forgot') show('reset');
    if (form.id === 'verify' || form.id === 'reset') setTimeout(() => (location.href = 'index.html'), 1500);
  } catch (err) {
    say(err.message);
    if (err.needOtp) show('verify');
  }
}));

if ($('profile')) {
  const line = (parent, tag, text) => parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
  api('/api/me').then(async u => {
    line($('profile'), 'p', `Welcome, ${u.name}`);
    line($('profile'), 'p', `Email: ${u.email}`);
    line($('profile'), 'p', `Role: ${u.role}`);
    line($('profile'), 'p', `Active sessions: ${u.sessions}`);
    if (u.role === 'admin') {
      $('admin').hidden = false;
      (await api('/api/admin/users')).forEach(x => line($('users'), 'li', `${x.name}, ${x.email} (${x.role})`));
    }
  }).catch(() => (location.href = 'index.html'));
  const logout = all => api('/api/logout', { all }).finally(() => (location.href = 'index.html'));
  $('logout').onclick = () => logout(false);
  $('logoutAll').onclick = () => logout(true);
}
