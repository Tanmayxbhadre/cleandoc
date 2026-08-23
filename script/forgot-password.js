window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("forgotForm");
  const emailInput = document.getElementById("email");
  const errorMsg = document.getElementById("errorMsg");
  const submitBtn = document.getElementById("submitBtn");

  // Check URL params for prefilled email
  const urlParams = new URLSearchParams(window.location.search);
  const emailParam = urlParams.get("email");
  if (emailParam && emailInput) {
    emailInput.value = emailParam;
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
    if (errorMsg) {
      errorMsg.textContent = "";
      errorMsg.className = "";
    }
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

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Sending link...`;

    try {
      const response = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });

      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Failed to send reset link.");
      }

      showSuccess(data.message || "A password reset link has been sent to your email.");
      if (emailInput) emailInput.value = "";
    } catch (error) {
      showError(error.message || "Unable to connect to server. Please try again.");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Send Reset Link";
    }
  });
});
