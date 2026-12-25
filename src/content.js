// YouTube Moments — content script
// Injects a "Save moment" button into the player's right-hand controls, next
// to autoplay. On click: reads the current timestamp (no auto-pause), prompts
// for an optional note, and stores
// { url, timestamp, title, channelName, note, savedAt } in extension storage.

const BTN_ID = "ytm-save-btn";
const LOG = "[YT Moments]";

function onWatchPage() {
  return (
    location.pathname === "/watch" &&
    new URLSearchParams(location.search).has("v")
  );
}

function getVideoId() {
  return new URLSearchParams(location.search).get("v");
}

function getVideoEl() {
  return (
    document.querySelector("video.html5-main-video") ||
    document.querySelector("video")
  );
}

function getTitle() {
  const el = document.querySelector(
    "h1.ytd-watch-metadata yt-formatted-string, h1.ytd-watch-metadata",
  );
  if (el && el.textContent.trim()) return el.textContent.trim();
  return document.title.replace(/\s*-\s*YouTube\s*$/, "").trim();
}

function getChannel() {
  const a = document.querySelector(
    "ytd-watch-metadata ytd-channel-name a, ytd-watch-metadata #channel-name a",
  );
  if (a && a.textContent.trim()) {
    return { name: a.textContent.trim(), url: a.href || "" };
  }
  return { name: "", url: "" };
}

// Scoped to #movie_player so the miniplayer and the inline preview players
// elsewhere on the site are left alone. Unlike the old watch-metadata row,
// YouTube keeps no hidden duplicates of this container.
const CONTROLS_SELECTOR = "#movie_player .ytp-right-controls";

function findControls() {
  return document.querySelector(CONTROLS_SELECTOR);
}

function makeButton() {
  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.type = "button";
  btn.className = "ytm-save-btn ytp-button";
  btn.setAttribute("aria-label", "Save this moment");
  btn.title = "Save moment";
  // The extension's own icon, kept in step with icons/icon.svg by hand.
  btn.innerHTML =
    '<svg viewBox="0 0 96 96" aria-hidden="true">' +
    '<rect width="96" height="96" rx="22" fill="#171A21"/>' +
    '<rect x="20" y="60" width="56" height="4" rx="2" fill="#3A414D"/>' +
    '<rect x="20" y="60" width="30" height="4" rx="2" fill="#FFB84D"/>' +
    '<circle cx="50" cy="62" r="7" fill="#FFB84D"/>' +
    '<path d="M40 20 L40 48 L64 34 Z" fill="#FFB84D"/>' +
    "</svg>";
  btn.addEventListener("click", handleSaveClick);
  return btn;
}

// Returns true once the button is sitting in the current controls bar. Also
// re-homes it if YouTube has rebuilt the bar, so a stale placement corrects
// itself instead of persisting for the rest of the page visit.
function ensureButton() {
  if (!onWatchPage()) return false;

  const controls = findControls();
  if (!controls) return false;

  const existing = document.getElementById(BTN_ID);
  if (existing) {
    if (existing.parentElement !== controls) controls.prepend(existing);
  } else {
    controls.prepend(makeButton());
  }
  return true;
}

const DIALOG_ID = "ytm-note-dialog";

// Asks for the note with our own dialog rather than window.prompt(). Firefox
// cannot show a modal over a fullscreen video — it would drop the viewer out
// of fullscreen — so this mounts inside #movie_player, which is the element
// that goes fullscreen, and therefore works in both modes.
// Resolves with the note, or null if cancelled.
function askForNote() {
  return new Promise((resolve) => {
    const player = document.getElementById("movie_player") || document.body;
    document.getElementById(DIALOG_ID)?.remove();

    const overlay = document.createElement("div");
    overlay.id = DIALOG_ID;
    overlay.className = "ytm-dialog";

    const box = document.createElement("div");
    box.className = "ytm-dialog__box";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Add a note for this moment");

    const label = document.createElement("label");
    label.className = "ytm-dialog__label";
    label.textContent = "Add a note for this moment (optional)";
    label.htmlFor = "ytm-note-input";

    const input = document.createElement("input");
    input.className = "ytm-dialog__input";
    input.id = "ytm-note-input";
    input.type = "text";
    input.autocomplete = "off";

    const actions = document.createElement("div");
    actions.className = "ytm-dialog__actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ytm-dialog__btn";
    cancel.textContent = "Cancel";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "ytm-dialog__btn ytm-dialog__btn--primary";
    save.textContent = "Save";
    actions.append(cancel, save);

    box.append(label, input, actions);
    overlay.append(box);
    player.append(overlay);

    const close = (value) => {
      overlay.remove();
      resolve(value);
    };

    // The player owns single-key shortcuts (space, k, f, m, arrows...), so
    // every key pressed while typing has to stop here.
    for (const type of ["keydown", "keyup", "keypress"]) {
      overlay.addEventListener(type, (ev) => ev.stopPropagation());
    }
    overlay.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        close(input.value);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        close(null);
      }
    });
    // Clicks must not reach the player either, or it toggles play/pause.
    overlay.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (ev.target === overlay) close(null);
    });

    cancel.addEventListener("click", () => close(null));
    save.addEventListener("click", () => close(input.value));

    input.focus();
  });
}

async function handleSaveClick(e) {
  // The controls bar sits on the player, which treats a click as play/pause.
  e.preventDefault();
  e.stopPropagation();

  const btn = e.currentTarget;
  const video = getVideoEl();
  if (!video || !onWatchPage()) return;

  const timestamp = Math.floor(video.currentTime || 0);
  const videoId = getVideoId();
  const title = getTitle();
  const channel = getChannel();
  const url = `https://www.youtube.com/watch?v=${videoId}&t=${timestamp}s`;

  // Optional note. Cancel (null) aborts the whole save. The timestamp above is
  // already captured, so the note can be typed while the video plays on.
  const note = await askForNote();
  if (note === null) return;

  const moment = {
    id:
      (crypto.randomUUID && crypto.randomUUID()) ||
      String(Date.now() + Math.random()),
    videoId,
    url,
    timestamp,
    title,
    channelName: channel.name,
    channelUrl: channel.url,
    note: note.trim(),
    savedAt: Date.now(),
  };

  try {
    const { moments = [] } = await browser.storage.local.get("moments");
    moments.push(moment);
    await browser.storage.local.set({ moments });
    flashSaved(btn);
  } catch (err) {
    console.error(LOG, "failed to save", err);
    flashError(btn);
  }
}

// The button is icon-only in the controls bar, so feedback is a brief glow
// rather than a text swap. It lives inside the player, so this shows in
// fullscreen too — unlike alert(), which Firefox will not display there.
function flash(btn, cls, title, ms) {
  btn.classList.add(cls);
  btn.title = title;
  setTimeout(() => {
    btn.classList.remove(cls);
    btn.title = "Save moment";
  }, ms);
}

function flashSaved(btn) {
  flash(btn, "ytm-save-btn--done", "Moment saved", 1300);
}

function flashError(btn) {
  flash(btn, "ytm-save-btn--error", "Couldn't save this moment", 2500);
}

// ---- Injection lifecycle: poll early, observe for churn, handle SPA nav ----
let attempts = 0;
const MAX_ATTEMPTS = 40; // ~20s at 500ms intervals

const poll = setInterval(() => {
  attempts++;
  if (ensureButton()) {
    clearInterval(poll);
    return;
  }
  if (attempts >= MAX_ATTEMPTS) {
    clearInterval(poll);
    console.warn(LOG, "player controls not found — YouTube layout may have changed");
  }
}, 500);

// Re-add or re-home the button if YouTube rebuilds the controls bar.
const observer = new MutationObserver(() => ensureButton());
observer.observe(document.documentElement, { childList: true, subtree: true });

// YouTube navigates without full reloads; re-run on each navigation.
window.addEventListener("yt-navigate-finish", () => {
  attempts = 0;
  ensureButton();
});

