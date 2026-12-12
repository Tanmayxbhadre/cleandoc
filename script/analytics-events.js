/**
 * CleanDoc Privacy-First Conversion Analytics & Experiments Harness
 * Seamlessly tracks funnel events across Simple Analytics & Google Analytics
 */
(function() {
  'use strict';

  window.CleanDocAnalytics = {
    /**
     * Dispatch an event to both Simple Analytics and Google Analytics
     */
    track: function(eventName, params = {}) {
      // 1. Simple Analytics
      if (typeof window.sa_event === 'function') {
        try {
          window.sa_event(eventName, params);
        } catch (e) {}
      }

      // 2. Google Analytics (gtag)
      if (typeof window.gtag === 'function') {
        try {
          window.gtag('event', eventName, params);
        } catch (e) {}
      }

      // 3. Optional Console Debugger
      if (window.location.search.includes('debug_analytics=true')) {
        console.log(`[CleanDoc Analytics] ${eventName}`, params);
      }
    },

    /**
     * A/B Experiment Assignment & Exposure Tracking
     */
    getExperimentVariant: function(experimentName, variants = ['A', 'B']) {
      const storageKey = `cleandoc_exp_${experimentName}`;
      let variant = '';
      try {
        variant = localStorage.getItem(storageKey);
      } catch (e) {}

      if (!variant || !variants.includes(variant)) {
        variant = variants[Math.floor(Math.random() * variants.length)];
        try {
          localStorage.setItem(storageKey, variant);
        } catch (e) {}
      }

      this.track(`exp_exposure_${experimentName}`, { variant });
      return variant;
    }
  };

  // Auto-track declarative clicks: [data-track="event_name"]
  document.addEventListener('click', function(e) {
    const el = e.target instanceof Element ? e.target.closest('[data-track]') : null;
    if (el) {
      const eventName = el.getAttribute('data-track');
      const plan = el.getAttribute('data-plan');
      const params = { pathname: window.location.pathname };
      if (['pro_monthly', 'pro_yearly', 'pro_lifetime'].includes(plan)) params.plan = plan;
      window.CleanDocAnalytics.track(eventName, params);
    }
  }, { passive: true });
})();
