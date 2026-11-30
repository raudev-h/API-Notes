/* ════════════════════════════════════════════════════════════
   app.js — Marginalia
   ════════════════════════════════════════════════════════════ */

import { api, token, ApiError, API_BASE } from "./api.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const THEME_KEY = "marginalia.theme";
const DRAFT_ID = "__draft__";
const AUTOSAVE_MS = 1400;
const LIMITS = { title: 225, content: 500 };

/* ── state ─────────────────────────────────────────────────── */

const state = {
  user: null,
  notes: [],
  /** An unsaved new card, kept in the drawer until filed or discarded. */
  draft: null,
  activeId: null,
  /** Last persisted values of the open card, for dirty-checking. */
  baseline: { title: "", content: "" },
  query: "",
  authMode: "login",
  saving: false,
  inflight: null,
  saveTimer: null,
};

/* ════════════════════════════════════════════════════════════
   helpers
   ════════════════════════════════════════════════════════════ */

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function highlight(text, query) {
  const safe = escapeHtml(text);
  if (!query) return safe;
  const needle = escapeRegex(escapeHtml(query));
  return safe.replace(new RegExp(`(${needle})`, "gi"), "<mark>$1</mark>");
}

/**
 * The API returns naive timestamps (no offset). Postgres `now()` is stored in
 * UTC in every deployment we target, so read them as UTC rather than local.
 */
function parseTs(value) {
  if (!value) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const absFmt = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const relFmt = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

const UNITS = [
  ["year", 31536e6],
  ["month", 2592e6],
  ["week", 6048e5],
  ["day", 864e5],
  ["hour", 36e5],
  ["minute", 6e4],
];

function fmtRel(date) {
  if (!date) return "—";
  // Clock skew between server and browser must never read as "in 3 hours".
  const elapsed = Math.max(0, Date.now() - date.getTime());
  if (elapsed < 45e3) return "just now";
  if (elapsed > 6 * 864e5) return absFmt.format(date);
  for (const [unit, ms] of UNITS) {
    if (elapsed >= ms) return relFmt.format(-Math.round(elapsed / ms), unit);
  }
  return "just now";
}

const fmtAbs = (date) => (date ? absFmt.format(date) : "—");

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "··";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

/* ── toasts ────────────────────────────────────────────────── */

function toast(message, kind = "ok") {
  const el = document.createElement("div");
  el.className = `toast toast--${kind}`;
  el.textContent = message;
  $("#toasts").append(el);
  setTimeout(() => {
    el.classList.add("is-out");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }, kind === "bad" ? 5200 : 2800);
}

/** Wrap an async button action in a spinner + guard. */
async function withBusy(btn, fn) {
  if (btn.classList.contains("is-busy")) return;
  btn.classList.add("is-busy");
  try {
    return await fn();
  } finally {
    btn.classList.remove("is-busy");
  }
}

/* ── theme ─────────────────────────────────────────────────── */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}

(function initTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  applyTheme(stored ?? (prefersDark ? "night" : "paper"));
})();

/* ════════════════════════════════════════════════════════════
   views
   ════════════════════════════════════════════════════════════ */

function showAuth() {
  $("#view-app").hidden = true;
  $("#view-auth").hidden = false;
  $("#boot").classList.add("is-gone");
}

function showApp() {
  $("#view-auth").hidden = true;
  $("#view-app").hidden = false;
  $("#boot").classList.add("is-gone");
}

/* ════════════════════════════════════════════════════════════
   auth
   ════════════════════════════════════════════════════════════ */

const authForm = $("#form-auth");
const authError = $("#auth-error");

function setAuthMode(mode) {
  state.authMode = mode;
  $$(".tabs__btn").forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-selected", String(on));
  });
  $$("[data-only]").forEach((el) => {
    el.hidden = el.dataset.only !== mode;
  });
  const register = mode === "register";
  $("#auth-lede").textContent = register
    ? "A drawer of your own, in one minute."
    : "Return to your drawer.";
  $("#auth-submit .btn__text").textContent = register ? "Open the drawer" : "Sign in";
  authForm.password.autocomplete = register ? "new-password" : "current-password";
  clearAuthError();
}

function clearAuthError() {
  authError.hidden = true;
  authError.textContent = "";
  $$(".field", authForm).forEach((f) => f.classList.remove("is-bad"));
}

function showAuthError(err) {
  authError.textContent = err.message;
  authError.hidden = false;
  for (const name of Object.keys(err.fields ?? {})) {
    authForm.querySelector(`[name="${name}"]`)?.closest(".field")?.classList.add("is-bad");
  }
}

$$(".tabs__btn").forEach((b) => b.addEventListener("click", () => setAuthMode(b.dataset.mode)));
$$("[data-goto]").forEach((b) =>
  b.addEventListener("click", () => setAuthMode(b.dataset.goto))
);

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearAuthError();

  const data = Object.fromEntries(new FormData(authForm));
  const email = data.email.trim();
  const register = state.authMode === "register";

  // Catch what we can before spending a round trip.
  if (!email || !data.password) {
    return showAuthError(new ApiError("Email and password are both required.", 0));
  }
  if (register) {
    if (data.name.trim().length < 2) {
      return showAuthError(new ApiError("Your name needs at least two characters.", 0, { name: "too short" }));
    }
    if (data.password.length < 8) {
      return showAuthError(new ApiError("Password must be at least 8 characters.", 0, { password: "too short" }));
    }
    if (data.password !== data.confirm_password) {
      return showAuthError(new ApiError("The two passwords do not match.", 0, { confirm_password: "mismatch" }));
    }
  }

  await withBusy($("#auth-submit"), async () => {
    try {
      if (register) {
        await api.register({
          name: data.name.trim(),
          email,
          password: data.password,
          confirm_password: data.confirm_password,
        });
      }
      const { access_token } = await api.login(email, data.password);
      token.set(access_token);
      authForm.reset();
      await enterArchive();
      toast(register ? "Drawer opened" : "Signed in");
    } catch (err) {
      showAuthError(err instanceof ApiError ? err : new ApiError(String(err), 0));
    }
  });
});

/* ════════════════════════════════════════════════════════════
   the drawer
   ════════════════════════════════════════════════════════════ */

const cardsEl = $("#cards");
const drawerEmpty = $("#drawer-empty");

const sortedNotes = () =>
  [...state.notes].sort(
    (a, b) => (parseTs(b.updated_at)?.getTime() ?? 0) - (parseTs(a.updated_at)?.getTime() ?? 0)
  );

function matches(note, q) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return (
    note.title.toLowerCase().includes(needle) ||
    note.content.toLowerCase().includes(needle)
  );
}

/** `deal` staggers the cards in — only on a fresh drawer, never while typing. */
function renderDrawer({ deal = false } = {}) {
  const q = state.query.trim();
  const visible = sortedNotes().filter((n) => matches(n, q));

  cardsEl.innerHTML = "";
  let i = 0;

  // The unsaved card sits at the front of the drawer, dashed and unfiled.
  if (state.draft) {
    cardsEl.append(draftCard(i++));
  }

  for (const note of visible) {
    cardsEl.append(noteCard(note, q, i++));
  }

  if (deal) $$(".card", cardsEl).forEach((c) => c.classList.add("card--deal"));

  const nothing = !state.draft && visible.length === 0;
  drawerEmpty.hidden = !nothing;
  if (nothing) {
    const searching = Boolean(q);
    $("#drawer-empty-t").textContent = searching ? "Nothing filed under that." : "The drawer is empty.";
    $("#drawer-empty-s").textContent = searching
      ? `No card mentions “${q}”. Try a shorter word.`
      : "Start with one card. It only has to hold one thought.";
  }

  $("#stamp-n").textContent = state.notes.length;
  $("#stamp-count .stamp__bot").textContent = state.notes.length === 1 ? "card" : "cards";
}

function draftCard(index) {
  const li = document.createElement("li");
  li.className = "card card--draft";
  li.dataset.id = DRAFT_ID;
  li.style.setProperty("--i", index);
  li.tabIndex = 0;
  li.classList.toggle("is-on", state.activeId === DRAFT_ID);

  const title = state.draft.title.trim() || "Untitled card";
  const body = state.draft.content.trim() || "Nothing written yet.";
  li.innerHTML = `
    <h3 class="card__title">${escapeHtml(title)}</h3>
    <p class="card__excerpt">${escapeHtml(body)}</p>
    <footer class="card__meta"><span>unfiled draft</span><span>${state.draft.content.length} ch</span></footer>`;
  return li;
}

function noteCard(note, query, index) {
  const li = document.createElement("li");
  li.className = "card";
  li.dataset.id = note.id;
  li.style.setProperty("--i", index);
  li.tabIndex = 0;
  li.classList.toggle("is-on", state.activeId === note.id);

  li.innerHTML = `
    <h3 class="card__title">${highlight(note.title, query)}</h3>
    <p class="card__excerpt">${highlight(note.content, query)}</p>
    <footer class="card__meta">
      <span>${escapeHtml(fmtRel(parseTs(note.updated_at)))}</span>
      <span>${note.content.length} ch</span>
    </footer>`;
  return li;
}

cardsEl.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) select(card.dataset.id);
});

cardsEl.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".card");
  if (!card) return;
  e.preventDefault();
  select(card.dataset.id);
});

$("#search").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderDrawer();
});

/* ════════════════════════════════════════════════════════════
   the desk
   ════════════════════════════════════════════════════════════ */

const sheet = $("#sheet");
const deskEmpty = $("#desk-empty");
const titleEl = $("#note-title");
const bodyEl = $("#note-content");
const dirtyEl = $("#dirty");

const activeNote = () => state.notes.find((n) => n.id === state.activeId) ?? null;

const isDirty = () =>
  titleEl.value !== state.baseline.title || bodyEl.value !== state.baseline.content;

/**
 * Persist (or refuse to abandon) the open card before moving on.
 * A draft is safe to leave — it stays in the drawer until filed or discarded.
 */
async function leaveCurrent() {
  if (!state.activeId) return true;
  if (
    state.activeId !== DRAFT_ID &&
    isDirty() &&
    (!titleEl.value.trim() || !bodyEl.value.trim())
  ) {
    toast("This card still needs a title and a body.", "bad");
    return false;
  }
  return flushSave({ silent: true });
}

async function select(id) {
  if (id === state.activeId) {
    $(".shell").classList.add("is-desk"); // small screens: bring the desk forward
    return;
  }
  if (!(await leaveCurrent())) return;
  openCard(id);
}

function openCard(id) {
  state.activeId = id;

  if (id === DRAFT_ID) {
    state.baseline = { title: "", content: "" };
    titleEl.value = state.draft.title;
    bodyEl.value = state.draft.content;
    $("#meta-created").textContent = "new card";
    $("#meta-updated").textContent = "not yet filed";
    $("#btn-delete").textContent = "Discard draft";
  } else {
    const note = state.notes.find((n) => n.id === id);
    if (!note) return closeCard();
    state.baseline = { title: note.title, content: note.content };
    titleEl.value = note.title;
    bodyEl.value = note.content;
    $("#meta-created").textContent = `filed ${fmtAbs(parseTs(note.created_at))}`;
    $("#meta-updated").textContent = `revised ${fmtRel(parseTs(note.updated_at))}`;
    $("#btn-delete").textContent = "Discard";
  }

  deskEmpty.hidden = true;
  sheet.hidden = false;
  // Restart the lift so every pull from the drawer feels like a fresh sheet.
  sheet.style.animation = "none";
  void sheet.offsetWidth;
  sheet.style.animation = "";

  $(".shell").classList.add("is-desk");
  syncGauges();
  syncDirty();
  renderDrawer();

  if (id === DRAFT_ID && !state.draft.title) titleEl.focus();
}

function closeCard() {
  state.activeId = null;
  state.baseline = { title: "", content: "" };
  sheet.hidden = true;
  deskEmpty.hidden = false;
  $(".shell").classList.remove("is-desk");
  renderDrawer();
}

function syncDirty() {
  dirtyEl.hidden = !isDirty();
}

function syncGauges() {
  const pairs = [
    ["#gauge-title", titleEl.value.length, LIMITS.title],
    ["#gauge-content", bodyEl.value.length, LIMITS.content],
  ];
  for (const [sel, len, max] of pairs) {
    const el = $(sel);
    el.querySelector("b").textContent = len;
    el.classList.toggle("is-warn", len > max * 0.85 && len < max);
    el.classList.toggle("is-full", len >= max);
  }
}

function onEdit() {
  if (state.activeId === DRAFT_ID && state.draft) {
    state.draft.title = titleEl.value;
    state.draft.content = bodyEl.value;
  }
  syncGauges();
  syncDirty();
  renderDrawer();
  scheduleSave();
}

titleEl.addEventListener("input", onEdit);
bodyEl.addEventListener("input", onEdit);

// Enter in the title drops into the body rather than doing nothing.
titleEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    bodyEl.focus();
  }
});

/* ── saving ────────────────────────────────────────────────── */

function scheduleSave() {
  clearTimeout(state.saveTimer);
  // Drafts are filed deliberately; existing cards save themselves.
  if (state.activeId === DRAFT_ID || !isDirty()) return;
  state.saveTimer = setTimeout(() => flushSave({ silent: true }), AUTOSAVE_MS);
}

/**
 * Persist the open card. Returns true when there is nothing left unsaved.
 * `silent` suppresses the "filed" receipt for autosaves.
 */
async function flushSave({ silent = false } = {}) {
  clearTimeout(state.saveTimer);
  // Serialise: a second call waits out the request already in flight, then re-checks.
  while (state.saving && state.inflight) await state.inflight.catch(() => {});

  if (!state.activeId || !isDirty()) return true;

  const title = titleEl.value.trim();
  const content = bodyEl.value.trim();

  if (!title || !content) {
    if (!silent) toast("A card needs both a title and a body.", "bad");
    return false;
  }

  state.saving = true;
  state.inflight = persist(state.activeId, title, content, silent);
  try {
    return await state.inflight;
  } finally {
    state.saving = false;
    state.inflight = null;
    // Anything typed during the request still needs persisting.
    if (isDirty()) scheduleSave();
  }
}

async function persist(id, title, content, silent) {
  const sent = { title: titleEl.value, content: bodyEl.value };

  try {
    if (id === DRAFT_ID) {
      const created = await api.createNote(title, content);
      state.notes.push(created);
      state.draft = null;
      state.activeId = created.id;
      state.baseline = { title: created.title, content: created.content };
      // Keep anything typed while the request was in flight; it saves on the next pass.
      if (titleEl.value === sent.title) titleEl.value = created.title;
      if (bodyEl.value === sent.content) bodyEl.value = created.content;
      $("#meta-created").textContent = `filed ${fmtAbs(parseTs(created.created_at))}`;
      $("#btn-delete").textContent = "Discard";
      toast("Card filed");
    } else {
      const patch = {};
      if (title !== state.baseline.title) patch.title = title;
      if (content !== state.baseline.content) patch.content = content;
      const updated = await api.updateNote(id, patch);
      Object.assign(state.notes.find((n) => n.id === id) ?? {}, updated);
      // The card may have been closed or deleted while the request was out.
      if (state.activeId !== id) {
        renderDrawer();
        return true;
      }
      state.baseline = { title: updated.title, content: updated.content };
      // The user may have kept typing while the request was in flight.
      if (titleEl.value === sent.title) titleEl.value = updated.title;
      if (bodyEl.value === sent.content) bodyEl.value = updated.content;
      if (!silent) toast("Card saved");
    }

    const note = activeNote();
    if (note) $("#meta-updated").textContent = `revised ${fmtRel(parseTs(note.updated_at))}`;
    syncDirty();
    syncGauges();
    renderDrawer();
    return !isDirty();
  } catch (err) {
    handleApiError(err, "Could not save that card.");
    return false;
  }
}

$("#btn-save").addEventListener("click", (e) =>
  withBusy(e.currentTarget, async () => {
    if (!isDirty()) return toast("Nothing to save");
    await flushSave();
  })
);

/* ── new & delete ──────────────────────────────────────────── */

$("#btn-new").addEventListener("click", newCard);

async function newCard() {
  if (!(await leaveCurrent())) return;
  if (!state.draft) state.draft = { title: "", content: "" };
  state.query = "";
  $("#search").value = "";
  openCard(DRAFT_ID);
}

const confirmModal = $("#modal-confirm");

$("#btn-delete").addEventListener("click", () => {
  if (state.activeId === DRAFT_ID) {
    state.draft = null;
    closeCard();
    return toast("Draft discarded");
  }
  const note = activeNote();
  if (!note) return;
  $("#confirm-title").textContent = note.title;
  confirmModal.showModal();
});

$("#confirm-yes").addEventListener("click", (e) =>
  withBusy(e.currentTarget, async () => {
    const id = state.activeId;
    try {
      await api.deleteNote(id);
      state.notes = state.notes.filter((n) => n.id !== id);
      confirmModal.close();
      closeCard();
      toast("Card discarded");
    } catch (err) {
      confirmModal.close();
      handleApiError(err, "Could not discard that card.");
    }
  })
);

/* ════════════════════════════════════════════════════════════
   profile
   ════════════════════════════════════════════════════════════ */

const profileModal = $("#modal-profile");
const profileForm = $("#form-profile");
const profileError = $("#profile-error");

$("#btn-profile").addEventListener("click", () => {
  if (!state.user) return;
  profileError.hidden = true;
  profileForm.name.value = state.user.name;
  profileForm.email.value = state.user.email;
  $("#pf-since").textContent = fmtAbs(parseTs(state.user.created_at));
  $("#pf-status").textContent = state.user.is_active ? "active" : "suspended";
  profileModal.showModal();
});

profileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  profileError.hidden = true;

  const name = profileForm.name.value.trim();
  const email = profileForm.email.value.trim();

  if (name.length < 2) {
    profileError.textContent = "Your name needs at least two characters.";
    profileError.hidden = false;
    return;
  }

  const patch = {};
  if (name !== state.user.name) patch.name = name;
  if (email !== state.user.email) patch.email = email;
  if (!Object.keys(patch).length) {
    profileModal.close();
    return;
  }

  await withBusy(profileForm.querySelector(".btn--ink"), async () => {
    try {
      state.user = await api.updateMe(patch);
      paintUser();
      profileModal.close();
      toast("Details updated");
    } catch (err) {
      profileError.textContent =
        err instanceof ApiError ? err.message : "Could not update your details.";
      profileError.hidden = false;
    }
  });
});

$("#btn-logout").addEventListener("click", () => {
  profileModal.close();
  signOut();
});

$$("[data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog")?.close())
);

function paintUser() {
  const avatar = $("#btn-profile");
  avatar.textContent = initials(state.user?.name);
  avatar.title = `${state.user?.name ?? ""} — your details`;
}

/* ════════════════════════════════════════════════════════════
   theme toggle & shortcuts
   ════════════════════════════════════════════════════════════ */

$("#btn-theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "night" ? "paper" : "night";
  applyTheme(next);
  toast(next === "night" ? "Night ink" : "Daylight paper");
});

$(".rail__mark").addEventListener("click", () =>
  $(".shell").classList.remove("is-desk")
);

document.addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");

  if (mod && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (!$("#view-app").hidden && state.activeId) flushSave();
    return;
  }
  if (mod && e.shiftKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    if (!$("#view-app").hidden) newCard();
    return;
  }
  if (e.key === "/" && !typing && !$("#view-app").hidden) {
    e.preventDefault();
    $("#search").focus();
    return;
  }
  if (e.key === "Escape" && !$("#view-app").hidden) {
    if ($$("dialog[open]").length) return; // the dialog handles its own Esc
    leaveCurrent().then((ok) => ok && closeCard());
  }
});

// Never close the tab on unsaved keystrokes.
window.addEventListener("beforeunload", (e) => {
  if (!$("#view-app").hidden && isDirty()) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/* ════════════════════════════════════════════════════════════
   session
   ════════════════════════════════════════════════════════════ */

function handleApiError(err, fallback) {
  if (err instanceof ApiError && err.isAuth) {
    toast("Your session expired. Sign in again.", "bad");
    return signOut({ quiet: true });
  }
  toast(err instanceof ApiError ? err.message : fallback, "bad");
}

function signOut({ quiet = false } = {}) {
  clearTimeout(state.saveTimer);
  token.clear();
  Object.assign(state, {
    user: null,
    notes: [],
    draft: null,
    activeId: null,
    baseline: { title: "", content: "" },
    query: "",
  });
  $("#search").value = "";
  sheet.hidden = true;
  deskEmpty.hidden = false;
  cardsEl.innerHTML = "";
  setAuthMode("login");
  showAuth();
  if (!quiet) toast("Signed out");
}

async function enterArchive() {
  state.user = await api.me();
  paintUser();
  state.notes = (await api.listNotes()) ?? [];
  state.activeId = null;
  renderDrawer({ deal: true });
  showApp();
}

(async function boot() {
  setAuthMode("login");

  if (!token.get()) return showAuth();

  try {
    await enterArchive();
  } catch (err) {
    if (err instanceof ApiError && err.isAuth) {
      token.clear();
    } else {
      toast(err instanceof ApiError ? err.message : "Could not reach the archive.", "bad");
    }
    showAuth();
  }
})();

// Handy when the frontend is served from somewhere other than the API.
console.info(
  `%cMarginalia%c  API → ${API_BASE}\n` +
    `Point it elsewhere with: localStorage.setItem("marginalia.api", "http://host:port")`,
  "font-weight:700",
  "color:#8a8a8a"
);
