
// ============================================================
// MAHADEV ASTROLOGER MA
// ADMIN API WORKER V2
// PART 1 OF 4 â€” CORE, SECURITY & FIREBASE AUTH
// ============================================================

const SESSION_COOKIE = "__Host-ma_admin_session";
const SESSION_SECONDS = 8 * 60 * 60;

const ROLES = [
  "admin",
  "moderator",
  "product_manager",
  "support_staff"
];

const PERMISSIONS = {
  admin: [
    "dashboard.read",
    "feedback.read",
    "feedback.manage",
    "inventory.read",
    "inventory.manage",
    "admins.read",
    "admins.manage",
    "audit.read"
  ],
  moderator: [
    "dashboard.read",
    "feedback.read",
    "feedback.manage"
  ],
  product_manager: [
    "dashboard.read",
    "inventory.read",
    "inventory.manage"
  ],
  support_staff: [
    "dashboard.read",
    "feedback.read",
    "feedback.manage"
  ]
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function now() {
  return Math.floor(Date.now() / 1000);
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function cleanText(value, max = 500) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function validUid(value) {
  return typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 128 &&
    /^[A-Za-z0-9:_-]+$/.test(value);
}

function validDocId(value) {
  return typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 150 &&
    /^[A-Za-z0-9_-]+$/.test(value);
}

function randomToken(bytes = 32) {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);

  return b64url(array);
}

function b64url(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new Uint8Array(input);

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeB64url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = base64 + "=".repeat(
    (4 - base64.length % 4) % 4
  );

  const binary = atob(padded);

  return Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  if (a.length !== b.length) return false;

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

async function readBody(request, maxBytes = 20000) {
  const text = await request.text();

  if (text.length > maxBytes) {
    throw new HttpError(413, "Request body too large.");
  }

  let body;

  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid request body.");
  }

  return body;
}

function checkOrigin(request, env) {
  const origin = request.headers.get("Origin");

  const allowed = [
    "https://mahadevastrologerma.in",
    "https://www.mahadevastrologerma.in"
  ];

  if (env.ALLOWED_ORIGINS) {
    allowed.push(
      ...String(env.ALLOWED_ORIGINS)
        .split(",")
        .map(item => item.trim())
        .filter(Boolean)
    );
  }

  if (!origin || !allowed.includes(origin)) {
    throw new HttpError(403, "Origin not allowed.");
  }
}

function requireAjaxHeader(request) {
  if (
    request.headers.get("X-Requested-With") !==
    "XMLHttpRequest"
  ) {
    throw new HttpError(403, "Invalid request header.");
  }
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";

  for (const part of cookie.split(";")) {
    const index = part.indexOf("=");

    if (index < 0) continue;

    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (key === name) return value;
  }

  return null;
}

function cookieHeader(token, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function bearer(request) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);

  return match ? match[1].trim() : null;
}

function isSuper(claims, env) {
  return String(claims.email || "").toLowerCase() ===
    String(env.SUPER_ADMIN_EMAIL || "").toLowerCase() &&
    claims.email_verified === true;
}

// ------------------------------------------------------------
// FIREBASE PUBLIC KEY VERIFICATION
// ------------------------------------------------------------

let firebaseKeysCache = null;
let firebaseKeysExpires = 0;

async function getFirebaseKeys() {
  if (firebaseKeysCache && Date.now() < firebaseKeysExpires) {
    return firebaseKeysCache;
  }

  const response = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );

  if (!response.ok) {
    throw new HttpError(503, "Firebase verification service unavailable.");
  }

  const data = await response.json();

  firebaseKeysCache = data.keys || [];
  firebaseKeysExpires = Date.now() + 60 * 60 * 1000;

  return firebaseKeysCache;
}

async function verifyFirebaseToken(token, env) {
  if (!token || token.length > 10000) {
    throw new HttpError(401, "Firebase token missing or invalid.");
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    throw new HttpError(401, "Invalid Firebase token.");
  }

  let header;
  let claims;

  try {
    header = JSON.parse(
      new TextDecoder().decode(decodeB64url(parts[0]))
    );

    claims = JSON.parse(
      new TextDecoder().decode(decodeB64url(parts[1]))
    );
  } catch {
    throw new HttpError(401, "Malformed Firebase token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new HttpError(401, "Invalid token algorithm.");
  }

  const keys = await getFirebaseKeys();
  const jwk = keys.find(key => key.kid === header.kid);

  if (!jwk) {
    throw new HttpError(401, "Unknown Firebase signing key.");
  }

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["verify"]
  );

  const signatureValid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeB64url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );

  if (!signatureValid) {
    throw new HttpError(401, "Invalid Firebase signature.");
  }

  const projectId = String(env.FIREBASE_PROJECT_ID || "");
  if (
    claims.aud !== projectId ||
    claims.iss !== `https://securetoken.google.com/${projectId}` ||
    !claims.sub ||
    claims.sub.length > 128
  ) {
    throw new HttpError(401, "Invalid Firebase token claims.");
  }

  if (
    !Number.isFinite(claims.exp) ||
    claims.exp <= now() ||
    !Number.isFinite(claims.iat) ||
    claims.iat > now() + 60 ||
    claims.iat < now() - 60 * 60 * 24
  ) {
    throw new HttpError(401, "Firebase token expired or invalid.");
  }

  if (!Number.isFinite(claims.auth_time) || claims.auth_time > now() + 60) {
    throw new HttpError(401, "Invalid authentication time.");
  }

  return claims;
}

// ------------------------------------------------------------
// FIREBASE ACCOUNT STATE / TOKEN REVOCATION CHECK
// ------------------------------------------------------------

async function verifyFirebaseAccountState(claims, token, env) {
  const apiKey = env.FIREBASE_WEB_API_KEY;

  if (!apiKey) {
    throw new HttpError(500, "Firebase Web API key is not configured.");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    }
  );

    if (!response.ok) {
    const errorData = await response.clone().json().catch(() => ({}));

    console.log("[FIREBASE LOOKUP DIAGNOSTIC]", {
      status: response.status,
      errorStatus: errorData.error?.status || null,
      errorMessage: errorData.error?.message || null
    });

    throw new HttpError(401, "Firebase account verification failed.");
  }

  const data = await response.json();
  const user = data.users?.[0];

  if (!user || user.localId !== claims.sub || user.disabled) {
    throw new HttpError(401, "Firebase account is disabled or unavailable.");
  }

  if (Number(user.validSince || 0) > Number(claims.auth_time)) {
    throw new HttpError(401, "Firebase session has been revoked.");
  }

  return user;
}

async function firebaseAuth(token, env) {
  const claims = await verifyFirebaseToken(token, env);

  await verifyFirebaseAccountState(claims, token, env);

  return claims;
}

function isGoogleLogin(claims) {
  return claims.firebase?.sign_in_provider === "google.com";
}

// ============================================================
// PART 1 END
// ============================================================

// ============================================================
// PART 2 OF 4 â€” FIRESTORE, SERVICE ACCOUNT & D1 SESSIONS
// ============================================================

let serviceTokenCache = null;
let serviceTokenExpires = 0;

// ------------------------------------------------------------
// SERVICE ACCOUNT JWT / OAUTH
// ------------------------------------------------------------

function pemToBytes(pem) {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");

  return decodeB64url(
    btoa(
      atob(base64)
        .split("")
        .map(char => char.charCodeAt(0))
        .reduce((result, code) => result + String.fromCharCode(code), "")
    )
  );
}

function getServiceAccount(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new HttpError(500, "Firebase service account is not configured.");
  }

  let account;

  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  } catch {
    throw new HttpError(500, "Firebase service account configuration is invalid.");
  }

  if (
    !account.client_email ||
    !account.private_key ||
    !account.project_id
  ) {
    throw new HttpError(500, "Firebase service account fields are missing.");
  }

  if (
    env.FIRESTORE_PROJECT_ID &&
    account.project_id !== env.FIRESTORE_PROJECT_ID
  ) {
    throw new HttpError(500, "Firebase service account project mismatch.");
  }

  return account;
}

async function getFirestoreAccessToken(env) {
  if (
    serviceTokenCache &&
    Date.now() < serviceTokenExpires - 60000
  ) {
    return serviceTokenCache;
  }

  const account = getServiceAccount(env);

  const header = {
    alg: "RS256",
    typ: "JWT"
  };

  const issuedAt = now();

  const payload = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: issuedAt,
    exp: issuedAt + 3600
  };

  const unsigned =
    b64url(new TextEncoder().encode(JSON.stringify(header))) +
    "." +
    b64url(new TextEncoder().encode(JSON.stringify(payload)));

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(account.private_key),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsigned)
  );

  const assertion = unsigned + "." + b64url(signature);

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    }
  );

  if (!response.ok) {
    throw new HttpError(502, "Unable to obtain Firestore access token.");
  }

  const result = await response.json();

  if (!result.access_token) {
    throw new HttpError(502, "Firestore access token missing.");
  }

  serviceTokenCache = result.access_token;
  serviceTokenExpires = Date.now() + Number(result.expires_in || 3600) * 1000;

  return serviceTokenCache;
}

// ------------------------------------------------------------
// FIRESTORE REST HELPERS
// ------------------------------------------------------------

async function firestoreRequest(env, path, options = {}) {
  const projectId = String(env.FIRESTORE_PROJECT_ID || "");

  if (!projectId) {
    throw new HttpError(500, "Firebase project ID is missing.");
  }

  const token = await getFirestoreAccessToken(env);

  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    }
  );

  const text = await response.text();

  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new HttpError(502, "Invalid Firestore response.");
    }
  }

  if (!response.ok) {
    if (response.status === 404) return null;

    if (response.status === 409) {
      throw new HttpError(409, "Firestore document conflict.");
    }

    throw new HttpError(502, "Firestore operation failed.");
  }

  return data;
}

function firestoreValueToJS(value) {
  if (!value || typeof value !== "object") return null;

  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("nullValue" in value) return null;
  if ("timestampValue" in value) return value.timestampValue;

  if ("arrayValue" in value) {
    return (value.arrayValue.values || [])
      .map(firestoreValueToJS);
  }

  if ("mapValue" in value) {
    return firestoreFieldsToObject(
      value.mapValue.fields || {}
    );
  }

  return null;
}

function firestoreFieldsToObject(fields = {}) {
  const result = {};

  for (const [key, value] of Object.entries(fields)) {
    result[key] = firestoreValueToJS(value);
  }

  return result;
}

function objectToFirestoreFields(object) {
  const fields = {};

  for (const [key, value] of Object.entries(object)) {
    if (value === undefined) continue;

    if (value === null) {
      fields[key] = { nullValue: null };
    } else if (typeof value === "string") {
      fields[key] = { stringValue: value };
    } else if (typeof value === "boolean") {
      fields[key] = { booleanValue: value };
    } else if (typeof value === "number" && Number.isInteger(value)) {
      fields[key] = { integerValue: String(value) };
    } else if (typeof value === "number") {
      fields[key] = { doubleValue: value };
    } else if (Array.isArray(value)) {
      fields[key] = {
        arrayValue: {
          values: value.map(item =>
            objectToFirestoreFields({ value: item }).value
          )
        }
      };
    } else if (typeof value === "object") {
      fields[key] = {
        mapValue: {
          fields: objectToFirestoreFields(value)
        }
      };
    }
  }

  return fields;
}

async function firestoreGet(env, collection, id) {
  if (!validDocId(id)) {
    throw new HttpError(400, "Invalid Firestore document ID.");
  }

  return firestoreRequest(
    env,
    `${encodeURIComponent(collection)}/${encodeURIComponent(id)}`
  );
}

async function firestorePatch(env, collection, id, values) {
  if (!validDocId(id)) {
    throw new HttpError(400, "Invalid Firestore document ID.");
  }

  const fields = objectToFirestoreFields(values);

  const params = new URLSearchParams();

  for (const key of Object.keys(fields)) {
    params.append("updateMask.fieldPaths", key);
  }

  return firestoreRequest(
    env,
    `${encodeURIComponent(collection)}/${encodeURIComponent(id)}?${params.toString()}`,
    {
      method: "PATCH",
      body: JSON.stringify({ fields })
    }
  );
}

async function firestoreList(env, collection, limit = 100) {
  const safeLimit = Math.min(
    Math.max(Number(limit) || 100, 1),
    100
  );

  const documents = [];
  let pageToken = "";

  for (let page = 0; page < 20; page++) {
    const params = new URLSearchParams({
      pageSize: String(safeLimit)
    });

    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const result = await firestoreRequest(
      env,
      `${encodeURIComponent(collection)}?${params.toString()}`
    );

    if (!result) break;

    documents.push(
      ...(result.documents || []).map(document => {
        const id = document.name.split("/").pop();

        return {
          id,
          ...firestoreFieldsToObject(document.fields || {})
        };
      })
    );

    pageToken = result.nextPageToken || "";

    if (!pageToken) break;

    if (page === 19) {
      throw new HttpError(
        413,
        "Firestore collection exceeds the safe listing limit."
      );
    }
  }

  return documents;
}

// ------------------------------------------------------------
// D1 ADMIN SESSION MANAGEMENT
// ------------------------------------------------------------

async function createAdminSession(env, uid) {
  const token = randomToken(32);
  const sessionHash = await sha256Hex(token);
  const expiresAt = now() + SESSION_SECONDS;

  await env.DB.prepare(`
    INSERT INTO admin_sessions
      (session_hash, uid, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).bind(
    sessionHash,
    uid,
    expiresAt,
    now()
  ).run();

  return {
    token,
    expiresAt
  };
}

async function getAdminSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);

  if (!token) return null;

  const sessionHash = await sha256Hex(token);

  const session = await env.DB.prepare(`
    SELECT
      s.uid,
      s.expires_at,
      u.email,
      u.role,
      u.status
    FROM admin_sessions s
    JOIN admin_users u ON u.uid = s.uid
    WHERE s.session_hash = ?
      AND s.revoked_at IS NULL
      AND s.expires_at > ?
      AND u.status = 'active'
    LIMIT 1
  `).bind(sessionHash, now()).first();

  if (!session) return null;

  await env.DB.prepare(`
    UPDATE admin_sessions
    SET last_seen_at = ?
    WHERE session_hash = ?
      AND revoked_at IS NULL
  `).bind(now(), sessionHash).run();

  return {
    uid: session.uid,
    email: session.email,
    role: session.role,
    permissions: PERMISSIONS[session.role] || [],
    sessionHash,
    expiresAt: Number(session.expires_at)
  };
}

async function revokeAdminSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);

  if (!token) return;

  const sessionHash = await sha256Hex(token);

  await env.DB.prepare(`
    UPDATE admin_sessions
    SET revoked_at = ?
    WHERE session_hash = ?
      AND revoked_at IS NULL
  `).bind(now(), sessionHash).run();
}

function requirePermission(actor, permission) {
  if (!actor) {
    throw new HttpError(401, "Authentication required.");
  }

  if (actor.role === "super_admin") return;

  const permissions = PERMISSIONS[actor.role] || [];

  if (!permissions.includes(permission)) {
    throw new HttpError(403, "Permission denied.");
  }
}

// ============================================================
// PART 2 END
// ============================================================

// ============================================================
// PART 3 OF 4 â€” LOGIN, ADMIN MANAGEMENT & AUDIT
// ============================================================

async function auditLog(env, actorUid, action, targetUid = null, details = {}) {
  await env.DB.prepare(`
    INSERT INTO admin_audit_logs
      (actor_uid, action, target_uid, details_json, created_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).bind(
    String(actorUid || "system"),
    cleanText(action, 100),
    targetUid ? String(targetUid) : null,
    JSON.stringify(details || {})
  ).run();
}

// ------------------------------------------------------------
// SUPER ADMIN SESSION
// ------------------------------------------------------------

async function createSuperAdminSession(env, claims) {
  const token = randomToken(32);
  const sessionHash = await sha256Hex(token);
  const expiresAt = now() + SESSION_SECONDS;

  await env.DB.prepare(`
    INSERT INTO super_admin_sessions
      (session_hash, uid, email, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).bind(
    sessionHash,
    claims.sub,
    String(claims.email || "").toLowerCase(),
    expiresAt,
    now()
  ).run();

  return { token, expiresAt };
}

async function superAdminLogin(firebaseToken, env) {
  const claims = await firebaseAuth(firebaseToken, env);

  if (!isGoogleLogin(claims) || !isSuper(claims, env)) {
    throw new HttpError(403, "Super-admin access denied.");
  }

  const session = await createSuperAdminSession(env, claims);

  await auditLog(env, claims.sub, "super_admin.login");

  return {
    session,
    user: {
      uid: claims.sub,
      email: claims.email,
      role: "super_admin",
      permissions: ["*"]
    }
  };
}

async function getSuperAdminSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;

  const sessionHash = await sha256Hex(token);

  const row = await env.DB.prepare(`
    SELECT uid, email, expires_at
    FROM super_admin_sessions
    WHERE session_hash = ?
      AND revoked_at IS NULL
      AND expires_at > ?
    LIMIT 1
  `).bind(sessionHash, now()).first();

  if (!row) return null;

  if (
    String(row.email).toLowerCase() !==
    String(env.SUPER_ADMIN_EMAIL || "").toLowerCase()
  ) {
    return null;
  }

  await env.DB.prepare(`
    UPDATE super_admin_sessions
    SET last_seen_at = ?
    WHERE session_hash = ?
      AND revoked_at IS NULL
  `).bind(now(), sessionHash).run();

  return {
    uid: row.uid,
    email: row.email,
    role: "super_admin",
    permissions: ["*"],
    sessionHash,
    expiresAt: Number(row.expires_at)
  };
}

async function revokeSuperAdminSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return;

  const sessionHash = await sha256Hex(token);

  await env.DB.prepare(`
    UPDATE super_admin_sessions
    SET revoked_at = ?
    WHERE session_hash = ?
      AND revoked_at IS NULL
  `).bind(now(), sessionHash).run();
}

async function logout(request, env) {
  await revokeAdminSession(request, env);
  await revokeSuperAdminSession(request, env);

  return { success: true };
}

async function requireSuperAdmin(request, env) {
  const actor = await getSuperAdminSession(request, env);

  if (!actor) {
    throw new HttpError(401, "Super-admin session required.");
  }

  return actor;
}

// ------------------------------------------------------------
// ADMIN LOGIN
// ------------------------------------------------------------

async function adminLogin(firebaseToken, env) {
  const claims = await firebaseAuth(firebaseToken, env);

  if (!isGoogleLogin(claims) || claims.email_verified !== true) {
    throw new HttpError(403, "Verified Google sign-in is required.");
  }

  const admin = await env.DB.prepare(`
    SELECT uid, email, role, status
    FROM admin_users
    WHERE uid = ?
    LIMIT 1
  `).bind(claims.sub).first();

  if (!admin || admin.status !== "active") {
    throw new HttpError(403, "Admin account is not active.");
  }

  if (
    String(admin.email).toLowerCase() !==
    String(claims.email || "").toLowerCase()
  ) {
    throw new HttpError(403, "Admin email mismatch.");
  }

  const session = await createAdminSession(env, admin.uid);

  await auditLog(env, admin.uid, "admin.login");

  return {
    session,
    user: {
      uid: admin.uid,
      email: admin.email,
      role: admin.role,
      permissions: PERMISSIONS[admin.role] || []
    }
  };
}

// ------------------------------------------------------------
// ADMIN LIST
// ------------------------------------------------------------

async function listAdmins(env) {
  const result = await env.DB.prepare(`
    SELECT
      u.uid,
      u.email,
      u.role,
      u.status,
      u.created_by,
      u.created_at,
      u.updated_at,
      CASE
        WHEN c.uid IS NOT NULL AND c.credentials_enabled = 1
        THEN 1 ELSE 0
      END AS credentials_enabled
    FROM admin_users u
    LEFT JOIN admin_credentials c ON c.uid = u.uid
    WHERE LOWER(u.email) <> LOWER(?)
    ORDER BY u.created_at DESC
    LIMIT 500
  `).bind(String(env.SUPER_ADMIN_EMAIL || "")).all();

  return result.results || [];
}

// ------------------------------------------------------------
// CREATE ADMIN
// ------------------------------------------------------------

async function createAdmin(env, actor, body) {
  const firebaseToken = cleanText(body.firebaseToken, 10000);
  const role = cleanText(body.role, 40).toLowerCase();

  if (!firebaseToken) {
    throw new HttpError(400, "Candidate Firebase token is required.");
  }

  if (!ROLES.includes(role)) {
    throw new HttpError(400, "Invalid admin role.");
  }

  const candidate = await firebaseAuth(firebaseToken, env);

  if (
    !isGoogleLogin(candidate) ||
    candidate.email_verified !== true ||
    !candidate.email
  ) {
    throw new HttpError(403, "Candidate must have a verified Google account.");
  }

  const uid = candidate.sub;
  const email = String(candidate.email).trim().toLowerCase();

  if (!validUid(uid)) {
    throw new HttpError(400, "Invalid Firebase UID.");
  }

  const existing = await env.DB.prepare(`
    SELECT uid FROM admin_users WHERE uid = ? LIMIT 1
  `).bind(uid).first();

  if (existing) {
    throw new HttpError(409, "Admin account already exists.");
  }

  await env.DB.prepare(`
    INSERT INTO admin_users
      (uid, email, role, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, 'active', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  `).bind(
    uid,
    email,
    role,
    actor.uid
  ).run();

  await auditLog(env, actor.uid, "admin.create", uid, {
    email,
    role
  });

  return {
    uid,
    email,
    role,
    status: "active"
  };
}

// ------------------------------------------------------------
// LAST ACTIVE ADMIN PROTECTION
// ------------------------------------------------------------

async function countActiveAdmins(env) {
  const row = await env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM admin_users
    WHERE role = 'admin'
      AND status = 'active'
  `).first();

  return Number(row?.total || 0);
}

// ------------------------------------------------------------
// UPDATE ADMIN
// ------------------------------------------------------------

async function updateAdmin(env, actor, body) {
  const uid = cleanText(body.uid, 128);
  const role = cleanText(body.role, 40).toLowerCase();
  const status = cleanText(body.status, 20).toLowerCase();

  if (!validUid(uid)) {
    throw new HttpError(400, "Invalid admin UID.");
  }

  if (!ROLES.includes(role)) {
    throw new HttpError(400, "Invalid admin role.");
  }

  if (!["active", "suspended"].includes(status)) {
    throw new HttpError(400, "Invalid admin status.");
  }

  const existing = await env.DB.prepare(`
    SELECT uid, email, role, status
    FROM admin_users
    WHERE uid = ?
    LIMIT 1
  `).bind(uid).first();

  if (!existing) {
    throw new HttpError(404, "Admin not found.");
  }

  if (
    existing.role === "admin" &&
    existing.status === "active" &&
    (role !== "admin" || status !== "active") &&
    await countActiveAdmins(env) <= 1
  ) {
    throw new HttpError(409, "Cannot remove the last active admin.");
  }

  const result = await env.DB.prepare(`
    UPDATE admin_users
    SET role = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE uid = ?
      AND role = ?
      AND status = ?
  `).bind(
    role,
    status,
    uid,
    existing.role,
    existing.status
  ).run();

  if (!result.meta?.changes) {
    throw new HttpError(409, "Admin record changed. Refresh and retry.");
  }

  if (status !== "active") {
    await env.DB.prepare(`
      UPDATE admin_sessions
      SET revoked_at = ?
      WHERE uid = ?
        AND revoked_at IS NULL
    `).bind(now(), uid).run();
  }

  await auditLog(env, actor.uid, "admin.update", uid, {
    oldRole: existing.role,
    newRole: role,
    oldStatus: existing.status,
    newStatus: status
  });

  return { success: true };
}

// ------------------------------------------------------------
// DELETE ADMIN
// ------------------------------------------------------------

async function deleteAdmin(env, actor, body) {
  const uid = cleanText(body.uid, 128);

  if (!validUid(uid)) {
    throw new HttpError(400, "Invalid admin UID.");
  }

  if (uid === actor.uid) {
    throw new HttpError(400, "You cannot delete your own account.");
  }

  const existing = await env.DB.prepare(`
    SELECT uid, email, role, status
    FROM admin_users
    WHERE uid = ?
    LIMIT 1
  `).bind(uid).first();

  if (!existing) {
    throw new HttpError(404, "Admin not found.");
  }

  if (
    existing.role === "admin" &&
    existing.status === "active" &&
    await countActiveAdmins(env) <= 1
  ) {
    throw new HttpError(409, "Cannot delete the last active admin.");
  }

  const result = await env.DB.prepare(`
    DELETE FROM admin_users
    WHERE uid = ?
      AND role = ?
      AND status = ?
  `).bind(
    uid,
    existing.role,
    existing.status
  ).run();

  if (!result.meta?.changes) {
    throw new HttpError(409, "Admin record changed. Refresh and retry.");
  }

  await auditLog(env, actor.uid, "admin.delete", uid, {
    email: existing.email,
    role: existing.role
  });

  return { success: true };
}

// ============================================================
// PART 3 END
// ============================================================

// ============================================================
// PART 4 OF 4 â€” FEEDBACK, INVENTORY, DASHBOARD & ROUTER
// ============================================================

// ------------------------------------------------------------
// FEEDBACK
// ------------------------------------------------------------

async function listFeedback(env) {
  const documents = await firestoreList(env, "feedbacks", 100);

  return documents.sort((a, b) => {
    const timeA = Date.parse(a.timestamp || "") || 0;
    const timeB = Date.parse(b.timestamp || "") || 0;
    return timeB - timeA;
  });
}

async function feedbackAction(env, actor, action, body) {
  const id = cleanText(body.id || body.documentId, 150);

  if (!validDocId(id)) {
    throw new HttpError(400, "Valid feedback document ID is required.");
  }

  const existing = await firestoreGet(env, "feedbacks", id);

  if (!existing) {
    throw new HttpError(404, "Feedback not found.");
  }

  let changes = {};

  if (action === "approve") {
    changes = { status: "approved" };
  } else if (action === "reject") {
    changes = { status: "rejected" };
  } else if (action === "edit") {
    const text = cleanText(body.text, 3000);
    const rating = Number(body.rating);

    if (!text) {
      throw new HttpError(400, "Feedback text is required.");
    }

    if (
      body.rating !== undefined &&
      (!Number.isInteger(rating) || rating < 1 || rating > 5)
    ) {
      throw new HttpError(400, "Rating must be an integer from 1 to 5.");
    }

    changes = { text };

    if (body.rating !== undefined) {
      changes.rating = rating;
    }
  } else if (action === "reply") {
    const reply = cleanText(body.reply || body.adminReply, 2000);

    if (!reply) {
      throw new HttpError(400, "Reply text is required.");
    }

    changes = {
      adminReply: reply,
      repliedAt: new Date().toISOString()
    };
  } else {
    throw new HttpError(400, "Unknown feedback action.");
  }

  await firestorePatch(env, "feedbacks", id, changes);

  await auditLog(env, actor.uid, `feedback.${action}`, id, {
    fields: Object.keys(changes)
  });

  return {
    success: true,
    id,
    action,
    changes
  };
}

async function deleteFeedback(env, actor, body) {
  const id = cleanText(body.id || body.documentId, 150);

  if (!validDocId(id)) {
    throw new HttpError(400, "Valid feedback document ID is required.");
  }

  const existing = await firestoreGet(env, "feedbacks", id);

  if (!existing) {
    throw new HttpError(404, "Feedback not found.");
  }

  await firestoreRequest(
    env,
    `feedbacks/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );

  await auditLog(env, actor.uid, "feedback.delete", id);

  return { success: true, id, deleted: true };
}

// ------------------------------------------------------------
// INVENTORY
// ------------------------------------------------------------

async function listInventory(env) {
  return firestoreList(env, "store_inventory", 100);
}

function validateStock(value) {
  const stock = Number(value);

  if (
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 1000000
  ) {
    throw new HttpError(
      400,
      "Stock must be a whole number between 0 and 1000000."
    );
  }

  return stock;
}

async function updateInventory(env, actor, body) {
  const id = cleanText(body.id || body.productId, 150);

  if (!validDocId(id)) {
    throw new HttpError(400, "Valid product ID is required.");
  }

  const stock = validateStock(body.stock);

  const existing = await firestoreGet(env, "store_inventory", id);

  if (!existing) {
    throw new HttpError(404, "Inventory product not found.");
  }

  await firestorePatch(env, "store_inventory", id, {
    stock,
    lastUpdated: new Date().toISOString()
  });

  await auditLog(env, actor.uid, "inventory.update", id, {
    oldStock: existing.stock,
    newStock: stock
  });

  return { success: true, id, stock };
}

async function bulkInventory(env, actor, body) {
  if (!Array.isArray(body.items) || body.items.length < 1 ||
      body.items.length > 100) {
    throw new HttpError(400, "Provide between 1 and 100 inventory items.");
  }

  const seen = new Set();
  const updates = [];

  for (const item of body.items) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, "Invalid inventory item.");
    }

    const id = cleanText(item.id || item.productId, 150);

    if (!validDocId(id) || seen.has(id)) {
      throw new HttpError(400, "Invalid or duplicate product ID.");
    }

    seen.add(id);

    updates.push({
      id,
      stock: validateStock(item.stock)
    });
  }

  const results = [];

  for (const item of updates) {
    const existing = await firestoreGet(
      env,
      "store_inventory",
      item.id
    );

    if (!existing) {
      results.push({
        id: item.id,
        success: false,
        error: "Product not found."
      });
      continue;
    }

    await firestorePatch(env, "store_inventory", item.id, {
      stock: item.stock,
      lastUpdated: new Date().toISOString()
    });

    results.push({
      id: item.id,
      success: true,
      stock: item.stock
    });

    await auditLog(env, actor.uid, "inventory.bulk_update", item.id, {
      oldStock: existing.stock,
      newStock: item.stock
    });
  }

  return {
    success: results.every(item => item.success),
    results
  };
}

// ------------------------------------------------------------
// DASHBOARD STATISTICS
// ------------------------------------------------------------

async function dashboardStats(env) {
  const [feedback, inventory, adminCount, pendingCount, auditCount] =
    await Promise.all([
      firestoreList(env, "feedbacks", 100),
      firestoreList(env, "store_inventory", 100),
      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM admin_users
        WHERE status = 'active'
          AND LOWER(email) <> LOWER(?)
      `).bind(String(env.SUPER_ADMIN_EMAIL || "")).first(),
      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM admin_users
        WHERE status = 'suspended'
          AND LOWER(email) <> LOWER(?)
      `).bind(String(env.SUPER_ADMIN_EMAIL || "")).first(),
      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM admin_audit_logs
      `).first()
    ]);

  const approved = feedback.filter(
    item => item.status === "approved"
  ).length;

  const rejected = feedback.filter(
    item => item.status === "rejected"
  ).length;

  const pending = feedback.filter(
    item => !item.status || item.status === "pending"
  ).length;

  const totalStock = inventory.reduce(
    (sum, item) => sum + (
      Number.isInteger(Number(item.stock)) &&
      Number(item.stock) >= 0
        ? Number(item.stock)
        : 0
    ),
    0
  );

  return {
    feedback: {
      total: feedback.length,
      approved,
      rejected,
      pending
    },
    inventory: {
      products: inventory.length,
      totalStock,
      lowStock: inventory.filter(
        item => Number(item.stock) <= 5
      ).length
    },
    admins: {
      active: Number(adminCount?.total || 0),
      suspended: Number(pendingCount?.total || 0)
    },
    auditLogs: Number(auditCount?.total || 0)
  };
}

// ------------------------------------------------------------
// AUDIT LOG LIST
// ------------------------------------------------------------

async function listAuditLogs(env, limit = 100) {
  const safeLimit = Math.min(
    Math.max(Number(limit) || 100, 1),
    200
  );

  const result = await env.DB.prepare(`
    SELECT
      id,
      actor_uid,
      action,
      target_uid,
      details_json,
      created_at
    FROM admin_audit_logs
    ORDER BY id DESC
    LIMIT ?
  `).bind(safeLimit).all();

  return (result.results || []).map(row => {
    let details = {};

    try {
      details = JSON.parse(row.details_json || "{}");
    } catch {
      details = {};
    }

    return {
      id: row.id,
      actorUid: row.actor_uid,
      action: row.action,
      targetUid: row.target_uid,
      details,
      createdAt: row.created_at
    };
  });
}

// ------------------------------------------------------------
// AUTHENTICATED ACTOR
// ------------------------------------------------------------

async function getRequestActor(request, env) {
  const superAdmin = await getSuperAdminSession(request, env);

  if (superAdmin) return superAdmin;

  return getAdminSession(request, env);
}

function requireActorPermission(actor, permission) {
  if (!actor) {
    throw new HttpError(401, "Authentication required.");
  }

  requirePermission(actor, permission);
}

// ============================================================
// ROUTER HELPERS
// ============================================================

function corsHeaders(request) {
  const origin = request.headers.get("Origin");

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function withHeaders(response, extraHeaders = {}) {
  const headers = new Headers(response.headers);

  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function requireSuperActor(request, env) {
  return requireSuperAdmin(request, env);
}

// ============================================================
// MAIN ROUTER
// ============================================================

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  checkOrigin(request, env);

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(request)
    });
  }

  requireAjaxHeader(request);

  if (method === "GET" && path === "/health") {
    return json({
      success: true,
      service: "Mahadev Astrologer MA Admin API",
      version: "2.0"
    });
  }

  // ----------------------------------------------------------
  // LOGIN
  // ----------------------------------------------------------

  if (method === "POST" && path === "/auth/login") {
    const body = await readBody(request);
    const result = await adminLogin(body.firebaseToken, env);

    return json({
      success: true,
      user: result.user,
      expiresAt: result.session.expiresAt
    }, 200, {
      "Set-Cookie": cookieHeader(result.session.token),
      ...corsHeaders(request)
    });
  }

  if (method === "POST" && path === "/auth/super-admin/login") {
    const body = await readBody(request);
    const result = await superAdminLogin(body.firebaseToken, env);

    return json({
      success: true,
      user: result.user,
      expiresAt: result.session.expiresAt
    }, 200, {
      "Set-Cookie": cookieHeader(result.session.token),
      ...corsHeaders(request)
    });
  }

  // ----------------------------------------------------------
  // SESSION STATUS
  // ----------------------------------------------------------

  if (method === "GET" && path === "/auth/session") {
    const actor = await getRequestActor(request, env);

    if (!actor) {
      throw new HttpError(401, "No active admin session.");
    }

    return json({
      authenticated: true,
      user: {
        uid: actor.uid,
        email: actor.email,
        role: actor.role,
        permissions: actor.permissions || []
      },
      expiresAt: actor.expiresAt || null
    });
  }

  // ----------------------------------------------------------
  // LOGOUT
  // ----------------------------------------------------------

  if (method === "POST" && path === "/auth/logout") {
    await logout(request, env);

    return json(
      { success: true },
      200,
      { "Set-Cookie": clearSessionCookie() }
    );
  }

  // ----------------------------------------------------------
  // SUPER ADMIN ROUTES
  // ----------------------------------------------------------

  if (path === "/admin/create" && method === "POST") {
    const actor = await requireSuperActor(request, env);
    const body = await readBody(request);

    const result = await createAdmin(env, actor, body);

    return json({ success: true, admin: result }, 201);
  }

  if (path === "/admin/list" && method === "GET") {
    await requireSuperActor(request, env);

    return json({
      success: true,
      admins: await listAdmins(env)
    });
  }

  if (path === "/admin/update" && method === "POST") {
    const actor = await requireSuperActor(request, env);
    const body = await readBody(request);

    return json({
      success: true,
      result: await updateAdmin(env, actor, body)
    });
  }

  if (path === "/admin/delete" && method === "POST") {
    const actor = await requireSuperActor(request, env);
    const body = await readBody(request);

    return json({
      success: true,
      result: await deleteAdmin(env, actor, body)
    });
  }

  // ----------------------------------------------------------
  // DASHBOARD
  // ----------------------------------------------------------

  if (path === "/dashboard/stats" && method === "GET") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "dashboard.read");

    return json({
      success: true,
      stats: await dashboardStats(env)
    });
  }

  // ----------------------------------------------------------
  // FEEDBACK
  // ----------------------------------------------------------

  if (path === "/feedback/list" && method === "GET") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "feedback.read");

    return json({
      success: true,
      feedback: await listFeedback(env)
    });
  }

  const feedbackRoutes = {
    "/feedback/approve": "approve",
    "/feedback/reject": "reject",
    "/feedback/edit": "edit",
    "/feedback/reply": "reply"
  };

  if (method === "POST" && feedbackRoutes[path]) {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "feedback.manage");

    const body = await readBody(request);

    return json({
      success: true,
      result: await feedbackAction(
        env,
        actor,
        feedbackRoutes[path],
        body
      )
    });
  }

  if (path === "/feedback/delete" && method === "POST") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "feedback.manage");

    const body = await readBody(request);

    return json({
      success: true,
      result: await deleteFeedback(env, actor, body)
    });
  }

  // ----------------------------------------------------------
  // INVENTORY
  // ----------------------------------------------------------

  if (path === "/inventory/list" && method === "GET") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "inventory.read");

    return json({
      success: true,
      inventory: await listInventory(env)
    });
  }

  if (path === "/inventory/update" && method === "POST") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "inventory.manage");

    const body = await readBody(request);

    return json({
      success: true,
      result: await updateInventory(env, actor, body)
    });
  }

  if (path === "/inventory/bulk-update" && method === "POST") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "inventory.manage");

    const body = await readBody(request);

    return json({
      success: true,
      result: await bulkInventory(env, actor, body)
    });
  }

  // ----------------------------------------------------------
  // AUDIT LOGS
  // ----------------------------------------------------------

  if (path === "/audit/list" && method === "GET") {
    const actor = await getRequestActor(request, env);
    requireActorPermission(actor, "audit.read");

    return json({
      success: true,
      logs: await listAuditLogs(env, url.searchParams.get("limit"))
    });
  }

  throw new HttpError(404, "API route not found.");
}

// ============================================================
// WORKER EXPORT
// ============================================================

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request);

    try {
      const response = await handleRequest(request, env);

      return withHeaders(response, cors);
    } catch (error) {
      const status =
        error instanceof HttpError ? error.status : 500;

      if (status >= 500) {
        console.error("MA Admin API error:", error.message);
      }

      return json({
        success: false,
        error: status >= 500
          ? "Internal server error."
          : error.message
      }, status, cors);
    }
  }
};

// ============================================================
// PART 4 END â€” WORKER FILE COMPLETE
// ============================================================






