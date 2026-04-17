console.log("Login JS Loaded ✅");

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const errorMsg = document.getElementById("errorMsg");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
      const res = await fetch("http://127.0.0.1:3001/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      console.log(data);

      if (data.includes("Successful")) {
        // Store logged-in user in localStorage
        localStorage.setItem("currentUser", email);

        alert("✅ Login Successful");

        // redirect after login
        window.location.href = "dashboard.html";

      } else {
        errorMsg.textContent = "❌ Invalid email or password";
      }

    } catch (err) {
      console.error(err);
      errorMsg.textContent = "❌ Server error";
    }
  });
});