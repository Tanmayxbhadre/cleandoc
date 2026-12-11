/**
 * CleanDoc Global Site Navigation & Mobile Drawer
 * Provides responsive hamburger toggle, accessible keyboard handling,
 * and authenticated user state updates across all public pages.
 */
(function() {
  function initNav() {
    const hamburger = document.getElementById('hamburger-toggle');
    const drawer = document.getElementById('mobile-nav-drawer');

    if (hamburger && drawer) {
      hamburger.addEventListener('click', function(e) {
        e.stopPropagation();
        const isOpen = drawer.classList.toggle('open');
        hamburger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });

      // Close on link click
      drawer.querySelectorAll('a').forEach(function(link) {
        link.addEventListener('click', function() {
          drawer.classList.remove('open');
          hamburger.setAttribute('aria-expanded', 'false');
        });
      });

      // Close when clicking outside
      document.addEventListener('click', function(e) {
        if (drawer.classList.contains('open') && !drawer.contains(e.target) && !hamburger.contains(e.target)) {
          drawer.classList.remove('open');
          hamburger.setAttribute('aria-expanded', 'false');
        }
      });

      // Close on Escape key
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && drawer.classList.contains('open')) {
          drawer.classList.remove('open');
          hamburger.setAttribute('aria-expanded', 'false');
          hamburger.focus();
        }
      });
    }

    // Check login state to update headers for logged-in students
    try {
      const token = localStorage.getItem('cleanDocToken');
      if (token) {
        const authLinks = document.querySelectorAll('.nav-login, #home-nav-auth, #mobile-nav-auth, #nav-auth-link');
        authLinks.forEach(function(el) {
          el.textContent = 'Dashboard';
          el.href = '/dashboard';
        });

        const ctaBtns = document.querySelectorAll('#home-nav-cta, #mobile-nav-cta, #nav-cta-btn');
        ctaBtns.forEach(function(el) {
          if (el.tagName.toLowerCase() === 'a') {
            el.textContent = 'My Files →';
            el.href = '/dashboard';
          }
        });
      }
    } catch (e) {
      // LocalStorage access may be restricted
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNav);
  } else {
    initNav();
  }
})();
