const form = document.querySelector('#evidence-form');
const target = form.elements.namedItem('target');
const button = form.querySelector('button');
const status = document.querySelector('#intake-status');
const query = new URLSearchParams(location.search);
const selected = query.get('record') + ':' + query.get('claim');
if ([...target.options].some(option => option.value === selected)) target.value = selected;
if (query.get('reason') === 'rights') {
  target.value = 'publication:rights';
  form.elements.namedItem('reason').value = 'rights';
}

async function openIntake() {
  try {
    const response = await fetch('/api/intake', { cache: 'no-store' });
    if (!response.ok) return;
    const {siteKey} = await response.json();
    if (!siteKey) return;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      document.querySelector('#intake-fields').disabled = false;
      status.textContent = 'Intake is open. Complete the security check to submit evidence.';
      let sending = false;
      let token = '';
      const widget = turnstile.render('#captcha', {
        sitekey: siteKey, action: 'submit-evidence',
        callback(responseToken) { token = responseToken; button.disabled = sending; },
        'expired-callback'() { token = ''; button.disabled = true; },
        'error-callback'() { token = ''; button.disabled = true; status.textContent = 'The security check is unavailable. Please reload to retry.'; },
      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending || !token) return;
        sending = true;
        button.disabled = true;
        const fields = Object.fromEntries(['target', 'reason', 'url', 'note'].map(name => [name, form.elements.namedItem(name).value]));
        try {
          const result = await fetch('/api/intake', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({...fields, token}),
          });
          const data = await result.json();
          status.textContent = data.message;
          if (result.ok) form.reset();
        } catch {
          status.textContent = 'Intake is temporarily unavailable. Your submission could not be confirmed.';
        } finally {
          sending = false;
          token = '';
          turnstile.reset(widget);
        }
      });
    };
    script.onerror = () => { status.textContent = 'The security check is unavailable. Please reload to retry.'; };
    document.head.append(script);
  } catch {}
}
openIntake();
