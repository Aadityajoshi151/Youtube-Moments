// No popup: clicking the toolbar icon opens the dedicated full page.
browser.action.onClicked.addListener(() => {
  browser.tabs.create({ url: browser.runtime.getURL("src/moments/moments.html") });
});

function parseVersion(v) {
  const parts = String(v || "").split(".");
  return [0, 1, 2].map((i) => parseInt(parts[i], 10) || 0);
}

// Only feature releases are worth interrupting for: a patch release has
// nothing to show. Returns false for downgrades and for a missing previous
// version, so the page never opens unexpectedly.
function isFeatureUpdate(previous, current) {
  if (!previous) return false;
  const [pMajor, pMinor] = parseVersion(previous);
  const [cMajor, cMinor] = parseVersion(current);
  if (cMajor !== pMajor) return cMajor > pMajor;
  return cMinor > pMinor;
}

// Firefox updates extensions quietly in the background, so this opens in an
// inactive tab: it is there when the user looks, but never steals focus.
browser.runtime.onInstalled.addListener((details) => {
  if (details.reason !== "update") return;

  const current = browser.runtime.getManifest().version;
  if (!isFeatureUpdate(details.previousVersion, current)) return;

  browser.tabs.create({
    url: browser.runtime.getURL(
      "src/whatsnew/whatsnew.html?from=" +
        encodeURIComponent(details.previousVersion),
    ),
    active: false,
  });
});
