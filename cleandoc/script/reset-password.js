window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("resetForm");
  const passwordInput = document.getElementById("password");
  const confirmPasswordInput = document.getElementById("confirmPassword");
  const errorMsg = document.getElementById("errorMsg");
  const resetBtn = document.getElementById("resetBtn");
  const togglePasswordBtn = document.getElementById("togglePassword");

  function getResetParams() {
    // 1. Check URL query parameters (?token=... or ?access_token=... or ?token_hash=... or ?code=...)
    const urlParams = new URLSearchParams(window.location.search);
    let token = urlParams.get("token") || urlParams.get("access_token") || urlParams.get("token_hash") || urlParams.get("code");
    let errorDesc = urlParams.get("error_description") || urlParams.get("error");

    // 2. Check URL hash parameters (#access_token=...&type=recovery or #error=... from Supabase Auth email redirect)
    if (window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      if (!token) {
        token = hashParams.get("access_token") || hashParams.get("token") || hashParams.get("token_hash") || hashParams.get("code");
      }
      if (!errorDesc) {
        errorDesc = hashParams.get("error_description") || hashParams.get("error");
      }
    }

    return {
      token: token ? token.trim() : "",
      errorDesc: errorDesc ? decodeURIComponent(errorDesc.replace(/\+/g, " ")) : ""
    };
  }

  const { token, errorDesc } = getResetParams();

  function showInvalidTokenState(customMessage = "") {
    const card = document.querySelector(".auth-card");
    if (!card) return;

    const descText = customMessage || "This password reset link is invalid or has expired.";

    card.innerHTML = `
      <div class="compact-brand">
        <img src="assets/cleandoc-logo-v3.svg" alt="CleanDoc Logo" class="card-logo">
        <span class="card-brand-name">CleanDoc</span>
      </div>
      <div class="auth-header" style="margin-bottom:1.5rem;">
        <div style="width:48px;height:48px;border-radius:50%;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.25);color:#f87171;display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </div>
        <h2 style="font-size:1.25rem;margin-bottom:0.5rem;color:#f9fafb;">Invalid or Expired Link</h2>
        <p class="tagline" style="color:#d1d5db;margin-bottom:0.35rem;">
          ${descText}
        </p>
        <p style="font-size:0.8125rem;color:#9ca3af;line-height:1.5;">
          Please request a new password reset link.
        </p>
      </div>

      <div style="margin-top:1.5rem;display:flex;flex-direction:column;gap:0.75rem;">
        <a href="forgot-password.html" style="display:block;text-align:center;padding:0.65rem 1.25rem;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none;font-weight:500;font-size:0.9375rem;">
          Request New Link
        </a>
        <a href="login.html" style="display:block;text-align:center;padding:0.65rem;background:transparent;color:#9ca3af;text-decoration:none;font-weight:500;font-size:0.875rem;">
          Back to Login
        </a>
      </div>
    `;
  }

  function showSuccessState() {
    const card = document.querySelector(".auth-card");
    if (!card) return;

    card.innerHTML = `
      <div class="compact-brand">
        <img src="assets/cleandoc-logo-v3.svg" alt="CleanDoc Logo" class="card-logo">
        <span class="card-brand-name">CleanDoc</span>
      </div>
      <div class="auth-header" style="margin-bottom:1.5rem;">
        <div style="width:48px;height:48px;border-radius:50%;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.25);color:#34d399;display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <h2 style="font-size:1.25rem;margin-bottom:0.5rem;color:#f9fafb;">Password updated successfully.</h2>
        <p class="tagline" style="color:#d1d5db;margin-bottom:0.35rem;">
          Your password has been changed. You can now log in with your new password.
        </p>
        <p style="font-size:0.8125rem;color:#9ca3af;line-height:1.5;">
          Redirecting you to the login page...
        </p>
      </div>

      <div style="margin-top:1.5rem;">
        <a href="login.html" style="display:block;text-align:center;padding:0.65rem 1.25rem;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none;font-weight:500;font-size:0.9375rem;">
          Go to Login
        </a>
      </div>
    `;

    setTimeout(() => {
      window.location.href = "login.html";
    }, 1500);
  }

  if (!token) {
    showInvalidTokenState(errorDesc);
    return;
  }

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const isPassword = passwordInput.type === "password";
      passwordInput.type = isPassword ? "text" : "password";
      if (confirmPasswordInput) confirmPasswordInput.type = passwordInput.type;

      const eyeOpen = togglePasswordBtn.querySelector(".eye-open");
      const eyeClosed = togglePasswordBtn.querySelector(".eye-closed");

      if (eyeOpen && eyeClosed) {
        eyeOpen.style.display = isPassword ? "none" : "block";
        eyeClosed.style.display = isPassword ? "block" : "none";
      }

      const newLabel = isPassword ? "Hide password" : "Show password";
      togglePasswordBtn.setAttribute("aria-label", newLabel);
    });
  }

  function showError(msg) {
    if (!errorMsg) return;
    errorMsg.className = "error-box";
    errorMsg.setAttribute("role", "alert");
    errorMsg.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>${msg}</span>`;
  }

  function clearErrors() {
    if (errorMsg) {
      errorMsg.textContent = "";
      errorMsg.className = "";
      errorMsg.removeAttribute("role");
    }
  }

  if (passwordInput) passwordInput.addEventListener("input", clearErrors);
  if (confirmPasswordInput) confirmPasswordInput.addEventListener("input", clearErrors);

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!token) {
      showInvalidTokenState();
      return;
    }

    const password = passwordInput ? passwordInput.value : "";
    const confirmPassword = confirmPasswordInput ? confirmPasswordInput.value : "";

    clearErrors();

    if (!password || !confirmPassword) {
      showError("Please enter and confirm your new password.");
      return;
    }

    if (password.length < 6) {
      showError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      showError("Passwords do not match.");
      return;
    }

    resetBtn.disabled = true;
    resetBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Updating...`;

    try {
      const response = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password })
      });

      let data = {};
      try {
        data = await response.json();
      } catch (parseErr) {
        if (!response.ok) {
          throw new Error("Unable to reach backend server. Please verify your backend is running.");
        }
      }

      if (!response.ok || data.status !== "success") {
        if (data.message && (data.message.toLowerCase().includes("invalid") || data.message.toLowerCase().includes("expired"))) {
          showInvalidTokenState();
          return;
        }
        throw new Error(data.message || "Unable to update your password. Please try again.");
      }

      showSuccessState();
    } catch (error) {
      showError(error.message || "Unable to update your password. Please try again.");
      resetBtn.disabled = false;
      resetBtn.textContent = "Reset Password";
    }
  });
});

