
(() => {
  "use strict";

  const API_BASE = "https://admin-api.mahadevastrologerma.in";

  const $ = (id) => document.getElementById(id);

  const state = {
    user: null,
    permissions: [],
    inventory: [],
    feedback: [],
    admins: [],
    logs: []
  };

  const logoutButton = $("ma-logout");

  document.body.style.visibility = "hidden";

  function can(permission) {
    return state.user?.role === "super_admin" ||
      state.permissions.includes("*") ||
      state.permissions.includes(permission);
  }

  async function apiRequest(path, options = {}) {
    const headers = {
      "X-Requested-With": "XMLHttpRequest",
      ...(options.headers || {})
    };

    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: "include",
      headers
    });

    if (response.status === 401) {
      window.location.replace("./MA-login.html");
      throw new Error("Session expired. Please login again.");
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
      throw new Error(result.error || `Request failed (${response.status}).`);
    }

    return result;
  }

  async function post(path, data) {
    return apiRequest(path, {
      method: "POST",
      body: JSON.stringify(data)
    });
  }

  function cell(row, value) {
    const td = document.createElement("td");
    td.textContent = value === undefined || value === null
      ? "—"
      : String(value);
    row.appendChild(td);
    return td;
  }

  function button(label, handler, secondary = false) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = secondary
      ? "ma-button ma-button-secondary"
      : "ma-button";
    btn.textContent = label;
    btn.addEventListener("click", handler);
    return btn;
  }

  function message(body, columns, value) {
    body.replaceChildren();
    const row = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = columns;
    td.textContent = value;
    row.appendChild(td);
    body.appendChild(row);
  }

  function status(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function showSection(id, visible) {
    const section = $(id);
    if (section) section.hidden = !visible;
  }

  // --------------------------------------------------
  // DASHBOARD STATISTICS
  // --------------------------------------------------

  async function loadStats() {
    if (!can("dashboard.read")) return;

    status("ma-stats-status", "Loading statistics...");

    try {
      const result = await apiRequest("/dashboard/stats");
      const s = result.stats;

      const values = {
        "ma-stat-feedback-total": s.feedback.total,
        "ma-stat-feedback-pending": s.feedback.pending,
        "ma-stat-feedback-approved": s.feedback.approved,
        "ma-stat-feedback-rejected": s.feedback.rejected,
        "ma-stat-products": s.inventory.products,
        "ma-stat-stock": s.inventory.totalStock,
        "ma-stat-low-stock": s.inventory.lowStock,
        "ma-stat-admin-active": s.admins.active,
        "ma-stat-admin-suspended": s.admins.suspended,
        "ma-stat-audit-count": s.auditLogs
      };

      for (const [id, value] of Object.entries(values)) {
        if ($(id)) $(id).textContent = String(value);
      }

      status("ma-stats-status", "Statistics updated successfully.");
    } catch (error) {
      status("ma-stats-status", error.message);
    }
  }

  // --------------------------------------------------
  // INVENTORY
  // --------------------------------------------------

  async function loadInventory() {
    if (!can("inventory.read")) return;

    const body = $("ma-inventory-body");
    const refresh = $("ma-inventory-refresh");

    if (refresh) refresh.disabled = true;
    status("ma-inventory-status", "Loading inventory...");

    try {
      const result = await apiRequest("/inventory/list");

      if (!Array.isArray(result.inventory)) {
        throw new Error("Invalid inventory response.");
      }

      state.inventory = result.inventory;
      body.replaceChildren();

      if (!state.inventory.length) {
        message(body, 5, "No inventory records found.");
      }

      for (const item of state.inventory) {
        const row = document.createElement("tr");
        const id = String(item.id || "");
        const stock = item.stock ?? 0;

        cell(row, id);
        cell(row, item.name || item.productName || item.title || "—");

        const stockCell = document.createElement("td");
        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = "1000000";
        input.step = "1";
        input.value = String(stock);
        input.dataset.productId = id;
        input.className = "ma-stock-input";
        input.disabled = !can("inventory.manage");
        stockCell.appendChild(input);
        row.appendChild(stockCell);

        cell(row, item.lastUpdated || "—");

        const actionCell = document.createElement("td");

        if (can("inventory.manage")) {
          actionCell.appendChild(button("Save", async () => {
            const value = Number(input.value);

            if (!Number.isInteger(value) || value < 0 || value > 1000000) {
              status("ma-inventory-status", "Stock must be a whole number from 0 to 1000000.");
              return;
            }

            try {
              await post("/inventory/update", { id, stock: value });
              status("ma-inventory-status", `Stock updated for ${id}.`);
              await loadInventory();
              await loadStats();
            } catch (error) {
              status("ma-inventory-status", error.message);
            }
          }));
        } else {
          actionCell.textContent = "Read only";
        }

        row.appendChild(actionCell);
        body.appendChild(row);
      }

      status("ma-inventory-status",
        `Loaded ${state.inventory.length} inventory record(s).`);

    } catch (error) {
      status("ma-inventory-status", error.message);
      message(body, 5, "Unable to load inventory.");
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  async function saveBulkInventory() {
    if (!can("inventory.manage")) return;

    const inputs = document.querySelectorAll(
      "#ma-inventory-body .ma-stock-input"
    );

    const items = [];

    for (const input of inputs) {
      const stock = Number(input.value);

      if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
        status("ma-inventory-status", "Invalid stock value detected.");
        return;
      }

      items.push({
        id: input.dataset.productId,
        stock
      });
    }

    if (!items.length) return;

    if (!confirm(`Save stock for ${items.length} product(s)?`)) return;

    try {
      const result = await post("/inventory/bulk-update", { items });
      const failed = (result.result?.results || [])
        .filter(item => !item.success);

      status(
        "ma-inventory-status",
        failed.length
          ? `${failed.length} product update(s) failed. Refresh to review.`
          : "All inventory changes saved."
      );

      await loadInventory();
      await loadStats();
    } catch (error) {
      status("ma-inventory-status", error.message);
    }
  }

  // --------------------------------------------------
  // CUSTOMER FEEDBACK
  // --------------------------------------------------

  async function loadFeedback() {
    if (!can("feedback.read")) return;

    const body = $("ma-feedback-body");
    status("ma-feedback-status", "Loading feedback...");

    try {
      const result = await apiRequest("/feedback/list");
      state.feedback = result.feedback || [];

      body.replaceChildren();

      if (!state.feedback.length) {
        message(body, 7, "No feedback records found.");
      }

      for (const item of state.feedback) {
        const row = document.createElement("tr");
        const id = String(item.id || "");

        cell(row, id);
        cell(row, item.name || item.customerName || item.email || "—");
        cell(row, item.rating ?? "—");
        cell(row, item.text || item.message || "—");
        cell(row, item.status || "pending");
        cell(row, item.adminReply || "—");

        const actions = document.createElement("td");

        if (can("feedback.manage")) {
          actions.appendChild(button("Approve", () =>
            feedbackAction("approve", id)));

          actions.appendChild(button("Reject", () =>
            feedbackAction("reject", id), true));

          actions.appendChild(button("Edit", () =>
            editFeedback(item)));

          actions.appendChild(button("Reply", () =>
            replyFeedback(id)));

          actions.appendChild(button("Delete", () =>
            deleteFeedback(id), true));
        } else {
          actions.textContent = "Read only";
        }

        row.appendChild(actions);
        body.appendChild(row);
      }

      status("ma-feedback-status",
        `Loaded ${state.feedback.length} feedback record(s).`);

    } catch (error) {
      status("ma-feedback-status", error.message);
      message(body, 7, "Unable to load feedback.");
    }
  }

  async function feedbackAction(action, id) {
    if (!can("feedback.manage")) return;
    if (!confirm(`${action.toUpperCase()} this feedback?`)) return;

    try {
      await post(`/feedback/${action}`, { id });
      status("ma-feedback-status", `Feedback ${action} successful.`);
      await loadFeedback();
      await loadStats();
    } catch (error) {
      status("ma-feedback-status", error.message);
    }
  }

  async function editFeedback(item) {
    const text = prompt("Edit feedback text:", item.text || "");
    if (text === null) return;

    const ratingInput = prompt(
      "Rating (1–5), or leave blank to keep current rating:",
      item.rating ?? ""
    );

    if (ratingInput === null) return;

    const data = {
      id: item.id,
      text
    };

    if (ratingInput.trim() !== "") {
      data.rating = Number(ratingInput);
    }

    try {
      await post("/feedback/edit", data);
      status("ma-feedback-status", "Feedback updated.");
      await loadFeedback();
    } catch (error) {
      status("ma-feedback-status", error.message);
    }
  }

  async function replyFeedback(id) {
    const reply = prompt("Enter administrator reply:");
    if (reply === null || !reply.trim()) return;

    try {
      await post("/feedback/reply", { id, reply });
      status("ma-feedback-status", "Reply saved.");
      await loadFeedback();
    } catch (error) {
      status("ma-feedback-status", error.message);
    }
  }

  async function deleteFeedback(id) {
    if (!confirm("Permanently delete this feedback?")) return;

    try {
      await post("/feedback/delete", { id });
      status("ma-feedback-status", "Feedback deleted.");
      await loadFeedback();
      await loadStats();
    } catch (error) {
      status("ma-feedback-status", error.message);
    }
  }

  // --------------------------------------------------
  // ADMIN MANAGEMENT — SUPER ADMIN ONLY
  // --------------------------------------------------

  async function loadAdmins() {
    if (state.user?.role !== "super_admin") return;

    const body = $("ma-admin-body");
    status("ma-admin-status", "Loading administrators...");

    try {
      const result = await apiRequest("/admin/list");
      state.admins = result.admins || [];

      body.replaceChildren();

      if (!state.admins.length) {
        message(body, 6, "No administrators found.");
      }

      for (const admin of state.admins) {
        const row = document.createElement("tr");

        cell(row, admin.email);
        cell(row, admin.role);
        cell(row, admin.status);
        cell(row, admin.credentials_enabled ? "Enabled" : "Not enabled");
        cell(row, admin.created_at || "—");

        const actions = document.createElement("td");

        actions.appendChild(button("Edit", async () => {
          const role = prompt(
            "Role: admin, moderator, product_manager, support_staff",
            admin.role
          );
          if (role === null) return;

          const currentStatus = admin.status === "active"
            ? "active"
            : "suspended";

          const newStatus = prompt(
            "Status: active or suspended",
            currentStatus
          );
          if (newStatus === null) return;

          try {
            await post("/admin/update", {
              uid: admin.uid,
              role: role.trim().toLowerCase(),
              status: newStatus.trim().toLowerCase()
            });

            status("ma-admin-status", "Administrator updated.");
            await loadAdmins();
            await loadStats();
          } catch (error) {
            status("ma-admin-status", error.message);
          }
        }));

        actions.appendChild(button("Delete", async () => {
          if (!confirm(`Delete administrator ${admin.email}?`)) return;

          try {
            await post("/admin/delete", { uid: admin.uid });
            status("ma-admin-status", "Administrator deleted.");
            await loadAdmins();
            await loadStats();
          } catch (error) {
            status("ma-admin-status", error.message);
          }
        }, true));

        row.appendChild(actions);
        body.appendChild(row);
      }

      status("ma-admin-status",
        `Loaded ${state.admins.length} administrator(s).`);

    } catch (error) {
      status("ma-admin-status", error.message);
      message(body, 6, "Unable to load administrators.");
    }
  }

  async function createAdmin() {
    if (state.user?.role !== "super_admin") return;

    const tokenInput = $("ma-admin-token");
    const roleInput = $("ma-admin-role");
    const firebaseToken = tokenInput.value.trim();

    if (!firebaseToken) {
      status("ma-admin-status", "Candidate Firebase ID token is required.");
      return;
    }

    try {
      await post("/admin/create", {
        firebaseToken,
        role: roleInput.value
      });

      status("ma-admin-status", "Administrator created successfully.");
      await loadAdmins();
      await loadStats();

    } catch (error) {
      status("ma-admin-status", error.message);
    } finally {
      tokenInput.value = "";
    }
  }

  // --------------------------------------------------
  // ACTIVITY LOGS
  // --------------------------------------------------

  async function loadAudit() {
    if (!can("audit.read")) return;

    const body = $("ma-audit-body");
    status("ma-audit-status", "Loading activity logs...");

    try {
      const result = await apiRequest("/audit/list?limit=100");
      state.logs = result.logs || [];

      body.replaceChildren();

      if (!state.logs.length) {
        message(body, 6, "No activity logs found.");
      }

      for (const log of state.logs) {
        const row = document.createElement("tr");

        cell(row, log.id);
        cell(row, log.actorUid);
        cell(row, log.action);
        cell(row, log.targetUid);
        cell(row, JSON.stringify(log.details || {}));
        cell(row, log.createdAt);

        body.appendChild(row);
      }

      status("ma-audit-status",
        `Loaded ${state.logs.length} activity log(s).`);

    } catch (error) {
      status("ma-audit-status", error.message);
      message(body, 6, "Unable to load activity logs.");
    }
  }

  // --------------------------------------------------
  // PERMISSION-BASED UI
  // --------------------------------------------------

  function configureSections() {
    showSection("ma-dashboard-section", can("dashboard.read"));
    showSection("ma-inventory-section", can("inventory.read"));
    showSection("ma-feedback-section", can("feedback.read"));
    showSection("ma-admin-section", state.user.role === "super_admin");
    showSection("ma-audit-section", can("audit.read"));

    if (state.user.role !== "super_admin") {
      showSection("ma-admin-create-area", false);
    }
  }

  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  async function initializeDashboard() {
    try {
      const result = await apiRequest("/auth/session");

      if (result.authenticated !== true || !result.user) {
        window.location.replace("./MA-login.html");
        return;
      }

      state.user = result.user;
      state.permissions = Array.isArray(result.user.permissions)
        ? result.user.permissions
        : [];

      const heading = document.querySelector(".ma-header h1");

      if (heading) {
        heading.textContent = `Admin Dashboard — ${state.user.role}`;
      }

      const userInfo = $("ma-user-info");
      if (userInfo) {
        userInfo.textContent =
          `${state.user.email || ""} | ${state.user.role}`;
      }

      configureSections();

      logoutButton.disabled = false;
      logoutButton.textContent = "Logout";

      document.body.style.visibility = "visible";

      const tasks = [];

      if (can("dashboard.read")) tasks.push(loadStats());
      if (can("inventory.read")) tasks.push(loadInventory());
      if (can("feedback.read")) tasks.push(loadFeedback());
      if (state.user.role === "super_admin") tasks.push(loadAdmins());
      if (can("audit.read")) tasks.push(loadAudit());

      await Promise.allSettled(tasks);

    } catch (error) {
      console.error("Dashboard initialization failed:", error);
      window.location.replace("./MA-login.html");
    }
  }

  // --------------------------------------------------
  // EVENT LISTENERS
  // --------------------------------------------------

  $("ma-stats-refresh")?.addEventListener("click", loadStats);
  $("ma-inventory-refresh")?.addEventListener("click", loadInventory);
  $("ma-inventory-bulk-save")?.addEventListener("click", saveBulkInventory);
  $("ma-feedback-refresh")?.addEventListener("click", loadFeedback);
  $("ma-admin-refresh")?.addEventListener("click", loadAdmins);
  $("ma-admin-create")?.addEventListener("click", createAdmin);
  $("ma-audit-refresh")?.addEventListener("click", loadAudit);

  logoutButton?.addEventListener("click", async () => {
    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
      await post("/auth/logout", {});
      window.location.replace("./MA-login.html");
    } catch (error) {
      console.error("Logout error:", error);
      logoutButton.disabled = false;
      logoutButton.textContent = "Logout — Retry";
    }
  });

  window.MAAdminPanel = Object.freeze({
    initialized: true,
    status: "session-protected",
    getRole: () => state.user?.role || null
  });

  initializeDashboard();
})();
