// Ask-once update notice (REL-04). Never downloads or installs: it reads this repo's public
// releases list and, if a newer version exists, shows a quiet notice that opens the release page.
// Until the user says yes, no request is made; "no" is permanent.
const fs = require("fs");
const path = require("path");
const { isModelSupported, isRegistryVersion } = require("../models/registrySelection.js");

const REPO = "Metdez/Prompt-engineer";
// The list, not /releases/latest: "latest" skips pre-releases, and every release so far is one.
const RELEASES_URL = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
const PAGE_PREFIX = `https://github.com/${REPO}/releases/`;

const isNewer = (candidate, current) => !isModelSupported({ minAppVersion: candidate }, current);

function readConsent(consentPath) {
  try {
    const { consent } = JSON.parse(fs.readFileSync(consentPath, "utf8"));
    return consent === "yes" || consent === "no" ? consent : null;
  } catch {
    return null;
  }
}

async function newerRelease(fetch, currentVersion) {
  const response = await fetch(RELEASES_URL);
  if (!response.ok) return null;
  const list = await response.json();
  let best = null;
  for (const item of Array.isArray(list) ? list : []) {
    const version = typeof item?.tag_name === "string" ? item.tag_name.replace(/^v/, "") : null;
    if (item.draft || !isRegistryVersion(version)) continue;
    if (typeof item.html_url !== "string" || !item.html_url.startsWith(PAGE_PREFIX)) continue;
    if (isNewer(version, currentVersion) && (!best || isNewer(version, best.version)))
      best = { version, url: item.html_url };
  }
  return best;
}

async function runUpdateNotice({ consentPath, currentVersion, ask, fetch, notify }) {
  let consent = readConsent(consentPath);
  if (consent === null) {
    consent = (await ask()) ? "yes" : "no";
    fs.mkdirSync(path.dirname(consentPath), { recursive: true });
    fs.writeFileSync(consentPath, JSON.stringify({ consent }));
  }
  if (consent !== "yes") return null;
  try {
    const found = await newerRelease(fetch, currentVersion);
    if (found) notify(found);
    return found;
  } catch {
    return null; // offline or blocked: say nothing
  }
}

let shownNotice = null; // held so the notice is not garbage-collected before a click

// Electron wiring, called once per launch from main.js.
function startUpdateNotice({ userDataPath, currentVersion }) {
  const { dialog, Notification, session, shell } = require("electron");
  return runUpdateNotice({
    consentPath: path.join(userDataPath, "update-check.json"),
    currentVersion,
    ask: async () =>
      (
        await dialog.showMessageBox({
          type: "question",
          buttons: ["Check for new versions", "Don't check"],
          defaultId: 0,
          cancelId: 1,
          message: "Check for new versions of Prompt Engine?",
          detail:
            "When the app starts, it would read the public list of releases on GitHub " +
            `(github.com/${REPO}) and tell you when a newer version exists. ` +
            "Nothing is downloaded or sent. If you choose Don't check, the app never makes this request.",
        })
      ).response === 0,
    // Own session, created only after a yes, so the network guard can allow exactly this request.
    fetch: (url) =>
      session
        .fromPartition("update-notice", { cache: false })
        .fetch(url, { headers: { Accept: "application/vnd.github+json" } }),
    notify: ({ version, url }) => {
      if (!Notification.isSupported()) return;
      const notice = (shownNotice = new Notification({
        title: `Prompt Engine ${version} is available`,
        body: "Click to open the download page.",
        silent: true,
      }));
      notice.on("click", () => shell.openExternal(url));
      notice.show();
    },
  });
}

module.exports = { runUpdateNotice, startUpdateNotice, RELEASES_URL };
