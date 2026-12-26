// Highlights the releases the user has just moved past. background.js opens
// this page with ?from=<previous version>; opened by hand there is no param
// and nothing is highlighted.

function parseVersion(v) {
  const parts = String(v || "").split(".");
  return [0, 1, 2].map((i) => parseInt(parts[i], 10) || 0);
}

function isNewer(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] > y[i];
  }
  return false;
}

const current = browser.runtime.getManifest().version;
document.getElementById("version").textContent = "v" + current;

const from = new URLSearchParams(location.search).get("from");
if (from) {
  for (const section of document.querySelectorAll(".release")) {
    if (isNewer(section.dataset.version, from)) {
      section.classList.add("release--new");
    }
  }
}
