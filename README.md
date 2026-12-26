<div align="center">
  <img src="icons/icon.svg" alt="YouTube Moments icon" width="96" height="96">

# YouTube Moments

[![Firefox Add-on](screenshots/firefox-badge.png)](https://addons.mozilla.org/en-US/firefox/addon/youtube-moments/)

[![Build](https://img.shields.io/github/actions/workflow/status/Aadityajoshi151/Youtube-Moments/ci.yml?style=flat-square&logo=github&label=build)](https://github.com/Aadityajoshi151/Youtube-Moments/actions/workflows/ci.yml)
[![Add-on version](https://img.shields.io/amo/v/youtube-moments?style=flat-square&logo=firefoxbrowser&logoColor=white&label=add-on)](https://addons.mozilla.org/en-US/firefox/addon/youtube-moments/)
[![License](https://img.shields.io/github/license/Aadityajoshi151/Youtube-Moments?style=flat-square)](LICENSE)

</div>

A lightweight browser extension for saving exact timestamps ("moments") from YouTube videos and revisiting them later.

> [!IMPORTANT]
>
> This is a personal project and was built with the assistance of AI (Claude).

## Features

- **Save moment** - adds a button to the video player's controls, next to autoplay. Clicking it captures the current playback timestamp and lets you attach an optional note. The note box is drawn inside the player, so it works in fullscreen too.
- **Moments page** - click the toolbar icon to open a dedicated full-page view of everything you've saved, with:
  - Search across notes, video titles, and channel names
  - Pagination for large collections
  - Inline editing and deletion of saved moments
  - Share a moment as a ready-made message (for WhatsApp, Slack, etc.), or just copy the link
  - Export to a JSON file and import from a previously exported file
- **Local-only storage** — moments are stored using the browser's local extension storage

## Screenshots

![](screenshots/moments-no-content.png)
_Moments screen (empty)_

![](screenshots/save-button.jpg)
_Save moments button_

![](screenshots/moments-content.png)
_Moments screen (with moments)_

## Installation

Requires Firefox 140 or later.

The easiest way to install is from the official listing: [addons.mozilla.org/firefox/addon/youtube-moments](https://addons.mozilla.org/en-US/firefox/addon/youtube-moments/).

Once installed, the extension icon appears in the toolbar. Click it at any time to open the Moments page. Pin the icon on the toolbar for easier access.

### Installing from source (development)

1. Clone this repository.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on…**.
4. Select the `manifest.json` file from this repository.

## Usage

1. Go to any YouTube video (`youtube.com/watch?v=...`).
2. Click **Save moment** in the player controls at the point you want to remember.
3. Optionally add a note, then confirm.
4. Click the extension's toolbar icon to view, search, edit, export, or delete your saved moments.

## Where your data lives

Moments are saved with the browser's extension storage, inside the Firefox
profile you saved them in. Nothing is uploaded anywhere, and they do not sync
between profiles or devices.

That also means they are deleted if you:

- use **Clear cookies and site data** while the Moments page is open — the
  shield icon clears data for whatever site you are currently on, and that page
  *is* the extension
- uninstall the extension
- reset Firefox, or delete the profile

Clearing history, cookies or cache for *websites* does not affect them. If your
moments matter to you, use **Export JSON** from time to time and keep the file
somewhere safe.

## Permissions

- `storage` — used to persist saved moments locally in the browser.

## Building a release

```
npm install    # once, to fetch the dev tooling
npm run lint   # validates manifest.json and source with web-ext
npm test       # runs the Moments page test suite
npm run build  # packages the extension into web-ext-artifacts/*.zip
```

Tests run the real `moments.html` and `moments.js` in jsdom with a stubbed
`browser` API, so they exercise the page as a user would. Both `lint` and
`test` run on every pull request.
