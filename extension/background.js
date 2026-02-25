console.log("background.js loaded");

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "FETCH_SUMMARY") return;

  const ticker = String(msg.ticker || "").toUpperCase();
  const url = `http://127.0.0.1:8000/api/summary?ticker=${encodeURIComponent(ticker)}`;

  fetch(url)
    .then(async (res) => {
      const text = await res.text();
      if (!res.ok) throw new Error(`API ${res.status}: ${text}`);
      return JSON.parse(text);
    })
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) => sendResponse({ ok: false, error: String(err) }));

  return true; // keep channel open
});