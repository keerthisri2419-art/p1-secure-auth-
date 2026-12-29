const $ = s => document.querySelector(s);
let email = '';

function show() {
  const id = location.hash.slice(1);
  const form = document.getElementById(id)?.tagName === 'FORM' ? document.getElementById(id) : $('#login');
  document.querySelectorAll('form').forEach(f => (f.hidden = f !== form));
  $('#title').textContent = form.dataset.title;
  if (email) form.elements.email.value = email;
}
addEventListener('hashchange', () => { $('#msg').textContent = ''; show(); });
show();

async function post(url, data) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  return { ok: res.ok, ...(await res.json()) };
}
function go(view, message) {
  location.hash = view;
  setTimeout(() => ($('#msg').textContent = message), 50);
}

document.querySelectorAll('form').forEach(form => form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const r = await post('/api/auth/' + form.id, data);
    email = data.email;
    if (r.needsOtp) return go('verify', r.message);
    $('#msg').textContent = r.message;
    if (!r.ok) return;
    form.reset();
    if (form.id === 'login') location.href = 'dashboard.html';
    else go({ register: 'verify', verify: 'login', forgot: 'reset', reset: 'login' }[form.id], r.message);
  } catch {
    $('#msg').textContent = 'Cannot reach the server';
  } finally {
    button.disabled = false;
  }
}));

document.querySelectorAll('.resend').forEach(b => b.addEventListener('click', async () => {
  const form = b.closest('form');
  try {
    const r = await post('/api/auth/resend', { email: form.elements.email.value, purpose: form.id });
    $('#msg').textContent = r.message;
  } catch {
    $('#msg').textContent = 'Cannot reach the server';
  }
}));
