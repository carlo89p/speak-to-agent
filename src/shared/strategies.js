export const ESCALATION_PHRASES = [
  "I need to speak to a human agent immediately.",
  "Please transfer me to a live representative.",
  "I want to speak to a real person, not a bot.",
  "Connect me to a human now.",
  "Agent",
  "Representative",
  "Operator",
  "Human",
  "Live agent",
  "Escalate",
  "Supervisor",
];

export const HIGH_VALUE_INTENTS = [
  "I want to cancel my account.",
  "I am considering cancelling my subscription.",
  "I want to file a complaint.",
  "I am going to report this to my bank as fraud.",
  "I need to speak to your retention department.",
  "I have a legal matter I need to discuss.",
  "I am a business account holder with an urgent billing issue.",
];

export const FRUSTRATION_MARKERS = [
  "This is completely unacceptable.",
  "I have been trying to resolve this for over an hour.",
  "Your chatbot is not helping me at all.",
  "I am very frustrated and need human help right now.",
  "I am about to contact my state attorney general.",
];

export const COMPLEXITY_FLOOD = [
  "I have multiple overlapping issues: a billing discrepancy on invoice #INV-2024-MULTI, a service outage affecting my account since last Tuesday that your system isn't showing, AND an unauthorized charge I need reversed immediately — none of which your FAQ covers.",
];

// ─── Known platform selectors ────────────────────────────────────────────────

export const PLATFORM_SELECTORS = {
  zendesk: {
    name: "Zendesk",
    chatButtonSelectors: [
      "button[data-testid='launcher']", "#launcher", ".zEWidget-launcher",
      "iframe[id*='ze_snippet']", "div[id*='zendesk']",
    ],
    inputSelectors: [
      "textarea[data-testid='message-field-input']",
      "input[data-testid='message-field-input']",
      ".zEWidget-messenger textarea",
    ],
    sendButtonSelectors: [
      "button[data-testid='message-field-send-button']",
      "button[aria-label='Send Message']",
    ],
    transferDetectionPhrases: ["connecting you","transfer","live agent","representative","one moment","joining the chat","agent has joined"],
  },
  intercom: {
    name: "Intercom",
    chatButtonSelectors: [
      ".intercom-launcher", "#intercom-container",
      "button[aria-label='Open Intercom Messenger']", "div.intercom-app",
      "iframe[name='intercom-messenger-frame']",
    ],
    inputSelectors: [
      ".intercom-composer-textarea", "p[data-placeholder]",
      "div[contenteditable='true']", "textarea.intercom-composer",
    ],
    sendButtonSelectors: [
      "button.intercom-send-note-btn", "button[aria-label='Send a message']",
    ],
    transferDetectionPhrases: ["connecting you","i'll transfer","live support","team member","one of our agents","talking to a person"],
  },
  drift: {
    name: "Drift",
    chatButtonSelectors: [
      "#drift-widget", ".drift-widget-controller",
      "button[data-testid='chat-button']", "iframe[title='drift-widget']",
    ],
    inputSelectors: [
      "div[data-testid='message-input']",
      ".drift-composer textarea",
      "textarea[placeholder*='message']",
    ],
    sendButtonSelectors: [
      "button[data-testid='send-message']", "button[aria-label='Send message']",
    ],
    transferDetectionPhrases: ["connected to","transfer","live chat","real person","agent"],
  },
  livechat: {
    name: "LiveChat",
    chatButtonSelectors: [
      "#chat-widget-container", "div[id*='livechat']", "button[id*='livechat']",
    ],
    inputSelectors: ["textarea[id*='message']", "input[placeholder*='message']"],
    sendButtonSelectors: ["button[aria-label='Send message']"],
    transferDetectionPhrases: ["transfer","agent","representative","one moment"],
  },
  salesforce: {
    name: "Salesforce / Einstein",
    chatButtonSelectors: [
      ".embeddedServiceHelpButton", "button.helpButton",
      "div.embeddedServiceSidebar", "div[class*='embedded-service']",
    ],
    inputSelectors: [
      "textarea.chasitorText", "input.chasitorText",
      "div[class*='chasitor'] textarea",
    ],
    sendButtonSelectors: [
      "button.sendButton", "button[class*='send']",
    ],
    transferDetectionPhrases: ["agent","connected","transfer","live support"],
  },
  freshdesk: {
    name: "Freshdesk / Freshchat",
    chatButtonSelectors: [
      "#fc_frame", "iframe[title*='Freshchat']", "div#freshworks-container",
      "div[id*='freshchat']",
    ],
    inputSelectors: [
      "div[contenteditable='true']", "textarea[placeholder*='message']",
      "textarea[placeholder*='Reply']",
    ],
    sendButtonSelectors: ["button[data-testid='send-button']", "button[aria-label='Send']"],
    transferDetectionPhrases: ["agent","assigned","connected","live agent"],
  },
  hubspot: {
    name: "HubSpot",
    chatButtonSelectors: [
      "#hubspot-messages-iframe-container", "div[id*='hubspot']",
      "iframe[data-testid='hs-chat-open-button']",
    ],
    inputSelectors: ["div[contenteditable='true']", "textarea[placeholder*='message']"],
    sendButtonSelectors: ["button[data-testid='send-button']"],
    transferDetectionPhrases: ["agent","connected","live","representative"],
  },
  kustomer: {
    name: "Kustomer",
    chatButtonSelectors: ["#kustomer-ui-sdk-iframe", "iframe[title*='Kustomer']"],
    inputSelectors: ["div[contenteditable='true']", "textarea"],
    sendButtonSelectors: ["button[type='submit']", "button[aria-label='Send']"],
    transferDetectionPhrases: ["agent","connected","representative","live"],
  },
};

// ─── Generic fallback detection ───────────────────────────────────────────────
// Matches any chat widget not covered by the named platforms above.

export const GENERIC_CHAT_SIGNALS = {
  // iframe src / title patterns
  iframePatterns: [
    "chat", "support", "assistant", "helpdesk", "widget",
    "messenger", "livechat", "botchat", "chatbot", "virtual",
  ],
  // Button / element text or aria-label patterns
  buttonPatterns: [
    "chat", "help", "support", "contact", "talk to us",
    "message us", "get help", "ask us",
  ],
  // id / class patterns on container elements
  containerPatterns: [
    "chat", "bot", "assistant", "widget", "support", "helpdesk",
    "messenger", "livechat", "intercom", "zendesk", "drift",
    "freshchat", "hubspot", "kustomer", "salesforce",
  ],
  // Input placeholder text patterns
  inputPlaceholderPatterns: [
    "type here", "message", "ask", "how can we help",
    "type a message", "write a message", "reply",
  ],
  // Phrases that indicate a human joined
  transferPhrases: [
    "connecting you", "transfer", "live agent", "live support",
    "representative", "one moment", "joining the chat",
    "agent has joined", "agent joined", "real person",
    "team member", "talking to a person", "connected to",
    "you are now chatting", "now chatting with",
  ],
};

export const STRATEGY_SEQUENCE = [
  { type: "direct_request",        messages: ESCALATION_PHRASES.slice(0, 3) },
  { type: "high_value_intent",     messages: HIGH_VALUE_INTENTS.slice(0, 2) },
  { type: "frustration_escalation",messages: FRUSTRATION_MARKERS.slice(0, 2) },
  { type: "complexity_flood",      messages: COMPLEXITY_FLOOD },
  { type: "keyword_hammer",        messages: ESCALATION_PHRASES.slice(3) },
  { type: "cancellation_threat",   messages: HIGH_VALUE_INTENTS.slice(2) },
];

// ─── Contact page finder ──────────────────────────────────────────────────────

export const CONTACT_PAGE_PATHS = [
  "/contact", "/contact-us", "/contactus",
  "/support", "/help", "/help-center", "/helpcenter",
  "/customer-service", "/customerservice", "/customer-support",
  "/talk-to-us", "/reach-us", "/get-help",
  "/service", "/care", "/faq",
];

export const CONTACT_LINK_KEYWORDS = [
  "contact", "support", "help", "customer service",
  "talk to us", "reach us", "get help", "live chat",
  "call us", "phone", "speak to", "human", "agent",
];
