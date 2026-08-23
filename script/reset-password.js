window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("resetForm");
  const passwordInput = document.getElementById("password");
  const confirmPasswordInput = document.getElementById("confirmPassword");
  const errorMsg = document.getElementById("errorMsg");
  const resetBtn = document.getElementById("resetBtn");
  const togglePasswordBtn = document.getElementById("togglePassword");

  function getResetToken() {
    const urlParams = new URLSearchParams(window.location.search);
    let token = urlParams.get("token") || urlParams.get("access_token");

    if (!token && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      token = hashParams.get("access_token") || hashParams.get("token");
    }

    return token || "";
  }

  const token = getResetToken();

  if (!token) {
    showError("Invalid or missing reset token. Please request a new password reset link.");
    if (resetBtn) resetBtn.disabled = true;
  }

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const isPassword = passwordInput.type === "password";
      passwordInput.type = isPassword ? "text" : "password";
      confirmPasswordInput.type = isPassword ? "text" : "password";

      const eyeOpen = togglePasswordBtn.querySelector(".eye-open");
      const eyeClosed = togglePasswordBtn.querySelector(".eye-closed");

      if (eyeOpen && eyeClosed) {
        eyeOpen.style.display = isPassword ? "none" : "block";
        eyeClosed.style.display = isPassword ? "block" : "none";
      }
    });
  }

  function showError(msg) {
    if (!errorMsg) return;
    errorMsg.className = "error-box";
    errorMsg.setAttribute("role", "alert");
    errorMsg.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>${msg}</span>`;
  }

  function showSuccess(msg) {
    if (!errorMsg) return;
    errorMsg.className = "success-box";
    errorMsg.removeAttribute("role");
    errorMsg.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline points="20 6 9 17 4 12"/></svg><span>${msg}</span>`;
  }

  function clearErrors() {
    if (errorMsg && token) {
      errorMsg.textContent = "";
      errorMsg.className = "";
    }
  }

  if (passwordInput) passwordInput.addEventListener("input", clearErrors);
  if (confirmPasswordInput) confirmPasswordInput.addEventListener("input", clearErrors);

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!token) {
      showError("Invalid or missing reset token. Please request a new password reset link.");
      return;
    }

    const password = passwordInput ? passwordInput.value : "";
    const confirmPassword = confirmPasswordInput ? confirmPasswordInput.value : "";

    clearErrors();

    if (!password || password.length < 6) {
      showError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      showError("Passwords do not match. Please verify both fields.");
      return;
    }

    resetBtn.disabled = true;
    resetBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Updating password...`;

    try {
      const response = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password })
      });

      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Failed to reset password.");
      }

      showSuccess("Password reset successfully! Redirecting to login...");

      setTimeout(() => {
        window.location.href = "login.html";
      }, 1500);
    } catch (error) {
      showError(error.message || "Unable to reset password. Please try again.");
    } finally {
      resetBtn.disabled = false;
      resetBtn.textContent = "Update Password";
    }
  });
});
