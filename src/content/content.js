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
    const result = findContactInfo();
    sendResponse(result);
  }
  return true;
});

// ─── Platform detection ───────────────────────────────────────────────────────

function detectPlatform() {
  // 1. Try named platforms first
  for (const [key, platform] of Object.entries(PLATFORM_SELECTORS)) {
    for (const selector of platform.chatButtonSelectors) {
      try {
        if (document.querySelector(selector)) return { key, ...platform };
      } catch {}
    }
    // Check iframes
    for (const iframe of document.querySelectorAll("iframe")) {
      const src = (iframe.src || "").toLowerCase();
      const title = (iframe.title || "").toLowerCase();
      if (src.includes(key) || title.includes(key)) return { key, ...platform };
    }
  }

  // 2. Generic fallback — build a synthetic platform descriptor
  return detectGenericChat();
}

function detectGenericChat() {
  const signals = GENERIC_CHAT_SIGNALS;

  // Check iframes
  for (const iframe of document.querySelectorAll("iframe")) {
    const src = (iframe.src || "").toLowerCase();
    const title = (iframe.title || "").toLowerCase();
    const id = (iframe.id || "").toLowerCase();
    const combined = src + " " + title + " " + id;
    if (signals.iframePatterns.some(p => combined.includes(p))) {
      return buildGenericPlatform("iframe", iframe);
    }
  }

  // Check containers by id/class
  const allEls = document.querySelectorAll("div, section, aside, article");
  for (const el of allEls) {
    const id = (el.id || "").toLowerCase();
    const cls = (el.className || "").toLowerCase();
    const combined = id + " " + cls;
    if (signals.containerPatterns.some(p => combined.includes(p))) {
      // Make sure it has an input inside it
      const input = el.querySelector("textarea, input[type='text'], div[contenteditable='true']");
      if (input) return buildGenericPlatform("container", el);
    }
  }

  // Check for any input with chat-like placeholder
  const inputs = document.querySelectorAll("textarea, input[type='text'], div[contenteditable='true']");
  for (const input of inputs) {
    const placeholder = (input.placeholder || input.getAttribute("data-placeholder") || "").toLowerCase();
    if (signals.inputPlaceholderPatterns.some(p => placeholder.includes(p))) {
      return buildGenericPlatform("input", input);
    }
  }

  return null;
}

function buildGenericPlatform(detectionMethod, anchorEl) {
  return {
    key: "generic",
    name: "Chat Widget",
    detectionMethod,
    anchorEl,
    chatButtonSelectors: [],
    // Generic input selectors cast a wide net
    inputSelectors: [
      "textarea",
      "input[type='text'][placeholder]",
      "div[contenteditable='true']",
      "p[contenteditable='true']",
    ],
    sendButtonSelectors: [
      "button[type='submit']",
      "button[aria-label*='send' i]",
      "button[aria-label*='Send' i]",
      "button[title*='send' i]",
      "button[class*='send' i]",
      "button[data-testid*='send' i]",
    ],
    transferDetectionPhrases: GENERIC_CHAT_SIGNALS.transferPhrases,
  };
}

// ─── Input / send button finders ─────────────────────────────────────────────

function findInput(platform) {
  for (const sel of platform.inputSelectors) {
    try {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    } catch {}
  }
  // Search inside iframes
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
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

// ─── Typing simulation ────────────────────────────────────────────────────────

function humanDelay(min = 800, max = 2200) {
  return new Promise(r => setTimeout(r, min + Math.random() * (max - min)));
}

async function typeMessage(inputEl, text) {
  inputEl.focus();

  if (inputEl.tagName === "INPUT" || inputEl.tagName === "TEXTAREA") {
    // Use native value setter to trigger React/Vue synthetic events
    const nativeSetter =
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value") ||
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
    if (nativeSetter?.set) {
      nativeSetter.set.call(inputEl, "");
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      inputEl.value = "";
    }
  } else {
    inputEl.textContent = "";
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  }

  for (const char of text) {
    if (inputEl.tagName === "INPUT" || inputEl.tagName === "TEXTAREA") {
      const nativeSetter =
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value") ||
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
      if (nativeSetter?.set) {
        nativeSetter.set.call(inputEl, inputEl.value + char);
      } else {
        inputEl.value += char;
      }
    } else {
      inputEl.textContent += char;
    }
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: char, bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent("keyup",   { key: char, bubbles: true }));
    await new Promise(r => setTimeout(r, 40 + Math.random() * 80));
  }
}

async function sendMessage(platform, text) {
  const input = findInput(platform);
  if (!input) { notifyBackground("NO_INPUT_FOUND"); return false; }

  await humanDelay(600, 1400);
  await typeMessage(input, text);
  await humanDelay(400, 900);

  const sendBtn = findSendButton(platform);
  if (sendBtn) {
    sendBtn.click();
  } else {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keyup",   { key: "Enter", keyCode: 13, bubbles: true }));
  }
  return true;
}

// ─── Transfer detection ───────────────────────────────────────────────────────

function checkForTransfer(platform) {
  const pageText = document.body?.innerText?.toLowerCase() || "";
  for (const phrase of platform.transferDetectionPhrases) {
    if (pageText.includes(phrase.toLowerCase())) return true;
  }
  return false;
}

// ─── Bypass loop ──────────────────────────────────────────────────────────────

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

function startBypass() {
  detectedPlatform = detectPlatform();

  if (!detectedPlatform) {
    notifyBackground("NO_PLATFORM_DETECTED");
    return;
  }

  bypassActive = true;
  currentStrategyIndex = 0;
  currentMessageIndex  = 0;
  transferDetected     = false;

  notifyBackground("BYPASS_STARTED", { platform: detectedPlatform.name });

  // Try to open the widget if it's a known launch button
  const launchSel = detectedPlatform.chatButtonSelectors?.[0];
  if (launchSel) {
    const btn = document.querySelector(launchSel);
    if (btn?.tagName === "BUTTON") btn.click();
  }

  pollInterval = setInterval(() => { runNextMessage(); }, 4000 + Math.random() * 3000);
}

function stopBypass() {
  bypassActive = false;
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
}

// ─── Contact finder ───────────────────────────────────────────────────────────

function findContactInfo() {
  const results = {
    links: [],
    phones: [],
    emails: [],
  };

  const seen = new Set();

  // 1. Scan all links on the page
  const anchors = document.querySelectorAll("a[href]");
  for (const a of anchors) {
    const text = (a.textContent || "").trim().toLowerCase();
    const href = (a.href || "").toLowerCase();
    const isContact = CONTACT_LINK_KEYWORDS.some(k => text.includes(k) || href.includes(k));
    if (isContact && a.href && !seen.has(a.href)) {
      seen.add(a.href);
      results.links.push({ label: a.textContent.trim() || a.href, url: a.href });
    }
  }

  // 2. Scan page text for phone numbers
  const bodyText = document.body?.innerText || "";
  const phoneMatches = bodyText.match(/(\+?[\d\s\-().]{7,}[\d])/g) || [];
  for (const p of phoneMatches) {
    const cleaned = p.replace(/\s+/g, " ").trim();
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length >= 7 && digits.length <= 15 && !results.phones.includes(cleaned)) {
      results.phones.push(cleaned);
    }
  }
  results.phones = results.phones.slice(0, 5);

  // 3. Scan for email addresses
  const emailMatches = bodyText.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g) || [];
  results.emails = [...new Set(emailMatches)].slice(0, 5);

  // 4. Suggest known contact paths for this domain
  const origin = window.location.origin;
  results.suggestedPaths = CONTACT_PAGE_PATHS.map(p => ({ label: p, url: origin + p }));

  return results;
}

function notifyBackground(event, data = {}) {
  chrome.runtime.sendMessage({ type: "CONTENT_EVENT", event, data, url: window.location.href });
}
