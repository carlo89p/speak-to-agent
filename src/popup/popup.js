const bypassBtn      = document.getElementById("bypassBtn");
const stopBtn        = document.getElementById("stopBtn");
const statusDot      = document.getElementById("statusDot");
const statusText     = document.getElementById("statusText");
const platformBadge  = document.getElementById("platformBadge");
const platformName   = document.getElementById("platformName");
const infoRow        = document.getElementById("infoRow");
const infoText       = document.getElementById("infoText");
const contactBtn     = document.getElementById("contactBtn");
const contactResults = document.getElementById("contactResults");
const contactLinks   = document.getElementById("contactLinks");
const contactPhones  = document.getElementById("contactPhones");
const contactEmails  = document.getElementById("contactEmails");
const contactPaths   = document.getElementById("contactPaths");

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setStatus(state, text) {
  statusDot.className = "status-dot " + state;
  statusText.textContent = text;
}

function showInfo(text) { infoRow.style.display = "block"; infoText.textContent = text; }
function hideInfo()     { infoRow.style.display = "none"; }

function showPlatform(name) { platformBadge.style.display = "block"; platformName.textContent = "Detected: " + name; }
function hidePlatform()     { platformBadge.style.display = "none"; }

function setRunning(isRunning) {
  bypassBtn.style.display = isRunning ? "none" : "block";
  stopBtn.style.display   = isRunning ? "block" : "none";
  bypassBtn.disabled = isRunning;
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
      showInfo("No chat widget detected. Open the chat on the page first, then try again.");
      break;
    case "WAITING_FOR_INPUT":
      setStatus("running", `Opening chat… (${payload.attempt}/${payload.max})`);
      break;

    case "NO_INPUT_FOUND":
      setStatus("error", "Chat not responding");
      setRunning(false);
      showInfo("Found a widget but couldn't type into it. Open the chat manually on the page, then hit Bypass again.");
      break;
    case "STRATEGIES_EXHAUSTED":
      setStatus("error", "All strategies tried");
      setRunning(false);
      showInfo("No transfer triggered. Use Find Contact Details below to reach them directly.");
      break;
  }
}

async function init() {
  const tab = await getActiveTab();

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
    setStatus("ready", "Ready to scan");
  }

  const stored = await chrome.storage.session.get(`status_${tab.id}`);
  const payload = stored[`status_${tab.id}`];
  if (payload) applyEvent(payload);
}

bypassBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  setStatus("running", "Scanning for chat widget…");
  setRunning(true);
  hideInfo();
  hidePlatform();
  contactResults.style.display = "none";

  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  } catch {}

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "ACTIVATE_BYPASS" });
    if (response.platform && response.platform !== "unknown") showPlatform(response.platform);
  } catch {
    setStatus("error", "Cannot access this page");
    setRunning(false);
    showInfo("This page type can't be accessed (e.g. chrome:// pages or PDFs).");
  }
});

stopBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  await chrome.tabs.sendMessage(tab.id, { type: "STOP_BYPASS" }).catch(() => {});
  setStatus("ready", "Stopped");
  setRunning(false);
  hideInfo();
});

// ─── Contact finder ───────────────────────────────────────────────────────────

contactBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  contactBtn.textContent = "🔍 Scanning page…";
  contactBtn.classList.add("scanning");
  contactResults.style.display = "none";

  let result;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  } catch {}

  try {
    result = await chrome.tabs.sendMessage(tab.id, { type: "FIND_CONTACT" });
  } catch {
    contactBtn.textContent = "🔍 Find Contact Details";
    contactBtn.classList.remove("scanning");
    showInfo("Could not scan this page.");
    return;
  }

  contactBtn.textContent = "🔍 Find Contact Details";
  contactBtn.classList.remove("scanning");
  renderContactResults(result);
});

function renderContactResults(data) {
  contactLinks.innerHTML  = "";
  contactPhones.innerHTML = "";
  contactEmails.innerHTML = "";
  contactPaths.innerHTML  = "";

  let hasAnything = false;

  if (data.links?.length) {
    hasAnything = true;
    const title = document.createElement("div");
    title.className = "result-section-title";
    title.textContent = "Contact & Support Links";
    contactLinks.appendChild(title);
    for (const link of data.links.slice(0, 6)) {
      const a = document.createElement("a");
      a.className = "result-item";
      a.href = link.url;
      a.title = link.url;
      a.textContent = link.label || link.url;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: link.url });
      });
      contactLinks.appendChild(a);
    }
  }

  if (data.phones?.length) {
    hasAnything = true;
    const title = document.createElement("div");
    title.className = "result-section-title";
    title.textContent = "Phone Numbers Found";
    contactPhones.appendChild(title);
    for (const phone of data.phones) {
      const div = document.createElement("div");
      div.className = "result-plain";
      div.textContent = phone;
      contactPhones.appendChild(div);
    }
  }

  if (data.emails?.length) {
    hasAnything = true;
    const title = document.createElement("div");
    title.className = "result-section-title";
    title.textContent = "Email Addresses Found";
    contactEmails.appendChild(title);
    for (const email of data.emails) {
      const a = document.createElement("a");
      a.className = "result-item";
      a.href = `mailto:${email}`;
      a.textContent = email;
      contactEmails.appendChild(a);
    }
  }

  if (!hasAnything) {
    const title = document.createElement("div");
    title.className = "result-section-title";
    title.textContent = "Try These Pages";
    contactPaths.appendChild(title);
    for (const path of (data.suggestedPaths || []).slice(0, 6)) {
      const a = document.createElement("a");
      a.className = "result-item";
      a.href = path.url;
      a.textContent = path.label;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: path.url });
      });
      contactPaths.appendChild(a);
    }
  }

  contactResults.style.display = hasAnything || data.suggestedPaths?.length ? "flex" : "none";
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "CONTENT_EVENT") applyEvent({ event: message.event, ...message.data });
});

init();
