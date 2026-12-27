// Login. The app itself (app.js) is loaded only after somebody has signed in.
(() => {
  const $ = i => document.getElementById(i), cfg = window.SB_CONFIG || {}, KEY = 'sb-auth';
  if (window.top !== window.self) { document.body.textContent = ''; return; } // never inside another site
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  const show = (name, msg = '') => {
    $('app').hidden = true; $('auth').hidden = false;
    for (const f of document.querySelectorAll('#auth form, #auth [data-view]')) f.hidden = f.dataset.view !== name;
    $('amsg').textContent = msg; $('amsg').className = 'err';
  };
  if (!cfg.url || !cfg.key) return show('off');

  const home = location.origin + location.pathname;
  const reset = new URLSearchParams(location.search).has('reset');
  const badLink = /error_code=|error=/.test(location.hash + location.search);
  const c = window.supabase.createClient(cfg.url, cfg.key, { auth: { flowType: 'pkce', storageKey: KEY }, db: { timeout: 25000 } });
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY))?.user || null } catch { return null } };
  // No answer from the online service while this site itself answers: the free project is paused
  const asleep = async e => {
    if (e?.status === 540) return true;
    if (!(e?.name === 'AuthRetryableFetchError' || /fetch|network|load failed/i.test((e?.message || '') + (e?.details || '')))) return false;
    try { return (await fetch('ping.txt?' + Date.now(), { cache: 'no-store' })).ok } catch { return false }
  };
  let started = false;
  const start = user => {
    if (started) return; started = true;
    window.SB = { c, uid: user.id, email: user.email || '', asleep };
    $('auth').hidden = true; $('app').hidden = false;
    const s = document.createElement('script'); s.src = 'app.js';
    s.onerror = () => { started = false; show('in', 'The app could not load. Check the internet and open it again.') };
    document.body.append(s);
  };
  c.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && started) location.reload() });

  const say = e => {
    const k = e?.code || '', m = e?.message || '';
    if (k === 'invalid_credentials') return 'The email or the password is not right.';
    if (k === 'over_request_rate_limit' || k === 'over_email_send_rate_limit' || e?.status === 429) return 'Too many tries. Wait a few minutes and try again.';
    if (k === 'weak_password') return 'This password is too easy. Use at least 12 letters and numbers.';
    if (k === 'same_password') return 'This is already your password. Choose a new one.';
    if (e?.name === 'AuthRetryableFetchError' || /fetch|network/i.test(m)) return 'No connection. Check the internet and try again.';
    return 'It did not work. Try again in a minute.';
  };
  const form = (id, fn) => $(id).addEventListener('submit', async e => {
    e.preventDefault(); const b = e.submitter || $(id).querySelector('.pri'); b.disabled = true; $('amsg').textContent = ''; $('asleep').hidden = true;
    try { await fn() } catch (x) { $('amsg').className = 'err'; $('asleep').hidden = !await asleep(x); $('amsg').textContent = $('asleep').hidden ? say(x) : '' }
    b.disabled = false;
  });
  form('fin', async () => {
    const { data, error } = await c.auth.signInWithPassword({ email: $('l_e').value.trim(), password: $('l_p').value });
    if (error) throw error; $('l_p').value = ''; start(data.user);
  });
  form('fforgot', async () => {
    const { error } = await c.auth.resetPasswordForEmail($('f_e').value.trim(), { redirectTo: home + '?reset=1' });
    if (error) throw error;
    show('in'); $('amsg').className = 'okm'; $('amsg').textContent = 'If this email has an account, a link is on its way. Open the link in this same browser.';
  });
  form('fnew', async () => {
    const p = $('n_p').value; if (p.length < 12) { $('amsg').className = 'err'; $('amsg').textContent = 'Use at least 12 letters and numbers.'; return }
    const { data, error } = await c.auth.updateUser({ password: p });
    if (error) throw error; $('n_p').value = ''; history.replaceState(null, '', home); start(data.user);
  });
  $('toforgot').onclick = () => { $('f_e').value = $('l_e').value; show('forgot') };
  $('tologin').onclick = () => show('in');
  for (const b of document.querySelectorAll('[data-eye]')) b.onclick = () => { const i = $(b.dataset.eye), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show' };

  const u = saved();
  if (badLink) { history.replaceState(null, '', home); if (!u) return show('in', 'This link is old or already used. Ask for a new one.') }
  if (reset && !badLink) c.auth.getSession().then(({ data }) => { history.replaceState(null, '', home + '?reset=1'); data.session ? show('new') : show('in', 'Open the link in the same browser where you asked for it, or ask for a new one.') });
  else if (u) start(u); // works without internet too
  else show('in');
})();
