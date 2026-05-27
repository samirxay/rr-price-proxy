const express = require('express');
const axios   = require('axios');
const app     = express();

const ALPHA_KEY  = process.env.ALPHA_VANTAGE_KEY;
const POLL_MS    = 30000; // poll every 30 seconds

let cachedPrices = {};
let lastUpdated  = 0;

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

// ── Stocks (Alpha Vantage) ──────────────────────────────────
async function fetchStock(symbol) {
    const url = `https://www.alphavantage.co/query`
              + `?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${ALPHA_KEY}`;
    const res   = await axios.get(url, { timeout: 8000 });
    const price = parseFloat(res.data['Global Quote']['05. price']);
    if (isNaN(price)) throw new Error(`Bad price for ${symbol}`);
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
        console.log('[prices] updated at', new Date().toISOString());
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

// Health check so Railway knows the app is alive
app.get('/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Price proxy running on port ${PORT}`));
