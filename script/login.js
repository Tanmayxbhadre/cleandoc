const isLocalEnvironment =
  window.location.protocol === "file:" ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const DEFAULT_REMOTE_API_ORIGIN = "https://study-mate-production-9634.up.railway.app";
const API_ORIGIN = getConfiguredApiOrigin();
const BASE_URL = isLocalEnvironment ? "http://localhost:3001/api" : `${API_ORIGIN}/api`;
const SESSION_MESSAGE_KEY = "studyMateAuthMessage";

console.log("[login] Using API base URL:", BASE_URL);

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const loginButton = document.getElementById("loginButton");

  if (!form || !emailInput || !passwordInput || !errorMsg || !loginButton) {
    console.error("[login] Missing required DOM elements.");
    return;
  }

  const sessionMessage = sessionStorage.getItem(SESSION_MESSAGE_KEY);

  if (sessionMessage) {
    errorMsg.style.color = "red";
    errorMsg.textContent = sessionMessage;
    sessionStorage.removeItem(SESSION_MESSAGE_KEY);
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!form.reportValidity()) {
      return;
    }

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "red";

    if (!email || !password) {
      errorMsg.textContent = "Please enter both email and password.";
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";

    try {
      const response = await fetch(`${BASE_URL}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      const data = await parseResponseSafely(response);
      const errorMessage = getResponseErrorMessage(response, data, "Login failed. Please try again.");

      if (!response.ok || data.status !== "success" || !data.user || !data.token) {
        throw new Error(errorMessage || "Login failed. Please try again.");
      }

      localStorage.setItem("studyMateUser", JSON.stringify(data.user));
      localStorage.setItem("studyMateToken", data.token);
      localStorage.setItem("currentUser", data.user.email);

      errorMsg.style.color = "green";
      errorMsg.textContent = data.message || "Login successful. Redirecting...";

      window.setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 700);
    } catch (error) {
      console.error("[login] Login request failed:", error);
      errorMsg.textContent = error.message || "Unable to connect to the StudyMate server.";
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Login";
    }
  });
});

async function parseResponseSafely(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch (error) {
      console.error("[login] Failed to parse JSON response:", error);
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

    return "The server returned an HTML error page instead of the expected login response.";
  }

  return rawMessage || fallbackMessage;
}

function looksLikeHtml(value) {
  const text = String(value || "");
  return /<!doctype html/i.test(text) || /<html[\s>]/i.test(text);
}
