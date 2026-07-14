# Stock Helper

A Chrome extension that adds a beginner-friendly context panel to Yahoo Finance quote pages. Detect the ticker you're viewing and get a plain-English company snapshot, key metrics, and recent headlines right on the page, so newer investors don't need five tabs to understand one stock.

## How it works

```
Yahoo Finance quote page
        │  content script detects ticker (handles SPA navigation
        │  with a MutationObserver — no page reload needed)
        ▼
background service worker ──► FastAPI backend ──► Finnhub REST API
        ▼                          │
   side panel  ◄── formatted ◄── 10-minute in-memory TTL cache
                   response        (keeps data fresh, respects rate limits)
```

**Extension (Manifest V3)** — a content script injects a collapsible panel on `finance.yahoo.com/quote/*` pages, watches for ticker changes as you navigate, and remembers your panel preferences (collapsed state, help visibility) with `chrome.storage.local`. A background service worker handles API communication.

**Backend (FastAPI)** — a single `/api/summary` endpoint aggregates three Finnhub calls (company profile, fundamental metrics, one week of company news) into one response, cached in memory with a 10-minute TTL. The Finnhub key lives in a `.env` file and is never committed.

## What the panel shows

- **Company snapshot** — name, industry, website, formatted market cap
- **Key metrics for context** — P/E (TTM), EPS (TTM), 52-week high/low, beta
- **Recent events** — the five most recent headlines from the past week, with sources and links
- Every response carries an explicit note: educational helper only, not financial advice

## Setup

**Backend**
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
echo "FINNHUB_API_KEY=your-key-here" > .env   # free key at finnhub.io
uvicorn main:app --reload
```

**Extension**
1. Open `chrome://extensions`, enable Developer mode
2. Click "Load unpacked" and select the `extension/` folder
3. Visit any Yahoo Finance quote page (e.g. finance.yahoo.com/quote/AAPL)

## Why I built it

I trade and track my own portfolio, and I kept watching newer investors bounce between tabs to answer basic questions about a single ticker. This puts the basics where they already are, written for beginners rather than analysts.

## Stack

Python, FastAPI, httpx, JavaScript, Chrome Extension APIs (Manifest V3), Finnhub REST API

## Related

[trading-digest](https://github.com/Kenny5302/trading-digest) — my Claude-powered daily portfolio summary tool. Planned integration: serve digests into this extension through the FastAPI backend.
