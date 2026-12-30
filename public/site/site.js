(function () {
  'use strict';
  var C = window.HANCE_CONFIG || {};

  // contact links
  document.querySelectorAll('[data-contact]').forEach(function (a) {
    if (C.CONTACT_EMAIL) { a.href = 'mailto:' + C.CONTACT_EMAIL; a.textContent = C.CONTACT_EMAIL; }
    else { a.style.display = 'none'; }
  });
  // pricing switch
  if (C.SHOW_PRICING === false) {
    document.querySelectorAll('[data-pricing]').forEach(function (el) { el.style.display = 'none'; });
  }

  var form = document.getElementById('wl');
  if (!form) return;
  var btn = document.getElementById('wlbtn');
  var msg = document.getElementById('wlmsg');
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function say(text, ok) { msg.textContent = text; msg.style.color = ok ? '#1c7c3a' : '#d70015'; }
  function thanks() {
    form.innerHTML = '<div class="eye" style="color:#9a6a4a">You are on the list</div>' +
      '<h2 class="h" style="font-size:34px">Thank you.<span>We will be in touch.</span></h2>' +
      '<p class="sub" style="margin:0">We will email you as soon as spots open.</p>';
  }
  function configured() {
    return C.SUPABASE_URL && C.SUPABASE_KEY && !/YOUR-/.test(C.SUPABASE_URL + C.SUPABASE_KEY);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    if (f.company.value) { thanks(); return; }            // honeypot: bots fill the hidden field, people never see it
    var name = f.name.value.trim(), email = f.email.value.trim();
    if (!name) { say('Please enter your name.', false); f.name.focus(); return; }
    if (!EMAIL.test(email) || email.length > 254) { say('Please enter a valid email address.', false); f.email.focus(); return; }
    if (!configured()) { say('Sign-ups are not connected yet. Please try again soon.', false); return; }

    var payload = {
      name: name.slice(0, 120),
      email: email,
      store_url: f.store_url.value.trim().slice(0, 300) || null,
      interest: f.interest.value || null
    };
    var headers = { 'Content-Type': 'application/json', 'apikey': C.SUPABASE_KEY, 'Prefer': 'return=minimal' };
    if (/^eyJ/.test(C.SUPABASE_KEY)) headers['Authorization'] = 'Bearer ' + C.SUPABASE_KEY;   // legacy JWT-style keys only

    btn.disabled = true; say('Sending…', true);
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 12000);
    fetch(C.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/waitlist', {
      method: 'POST', headers: headers, body: JSON.stringify(payload), signal: ctl.signal
    }).then(function (r) {
      clearTimeout(timer);
      // 201 = added. 409 = that email is already on the list; we say the same thing so the form can't be used to look people up.
      if (r.status === 201 || r.status === 204 || r.status === 409) { thanks(); return; }
      btn.disabled = false;
      say(r.status === 400 ? 'Please check your details and try again.' : 'Something went wrong. Please try again in a moment.', false);
    }).catch(function () {
      clearTimeout(timer); btn.disabled = false;
      say('We could not reach the server. Check your connection and try again.', false);
    });
  });
})();
