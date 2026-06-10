const BYPASS_DB_KEY = "bypassDatabase";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CONTENT_EVENT") {
    handleContentEvent(message, sender);
  }
  // Top-frame content script asks background to broadcast into all frames of the tab
  if (message.type === "BROADCAST_TO_FRAMES") {
    const tabId = sender.tab?.id;
    if (tabId) {
      chrome.tabs.sendMessage(tabId, {
        type: "IFRAME_ACTIVATE",
        strategyIndex: message.strategyIndex,
        messageIndex:  message.messageIndex,
      }, { frameId: undefined }); // undefined = all frames
    }
    sendResponse({ ok: true });
  }
  return true;
});

async function handleContentEvent(message, sender) {
  const { event, data, url } = message;
  const tabId = sender.tab?.id;

  switch (event) {
    case "BYPASS_STARTED":
      updateBadge(tabId, "▶", "#f59e0b");
      notifyPopup(tabId, { event: "BYPASS_STARTED", platform: data.platform });
      break;

    case "WAITING_FOR_INPUT":
      updateBadge(tabId, `${data.attempt}/${data.max}`, "#f59e0b");
      notifyPopup(tabId, { event: "WAITING_FOR_INPUT", attempt: data.attempt, max: data.max });
      break;

    case "TRANSFER_DETECTED":
      updateBadge(tabId, "✓", "#22c55e");
      notifyPopup(tabId, { event: "TRANSFER_DETECTED" });
      await logSuccess(url, data);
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
      updateBadge(tabId, "!", "#ef4444");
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
  try { return new URL(url).hostname.replace("www.", ""); } catch { return url; }
}

async function getDb() {
  return new Promise(resolve => {
    chrome.storage.local.get(BYPASS_DB_KEY, r => resolve(r[BYPASS_DB_KEY] || {}));
  });
}

async function saveDb(db) {
  return new Promise(resolve => {
    chrome.storage.local.set({ [BYPASS_DB_KEY]: db }, resolve);
  });
}
