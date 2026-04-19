const LOCAL_API_BASE_URL = "http://localhost:3001";
const PRODUCTION_API_BASE_URL = "/api";
const API_BASE_URL_OVERRIDE_KEY = "studyMateApiBaseUrl";

let resolvedApiBaseUrlPromise = null;

console.log("[login] Script loaded");

function normalizeBaseUrl(url) {
  const value = String(url || "").trim().replace(/\/+$/, "");

  if (!value) {
    return "";
  }

  if (value.startsWith("/")) {
    return value;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

function getApiCandidates() {
  const isLocalPage =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

  const overrideBaseUrl = normalizeBaseUrl(localStorage.getItem(API_BASE_URL_OVERRIDE_KEY));
  const candidates = [];

  if (isLocalPage) {
    candidates.push(LOCAL_API_BASE_URL);
  }

  if (overrideBaseUrl) {
    candidates.push(overrideBaseUrl);
  }

  const normalizedProductionUrl = normalizeBaseUrl(PRODUCTION_API_BASE_URL);
  if (normalizedProductionUrl) {
    candidates.push(normalizedProductionUrl);
  }

  return [...new Set(candidates)];
}

async function resolveApiBaseUrl() {
  const candidates = getApiCandidates();

  for (const candidate of candidates) {
    try {
      console.log("[login] Checking API candidate:", candidate);

      const response = await fetch(`${candidate}/`, {
        method: "GET",
        mode: "cors",
        headers: {
          "Accept": "text/plain"
        }
      });

      if (response.ok) {
        console.log("[login] Using API base URL:", candidate);
        return candidate;
      }

      console.warn("[login] API candidate returned non-OK status:", response.status, candidate);
    } catch (error) {
      console.warn("[login] API candidate check failed:", candidate, error);
    }
  }

  throw new Error(`No reachable API found. Tried: ${candidates.join(", ")}`);
}

function getResolvedApiBaseUrl() {
  if (!resolvedApiBaseUrlPromise) {
    resolvedApiBaseUrlPromise = resolveApiBaseUrl();
  }

  return resolvedApiBaseUrlPromise;
}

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

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const loginButton = document.getElementById("loginButton");

  if (!form || !emailInput || !passwordInput || !errorMsg || !loginButton) {
    console.error("[login] Missing required DOM elements");
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    console.log("[login] Form submission intercepted");

    if (!form.reportValidity()) {
      console.warn("[login] Browser validation failed");
      return;
    }

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "red";

    if (!email || !password) {
      console.warn("[login] Empty email or password");
      errorMsg.textContent = "Please enter both email and password.";
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";

    try {
      const apiBaseUrl = await getResolvedApiBaseUrl();
      console.log("[login] Sending login request", { email });

      const response = await fetch(`${apiBaseUrl}/login`, {
        method: "POST",
        mode: "cors",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      console.log("[login] Response status:", response.status);
      const data = await parseResponseSafely(response);

      console.log("[login] Response payload:", data);

      if (!response.ok) {
        errorMsg.textContent = data.message || "Login failed. Please try again.";
        return;
      }

      if (data.status !== "success") {
        errorMsg.textContent = data.message || "Invalid server response.";
        return;
      }

      localStorage.setItem("studyMateUser", JSON.stringify(data.user));
      localStorage.setItem("currentUser", data.user.email);
      console.log("[login] Login successful, redirecting to dashboard");

      errorMsg.style.color = "green";
      errorMsg.textContent = data.message || "Login successful. Redirecting...";

      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 700);
    } catch (error) {
      console.error("[login] Network/server error:", error);
      errorMsg.textContent = "Unable to connect to the backend. If Railway URL changed, update the production API URL in login.js and signup.js.";
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Login";
    }
  });
});
