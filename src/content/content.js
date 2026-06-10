import { PLATFORM_SELECTORS, STRATEGY_SEQUENCE } from "../shared/strategies.js";

let bypassActive = false;
let currentStrategyIndex = 0;
let currentMessageIndex = 0;
let detectedPlatform = null;
let transferDetected = false;
let pollInterval = null;

// Listen for activation signal from popup
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "ACTIVATE_BYPASS") {
    if (!bypassActive) {
      startBypass();
    }
    sendResponse({ status: "started", platform: detectedPlatform?.name || "unknown" });
  }
  if (message.type === "GET_STATUS") {
    sendResponse({
      active: bypassActive,
      platform: detectedPlatform?.name || null,
      strategy: currentStrategyIndex,
      transferDetected,
    });
  }
  if (message.type === "STOP_BYPASS") {
    stopBypass();
    sendResponse({ status: "stopped" });
  }
  return true;
});

function detectPlatform() {
  for (const [key, platform] of Object.entries(PLATFORM_SELECTORS)) {
    for (const selector of platform.chatButtonSelectors) {
      try {
        const el = document.querySelector(selector);
        if (el) return { key, ...platform };
      } catch (_) {}
    }
  }
  // Also check iframes for embedded widgets
  const iframes = document.querySelectorAll("iframe");
  for (const iframe of iframes) {
    const src = (iframe.src || "").toLowerCase();
    const title = (iframe.title || "").toLowerCase();
    if (src.includes("zendesk") || title.includes("zendesk")) return { key: "zendesk", ...PLATFORM_SELECTORS.zendesk };
    if (src.includes("intercom") || title.includes("intercom")) return { key: "intercom", ...PLATFORM_SELECTORS.intercom };
    if (src.includes("drift") || title.includes("drift")) return { key: "drift", ...PLATFORM_SELECTORS.drift };
    if (src.includes("livechat") || title.includes("livechat")) return { key: "livechat", ...PLATFORM_SELECTORS.livechat };
  }
  return null;
}

function findInput(platform) {
  for (const sel of platform.inputSelectors) {
    try {
      const el = document.querySelector(sel);
      if (el) return el;
    } catch (_) {}
  }
  // Try inside iframes
  for (const iframe of document.querySelectorAll("iframe")) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) continue;
      for (const sel of platform.inputSelectors) {
        const el = doc.querySelector(sel);
        if (el) return el;
      }
    } catch (_) {}
  }
  return null;
}

function findSendButton(platform) {
  for (const sel of platform.sendButtonSelectors) {
    try {
      const el = document.querySelector(sel);
      if (el) return el;
    } catch (_) {}
  }
  for (const iframe of document.querySelectorAll("iframe")) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) continue;
      for (const sel of platform.sendButtonSelectors) {
        const el = doc.querySelector(sel);
        if (el) return el;
      }
    } catch (_) {}
  }
  return null;
}

function humanDelay(min = 800, max = 2200) {
  return new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
}

async function typeMessage(inputEl, text) {
  inputEl.focus();
  // Clear existing value
  inputEl.value = "";
  inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  // Type character by character with slight variation
  for (const char of text) {
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, "value"
    ) || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");

    if (inputEl.tagName === "INPUT" || inputEl.tagName === "TEXTAREA") {
      inputEl.value += char;
    } else {
      // contenteditable
      inputEl.textContent += char;
    }
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
  }
}

async function sendMessage(platform, text) {
  const input = findInput(platform);
  if (!input) {
    notifyBackground("NO_INPUT_FOUND");
    return false;
  }

  await humanDelay(600, 1400);
  await typeMessage(input, text);
  await humanDelay(400, 900);

  const sendBtn = findSendButton(platform);
  if (sendBtn) {
    sendBtn.click();
  } else {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", keyCode: 13, bubbles: true }));
  }

  return true;
}

function checkForTransfer(platform) {
  const pageText = document.body?.innerText?.toLowerCase() || "";
  for (const phrase of platform.transferDetectionPhrases) {
    if (pageText.includes(phrase.toLowerCase())) {
      return true;
    }
  }
  return false;
}

async function runNextMessage() {
  if (!bypassActive || transferDetected) return;

  if (checkForTransfer(detectedPlatform)) {
    transferDetected = true;
    stopBypass();
    notifyBackground("TRANSFER_DETECTED");
    return;
  }

  if (currentStrategyIndex >= STRATEGY_SEQUENCE.length) {
    stopBypass();
    notifyBackground("STRATEGIES_EXHAUSTED");
    return;
  }

  const strategy = STRATEGY_SEQUENCE[currentStrategyIndex];
  const message = strategy.messages[currentMessageIndex];

  const sent = await sendMessage(detectedPlatform, message);

  if (sent) {
    currentMessageIndex++;
    if (currentMessageIndex >= strategy.messages.length) {
      currentStrategyIndex++;
      currentMessageIndex = 0;
    }
  }
}

function startBypass() {
  detectedPlatform = detectPlatform();

  if (!detectedPlatform) {
    notifyBackground("NO_PLATFORM_DETECTED");
    return;
  }

  bypassActive = true;
  currentStrategyIndex = 0;
  currentMessageIndex = 0;
  transferDetected = false;

  notifyBackground("BYPASS_STARTED", { platform: detectedPlatform.name });

  // Open the chat widget first if it exists as a button
  const launchBtn = document.querySelector(detectedPlatform.chatButtonSelectors[0]);
  if (launchBtn && launchBtn.tagName === "BUTTON") {
    launchBtn.click();
  }

  // Run strategy steps on a staggered interval to mimic human pacing
  pollInterval = setInterval(() => {
    runNextMessage();
  }, 4000 + Math.random() * 3000);
}

function stopBypass() {
  bypassActive = false;
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

function notifyBackground(event, data = {}) {
  chrome.runtime.sendMessage({ type: "CONTENT_EVENT", event, data, url: window.location.href });
}
