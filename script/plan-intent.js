/* Carry an explicit pass choice through authentication, never through payment. */
(() => {
  const names = Object.freeze({
    pro_monthly: 'Exam Pass',
    pro_yearly: 'Year Pass',
    pro_lifetime: 'Degree Pass'
  });
  const key = 'cleandoc_google_plan';
  const valid = id => typeof id === 'string' && Object.hasOwn(names, id);
  const selected = () => {
    const id = new URLSearchParams(location.search).get('plan');
    return valid(id) ? id : null;
  };
  const pricingUrl = (id, onboarding = false) => {
    const params = new URLSearchParams();
    if (valid(id)) params.set('plan', id);
    if (onboarding) params.set('onboarding', 'true');
    return '/pricing' + (params.size ? '?' + params : '');
  };
  function consumeGooglePlan() {
    try {
      const raw = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      const intent = JSON.parse(raw);
      return intent && valid(intent.id) && intent.expires > Date.now() ? intent.id : null;
    } catch { return null; }
  }
  window.cleanDocPlanIntent = {selected, pricingUrl, consumeGooglePlan};
  document.addEventListener('DOMContentLoaded', () => {
    const id = selected();
    if (!id) return;
    const note = document.querySelector('[data-selected-pass-note]');
    if (note) {
      note.textContent = names[id] + ' selected. Review your pass after signing in; you won’t be charged yet.';
      note.hidden = false;
    }
    document.querySelectorAll('[data-plan-auth-link]').forEach(link => {
      const url = new URL(link.href);
      url.searchParams.set('plan', id);
      link.href = url.pathname + url.search;
    });
    const google = document.querySelector('.google-auth-btn');
    if (google) google.addEventListener('click', () => {
      try { sessionStorage.setItem(key, JSON.stringify({id, expires: Date.now() + 15 * 60 * 1000})); }
      catch { /* Auth still works if storage is blocked. */ }
    });
  });
})();
