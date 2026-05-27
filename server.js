const express = require('express');
const axios   = require('axios');
const app     = express();

const FINNHUB_KEY = process.env.FINNHUB_KEY;
const POLL_MS     = 30000; // poll every 30 seconds

let cachedPrices  = {};
let lastUpdated   = 0;

// ── Crypto (CoinGecko, no key needed) ──────────────────────
async function fetchCrypto() {
    const url = 'https://api.coingecko.com/api/v3/simple/price'
              + '?ids=bitcoin,ethereum,solana&vs_currencies=usd';
    const res = await axios.get(url, { timeout: 8000 });
    return {
        BTC: res.data.bitcoin.usd,
        ETH: res.data.ethereum.usd,
        SOL: res.data.solana.usd
    };
}

// ── Stocks (Finnhub — 60 requests/min free) ─────────────────
async function fetchStock(symbol) {
    const url = `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${FINNHUB_KEY}`;
    const res = await axios.get(url, { timeout: 8000 });
    const price = res.data.c; // c = current price
    if (!price || price === 0) throw new Error(`Bad price for ${symbol}: ${JSON.stringify(res.data)}`);
    return price;
}

// ── Main poll ───────────────────────────────────────────────
async function updatePrices() {
    try {
        const [crypto, AAPL, NVDA, TSLA] = await Promise.all([
            fetchCrypto(),
            fetchStock('AAPL'),
            fetchStock('NVDA'),
            fetchStock('TSLA')
        ]);
        cachedPrices = { ...crypto, AAPL, NVDA, TSLA };
        lastUpdated  = Date.now();
        console.log('[prices] updated at', new Date().toISOString(), cachedPrices);
    } catch (err) {
        console.error('[prices] fetch failed, keeping old cache:', err.message);
    }
}

setInterval(updatePrices, POLL_MS);
updatePrices(); // fetch immediately on startup

// ── Endpoint ────────────────────────────────────────────────
app.get('/prices', (req, res) => {
    const stale = (Date.now() - lastUpdated) > 60000;
    res.json({
        timestamp: lastUpdated,
        prices:    cachedPrices,
        stale:     stale
    });
});

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Price proxy running on port ${PORT}`));
