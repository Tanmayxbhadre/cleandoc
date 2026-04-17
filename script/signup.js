console.log("JS Loaded ✅");

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("signupForm");
  const errorMsg = document.getElementById("errorMsg");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    console.log("Form submitted ✅");

    const name = document.getElementById("name").value;
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
      console.log("Sending request to server...");
      
      const res = await fetch("http://localhost:3001/signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ name, email, password })
      });

      console.log("Response status:", res.status);
      const data = await res.json();
      console.log("Response data:", data);

      if (res.ok) {
        alert("✅ Signup Successful! Please login with your credentials.");
        form.reset();
        errorMsg.textContent = "";
        
        // Redirect to login page after successful signup
        setTimeout(() => {
          window.location.href = "login.html";
        }, 1000);
      } else {
        errorMsg.textContent = data;
      }

    } catch (err) {
      console.error("Error:", err);
      errorMsg.textContent = "❌ Cannot connect to server. Make sure server is running on port 3001";
    }
  });
});