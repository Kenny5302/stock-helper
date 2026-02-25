import os
import time
import datetime
from typing import Any, Dict, Tuple

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

API_KEY = os.getenv("FINNHUB_API_KEY")
if not API_KEY:
    raise RuntimeError("Missing FINNHUB_API_KEY in backend/.env")

app = FastAPI()

# For local development we allow all origins.
# Later we can restrict this.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
CACHE_TTL_SECONDS = 600  # 10 minutes


def fmt_money(n: Any) -> str:
    if n is None:
        return "N/A"
    try:
        x = float(n)
    except Exception:
        return "N/A"
    if x >= 1_000_000_000_000:
        return f"{x/1_000_000_000_000:.2f}T"
    if x >= 1_000_000_000:
        return f"{x/1_000_000_000:.2f}B"
    if x >= 1_000_000:
        return f"{x/1_000_000:.2f}M"
    return f"{x:.0f}"


async def finnhub_get(path: str, params: Dict[str, str]) -> Any:
    url = f"https://finnhub.io/api/v1{path}"
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(url, params=params)
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Finnhub error {r.status_code}: {r.text}")
    return r.json()


@app.get("/api/summary")
async def summary(ticker: str):
    t = (ticker or "").strip().upper()
    if not t:
        raise HTTPException(status_code=400, detail="ticker is required")

    now = time.time()
    cached = CACHE.get(t)
    if cached and now < cached[0]:
        return cached[1]

    profile = await finnhub_get("/stock/profile2", {"symbol": t, "token": API_KEY})


    metrics_resp = await finnhub_get(
        "/stock/metric",
        {"symbol": t, "metric": "all", "token": API_KEY},
    )
    metrics = metrics_resp.get("metric", {}) if isinstance(metrics_resp, dict) else {}

    today = datetime.date.today()
    week_ago = today - datetime.timedelta(days=7)
    news_resp = await finnhub_get(
        "/company-news",
        {"symbol": t, "from": str(week_ago), "to": str(today), "token": API_KEY},
    )

    headlines = []
    if isinstance(news_resp, list):
        for item in news_resp[:5]:
            headlines.append(
                {
                    "headline": item.get("headline") or "",
                    "source": item.get("source") or "",
                    "url": item.get("url") or "",
                    "datetime": item.get("datetime"),
                }
            )

    mc_millions = profile.get("marketCapitalization")
    market_cap = "N/A"
    try:
        if mc_millions is not None:
            market_cap = fmt_money(float(mc_millions) * 1_000_000)
    except Exception:
        market_cap = "N/A"

    # ---- now build the data dictionary ----
    data = {
        "ticker": t,
        "company": {
            "name": profile.get("name") or "N/A",
            "industry": profile.get("finnhubIndustry") or "N/A",
            "website": profile.get("weburl") or "",
            "marketCap": market_cap,
        },
        "metrics": {
            "peTTM": metrics.get("peTTM"),
            "epsTTM": metrics.get("epsTTM"),
            "52WeekHigh": metrics.get("52WeekHigh"),
            "52WeekLow": metrics.get("52WeekLow"),
            "beta": metrics.get("beta"),
        },
        "news": headlines,
        "note": "Educational helper only. Not financial advice."
    }

    CACHE[t] = (now + CACHE_TTL_SECONDS, data)
    return data