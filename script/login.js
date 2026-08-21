window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const loginButton = document.getElementById("loginButton");

  const forgotPasswordLink = document.getElementById("forgotPasswordLink");
  if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener("click", (event) => {
      event.preventDefault();
      const userEmail = emailInput ? emailInput.value.trim() : "";
      const text = encodeURIComponent(
        userEmail
          ? `Hi Tanmay, I forgot my password for CleanDoc. My registered email is: ${userEmail}`
          : `Hi Tanmay, I forgot my password for CleanDoc. Please help me reset it.`
      );
      window.open(`https://wa.me/919326632952?text=${text}`, "_blank");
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

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "#f87171";

    if (!email || !password) {
      errorMsg.textContent = "Please enter both email and password.";
      return;
    }

    loginButton.disabled = true;
    loginButton.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Signing in...`;

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!response.ok || data.status !== "success" || !data.token) {
        throw new Error(data.message || "Login failed. Please check your credentials.");
      }

      localStorage.setItem("cleanDocToken", data.token);
      localStorage.setItem("cleanDocUser", JSON.stringify(data.user));

      errorMsg.style.color = "#34d399";
      errorMsg.textContent = "Login successful! Redirecting...";

      setTimeout(() => {
        window.location.href = "index.html";
      }, 500);
    } catch (error) {
      errorMsg.style.color = "#f87171";
      errorMsg.textContent = error.message || "Unable to connect to server.";
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Sign In";
    }
  });
});
