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

  // Optional note. Cancel (null) aborts the whole save. Firefox cannot show a
  // modal over a fullscreen video, so prompting there would drop the viewer
  // out of fullscreen mid-video; save without a note instead and let them add
  // one later from the Moments page ("Needs label" filters to exactly these).
  let note = "";
  if (!document.fullscreenElement) {
    note = window.prompt("Add a note for this moment (optional):", "");
    if (note === null) return;
  }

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
    window.alert("Couldn't save this moment. Please try again.");
  }
}

// The button is icon-only in the controls bar, so confirmation is a brief
// tint rather than a text swap. It lives inside the player, so this is visible
// in fullscreen too.
function flashSaved(btn) {
  btn.classList.add("ytm-save-btn--done");
  btn.title = "Moment saved";
  setTimeout(() => {
    btn.classList.remove("ytm-save-btn--done");
    btn.title = "Save moment";
  }, 1300);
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

