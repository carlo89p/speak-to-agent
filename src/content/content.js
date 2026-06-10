import {
  PLATFORM_SELECTORS,
  GENERIC_CHAT_SIGNALS,
  STRATEGY_SEQUENCE,
  CONTACT_PAGE_PATHS,
  CONTACT_LINK_KEYWORDS,
} from "../shared/strategies.js";

let bypassActive = false;
let currentStrategyIndex = 0;
let currentMessageIndex = 0;
let detectedPlatform = null;
let transferDetected = false;
let pollInterval = null;
let inputRetries = 0;
const MAX_INPUT_RETRIES = 8;

// Are we running inside an iframe?
const IS_IFRAME = window !== window.top;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "ACTIVATE_BYPASS") {
    if (!bypassActive) startBypass();
    sendResponse({ status: "started", platform: detectedPlatform?.name || "unknown" });
  }
  if (message.type === "GET_STATUS") {
    sendResponse({ active: bypassActive, platform: detectedPlatform?.name || null, transferDetected });
  }
  if (message.type === "STOP_BYPASS") {
    stopBypass();
    sendResponse({ status: "stopped" });
  }
  if (message.type === "FIND_CONTACT") {
    sendResponse(findContactInfo());
  }
  // Top-frame broadcasts ACTIVATE_BYPASS to all iframes too
  if (message.type === "IFRAME_ACTIVATE") {
    if (IS_IFRAME) {
      detectedPlatform = detectGenericChat() || {
        key: "generic", name: "Chat Widget",
        chatButtonSelectors: [],
        inputSelectors: [
          "textarea", "input[type='text']",
          "div[contenteditable='true']", "p[contenteditable='true']",
        ],
        sendButtonSelectors: [
          "button[type='submit']", "button[aria-label*='send' i]",
          "button[title*='send' i]", "button[class*='send' i]",
          "button[data-testid*='send' i]",
        ],
        transferDetectionPhrases: GENERIC_CHAT_SIGNALS.transferPhrases,
      };
      if (detectedPlatform) {
        bypassActive = true;
        currentStrategyIndex = message.strategyIndex || 0;
        currentMessageIndex  = message.messageIndex  || 0;
        transferDetected = false;
        pollInterval = setInterval(runNextMessage, 4000 + Math.random() * 3000);
      }
    }
    sendResponse({ ok: true });
  }
  return true;
});

// ─── Platform detection ───────────────────────────────────────────────────────

function detectPlatform() {
  for (const [key, platform] of Object.entries(PLATFORM_SELECTORS)) {
    for (const selector of platform.chatButtonSelectors) {
      try { if (document.querySelector(selector)) return { key, ...platform }; } catch {}
    }
    for (const iframe of document.querySelectorAll("iframe")) {
      const combined = [(iframe.src||""), (iframe.title||""), (iframe.id||""), (iframe.name||"")].join(" ").toLowerCase();
      if (combined.includes(key)) return { key, ...platform };
    }
  }
  return detectGenericChat();
}

function detectGenericChat() {
  const s = GENERIC_CHAT_SIGNALS;

  for (const iframe of document.querySelectorAll("iframe")) {
    const combined = [(iframe.src||""), (iframe.title||""), (iframe.id||""), (iframe.name||""), (iframe.className||"")].join(" ").toLowerCase();
    if (s.iframePatterns.some(p => combined.includes(p))) return buildGenericPlatform("iframe", iframe);
  }

  // Containers with chat-like id/class that contain an input
  for (const el of document.querySelectorAll("div,section,aside")) {
    const combined = [(el.id||""), (el.className||"")].join(" ").toLowerCase();
    if (s.containerPatterns.some(p => combined.includes(p))) {
      const input = el.querySelector("textarea, input[type='text'], div[contenteditable='true']");
      if (input && isVisible(input)) return buildGenericPlatform("container", el);
    }
  }

  // Any visible input with a chat-like placeholder
  for (const input of document.querySelectorAll("textarea, input[type='text'], div[contenteditable='true']")) {
    const ph = (input.placeholder || input.getAttribute("data-placeholder") || "").toLowerCase();
    if (isVisible(input) && s.inputPlaceholderPatterns.some(p => ph.includes(p))) {
      return buildGenericPlatform("input", input);
    }
  }

  return null;
}

function buildGenericPlatform(method, anchor) {
  return {
    key: "generic", name: "Chat Widget", detectionMethod: method, anchorEl: anchor,
    chatButtonSelectors: [],
    inputSelectors: [
      "textarea",
      "input[type='text'][placeholder]",
      "div[contenteditable='true']",
      "p[contenteditable='true']",
    ],
    sendButtonSelectors: [
      "button[type='submit']",
      "button[aria-label*='send' i]",
      "button[title*='send' i]",
      "button[class*='send' i]",
      "button[data-testid*='send' i]",
    ],
    transferDetectionPhrases: GENERIC_CHAT_SIGNALS.transferPhrases,
  };
}

// ─── Input / send helpers ─────────────────────────────────────────────────────

function findInput(platform) {
  for (const sel of platform.inputSelectors) {
    try {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    } catch {}
  }
  // Search inside same-origin iframes
  for (const iframe of document.querySelectorAll("iframe")) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) continue;
      for (const sel of platform.inputSelectors) {
        const el = doc.querySelector(sel);
        if (el && isVisible(el)) return el;
      }
    } catch {}
  }
  return null;
}

function findSendButton(platform) {
  for (const sel of platform.sendButtonSelectors) {
    try {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    } catch {}
  }
  for (const iframe of document.querySelectorAll("iframe")) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) continue;
      for (const sel of platform.sendButtonSelectors) {
        const el = doc.querySelector(sel);
        if (el && isVisible(el)) return el;
      }
    } catch {}
  }
  return null;
}

function isVisible(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

// ─── Try to open the chat widget ──────────────────────────────────────────────

async function tryOpenWidget(platform) {
  // Click known launch buttons
  for (const sel of (platform.chatButtonSelectors || [])) {
    try {
      const btn = document.querySelector(sel);
      if (btn) { btn.click(); await delay(1500); return; }
    } catch {}
  }

  // Generic: look for any visible button with chat-like text/label
  const buttons = document.querySelectorAll("button, a[role='button'], div[role='button']");
  for (const btn of buttons) {
    const text  = (btn.textContent || "").toLowerCase().trim();
    const label = (btn.getAttribute("aria-label") || "").toLowerCase();
    const combined = text + " " + label;
    if (isVisible(btn) && GENERIC_CHAT_SIGNALS.buttonPatterns.some(p => combined.includes(p))) {
      btn.click();
      await delay(2000);
      return;
    }
  }
}

// ─── Typing simulation ────────────────────────────────────────────────────────

function delay(min, max) {
  const ms = max ? min + Math.random() * (max - min) : min;
  return new Promise(r => setTimeout(r, ms));
}

async function typeMessage(inputEl, text) {
  inputEl.focus();

  const isEditable = inputEl.tagName === "INPUT" || inputEl.tagName === "TEXTAREA";
  const nativeSetter = isEditable
    ? (Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,  "value") ||
       Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,"value"))
    : null;

  // Clear
  if (nativeSetter?.set) {
    nativeSetter.set.call(inputEl, "");
  } else if (isEditable) {
    inputEl.value = "";
  } else {
    inputEl.textContent = "";
  }
  inputEl.dispatchEvent(new Event("input", { bubbles: true }));

  // Type char by char
  for (const char of text) {
    if (nativeSetter?.set) {
      nativeSetter.set.call(inputEl, inputEl.value + char);
    } else if (isEditable) {
      inputEl.value += char;
    } else {
      inputEl.textContent += char;
    }
    inputEl.dispatchEvent(new Event("input",   { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: char, bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keyup",   { key: char, bubbles: true }));
    await delay(40 + Math.random() * 80);
  }
}

async function sendMessage(platform, text) {
  let input = findInput(platform);

  // If input not found, retry with backoff (widget may still be opening)
  if (!input) {
    if (inputRetries < MAX_INPUT_RETRIES) {
      inputRetries++;
      notifyBackground("WAITING_FOR_INPUT", { attempt: inputRetries, max: MAX_INPUT_RETRIES });
      return false; // will retry on next interval tick
    } else {
      // Out of retries — broadcast to iframes (cross-origin fallback)
      await broadcastToIframes();
      stopBypass();
      notifyBackground("NO_INPUT_FOUND");
      return false;
    }
  }

  inputRetries = 0; // found it — reset counter
  await delay(600, 1400);
  await typeMessage(input, text);
  await delay(400, 900);

  const sendBtn = findSendButton(platform);
  if (sendBtn) {
    sendBtn.click();
  } else {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keyup",   { key: "Enter", keyCode: 13, bubbles: true }));
  }
  return true;
}

// Broadcast activation into all iframes (handles cross-origin chat windows
// where we can't reach the DOM directly but the content script runs inside them)
async function broadcastToIframes() {
  await chrome.runtime.sendMessage({
    type: "BROADCAST_TO_FRAMES",
    strategyIndex: currentStrategyIndex,
    messageIndex:  currentMessageIndex,
  });
}

// ─── Transfer detection ───────────────────────────────────────────────────────

function checkForTransfer(platform) {
  const text = document.body?.innerText?.toLowerCase() || "";
  return platform.transferDetectionPhrases.some(p => text.includes(p.toLowerCase()));
}

// ─── Main bypass loop ─────────────────────────────────────────────────────────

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
  const message  = strategy.messages[currentMessageIndex];
  const sent     = await sendMessage(detectedPlatform, message);

  if (sent) {
    currentMessageIndex++;
    if (currentMessageIndex >= strategy.messages.length) {
      currentStrategyIndex++;
      currentMessageIndex = 0;
    }
  }
}

async function startBypass() {
  detectedPlatform = detectPlatform();

  if (!detectedPlatform) {
    notifyBackground("NO_PLATFORM_DETECTED");
    return;
  }

  bypassActive = true;
  currentStrategyIndex = 0;
  currentMessageIndex  = 0;
  inputRetries         = 0;
  transferDetected     = false;

  notifyBackground("BYPASS_STARTED", { platform: detectedPlatform.name });

  // Try to open the chat widget and wait for it to render
  await tryOpenWidget(detectedPlatform);
  await delay(1500); // let the widget animate open

  pollInterval = setInterval(runNextMessage, 4000 + Math.random() * 3000);
}

function stopBypass() {
  bypassActive = false;
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
}

// ─── Contact finder ───────────────────────────────────────────────────────────

function findContactInfo() {
  const results = { links: [], phones: [], emails: [], suggestedPaths: [] };
  const seen = new Set();

  for (const a of document.querySelectorAll("a[href]")) {
    const text = (a.textContent || "").trim().toLowerCase();
    const href = (a.href || "").toLowerCase();
    if (CONTACT_LINK_KEYWORDS.some(k => text.includes(k) || href.includes(k)) && !seen.has(a.href)) {
      seen.add(a.href);
      results.links.push({ label: a.textContent.trim() || a.href, url: a.href });
    }
  }

  const bodyText = document.body?.innerText || "";
  const phones = bodyText.match(/(\+?[\d\s\-().]{7,}[\d])/g) || [];
  for (const p of phones) {
    const cleaned = p.replace(/\s+/g, " ").trim();
    const digits  = cleaned.replace(/\D/g, "");
    if (digits.length >= 7 && digits.length <= 15 && !results.phones.includes(cleaned)) {
      results.phones.push(cleaned);
    }
  }
  results.phones = results.phones.slice(0, 5);

  const emails = bodyText.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g) || [];
  results.emails = [...new Set(emails)].slice(0, 5);

  const origin = window.location.origin;
  results.suggestedPaths = CONTACT_PAGE_PATHS.map(p => ({ label: p, url: origin + p }));

  return results;
}

function notifyBackground(event, data = {}) {
  chrome.runtime.sendMessage({ type: "CONTENT_EVENT", event, data, url: window.location.href });
}
