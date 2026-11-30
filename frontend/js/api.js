/* ════════════════════════════════════════════════════════════
   api.js — the wire to FastAPI
   ════════════════════════════════════════════════════════════ */

const TOKEN_KEY = "marginalia.token";
const API_KEY = "marginalia.api";

/** Ports we assume belong to a separate dev server (Live Server, Vite, …). */
const DEV_SERVER_PORTS = new Set(["3000", "4200", "5173", "5500", "8080", "1313"]);
const DEV_API = "http://127.0.0.1:8000";

/**
 * Where the API lives.
 *   1. `localStorage["marginalia.api"]` wins, always.
 *   2. file:// or a known dev-server port  -> assume uvicorn on :8000.
 *   3. otherwise the page is served by FastAPI itself -> same origin.
 */
export const API_BASE = (() => {
  const override = localStorage.getItem(API_KEY);
  if (override) return override.replace(/\/+$/, "");
  if (location.protocol === "file:") return DEV_API;
  if (DEV_SERVER_PORTS.has(location.port)) return DEV_API;
  return location.origin;
})();

/* ── token ─────────────────────────────────────────────────── */

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (v) => localStorage.setItem(TOKEN_KEY, v),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/* ── errors ────────────────────────────────────────────────── */

export class ApiError extends Error {
  constructor(message, status, fields = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields; // { fieldName: message } from 422 payloads
  }
  get isAuth() {
    return this.status === 401;
  }
}

/**
 * The backend speaks two error dialects:
 *   AppException      -> { detail: "message" }
 *   Pydantic / 422    -> { detail: [{ loc: [...], msg: "...", type: "..." }] }
 * Flatten both into one message plus a per-field map.
 */
function readError(payload, status) {
  const detail = payload?.detail;

  if (typeof detail === "string") return { message: detail, fields: {} };

  if (Array.isArray(detail)) {
    const fields = {};
    const lines = detail.map((item) => {
      const path = Array.isArray(item.loc) ? item.loc : [];
      const name = path.filter((p) => p !== "body" && p !== "query" && p !== "path").pop();
      // Pydantic prefixes value errors; drop the noise.
      const msg = String(item.msg ?? "invalid value").replace(/^(Value|Assertion) error,?\s*/i, "");
      if (typeof name === "string") fields[name] = msg;
      return name ? `${String(name).replace(/_/g, " ")}: ${msg}` : msg;
    });
    return { message: [...new Set(lines)].join(" · "), fields };
  }

  return { message: `Request failed (${status})`, fields: {} };
}

/* ── core request ──────────────────────────────────────────── */

async function request(method, path, { body, auth = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const t = token.get();
    if (t) headers.Authorization = `Bearer ${t}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      `Cannot reach the archive at ${API_BASE}. Is the API running?`,
      0
    );
  }

  if (res.status === 204) return null;

  const raw = await res.text();
  let payload = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const { message, fields } = readError(payload, res.status);
    throw new ApiError(message, res.status, fields);
  }

  return payload;
}

/* ── endpoints ─────────────────────────────────────────────── */

export const api = {
  login: (email, password) =>
    request("POST", "/auth/login", { body: { email, password }, auth: false }),

  register: (data) =>
    request("POST", "/auth/register", { body: data, auth: false }),

  me: () => request("GET", "/user/me"),

  updateMe: (data) => request("PATCH", "/user/me", { body: data }),

  listNotes: () => request("GET", "/notes/"),

  createNote: (title, content) =>
    request("POST", "/notes/", { body: { title, content } }),

  updateNote: (id, data) => request("PATCH", `/notes/${id}`, { body: data }),

  deleteNote: (id) => request("DELETE", `/notes/${id}`),
};
