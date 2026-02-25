(() => {
    const PANEL_ID = "stock-helper-panel";
  
    // Avoid injecting twice if the page uses client-side navigation
    if (document.getElementById(PANEL_ID)) return;
  
    function getTickerFromYahooUrl() {
      const match = window.location.pathname.match(/^\/quote\/([^/]+)/);
      if (!match) return null;
      return decodeURIComponent(match[1]).toUpperCase();
    }
  
    function fmtNumber(n) {
      if (n === null || n === undefined || Number.isNaN(n)) return "N/A";
      return typeof n === "number" ? n.toLocaleString() : String(n);
    }
  
    function fmtUnix(ts) {
      if (!ts) return "";
      const d = new Date(ts * 1000);
      return d.toLocaleString();
    }
  
    const ticker = getTickerFromYahooUrl() ?? "UNKNOWN";
  
    // Build panel
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.innerHTML = `
      <div class="sh-header">
        <div class="sh-title">
          <div class="sh-badge">Stock Helper</div>
          <div class="sh-ticker">${ticker}</div>
        </div>
        <button class="sh-toggle" type="button" aria-label="Collapse panel">–</button>
      </div>
  
      <div class="sh-body">
        <div class="sh-section">
          <div class="sh-section-title">Loading</div>
          <div class="sh-row">
            <span class="sh-label">Fetching data</span>
            <span class="sh-value">Please wait</span>
          </div>
        </div>
        <div class="sh-footnote">Educational helper only. Not financial advice.</div>
      </div>
    `;
  
    document.documentElement.appendChild(panel);
  
    async function loadSummary() {
      const t = getTickerFromYahooUrl() ?? "UNKNOWN";
      const bodyEl = panel.querySelector(".sh-body");
      if (!bodyEl || t === "UNKNOWN") return;
  
      // Loading state (helps when ticker changes)
      bodyEl.innerHTML = `
        <div class="sh-section">
          <div class="sh-section-title">Loading</div>
          <div class="sh-row">
            <span class="sh-label">Fetching data</span>
            <span class="sh-value">${t}</span>
          </div>
        </div>
        <div class="sh-footnote">Educational helper only. Not financial advice.</div>
      `;
  
      try {
        const resp = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ type: "FETCH_SUMMARY", ticker: t }, resolve);
        });
  
        if (!resp?.ok) {
          throw new Error(`Background error: ${resp?.error || "no response"}`);
        }
  
        const data = resp.data;
  
        const newsHtml = (data.news || [])
          .map((n) => {
            const headline = (n.headline || "")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;");
            const source = n.source || "";
            const time = fmtUnix(n.datetime);
            const url = n.url || "#";
  
            return `
              <li>
                <a href="${url}" target="_blank" rel="noreferrer">${headline}</a>
                <div style="opacity:.7;font-size:11px;margin-top:2px;">
                  ${source}${time ? " • " + time : ""}
                </div>
              </li>
            `;
          })
          .join("");
  
        bodyEl.innerHTML = `
          <div class="sh-section">
            <div class="sh-section-title">Company</div>
            <div class="sh-row"><span class="sh-label">Name</span><span class="sh-value">${data.company?.name ?? "N/A"}</span></div>
            <div class="sh-row"><span class="sh-label">Industry</span><span class="sh-value">${data.company?.industry ?? "N/A"}</span></div>
            <div class="sh-row"><span class="sh-label">Market cap</span><span class="sh-value">${data.company?.marketCap ?? "N/A"}</span></div>
          </div>
  
          <div class="sh-section sh-help-hidden" id="sh-metrics">
            <div class="sh-section-title">
              Key Metrics
              <button class="sh-help-toggle" type="button" id="sh-help-toggle">What is this</button>
            </div>
  
            <div class="sh-row sh-row-metric">
              <div>
                <div class="sh-label">P/E (TTM)</div>
                <div class="sh-help">Price divided by earnings. High/Low determination of P/E depends on the industry.</div>
              </div>
              <span class="sh-value">${fmtNumber(data.metrics?.peTTM)}</span>
            </div>
  
            <div class="sh-row sh-row-metric">
              <div>
                <div class="sh-label">EPS (TTM)</div>
                <div class="sh-help">Profit per share over the last 12 months.</div>
              </div>
              <span class="sh-value">${fmtNumber(data.metrics?.epsTTM)}</span>
            </div>
  
            <div class="sh-row sh-row-metric">
              <div>
                <div class="sh-label">52W High</div>
                <div class="sh-help">Highest trading price in the last 52 weeks.</div>
              </div>
              <span class="sh-value">${fmtNumber(data.metrics?.["52WeekHigh"])}</span>
            </div>
  
            <div class="sh-row sh-row-metric">
              <div>
                <div class="sh-label">52W Low</div>
                <div class="sh-help">Lowest trading price in the last 52 weeks.</div>
              </div>
              <span class="sh-value">${fmtNumber(data.metrics?.["52WeekLow"])}</span>
            </div>
  
            <div class="sh-row sh-row-metric">
              <div>
                <div class="sh-label">Beta</div>
                <div class="sh-help">Volatility vs the market. Above 1 moves more than the market.</div>
              </div>
              <span class="sh-value">${fmtNumber(data.metrics?.beta)}</span>
            </div>
          </div>
  
          <div class="sh-section">
            <div class="sh-section-title">Recent News</div>
            <ul class="sh-list sh-news">${newsHtml || "<li>No recent headlines found.</li>"}</ul>
          </div>
  
          <div class="sh-footnote">${data.note ?? "Educational helper only. Not financial advice."}</div>
        `;
  
        // Hook up "What is this" toggle (needs to be reattached after each render)
        const metricsEl = bodyEl.querySelector("#sh-metrics");
        const toggle = bodyEl.querySelector("#sh-help-toggle");
  
        if (metricsEl && toggle) {
          chrome.storage?.local?.get(["sh_show_help"], (res) => {
            const show = Boolean(res?.sh_show_help);
            metricsEl.classList.toggle("sh-help-hidden", !show);
            toggle.textContent = show ? "Hide Explanation" : "What does this mean?";
          });
  
          toggle.addEventListener("click", () => {
            const hidden = metricsEl.classList.toggle("sh-help-hidden");
            const show = !hidden;
            toggle.textContent = show ? "Hide Explanation" : "What does this mean?";
            chrome.storage?.local?.set({ sh_show_help: show });
          });
        }
      } catch (err) {
        bodyEl.innerHTML = `
          <div class="sh-section">
            <div class="sh-section-title">Error</div>
            <div style="font-size:12px;opacity:.8;">
              Could not load data. Make sure the backend is running on <b>http://127.0.0.1:8000</b>.
            </div>
          </div>
          <div class="sh-footnote">Educational helper only. Not financial advice.</div>
        `;
        console.error("Stock Helper loadSummary failed:", err);
      }
    }
  
    // Call once on first load
    loadSummary();
  
    // Collapse behavior (with persistence)
    const toggleBtn = panel.querySelector(".sh-toggle");
  
    function setCollapsed(collapsed) {
      panel.classList.toggle("sh-collapsed", collapsed);
      toggleBtn.textContent = collapsed ? "+" : "–";
      toggleBtn.setAttribute("aria-label", collapsed ? "Expand panel" : "Collapse panel");
      chrome.storage?.local?.set({ sh_collapsed: collapsed });
    }
  
    try {
      chrome.storage?.local?.get(["sh_collapsed"], (res) => {
        setCollapsed(Boolean(res?.sh_collapsed));
      });
    } catch {}
  
    toggleBtn.addEventListener("click", () => {
      setCollapsed(!panel.classList.contains("sh-collapsed"));
    });
  
    // Handle Yahoo client-side navigation
    let lastUrl = location.href;
    const urlObserver = new MutationObserver(() => {
      if (location.href === lastUrl) return;
      lastUrl = location.href;
  
      const newTicker = getTickerFromYahooUrl() ?? "UNKNOWN";
      const tickerEl = panel.querySelector(".sh-ticker");
      if (tickerEl) tickerEl.textContent = newTicker;
  
      loadSummary();
    });
  
    urlObserver.observe(document, { subtree: true, childList: true });
  })();