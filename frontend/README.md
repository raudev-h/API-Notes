# Marginalia — frontend

A static client for the notes API. No build step, no dependencies: plain HTML,
CSS and ES modules.

```
frontend/
  index.html     markup for all three views (auth, archive, dialogs)
  styles.css     the whole design system
  js/api.js      fetch layer, token storage, error normalising
  js/app.js      state, rendering, saving
```

## Running it

**Served by the API (simplest).** `main.py` mounts this directory, so with
uvicorn running the client is at:

```
http://127.0.0.1:8000/app/
```

Same origin as the API, so nothing else is needed.

**Served separately** (Live Server, `python -m http.server`, Vite…). The client
falls back to `http://127.0.0.1:8000` when it detects a known dev-server port or
`file://`. Point it somewhere else from the console:

```js
localStorage.setItem("marginalia.api", "http://localhost:9000")
```

Add whatever origin you serve from to `CORS_ORIGINS` in `.env` — a few common
dev ports are allowed by default.

## Notes on behaviour

- **Token** lives in `localStorage` under `marginalia.token`; any `401` signs
  the user out and returns them to the front desk.
- **Drafts.** "New card" creates an in-memory draft that appears in the drawer
  with a dashed border. It is only `POST`ed once it has both a title and a body.
- **Autosave.** Existing cards `PATCH` themselves 1.4s after you stop typing,
  sending only the changed fields. Saves are serialised, so a second save waits
  out the one in flight rather than racing it. Drafts are always filed
  deliberately.
- **Limits** mirror the database columns: 225 characters of title, 500 of body.
  The gauges in the footer turn amber at 85% and red at the ceiling.
- **Timestamps.** The API returns naive datetimes; Postgres stores them in UTC,
  so they are read as UTC. Clock skew is clamped so nothing ever reads as
  happening in the future.

## Shortcuts

| | |
|---|---|
| `Ctrl`/`Cmd` + `S` | save the open card |
| `Ctrl`/`Cmd` + `Shift` + `N` | new card |
| `/` | focus search |
| `Esc` | put the card back in the drawer |

## Design

Archival catalogue: letterpress paper, ink, and one vermilion stamp. Type is
Fraunces (display, with the `WONK` axis doing the work in the wordmark),
Newsreader (reading), Space Mono (labels and metadata). A `night` ink theme
ships alongside the default `paper`; the toggle is in the rail and the first
visit follows `prefers-color-scheme`.
