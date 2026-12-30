import { auth, provider } from "./assets/js/firebase-config.js";
import {
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

(() => {
  "use strict";

  const API_BASE = "https://admin-api.mahadevastrologerma.in";

  const loginButton = document.getElementById("ma-google-login");
  const statusEl = document.getElementById("ma-auth-status");

  if (!loginButton || !statusEl) {
    console.error("MA Admin login elements not found.");
    return;
  }

  function setStatus(message) {
    statusEl.textContent = message;
  }

  loginButton.addEventListener("click", async () => {
    loginButton.disabled = true;
    setStatus("Opening secure Google sign-in...");

    try {
      // Step 1: Firebase Google authentication
      const credential = await signInWithPopup(auth, provider);
      const user = credential.user;

      // Step 2: Obtain fresh Firebase ID token
      const firebaseToken = await user.getIdToken(true);

      setStatus("Verifying administrator access...");

      // Step 3: Exchange Firebase token for Worker session
      const response = await fetch(
        `${API_BASE}/auth/super-admin/login`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
          },
          body: JSON.stringify({ firebaseToken })
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        await signOut(auth);
        throw new Error(result.error || "Administrator authentication failed.");
      }

      setStatus("Login successful. Opening Admin Dashboard...");

      window.location.replace("./mahadev.html");

    } catch (error) {
      console.error("MA Admin Login Error:", error);

      setStatus(error.message || "Login failed. Please try again.");
      loginButton.disabled = false;
    }
  });

  window.MAAdminAuth = Object.freeze({
    initialized: true,
    status: "ready"
  });
})();

