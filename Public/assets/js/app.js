// ===== Auto Year =====
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setStatus(el, kind, html) {
  if (!el) return;
  const cls =
    kind === 'success'
      ? 'alert alert-success py-2 px-3 mb-0'
      : kind === 'error'
        ? 'alert alert-danger py-2 px-3 mb-0'
        : 'alert alert-info py-2 px-3 mb-0';
  el.innerHTML = `<div class="${cls}" role="status">${html}</div>`;
}

/* -------------------- Quote form -------------------- */
document.getElementById('quoteForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = document.getElementById('formMsg');
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalLabel = submitBtn ? submitBtn.innerHTML : '';

  const data = Object.fromEntries(new FormData(form).entries());
  data.consent = Boolean(form.consent?.checked);

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';
  }
  setStatus(msg, 'info', 'Submitting your quote request...');

  try {
    const r = await fetch('/api/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const out = await r.json().catch(() => ({}));
    if (r.ok && out.ok) {
      setStatus(
        msg,
        'success',
        `Quote submitted successfully! Reference ID: <strong>${escapeHtml(out.id)}</strong>`
      );
      form.reset();
    } else {
      const errText =
        out.message || (Array.isArray(out.errors) ? out.errors.join(', ') : 'Unable to submit quote.');
      setStatus(msg, 'error', escapeHtml(errText));
    }
  } catch {
    setStatus(msg, 'error', 'Network error. Please try again in a moment.');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalLabel;
    }
  }
});

/* -------------------- Contact form -------------------- */
document.getElementById('contactForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = document.getElementById('contactMsg');
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalLabel = submitBtn ? submitBtn.innerHTML : '';

  const data = Object.fromEntries(new FormData(form).entries());

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
  }
  setStatus(msg, 'info', 'Sending your message...');

  try {
    const r = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const out = await r.json().catch(() => ({}));
    if (r.ok && out.ok) {
      setStatus(msg, 'success', escapeHtml(out.message || 'Your message has been sent. Thank you!'));
      form.reset();
    } else {
      setStatus(msg, 'error', escapeHtml(out.message || 'Unable to send message. Please try again.'));
    }
  } catch {
    setStatus(msg, 'error', 'Network error. Please try again or email us directly.');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalLabel;
    }
  }
});

/* -------------------- Tracking -------------------- */
document.querySelectorAll('form[data-result]').forEach((form) => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawId = new FormData(form).get('trackingId');
    const id = String(rawId || '').trim();
    const resSel = form.getAttribute('data-result');
    const sumSel = form.getAttribute('data-summary');
    const resEl = resSel ? document.querySelector(resSel) : null;
    const sumEl = sumSel ? document.querySelector(sumSel) : null;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalLabel = submitBtn ? submitBtn.innerHTML : '';

    if (!resEl) return;
    if (!id) {
      if (sumEl) sumEl.textContent = '';
      resEl.innerHTML = '<li class="track-empty">Please enter a valid tracking ID.</li>';
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Tracking...';
    }
    resEl.innerHTML = '<li class="track-empty">Looking up shipment...</li>';
    if (sumEl) sumEl.textContent = '';

    try {
      const r = await fetch(`/api/track/${encodeURIComponent(id)}`);
      const out = await r.json().catch(() => ({}));
      if (!r.ok || !out.ok) {
        resEl.innerHTML =
          '<li class="track-empty text-danger">Tracking ID not found. Please double-check and try again.</li>';
        return;
      }

      const d = out.data || {};
      if (out.stale) {
        fetch(`/api/track/${encodeURIComponent(id)}/nudge`, { method: 'POST' }).catch(() => {});
      }

      if (sumEl) {
        const parts = [
          d.origin && d.destination ? `${d.origin} → ${d.destination}` : '',
          d.cargo ? `Cargo: ${d.cargo}` : '',
          d.driver ? `Driver: ${d.driver}` : '',
        ].filter(Boolean);
        sumEl.textContent = parts.join(' • ');
      }

      const cp = (d.checkpoints || []).slice().sort((a, b) => new Date(a.at) - new Date(b.at));
      if (!cp.length) {
        resEl.innerHTML = '<li class="track-empty">Shipment found. No checkpoints logged yet.</li>';
        return;
      }

      resEl.innerHTML = cp
        .map(
          (s) =>
            `<li class="track-step"><span class="track-time">${escapeHtml(
              new Date(s.at).toLocaleString()
            )}</span><span class="track-text">${escapeHtml(s.text)}</span></li>`
        )
        .join('');
    } catch {
      resEl.innerHTML =
        '<li class="track-empty text-danger">Could not fetch tracking info. Please try again.</li>';
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalLabel;
      }
    }
  });
});

/* -------------------- Worker Login Modal -------------------- */
(function () {
  const openBtns = document.querySelectorAll('[data-open-login]');
  const scrim = document.getElementById('loginScrim');
  const modal = document.getElementById('loginModal');
  const closeBtn = modal?.querySelector('[data-close-login]');
  if (!openBtns.length || !scrim || !modal) return;

  function open() {
    scrim.hidden = false;
    modal.hidden = false;
    document.body.classList.add('no-scroll');
  }
  function close() {
    scrim.hidden = true;
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
  }
  openBtns.forEach((b) => b.addEventListener('click', open));
  scrim.addEventListener('click', close);
  closeBtn?.addEventListener('click', close);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
})();
