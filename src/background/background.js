// Service worker — relays events between content script and popup,
// manages the bypass database, and handles notifications.

const BYPASS_DB_KEY = "bypassDatabase";

// Listen for events from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CONTENT_EVENT") {
    handleContentEvent(message, sender);
  }
  return true;
});

async function handleContentEvent(message, sender) {
  const { event, data, url } = message;
  const tabId = sender.tab?.id;

  switch (event) {
    case "BYPASS_STARTED":
      updateBadge(tabId, "...", "#f59e0b");
      notifyPopup(tabId, { event: "BYPASS_STARTED", platform: data.platform });
      break;

    case "TRANSFER_DETECTED":
      updateBadge(tabId, "✓", "#22c55e");
      notifyPopup(tabId, { event: "TRANSFER_DETECTED" });
      await logSuccess(url, data);
      // Fire a browser notification so user knows to come back
      chrome.notifications?.create(`transfer_${tabId}`, {
        type: "basic",
        iconUrl: "icons/icon48.png",
        title: "Speak to Agent — Human Detected!",
        message: "A real person has joined the chat. You're in.",
        priority: 2,
      });
      break;

    case "NO_PLATFORM_DETECTED":
      updateBadge(tabId, "?", "#ef4444");
      notifyPopup(tabId, { event: "NO_PLATFORM_DETECTED" });
      break;

    case "NO_INPUT_FOUND":
      updateBadge(tabId, "!", "#f59e0b");
      notifyPopup(tabId, { event: "NO_INPUT_FOUND" });
      break;

    case "STRATEGIES_EXHAUSTED":
      updateBadge(tabId, "✗", "#ef4444");
      notifyPopup(tabId, { event: "STRATEGIES_EXHAUSTED" });
      break;
  }
}

function updateBadge(tabId, text, color) {
  if (!tabId) return;
  chrome.action.setBadgeText({ text, tabId });
  chrome.action.setBadgeBackgroundColor({ color, tabId });
}

function notifyPopup(tabId, payload) {
  // Store latest status so popup can read it on open
  chrome.storage.session.set({ [`status_${tabId}`]: payload });
}

async function logSuccess(url, data) {
  const domain = extractDomain(url);
  const db = await getDb();
  if (!db[domain]) db[domain] = { successCount: 0, lastStrategy: null, lastSeen: null };
  db[domain].successCount++;
  db[domain].lastStrategy = data.strategy || null;
  db[domain].lastSeen = Date.now();
  await saveDb(db);
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url;
  }
}

async function getDb() {
  return new Promise((resolve) => {
    chrome.storage.local.get(BYPASS_DB_KEY, (result) => {
      resolve(result[BYPASS_DB_KEY] || {});
    });
  });
}

async function saveDb(db) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [BYPASS_DB_KEY]: db }, resolve);
  });
}
