/*
 * MA Admin authentication module — intentionally not wired yet.
 *
 * Pending finalized backend contract:
 * - Firebase Google sign-in
 * - Admin username + password verification
 * - HttpOnly session cookie issued by admin-api.mahadevastrologerma.in
 * - Session validation, logout, CSRF/origin protections
 *
 * Never store session tokens or passwords in localStorage/sessionStorage.
 * Do not enable the disabled login controls until the Worker endpoints
 * and response contract have been implemented and security-tested.
 */
(() => {
  "use strict";
  window.MAAdminAuth = Object.freeze({
    initialized: false,
    status: "pending-backend-integration"
  });
})();
