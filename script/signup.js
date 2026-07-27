window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("signupForm");
  const nameInput = document.getElementById("name");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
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

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "#f87171";

    if (!name || !email || !password) {
      errorMsg.textContent = "Please fill in all fields.";
      return;
    }

    if (password.length < 6) {
      errorMsg.textContent = "Password must be at least 6 characters long.";
      return;
    }

    signupButton.disabled = true;
    signupButton.textContent = "Creating account...";

    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      });

      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Signup failed. Please try again.");
      }

      if (data.token && data.user) {
        localStorage.setItem("cleanDocToken", data.token);
        localStorage.setItem("cleanDocUser", JSON.stringify(data.user));
      }

      errorMsg.style.color = "#34d399";
      errorMsg.textContent = "Account created! Redirecting to CleanDoc...";

      setTimeout(() => {
        window.location.href = "index.html";
      }, 600);
    } catch (error) {
      errorMsg.style.color = "#f87171";
      errorMsg.textContent = error.message || "Unable to create account.";
    } finally {
      signupButton.disabled = false;
      signupButton.textContent = "Sign Up";
    }
  });
});
