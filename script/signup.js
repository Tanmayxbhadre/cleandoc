window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("signupForm");
  const nameInput = document.getElementById("name");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const confirmPasswordInput = document.getElementById("confirmPassword");
  const signupButton = document.getElementById("signupButton");
  const errorMsg = document.getElementById("errorMsg");

  const passwordStrength = document.getElementById("passwordStrength");
  const strengthText = document.getElementById("strengthText");

  const togglePasswordBtn = document.getElementById("togglePassword");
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
      togglePasswordBtn.setAttribute("title", newLabel);
    });
  }

  if (passwordInput && passwordStrength && strengthText) {
    passwordInput.addEventListener("input", () => {
      const val = passwordInput.value;
      if (!val) {
        passwordStrength.style.display = "none";
        passwordStrength.className = "password-strength";
        return;
      }
      passwordStrength.style.display = "flex";

      let score = 0;
      if (val.length >= 6) score++;
      if (val.length >= 10) score++;
      if (/[0-9]/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val)) score++;

      if (val.length < 6 || score <= 1) {
        passwordStrength.className = "password-strength strength-weak";
        strengthText.textContent = "Weak";
      } else if (score === 2 || score === 3) {
        passwordStrength.className = "password-strength strength-good";
        strengthText.textContent = "Good";
      } else {
        passwordStrength.className = "password-strength strength-strong";
        strengthText.textContent = "Strong";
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
    if (errorMsg) {
      errorMsg.textContent = "";
      errorMsg.className = "";
    }
  }

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const name = nameInput ? nameInput.value.trim() : "";
    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    const password = passwordInput ? passwordInput.value : "";
    const confirmPassword = confirmPasswordInput ? confirmPasswordInput.value : "";

    clearErrors();

    if (!name || !email || !password) {
      showError("Please fill in all fields.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showError("Please enter a valid email address (e.g. name@gmail.com).");
      return;
    }

    if (password.length < 6) {
      showError("Password must be at least 6 characters long.");
      return;
    }

    if (confirmPasswordInput && password !== confirmPassword) {
      showError("Passwords do not match. Please check and try again.");
      return;
    }

    signupButton.disabled = true;
    signupButton.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Creating account...`;

    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      });

      let data = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await response.json();
      } else {
        throw new Error("Server temporarily unavailable. Please check your environment variables or try again.");
      }

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Signup failed. Please try again.");
      }

      if (data.token && data.user) {
        localStorage.setItem("cleanDocToken", data.token);
        localStorage.setItem("cleanDocUser", JSON.stringify(data.user));
      }

      showSuccess("Account created! Choose your plan to get started...");

      setTimeout(() => {
        window.location.href = "pricing.html?onboarding=true";
      }, 500);
    } catch (error) {
      showError(error.message || "Unable to create account. Please try again.");
    } finally {
      signupButton.disabled = false;
      signupButton.textContent = "Create Account";
    }
  });
});
