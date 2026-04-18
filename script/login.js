const BASE_URL = "https://study-mate-production-ec88.up.railway.app";

document.querySelector("form").addEventListener("submit", function(e) {
  e.preventDefault();

  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  fetch(`${BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: email,
      password: password
    })
  })
  .then(res => res.json())
  .then(data => {
    console.log(data);

    if (data.status === "success") {
      alert("Login successful ✅");
      window.location.href = "dashboard.html";
    } else {
      alert(data.message || "Invalid credentials ❌");
    }
  })
  .catch(err => {
    console.log(err);
    alert("Server error ❌");
  });

});