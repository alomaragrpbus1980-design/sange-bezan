window.SB_VERSION = '31 Dec 2026, 03:04';
// Login. The app itself (app.js) is loaded only after somebody has signed in.
(() => {
  const $ = i => document.getElementById(i), cfg = window.SB_CONFIG || {}, KEY = 'sb-auth';
  if (window.top !== window.self) { document.body.textContent = ''; return; } // never inside another site
  // New versions: taken at once when nobody is typing, otherwise a small button asks
  let touched = false, ready = false, away = 0, asked = 0;
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = true }, { capture: true });
  const idle = () => window.SB?.busy ? !SB.busy() : ![...document.querySelectorAll('#auth input')].some(i => i.value);
  const renew = () => { if (window.SB) { SB.keep?.(); SB.going = true } location.reload() };
  const newer = () => { ready = true; if (window.SB) SB.newer = true; if (!touched && idle()) renew(); else $('newv').hidden = false };
  $('newv').onclick = renew;
  let sw = null;
  const look = () => { asked = Date.now(); return sw ? sw.update() : Promise.reject() };
  if ('serviceWorker' in navigator && window.isSecureContext) {
    let old = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (old) newer(); old = navigator.serviceWorker.controller });
    navigator.serviceWorker.register('sw.js').then(r => { sw = r; asked = Date.now(); setInterval(() => look().catch(() => {}), 18e5) }).catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { away = Date.now(); return }
      if (ready && Date.now() - away > 3e4 && idle()) return renew();
      if (Date.now() - asked > 6e4) look().catch(() => {});
      touched = false; // just came back: a new version may come in now
    });
  }
  window.sbUpdate = async () => {
    if (ready) { renew(); return 'new' }
    try { const r = await look(); if (r.installing || r.waiting) { await new Promise(ok => setTimeout(ok, 15e3)); if (ready) renew(); return 'new' } return ready ? 'new' : 'same' } catch { return 'off' }
  };
  const show = (name, msg = '') => {
    $('app').hidden = $('lock').hidden = true; $('auth').hidden = false;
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
  const start = (user, fresh = false) => { // fresh: the password was typed just now, so the PIN is not asked again
    if (started) return; started = true;
    window.SB = { c, uid: user.id, email: user.email || '', asleep, fresh };
    $('auth').hidden = true; $('app').hidden = false;
    const load = () => {
      const s = document.createElement('script'); s.src = 'app.js';
      s.onerror = () => { started = false; show('in', 'The app could not load. Check the internet and open it again.') };
      document.body.append(s);
    };
    // One window at a time on one device, so two windows never write over each other. The newest one wins.
    if (!navigator.locks) return load();
    navigator.locks.request('sb-' + user.id, { steal: true }, () => { load(); return new Promise(() => {}) })
      .catch(() => { SB.off = true; SB.stop?.(); show('other') });
  };
  c.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && started) location.reload() });

  const say = e => {
    const k = e?.code || '', m = e?.message || '';
    if (k === 'invalid_credentials') return 'The email or the password is not right.';
    if (k === 'email_not_confirmed') return 'This account still waits for its email link. Open the email, then sign in.';
    if (k === 'user_already_exists' || k === 'email_exists') return 'This email already has an account. Sign in instead.';
    if (k === 'email_address_invalid' || k === 'validation_failed') return 'Check the email address.';
    if (k === 'email_address_not_authorized' || k === 'signup_disabled') return 'New accounts are not open yet. Tell the person who gave you this app.';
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
    if (error) throw error; $('l_p').value = ''; start(data.user, true);
  });
  form('fup', async () => {
    const p = $('u_p').value, email = $('u_e').value.trim(), no = t => { $('amsg').className = 'err'; $('amsg').textContent = t };
    if (p.length < 12) return no('Use at least 12 letters and numbers.');
    const { data, error } = await c.auth.signUp({ email, password: p, options: { emailRedirectTo: home } });
    if (error) throw error;
    if (data.session) { $('u_p').value = ''; return start(data.user, true) }
    if (data.user && !data.user.identities?.length) return no('This email already has an account. Sign in instead.');
    $('u_p').value = ''; $('l_e').value = email; show('in'); $('amsg').className = 'okm'; $('amsg').textContent = 'Almost ready. Open the link in the email we sent you, then sign in here.';
  });
  form('fforgot', async () => {
    const { error } = await c.auth.resetPasswordForEmail($('f_e').value.trim(), { redirectTo: home + '?reset=1' });
    if (error) throw error;
    show('in'); $('amsg').className = 'okm'; $('amsg').textContent = 'If this email has an account, a link is on its way. Open the link in this same browser. If nothing comes, tell the person who gave you this app.';
  });
  form('fnew', async () => {
    const p = $('n_p').value; if (p.length < 12) { $('amsg').className = 'err'; $('amsg').textContent = 'Use at least 12 letters and numbers.'; return }
    const { data, error } = await c.auth.updateUser({ password: p });
    if (error) throw error; $('n_p').value = ''; history.replaceState(null, '', home); start(data.user, true);
  });
  $('toforgot').onclick = () => { $('f_e').value = $('l_e').value; show('forgot') };
  $('toup').onclick = () => { $('u_e').value = $('l_e').value; show('up') };
  for (const b of document.querySelectorAll('[data-in]')) b.onclick = () => show('in');
  for (const b of document.querySelectorAll('[data-eye]')) b.onclick = () => { const i = $(b.dataset.eye), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show' };

  const u = saved();
  if (badLink) { history.replaceState(null, '', home); if (!u) return show('in', 'This link is old or already used. Ask for a new one.') }
  if (reset && !badLink) c.auth.getSession().then(({ data }) => { history.replaceState(null, '', home + '?reset=1'); data.session ? show('new') : show('in', 'Open the link in the same browser where you asked for it, or ask for a new one.') });
  else if (!u && new URLSearchParams(location.search).has('code')) c.auth.getSession().then(({ data }) => { history.replaceState(null, '', home); data.session ? start(data.session.user, true) : show('in', 'Your email is checked. Sign in now.') });
  else if (u) start(u); // works without internet too
  else show('in');
  try { if (!u && !reset && Object.keys(localStorage).some(k => /^u\.[^.]+\.sb\.(b|fp)\./.test(k))) $('left').hidden = false } catch {}
  $('here').onclick = () => location.reload();
})();
