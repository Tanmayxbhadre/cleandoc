const isLocalEnvironment =
  window.location.protocol === "file:" ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const DEFAULT_REMOTE_API_ORIGIN = "https://study-mate-production-9634.up.railway.app";
const API_ORIGIN = getConfiguredApiOrigin();
const BASE_URL = isLocalEnvironment ? "http://localhost:3001/api" : `${API_ORIGIN}/api`;

console.log("[signup] Using API base URL:", BASE_URL);

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("signupForm");
  const nameInput = document.getElementById("name");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const signupButton = document.getElementById("signupButton");

  if (!form || !nameInput || !emailInput || !passwordInput || !errorMsg || !signupButton) {
    console.error("[signup] Missing required DOM elements.");
    return;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!form.reportValidity()) {
      return;
    }

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "red";

    if (!name || !email || !password) {
      errorMsg.textContent = "Please fill in name, email, and password.";
      return;
    }

    if (password.length < 6) {
      errorMsg.textContent = "Password must be at least 6 characters long.";
      return;
    }

    signupButton.disabled = true;
    signupButton.textContent = "Creating account...";

    try {
      const response = await fetch(`${BASE_URL}/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ name, email, password })
      });

      const data = await parseResponseSafely(response);
      const errorMessage = getResponseErrorMessage(response, data, "Signup failed. Please try again.");

      if (!response.ok || data.status !== "success") {
        throw new Error(errorMessage || "Signup failed. Please try again.");
      }

      errorMsg.style.color = "green";
      errorMsg.textContent = data.message || "Signup successful. Redirecting to login...";
      form.reset();

      window.setTimeout(() => {
        window.location.href = "login.html";
      }, 900);
    } catch (error) {
      console.error("[signup] Signup request failed:", error);
      errorMsg.textContent = error.message || "Unable to connect to the StudyMate server.";
    } finally {
      signupButton.disabled = false;
      signupButton.textContent = "Sign Up";
    }
  });
});

async function parseResponseSafely(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch (error) {
      console.error("[signup] Failed to parse JSON response:", error);
      return { message: "The server returned invalid JSON." };
    }
  }

  const text = await response.text();
  return { message: text || "The server returned an empty response." };
}

function getConfiguredApiOrigin() {
  const configuredOrigin = normalizeApiOrigin(
    window.STUDYMATE_API_ORIGIN ||
    document.querySelector('meta[name="studymate-api-origin"]')?.content ||
    localStorage.getItem("studyMateApiOrigin")
  );

  return configuredOrigin || DEFAULT_REMOTE_API_ORIGIN;
}

function normalizeApiOrigin(originValue) {
  const rawOrigin = String(originValue || "").trim();

  if (!rawOrigin) {
    return "";
  }

  const normalizedOrigin = /^https?:\/\//i.test(rawOrigin)
    ? rawOrigin
    : `https://${rawOrigin}`;

  try {
    return new URL(normalizedOrigin).origin;
  } catch (error) {
    return "";
  }
}

function getResponseErrorMessage(response, data, fallbackMessage) {
  const rawMessage = String(data?.message || "").trim();
  const contentType = response.headers.get("content-type") || "";

  if (looksLikeHtml(rawMessage) || contentType.includes("text/html")) {
    if (response.status === 404) {
      return "The deployed frontend could not find the StudyMate API route. Redeploy Netlify or point the frontend to Railway.";
    }

    return "The server returned an HTML error page instead of the expected signup response.";
  }

  return rawMessage || fallbackMessage;
}

function looksLikeHtml(value) {
  const text = String(value || "");
  return /<!doctype html/i.test(text) || /<html[\s>]/i.test(text);
}
