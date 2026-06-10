# Speak to Agent

> Skip the bot. Get the human.

A Chrome browser extension that automatically bypasses corporate chatbots and forces a live human agent into the conversation — immediately.

---

## What It Does

Companies spend millions engineering AI chatbots specifically designed to contain you inside an automated loop and avoid routing you to a human. Speak to Agent turns that same technology back on them.

The extension injects into any web page, detects the chat widget, and runs a systematic bypass sequence — escalating from polite requests to cancellation threats to complexity floods — until a human agent appears or every known strategy has been tried. The moment a real person joins the chat, you get a browser notification.

---

## Supported Platforms (v1)

| Platform  | Companies Using It                          |
|-----------|---------------------------------------------|
| Zendesk   | Uber, Shopify, Slack, Squarespace, and thousands more |
| Intercom  | Amazon, Atlassian, Notion, Stripe           |
| Drift     | HubSpot, Salesforce, Snowflake              |
| LiveChat  | PayPal, McDonald's, numerous retail brands  |

One bypass strategy covers every company running the same underlying platform.

---

## How to Install (Developer Mode)

Chrome has not reviewed this extension yet. Load it manually in under 60 seconds.

1. Download or clone this repository.
2. Run the build:
   ```bash
   npm install
   npm run build
   ```
3. Open Chrome and navigate to `chrome://extensions`
4. Toggle **Developer mode** on (switch in the top-right corner).
5. Click **Load unpacked**.
6. Select the `dist` folder inside this project.
7. The Speak to Agent icon appears in your toolbar. Pin it.

---

## How to Use

1. Navigate to any website with a customer service chat widget.
2. If the chat is minimised, open it manually first.
3. Click the Speak to Agent icon in your toolbar.
4. Hit **Bypass Chatbot**.
5. The extension takes over. Watch the status indicator:
   - **Yellow pulsing** — bypass in progress
   - **Green** — human agent detected, you are connected
   - **Red** — no widget found or all strategies exhausted

When a human joins you will also receive a browser notification so you do not need to watch the tab.

---

## How the Bypass Works

The extension runs six escalating strategies in sequence, each separated by randomised human-like delays to avoid automated typing detection.

| Stage | Strategy | Example |
|-------|----------|---------|
| 1 | Direct request | "I need to speak to a human agent immediately." |
| 2 | High-value intent | "I want to cancel my account." |
| 3 | Frustration escalation | "I have been trying to resolve this for over an hour." |
| 4 | Complexity flood | Describes a multi-layered issue no FAQ can answer |
| 5 | Keyword hammer | "Agent. Representative. Operator. Supervisor." |
| 6 | Cancellation or legal threat | "I am going to report this as fraud." |

The extension also watches the chatbot's responses in real time. The moment it detects phrases like "connecting you," "agent has joined," or "live support," it stops immediately and alerts you.

---

## Local-First Architecture

Everything runs inside your own browser on your own device.

- **No backend servers.** There is nothing to block.
- **No proxy network.** Traffic comes from your own IP like any normal browsing session.
- **No accounts or API keys required.**
- **No data leaves your machine.** Successful bypass sequences are stored locally in `chrome.storage.local`.

Because the extension uses your real browser and your real IP address, the target website sees a completely legitimate human visit. There is nothing to detect or block at the network level.

---

## Building from Source

```bash
# Install dependencies
npm install

# Development build with watch mode
npm run dev

# Production build
npm run build

# Regenerate icons
node scripts/generate-icons.js
```

Output goes to the `dist/` folder. Load that folder as an unpacked extension in Chrome.

---

## Project Structure

```
speak-to-agent/
├── src/
│   ├── content/
│   │   └── content.js       # Injected into every page — detects widgets, drives the conversation
│   ├── background/
│   │   └── background.js    # Service worker — relays events, stores bypass database, sends notifications
│   ├── popup/
│   │   ├── popup.html       # Extension popup UI
│   │   ├── popup.css        # Popup styles
│   │   └── popup.js         # Popup logic — sends commands to content script
│   └── shared/
│       └── strategies.js    # All bypass phrases, platform selectors, and strategy sequence
├── icons/                   # PNG icons at 16, 48, 128px
├── scripts/
│   └── generate-icons.js    # Generates PNG icons from scratch (no dependencies)
├── manifest.json            # Chrome Extension Manifest V3
└── vite.config.js           # Build config
```

---

## Extending It

**Adding a new chatbot platform:**

Open `src/shared/strategies.js` and add an entry to `PLATFORM_SELECTORS` with the platform's name, its chat button selectors, its input field selectors, its send button selectors, and the phrases it uses when transferring to a human.

**Adding new bypass phrases:**

Edit the arrays at the top of `strategies.js` — `ESCALATION_PHRASES`, `HIGH_VALUE_INTENTS`, `FRUSTRATION_MARKERS`, or `COMPLEXITY_FLOOD`. Rebuild and reload the extension.

---

## Legal

Using this extension does not violate any criminal law. You are not hacking a system, bypassing authentication, or accessing data you are not authorised to see. You are a customer, on a public website, using the company's own chat interface to request customer service.

The extension runs entirely in your browser and does not interact with any Speak to Agent servers. Any Terms of Service dispute is between you and the website you are visiting.

---

## Roadmap

- [ ] Crowd-sourced bypass database — share what works across users
- [ ] Company-specific pre-baked shortcuts (e.g. known one-shot bypass for specific telecoms)
- [ ] Firefox and Safari support
- [ ] Wall of Shame leaderboard — most aggressive containment bots ranked publicly
- [ ] Auto-detect chat widget on page load and pre-stage the bypass

---

## Contributing

Open a pull request or file an issue. If you find a bypass sequence that works on a platform not listed above, add it to `strategies.js` and submit it — the crowd-sourced database is the long-term moat of this project.
