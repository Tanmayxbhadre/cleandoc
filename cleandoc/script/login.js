// Forward password recovery links from Supabase email directly to reset-password.html
const isRecoveryHash = window.location.hash && (window.location.hash.includes('type=recovery') || window.location.hash.includes('error='));
const isRecoverySearch = window.location.search && (window.location.search.includes('type=recovery') || window.location.search.includes('token_hash=') || window.location.search.includes('reset=') || window.location.search.includes('error='));

if (isRecoveryHash) {
  window.location.replace('reset-password.html' + window.location.hash);
} else if (isRecoverySearch) {
  window.location.replace('reset-password.html' + window.location.search);
}

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const loginButton = document.getElementById("loginButton");

  const forgotPasswordLink = document.getElementById("forgotPasswordLink");
  if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener("click", (event) => {
      const userEmail = emailInput ? emailInput.value.trim() : "";
      if (userEmail) {
        event.preventDefault();
        window.location.href = `forgot-password.html?email=${encodeURIComponent(userEmail)}`;
      }
    });
  }

  const togglePasswordBtn = document.getElementById("togglePassword");
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const isPassword = passwordInput.type === "password";
      passwordInput.type = isPassword ? "text" : "password";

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

  function showError(msg) {
    if (!errorMsg) return;
    errorMsg.className = "error-box";
    errorMsg.setAttribute("role", "alert");
    const formattedMsg = (msg === "Invalid email or password" || msg === "Login failed. Please check your credentials.")
      ? "Invalid email or password. Please try again."
      : msg;
    errorMsg.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>${formattedMsg}</span>`;
    if (emailInput && (!emailInput.value.trim() || formattedMsg.toLowerCase().includes("email"))) emailInput.classList.add("input-error");
    if (passwordInput && (!passwordInput.value || formattedMsg.toLowerCase().includes("password") || formattedMsg.toLowerCase().includes("credentials"))) passwordInput.classList.add("input-error");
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
    if (emailInput) emailInput.classList.remove("input-error");
    if (passwordInput) passwordInput.classList.remove("input-error");
  }

  if (emailInput) emailInput.addEventListener("input", clearErrors);
  if (passwordInput) passwordInput.addEventListener("input", clearErrors);

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    const password = passwordInput ? passwordInput.value : "";

    clearErrors();

    if (!email || !password) {
      showError("Please enter both email and password.");
      return;
    }

    loginButton.disabled = true;
    loginButton.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Signing in...`;

    try {
      let data = null;
      let ok = false;

      try {
        const response = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });

        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          data = await response.json();
          ok = response.ok && data.status === "success" && !!data.token;
        }
      } catch (networkErr) {
        console.warn("Direct API network error, trying Supabase fallback:", networkErr);
      }

      // If backend was unreachable or failed, fallback to direct Supabase auth
      if (!ok) {
        if (data && data.message && !data.message.toLowerCase().includes("unavailable") && !data.message.toLowerCase().includes("failed to fetch")) {
          throw new Error(data.message);
        }

        // Direct Supabase Fallback
        const SUPABASE_URL = "https://xzhpduhbcbujziblbyhu.supabase.co";
        const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh6aHBkdWhiY2J1anppYmxieWh1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTMzNjQxMCwiZXhwIjoyMTAwOTEyNDEwfQ.akraROI9_WAZdXpfqauwImIZYkAB8Fq9D9aupegYXis";

        const directRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "apikey": SUPABASE_ANON
          },
          body: JSON.stringify({ email, password })
        });

        const directData = await directRes.json();
        if (!directRes.ok || !directData.access_token) {
          throw new Error(directData.error_description || directData.message || "Invalid email or password.");
        }

        const userObj = directData.user || {};
        const userName = userObj.user_metadata?.name || userObj.user_metadata?.full_name || email.split("@")[0];

        data = {
          status: "success",
          token: directData.access_token,
          user: {
            id: userObj.id,
            name: userName,
            email: userObj.email || email
          }
        };
      }

      if (!data || !data.token) {
        throw new Error("Invalid email or password.");
      }

      localStorage.setItem("cleanDocToken", data.token);
      localStorage.setItem("cleanDocUser", JSON.stringify(data.user));

      showSuccess("Login successful! Redirecting...");

      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 500);
    } catch (error) {
      showError(error.message || "Unable to connect to server. Please try again.");
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Sign In";
    }
  });
});
