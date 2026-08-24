window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("forgotForm");
  const emailInput = document.getElementById("email");
  const errorMsg = document.getElementById("errorMsg");
  const submitBtn = document.getElementById("submitBtn");

  // Check URL params for prefilled email
  const urlParams = new URLSearchParams(window.location.search);
  const emailParam = urlParams.get("email");
  if (emailParam && emailInput) {
    emailInput.value = emailParam.trim();
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
  }

  function showError(msg) {
    if (!errorMsg) return;
    errorMsg.className = "error-box";
    errorMsg.setAttribute("role", "alert");
    errorMsg.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>${msg}</span>`;
    if (emailInput) emailInput.classList.add("input-error");
  }

  function clearErrors() {
    if (errorMsg) {
      errorMsg.textContent = "";
      errorMsg.className = "";
      errorMsg.removeAttribute("role");
    }
    if (emailInput) emailInput.classList.remove("input-error");
  }

  function renderSuccessState(sentEmail, devLink) {
    clearErrors();
    const card = document.querySelector(".auth-card");
    if (!card) return;

    const devLinkHtml = devLink ? `
      <div style="margin-top:1rem;padding:0.75rem;background:rgba(99,102,241,0.1);border:1px solid rgba(99,102,241,0.25);border-radius:8px;text-align:center;">
        <p style="font-size:0.75rem;color:#818cf8;margin-bottom:0.4rem;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Development Quick Access</p>
        <a href="${devLink}" style="display:inline-block;padding:0.45rem 0.9rem;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-size:0.8125rem;font-weight:500;">
          Open Password Reset Form &rarr;
        </a>
      </div>
    ` : "";

    card.innerHTML = `
      <div class="compact-brand">
        <img src="assets/cleandoc-logo-v3.svg" alt="CleanDoc Logo" class="card-logo">
        <span class="card-brand-name">CleanDoc</span>
      </div>
      <div class="auth-header" style="margin-bottom:1.25rem;">
        <div style="width:48px;height:48px;border-radius:50%;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.25);color:#34d399;display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        </div>
        <h2 style="font-size:1.35rem;margin-bottom:0.5rem;">Check your email</h2>
        <p class="tagline" style="color:#d1d5db;margin-bottom:0.5rem;">
          If an account exists with <strong>${escapeHtml(sentEmail)}</strong>, we've sent you a password reset link.
        </p>
        <p style="font-size:0.8125rem;color:#9ca3af;line-height:1.5;">
          Please check your inbox and spam folder. The link is valid for 1 hour.
        </p>
      </div>

      ${devLinkHtml}

      <div style="margin-top:1.5rem;display:flex;flex-direction:column;gap:0.75rem;">
        <button type="button" id="resendBtn" class="google-auth-btn" style="margin:0;min-height:40px;font-size:0.875rem;justify-content:center;background:#11141b;color:#d1d5db;border:1px solid rgba(255,255,255,0.1);border-radius:8px;cursor:pointer;padding:0.6rem 1rem;">
          Didn't receive the email? Send again
        </button>
        <a href="login.html" style="display:block;text-align:center;padding:0.65rem;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none;font-weight:500;font-size:0.9375rem;">
          Back to Login
        </a>
      </div>

      <div id="resendMsg" aria-live="polite" style="margin-top:0.75rem;font-size:0.8125rem;text-align:center;"></div>
    `;

    const resendBtn = document.getElementById("resendBtn");
    const resendMsg = document.getElementById("resendMsg");
    let cooldown = 0;
    let cooldownTimer = null;

    if (resendBtn) {
      resendBtn.addEventListener("click", async () => {
        if (cooldown > 0) return;
        resendBtn.disabled = true;
        resendBtn.textContent = "Sending...";

        try {
          const res = await fetch("/api/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: sentEmail })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.message || "Unable to resend reset link.");

          if (resendMsg) {
            resendMsg.style.color = "#34d399";
            resendMsg.textContent = "Reset link resent! Please check your inbox.";
          }

          cooldown = 30;
          cooldownTimer = setInterval(() => {
            cooldown--;
            if (cooldown > 0) {
              resendBtn.textContent = `Resend in ${cooldown}s`;
            } else {
              clearInterval(cooldownTimer);
              resendBtn.disabled = false;
              resendBtn.textContent = "Didn't receive the email? Send again";
            }
          }, 1000);
        } catch (err) {
          if (resendMsg) {
            resendMsg.style.color = "#f87171";
            resendMsg.textContent = err.message || "Unable to resend. Please try again later.";
          }
          resendBtn.disabled = false;
          resendBtn.textContent = "Didn't receive the email? Send again";
        }
      });
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  if (emailInput) emailInput.addEventListener("input", clearErrors);

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    clearErrors();

    if (!email) {
      showError("Please enter your email address.");
      return;
    }

    if (!isValidEmail(email)) {
      showError("Please enter a valid email address.");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Sending...`;

    try {
      const response = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });

      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Unable to send the reset link. Please try again.");
      }

      renderSuccessState(email, data.dev_link);
    } catch (error) {
      showError(error.message || "Unable to send the reset link. Please try again.");
      submitBtn.disabled = false;
      submitBtn.textContent = "Send Reset Link";
    }
  });
});

