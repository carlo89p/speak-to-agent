const bypassBtn  = document.getElementById("bypassBtn");
const stopBtn    = document.getElementById("stopBtn");
const statusDot  = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const platformBadge = document.getElementById("platformBadge");
const platformName  = document.getElementById("platformName");
const infoRow    = document.getElementById("infoRow");
const infoText   = document.getElementById("infoText");

let activeTabId = null;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setStatus(state, text) {
  statusDot.className = "status-dot " + state;
  statusText.textContent = text;
}

function showInfo(text) {
  infoRow.style.display = "block";
  infoText.textContent = text;
}

function hideInfo() {
  infoRow.style.display = "none";
}

function showPlatform(name) {
  platformBadge.style.display = "block";
  platformName.textContent = "Detected: " + name;
}

function hidePlatform() {
  platformBadge.style.display = "none";
}

function setRunning(isRunning) {
  bypassBtn.style.display = isRunning ? "none" : "block";
  stopBtn.style.display   = isRunning ? "block" : "none";
  bypassBtn.disabled = isRunning;
}

// Poll current tab status on popup open
async function init() {
  const tab = await getActiveTab();
  activeTabId = tab.id;

  // Ask content script for current state
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "GET_STATUS" });
    if (response.active) {
      setStatus("running", "Bypass in progress…");
      setRunning(true);
      if (response.platform) showPlatform(response.platform);
    } else if (response.transferDetected) {
      setStatus("success", "Human agent detected!");
      showInfo("A real person joined the chat.");
    }
  } catch {
    // Content script not injected yet (e.g. chrome:// pages)
    setStatus("ready", "Ready to scan");
  }

  // Check background for stored status
  const stored = await chrome.storage.session.get(`status_${tab.id}`);
  const payload = stored[`status_${tab.id}`];
  if (payload) applyEvent(payload);
}

function applyEvent(payload) {
  switch (payload.event) {
    case "BYPASS_STARTED":
      setStatus("running", "Bypass in progress…");
      setRunning(true);
      if (payload.platform) showPlatform(payload.platform);
      hideInfo();
      break;
    case "TRANSFER_DETECTED":
      setStatus("success", "Human agent detected!");
      setRunning(false);
      showInfo("A real person has joined the chat. You're in.");
      break;
    case "NO_PLATFORM_DETECTED":
      setStatus("error", "No chatbot found");
      setRunning(false);
      showInfo("No supported chat widget detected on this page. Try opening the chat first.");
      break;
    case "NO_INPUT_FOUND":
      setStatus("error", "Chat not open");
      setRunning(false);
      showInfo("Open the chat widget on the page, then click Bypass again.");
      break;
    case "STRATEGIES_EXHAUSTED":
      setStatus("error", "All strategies tried");
      setRunning(false);
      showInfo("No transfer triggered. Try calling them directly.");
      break;
  }
}

bypassBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  activeTabId = tab.id;
  setStatus("running", "Scanning chat widget…");
  setRunning(true);
  hideInfo();
  hidePlatform();

  try {
    // Ensure content script is injected
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["src/content/content.js"],
    });
  } catch { /* already injected */ }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "ACTIVATE_BYPASS" });
    if (response.platform !== "unknown") showPlatform(response.platform);
  } catch (e) {
    setStatus("error", "Cannot access this page");
    setRunning(false);
    showInfo("Cannot inject into this page type (e.g. chrome:// or PDF).");
  }
});

stopBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  await chrome.tabs.sendMessage(tab.id, { type: "STOP_BYPASS" }).catch(() => {});
  setStatus("ready", "Stopped");
  setRunning(false);
  hideInfo();
});

// Listen for real-time events from background while popup is open
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "CONTENT_EVENT") {
    applyEvent({ event: message.event, ...message.data });
  }
});

init();
