const LOCAL_API_BASE_URL = "http://localhost:3001";
const PRODUCTION_API_BASE_URL = "/api";
const API_BASE_URL_OVERRIDE_KEY = "studyMateApiBaseUrl";

let resolvedApiBaseUrlPromise = null;

console.log("[signup] Script loaded");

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
      console.log("[signup] Checking API candidate:", candidate);

      const response = await fetch(`${candidate}/`, {
        method: "GET",
        mode: "cors",
        headers: {
          "Accept": "text/plain"
        }
      });

      if (response.ok) {
        console.log("[signup] Using API base URL:", candidate);
        return candidate;
      }

      console.warn("[signup] API candidate returned non-OK status:", response.status, candidate);
    } catch (error) {
      console.warn("[signup] API candidate check failed:", candidate, error);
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
      console.error("[signup] Failed to parse JSON response:", error);
      return { message: "The server returned invalid JSON." };
    }
  }

  const text = await response.text();
  return { message: text || "The server returned an empty response." };
}

window.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("signupForm");
  const nameInput = document.getElementById("name");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMsg = document.getElementById("errorMsg");
  const signupButton = document.getElementById("signupButton");

  if (!form || !nameInput || !emailInput || !passwordInput || !errorMsg || !signupButton) {
    console.error("[signup] Missing required DOM elements");
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    console.log("[signup] Form submission intercepted");

    if (!form.reportValidity()) {
      console.warn("[signup] Browser validation failed");
      return;
    }

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    errorMsg.textContent = "";
    errorMsg.style.color = "red";

    if (!name || !email || !password) {
      console.warn("[signup] Missing required fields");
      errorMsg.textContent = "Please fill in name, email, and password.";
      return;
    }

    if (password.length < 6) {
      console.warn("[signup] Password is too short");
      errorMsg.textContent = "Password must be at least 6 characters long.";
      return;
    }

    signupButton.disabled = true;
    signupButton.textContent = "Creating account...";

    try {
      const apiBaseUrl = await getResolvedApiBaseUrl();
      console.log("[signup] Sending signup request", { email });

      const response = await fetch(`${apiBaseUrl}/signup`, {
        method: "POST",
        mode: "cors",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ name, email, password })
      });

      console.log("[signup] Response status:", response.status);
      const data = await parseResponseSafely(response);
      console.log("[signup] Response payload:", data);

      if (!response.ok) {
        errorMsg.textContent = data.message || "Signup failed. Please try again.";
        return;
      }

      if (data.status !== "success") {
        errorMsg.textContent = data.message || "Invalid server response.";
        return;
      }

      errorMsg.style.color = "green";
      errorMsg.textContent = data.message || "Signup successful. Redirecting to login...";
      form.reset();

      setTimeout(() => {
        window.location.href = "login.html";
      }, 900);

    } catch (err) {
      console.error("[signup] Network/server error:", err);
      errorMsg.textContent = "Unable to connect to the backend. If Railway URL changed, update the production API URL in login.js and signup.js.";
    } finally {
      signupButton.disabled = false;
      signupButton.textContent = "Sign Up";
    }
  });
});
