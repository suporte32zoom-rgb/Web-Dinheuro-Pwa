import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import JSZip from "jszip";
import { quotesService, ASSET_REGISTRY, LiveQuote } from "./src/services/quotesService";
import { DefaultApi as FinnhubDefaultApi } from "finnhub";

dotenv.config();

const __filename = typeof import.meta !== "undefined" && (import.meta as any).url ? fileURLToPath((import.meta as any).url) : "";
const __dirname = path.resolve();

const app = express();
const PORT = 3000;

app.use(express.json());

// Strict no-cache middleware for all real-time financial API endpoints
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  next();
});

// Lazy-initialize Gemini AI client safely
let genAI: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!genAI && process.env.GEMINI_API_KEY) {
    genAI = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return genAI;
}

// Resilient Gemini generator with retry and model fallback
async function generateContentSafely(options: {
  contents: string;
  config?: any;
  preferredModel?: string;
}): Promise<string | null> {
  const ai = getGeminiClient();
  if (!ai || !process.env.GEMINI_API_KEY) return null;

  const candidateModels = [
    options.preferredModel || "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
  ];

  const modelsToTry = Array.from(new Set(candidateModels));

  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.contents,
          config: options.config,
        });
        if (response?.text) {
          return response.text;
        }
      } catch (err: any) {
        const isAuthError =
          err?.status === 401 ||
          err?.code === 401 ||
          err?.message?.includes("UNAUTHENTICATED") ||
          err?.message?.includes("invalid authentication");

        if (isAuthError) {
          // If auth credentials invalid or expired, gracefully return null without noisy retries
          return null;
        }

        const isTransient =
          err?.status === 503 ||
          err?.status === 429 ||
          err?.message?.includes("503") ||
          err?.message?.includes("UNAVAILABLE") ||
          err?.message?.includes("high demand") ||
          err?.message?.includes("RESOURCE_EXHAUSTED");

        if (isTransient && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 600));
        } else {
          break;
        }
      }
    }
  }
  return null;
}

// ==========================================
// REAL-TIME MARKET DATA ROUTES (QUOTES SERVICE)
// ==========================================

// API: Live Indicators with Gemini Google Search Grounding + Banco Central Selic
let groundedIndicatorsCache: { timestamp: number; data: any } = { timestamp: 0, data: null };
let selicCache: { timestamp: number; rate: number } = { timestamp: 0, rate: 13.75 };

async function fetchLiveSelicRate(): Promise<number> {
  const now = Date.now();
  if (now - selicCache.timestamp < 3600000 && selicCache.timestamp > 0) {
    return selicCache.rate;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch("https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const val = Number(Array.isArray(json) && json[0]?.valor ? json[0].valor : 0);
      if (val > 0) {
        selicCache = { timestamp: now, rate: val };
        return val;
      }
    }
  } catch {
    // keep cached/fallback Selic
  }
  return selicCache.rate;
}

app.get("/api/market/grounded-indicators", async (req, res) => {
  try {
    const now = Date.now();
    const force = req.query.force === "true";
    if (!force && groundedIndicatorsCache.data && now - groundedIndicatorsCache.timestamp < 45000) {
      return res.json({
        success: true,
        cached: true,
        timestamp: new Date(groundedIndicatorsCache.timestamp).toISOString(),
        ...groundedIndicatorsCache.data,
      });
    }

    const [quotes, liveSelic] = await Promise.all([
      quotesService.getQuotes(),
      fetchLiveSelicRate(),
    ]);

    const usdBrlPrice = quotes["usd-brl"]?.price || ASSET_REGISTRY["usd-brl"].basePrice;
    const eurBrlPrice = quotes["eur-brl"]?.price || ASSET_REGISTRY["eur-brl"].basePrice;
    const ibovPrice = quotes["ibovespa"]?.price || ASSET_REGISTRY["ibovespa"].basePrice;
    const btcBrlPrice = quotes["btc-brl"]?.price || (quotes["bitcoin"]?.price ? quotes["bitcoin"].price * usdBrlPrice : ASSET_REGISTRY["bitcoin"].basePrice * usdBrlPrice);
    const sp500Price = quotes["sp-500"]?.price || ASSET_REGISTRY["sp-500"].basePrice;

    const buildLiveFallback = () => ({
      usdBrl: { name: "Dólar Comercial", ticker: "USD/BRL", price: Number(usdBrlPrice.toFixed(4)), changePercent: quotes["usd-brl"]?.changePercent ?? 0 },
      eurBrl: { name: "Euro Comercial", ticker: "EUR/BRL", price: Number(eurBrlPrice.toFixed(4)), changePercent: quotes["eur-brl"]?.changePercent ?? 0 },
      ibov: { name: "Ibovespa", ticker: "IBOV", price: Number(ibovPrice.toFixed(2)), changePercent: quotes["ibovespa"]?.changePercent ?? 0 },
      selic: { name: "Taxa Selic", ticker: "SELIC", price: liveSelic, unit: "% a.a." },
      btcBrl: { name: "Bitcoin", ticker: "BTC/BRL", price: Math.round(btcBrlPrice), changePercent: quotes["btc-brl"]?.changePercent ?? quotes["bitcoin"]?.changePercent ?? 0 },
      sp500: { name: "S&P 500", ticker: "S&P 500", price: Number(sp500Price.toFixed(2)), changePercent: quotes["sp-500"]?.changePercent ?? 0 },
    });

    const ai = getGeminiClient();
    if (!ai || !process.env.GEMINI_API_KEY) {
      return res.json({
        success: true,
        source: "Quotes Engine + BCB",
        timestamp: new Date().toISOString(),
        indicators: buildLiveFallback(),
      });
    }

    const prompt = `Consulte via Google Search os valores numéricos mais recentes do mercado financeiro hoje:
1. Dólar Comercial (USD/BRL)
2. Euro Comercial (EUR/BRL)
3. Índice Ibovespa (pontos)
4. Taxa Selic meta (% ao ano)
5. Bitcoin em Reais (BTC/BRL) e Dólar (BTC/USD)
6. S&P 500 (pontos)

Retorne estritamente um objeto JSON válido (sem texto antes ou depois) no formato:
{
  "usdBrl": { "price": ${usdBrlPrice.toFixed(4)}, "changePercent": ${(quotes["usd-brl"]?.changePercent ?? 0).toFixed(2)} },
  "eurBrl": { "price": ${eurBrlPrice.toFixed(4)}, "changePercent": ${(quotes["eur-brl"]?.changePercent ?? 0).toFixed(2)} },
  "ibov": { "price": ${ibovPrice.toFixed(2)}, "changePercent": ${(quotes["ibovespa"]?.changePercent ?? 0).toFixed(2)} },
  "selic": { "price": ${liveSelic}, "unit": "% a.a." },
  "btcBrl": { "price": ${Math.round(btcBrlPrice)}, "changePercent": ${(quotes["bitcoin"]?.changePercent ?? 0).toFixed(2)} },
  "sp500": { "price": ${sp500Price.toFixed(2)}, "changePercent": ${(quotes["sp-500"]?.changePercent ?? 0).toFixed(2)} }
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    let jsonResult = null;
    if (response?.text) {
      const cleaned = response.text.replace(/```json/g, "").replace(/```/g, "").trim();
      try {
        jsonResult = JSON.parse(cleaned);
      } catch {
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          jsonResult = JSON.parse(jsonMatch[0]);
        }
      }
    }

    if (jsonResult && jsonResult.usdBrl && jsonResult.usdBrl.price > 0) {
      groundedIndicatorsCache = {
        timestamp: Date.now(),
        data: {
          source: "Gemini Google Search Grounding",
          indicators: jsonResult,
        },
      };
      return res.json({
        success: true,
        source: "Gemini Google Search Grounding",
        timestamp: new Date().toISOString(),
        indicators: jsonResult,
      });
    }

    res.json({
      success: true,
      source: "Quotes Service + BCB",
      timestamp: new Date().toISOString(),
      indicators: buildLiveFallback(),
    });
  } catch (error: any) {
    console.error("[Server] Error in /api/market/grounded-indicators:", error);
    const [quotes, liveSelic] = await Promise.all([
      quotesService.getQuotes(),
      fetchLiveSelicRate(),
    ]);
    const usdBrlPrice = quotes["usd-brl"]?.price || ASSET_REGISTRY["usd-brl"].basePrice;
    res.json({
      success: true,
      source: "Safe Live Quotes Fallback",
      timestamp: new Date().toISOString(),
      indicators: {
        usdBrl: { price: usdBrlPrice, changePercent: quotes["usd-brl"]?.changePercent ?? 0 },
        eurBrl: { price: quotes["eur-brl"]?.price || ASSET_REGISTRY["eur-brl"].basePrice, changePercent: quotes["eur-brl"]?.changePercent ?? 0 },
        ibov: { price: quotes["ibovespa"]?.price || ASSET_REGISTRY["ibovespa"].basePrice, changePercent: quotes["ibovespa"]?.changePercent ?? 0 },
        selic: { price: liveSelic, unit: "% a.a." },
        btcBrl: { price: quotes["btc-brl"]?.price || Math.round((quotes["bitcoin"]?.price || ASSET_REGISTRY["bitcoin"].basePrice) * usdBrlPrice), changePercent: quotes["btc-brl"]?.changePercent ?? quotes["bitcoin"]?.changePercent ?? 0 },
        sp500: { price: quotes["sp-500"]?.price || ASSET_REGISTRY["sp-500"].basePrice, changePercent: quotes["sp-500"]?.changePercent ?? 0 },
      },
    });
  }
});

// API: Live Quotes for all categories
app.get("/api/market/quotes", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "true" || req.query.force === "true";
    const quotes = await quotesService.updateAllQuotes(forceRefresh);
    res.json({
      success: true,
      count: Object.keys(quotes).length,
      timestamp: new Date().toISOString(),
      quotes,
    });
  } catch (error: any) {
    console.error("[Server] Error in /api/market/quotes:", error);
    res.status(500).json({ success: false, error: "Falha ao obter cotações em tempo real." });
  }
});

// API: Unified Global Economy & Currencies Endpoint (Cached server-side to prevent 429 quota errors)
let economyCache: { timestamp: number; data: any } = { timestamp: 0, data: null };

app.get("/api/market/economy", async (req, res) => {
  try {
    const now = Date.now();
    if (economyCache.data && now - economyCache.timestamp < 15000) {
      return res.json({ success: true, data: economyCache.data, cached: true });
    }

    const quotes = await quotesService.getQuotes();
    const extFx = quotesService.getExtendedFxRates();
    const ts = String(Math.floor(now / 1000));
    const created = new Date().toISOString();

    const buildFxEntry = (
      id: string,
      code: string,
      name: string,
      fallbackBid: number
    ) => {
      const q = quotes[id];
      const fx = extFx[id];
      const bid = q?.price || fx?.price || fallbackBid;
      const pctChange = q?.changePercent ?? fx?.changePct ?? 0;
      const varBid = q?.change ?? (pctChange !== 0 ? bid - bid / (1 + pctChange / 100) : 0);
      const high = q?.high || fx?.high || Math.max(bid, bid - varBid) * 1.006;
      const low = q?.low || fx?.low || Math.min(bid, bid - varBid) * 0.994;
      const decimals = bid < 1 ? 4 : 4;
      return {
        code,
        codein: "BRL",
        name,
        high: high.toFixed(decimals),
        low: low.toFixed(decimals),
        varBid: varBid.toFixed(5),
        pctChange: pctChange.toFixed(2),
        bid: bid.toFixed(decimals),
        ask: (bid * 1.0003).toFixed(decimals),
        timestamp: ts,
        create_date: created,
      };
    };

    const usdBrl = quotes["usd-brl"]?.price || ASSET_REGISTRY["usd-brl"].basePrice;
    const btcQuote = quotes["btc-brl"];
    const btcBrl = btcQuote?.price || (quotes["bitcoin"]?.price ? quotes["bitcoin"].price * usdBrl : ASSET_REGISTRY["bitcoin"].basePrice * usdBrl);
    const btcPct = btcQuote?.changePercent ?? quotes["bitcoin"]?.changePercent ?? 0;
    const btcVar = btcQuote?.change ?? (btcPct !== 0 ? btcBrl - btcBrl / (1 + btcPct / 100) : 0);

    const ethQuote = quotes["eth-brl"];
    const ethBrl = ethQuote?.price || (quotes["ether"]?.price ? quotes["ether"].price * usdBrl : ASSET_REGISTRY["ether"].basePrice * usdBrl);
    const ethPct = ethQuote?.changePercent ?? quotes["ether"]?.changePercent ?? 0;
    const ethVar = ethQuote?.change ?? (ethPct !== 0 ? ethBrl - ethBrl / (1 + ethPct / 100) : 0);

    const economyData: Record<string, any> = {
      USDBRL: buildFxEntry("usd-brl", "USD", "Dólar Americano / Real Brasileiro", ASSET_REGISTRY["usd-brl"].basePrice),
      EURBRL: buildFxEntry("eur-brl", "EUR", "Euro / Real Brasileiro", ASSET_REGISTRY["eur-brl"].basePrice),
      GBPBRL: buildFxEntry("gbp-brl", "GBP", "Libra Esterlina / Real Brasileiro", ASSET_REGISTRY["gbp-brl"].basePrice),
      JPYBRL: buildFxEntry("jpy-brl", "JPY", "Iene Japonês / Real Brasileiro", ASSET_REGISTRY["jpy-brl"].basePrice),
      CADBRL: buildFxEntry("cad-brl", "CAD", "Dólar Canadense / Real Brasileiro", ASSET_REGISTRY["cad-brl"].basePrice),
      CHFBRL: buildFxEntry("chf-brl", "CHF", "Franco Suíço / Real Brasileiro", ASSET_REGISTRY["chf-brl"].basePrice),
      AUDBRL: buildFxEntry("aud-brl", "AUD", "Dólar Australiano / Real Brasileiro", ASSET_REGISTRY["aud-brl"].basePrice),
      CNYBRL: buildFxEntry("cny-brl", "CNY", "Yuan Chinês / Real Brasileiro", ASSET_REGISTRY["cny-brl"].basePrice),
      ARSBRL: buildFxEntry("ars-brl", "ARS", "Peso Argentino / Real", ASSET_REGISTRY["ars-brl"].basePrice),
      CLPBRL: buildFxEntry("clp-brl", "CLP", "Peso Chileno / Real", 0.0057),
      MXNBRL: buildFxEntry("mxn-brl", "MXN", "Peso Mexicano / Real", 0.2930),
      BTCBRL: {
        code: "BTC",
        codein: "BRL",
        name: "Bitcoin em Reais",
        high: String(Math.round(btcQuote?.high || btcBrl * 1.02)),
        low: String(Math.round(btcQuote?.low || btcBrl * 0.98)),
        varBid: String(Math.round(btcVar)),
        pctChange: pctFormat(btcPct),
        bid: String(Math.round(btcBrl)),
        ask: String(Math.round(btcBrl * 1.0005)),
        timestamp: ts,
        create_date: created,
      },
      ETHBRL: {
        code: "ETH",
        codein: "BRL",
        name: "Ethereum em Reais",
        high: String(Math.round(ethQuote?.high || ethBrl * 1.02)),
        low: String(Math.round(ethQuote?.low || ethBrl * 0.98)),
        varBid: String(Math.round(ethVar)),
        pctChange: pctFormat(ethPct),
        bid: String(Math.round(ethBrl)),
        ask: String(Math.round(ethBrl * 1.001)),
        timestamp: ts,
        create_date: created,
      },
    };

    function pctFormat(v: number): string {
      return Number.isFinite(v) ? v.toFixed(2) : "0.00";
    }

    economyCache = { timestamp: now, data: economyData };
    res.json({ success: true, data: economyData });
  } catch (error: any) {
    console.error("[Server] Error in /api/market/economy:", error);
    res.status(500).json({ success: false, error: "Erro ao obter dados de economia unificada." });
  }
});

// ==========================================
// Financial Modeling Prep (FMP) & Finnhub Config & Caches
// ==========================================
const FMP_KEY = process.env.FMP_API_KEY || "GJaGtHdggEtpz6erXjYrSNchdFk8FJwm";
const FMP_URL = "https://financialmodelingprep.com/stable";

const fmpServerQuoteCache = new Map<string, { data: any; timestamp: number }>();
const fmpServerProfileCache = new Map<string, { data: any; timestamp: number }>();
const fmpServerFinancialsCache = new Map<string, { data: any; timestamp: number }>();
let fmpServerCooldownUntil = 0;

const finnhubServerQuoteCache = new Map<string, { data: any; timestamp: number }>();
const finnhubServerRecommendationCache = new Map<string, { data: any; timestamp: number }>();
const finnhubServerProfileCache = new Map<string, { data: any; timestamp: number }>();
let finnhubServerCooldownUntil = 0;

async function getFallbackFmpQuote(rawSymbol: string): Promise<any> {
  const sym = rawSymbol.trim().toUpperCase();
  const id = quotesService.resolveSymbolToId(sym);
  const quotes = (quotesService as any).cache?.data || {};
  let q = quotes[id];
  const reg = ASSET_REGISTRY[id];

  // Fetch directly from Yahoo Finance for exact symbol before falling back to registry
  const yfSym = sym.includes("=") || sym.startsWith("^") || sym.endsWith(".SA") ? sym : reg?.symbol || sym;
  const yf = await quotesService.fetchYahooQuote(yfSym).catch(() => null);
  if (yf && yf.price > 0) {
    const prev = yf.prevClose || yf.price;
    const chg = yf.price - prev;
    const chgPct = prev > 0 ? (chg / prev) * 100 : 0;
    const dec = yf.price < 10 ? 4 : 2;
    return {
      symbol: sym,
      name: q?.name || reg?.name || sym,
      price: Number(yf.price.toFixed(dec)),
      changePercentage: Number(chgPct.toFixed(2)),
      change: Number(chg.toFixed(dec)),
      dayLow: Number((yf.low || yf.price * 0.99).toFixed(dec)),
      dayHigh: Number((yf.high || yf.price * 1.01).toFixed(dec)),
      yearHigh: Number((yf.high52 || yf.price * 1.25).toFixed(2)),
      yearLow: Number((yf.low52 || yf.price * 0.8).toFixed(2)),
      marketCap: 0,
      priceAvg50: Number(yf.price.toFixed(dec)),
      priceAvg200: Number(yf.price.toFixed(dec)),
      exchange: reg?.exchange || "NYSE / NASDAQ",
      volume: yf.volume || 0,
      open: Number((yf.open || prev).toFixed(dec)),
      previousClose: Number(prev.toFixed(dec)),
      timestamp: Math.floor(Date.now() / 1000),
    };
  }

  const price = q?.price || reg?.basePrice || 0;
  const change = q?.change || 0;
  const changePercentage = q?.changePercent || 0;
  const open = q?.open || price;
  const high = q?.high || price * 1.01;
  const low = q?.low || price * 0.99;
  const previousClose = q?.price ? q.price - change : price;
  const dec = price < 10 ? 4 : 2;

  return {
    symbol: sym,
    name: q?.name || reg?.name || sym,
    price: Number(price.toFixed(dec)),
    changePercentage: Number(changePercentage.toFixed(2)),
    change: Number(change.toFixed(dec)),
    dayLow: Number(low.toFixed(dec)),
    dayHigh: Number(high.toFixed(dec)),
    yearHigh: Number((price * 1.25).toFixed(2)),
    yearLow: Number((price * 0.8).toFixed(2)),
    marketCap: 0,
    priceAvg50: price,
    priceAvg200: price,
    exchange: reg?.exchange || "NYSE / NASDAQ",
    volume: 0,
    open: Number(open.toFixed(dec)),
    previousClose: Number(previousClose.toFixed(dec)),
    timestamp: Math.floor(Date.now() / 1000),
  };
}

async function getFallbackFinnhubQuote(rawSymbol: string): Promise<any> {
  const sym = rawSymbol.trim().toUpperCase();
  const fallback = await getFallbackFmpQuote(sym);
  return {
    simbolo: sym,
    precoAtual: fallback.price,
    variacao: fallback.change,
    percentualVariacao: fallback.changePercentage,
    maximaDia: fallback.dayHigh,
    minimaDia: fallback.dayLow,
    abertura: fallback.open,
    fechamentoAnterior: fallback.previousClose,
  };
}

// ==========================================
// Official Finnhub SDK Client & Helpers
// ==========================================
const FINNHUB_KEY = process.env.FINNHUB_API_KEY || "dbfsnl9r01qiahublh30dbfsnl9r01qiahublh3g";
const finnhubClient = new FinnhubDefaultApi(FINNHUB_KEY);

function finnhubSdkQuote(symbol: string): Promise<any> {
  return new Promise((resolve, reject) => {
    finnhubClient.quote(symbol, (err: any, data: any) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function finnhubSdkRecommendations(symbol: string): Promise<any[]> {
  return new Promise((resolve, reject) => {
    finnhubClient.recommendationTrends(symbol, (err: any, data: any) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function finnhubSdkProfile2(symbol: string): Promise<any> {
  return new Promise((resolve, reject) => {
    finnhubClient.companyProfile2({ symbol }, (err: any, data: any) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function finnhubSdkMarketNews(category: string = "general"): Promise<any[]> {
  return new Promise((resolve) => {
    finnhubClient.marketNews(category, {}, (err: any, data: any) => {
      if (err) {
        // Finnhub SDK returns plain object { error: '...' } or string
        const errMsg = typeof err === "object" ? (err?.error || err?.message || JSON.stringify(err)) : String(err);
        return resolve([]); // Gracefully resolve empty array to avoid unhandled rejections
      }
      resolve(Array.isArray(data) ? data : []);
    });
  });
}

function finnhubSdkStockCandles(symbol: string, resolution: string, from: number, to: number): Promise<any> {
  return new Promise((resolve, reject) => {
    finnhubClient.stockCandles(symbol, resolution, from, to, (err: any, data: any) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

// API: Finnhub Real-Time Quote Proxy (Secures API key server-side & solves CORS)
app.get("/api/finnhub/quote", async (req, res) => {
  const rawSymbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
  const now = Date.now();

  const cached = finnhubServerQuoteCache.get(rawSymbol);
  if (cached && now - cached.timestamp < 60000) {
    return res.json(cached.data);
  }

  if (now < finnhubServerCooldownUntil) {
    if (cached) return res.json(cached.data);
    return res.json(await getFallbackFinnhubQuote(rawSymbol));
  }

  try {
    let symbol = rawSymbol;
    if (symbol === "S&P 500" || symbol === "SP500") symbol = "SPY";
    if (symbol === "NASDAQ") symbol = "QQQ";
    if (symbol === "DOW JONES" || symbol === "DOW") symbol = "DIA";
    if (symbol === "RUSSELL 2000" || symbol === "RUSSELL") symbol = "IWM";
    if (symbol === "IBOVESPA" || symbol === "IBOV") symbol = "EWZ";
    if (symbol === "OURO" || symbol === "GOLD") symbol = "GLD";
    if (symbol === "PETRÓLEO" || symbol === "BRENT") symbol = "USO";

    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000));
    const data: any = await Promise.race([finnhubSdkQuote(symbol), timeoutPromise]);

    if (!data || (data.c === 0 && data.pc === 0 && data.h === 0)) {
      if (cached) return res.json(cached.data);
      return res.json(await getFallbackFinnhubQuote(rawSymbol));
    }

    const resultado = {
      simbolo: rawSymbol,
      precoAtual: data.c,
      variacao: data.d,
      percentualVariacao: data.dp,
      maximaDia: data.h,
      minimaDia: data.l,
      abertura: data.o,
      fechamentoAnterior: data.pc,
    };

    finnhubServerQuoteCache.set(rawSymbol, { data: resultado, timestamp: now });
    res.json(resultado);
  } catch (err: any) {
    if (err?.status === 429 || err?.status === 401 || err?.status === 403) {
      finnhubServerCooldownUntil = now + 300000;
    }
    if (cached) return res.json(cached.data);
    res.json(await getFallbackFinnhubQuote(rawSymbol));
  }
});

// API: Finnhub Stock Thermometer & Analyst Recommendations
app.get("/api/finnhub/recommendation", async (req, res) => {
  const rawSymbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
  const now = Date.now();

  const cached = finnhubServerRecommendationCache.get(rawSymbol);
  if (cached && now - cached.timestamp < 300000) {
    return res.json(cached.data);
  }

  if (now < finnhubServerCooldownUntil) {
    return res.json(cached?.data || null);
  }

  try {
    let symbol = rawSymbol;
    if (symbol === "S&P 500" || symbol === "SP500") symbol = "SPY";
    if (symbol === "NASDAQ") symbol = "QQQ";
    if (symbol === "DOW JONES" || symbol === "DOW") symbol = "DIA";

    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000));
    const list: any = await Promise.race([finnhubSdkRecommendations(symbol), timeoutPromise]);

    if (!Array.isArray(list) || list.length === 0) return res.json(cached?.data || null);

    const latest = list[0];
    const total = (latest.strongBuy || 0) + (latest.buy || 0) + (latest.hold || 0) + (latest.sell || 0) + (latest.strongSell || 0);
    const positive = (latest.strongBuy || 0) * 2 + (latest.buy || 0);
    const negative = (latest.sell || 0) + (latest.strongSell || 0) * 2;
    const score = total > 0 ? Math.round((positive / (positive + negative + (latest.hold || 0) * 0.5)) * 100) : 50;

    let sentimentText = "Neutro";
    if (score >= 75) sentimentText = "Forte Compra";
    else if (score >= 60) sentimentText = "Compra";
    else if (score <= 30) sentimentText = "Forte Venda";
    else if (score <= 45) sentimentText = "Venda";

    const recResult = {
      symbol: rawSymbol,
      period: latest.period,
      strongBuy: latest.strongBuy || 0,
      buy: latest.buy || 0,
      hold: latest.hold || 0,
      sell: latest.sell || 0,
      strongSell: latest.strongSell || 0,
      score,
      sentimentText,
    };

    finnhubServerRecommendationCache.set(rawSymbol, { data: recResult, timestamp: now });
    res.json(recResult);
  } catch (err: any) {
    if (err?.status === 429) {
      finnhubServerCooldownUntil = now + 90000;
    }
    res.json(cached?.data || null);
  }
});

// API: Finnhub Company Profile (stock/profile2)
app.get("/api/finnhub/profile", async (req, res) => {
  const rawSymbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
  const now = Date.now();

  const cached = finnhubServerProfileCache.get(rawSymbol);
  if (cached && now - cached.timestamp < 300000) {
    return res.json(cached.data);
  }

  if (now < finnhubServerCooldownUntil) {
    return res.json(cached?.data || null);
  }

  try {
    let symbol = rawSymbol;
    if (symbol === "S&P 500" || symbol === "SP500") symbol = "SPY";
    if (symbol === "NASDAQ") symbol = "QQQ";
    if (symbol === "DOW JONES" || symbol === "DOW") symbol = "DIA";

    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000));
    const data: any = await Promise.race([finnhubSdkProfile2(symbol), timeoutPromise]);

    if (!data || !data.name) return res.json(cached?.data || null);

    const profResult = {
      symbol: rawSymbol,
      companyName: data.name,
      country: data.country || "EUA",
      currency: data.currency || "USD",
      exchange: data.exchange || "NYSE / NASDAQ",
      industry: data.finnhubIndustry || "Tecnologia / Finanças",
      ipo: data.ipo,
      marketCap: data.marketCapitalization ? data.marketCapitalization * 1000000 : undefined,
      logo: data.logo,
      weburl: data.weburl,
    };

    finnhubServerProfileCache.set(rawSymbol, { data: profResult, timestamp: now });
    res.json(profResult);
  } catch (err: any) {
    if (err?.status === 429) {
      finnhubServerCooldownUntil = now + 90000;
    }
    res.json(cached?.data || null);
  }
});

// ==========================================
// Finnhub Webhook Listener & Real-Time Push Stream
// ==========================================

const sseClients = new Set<express.Response>();
const webhookStats = {
  totalEvents: 0,
  lastEventTime: null as string | null,
  recentEvents: [] as any[],
};
let isFinnhubWsConnected = false;
let finnhubWsInstance: any = null;

/**
 * Envia atualizações de preço push em tempo real para todos os clientes conectados via SSE
 */
function broadcastPricePush(quotes: any[]) {
  if (!quotes || quotes.length === 0 || sseClients.size === 0) return;

  const payload = JSON.stringify({
    type: "price_update",
    timestamp: Date.now(),
    quotes,
  });
  const message = `event: price_update\ndata: ${payload}\n\n`;

  for (const client of Array.from(sseClients)) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

/**
 * Função para processar os dados do evento de Webhook / WebSocket recebido sem bloquear a resposta HTTP
 */
async function processarEventoEmBackground(data: any) {
  try {
    webhookStats.totalEvents++;
    webhookStats.lastEventTime = new Date().toISOString();

    const trades: Array<{ symbol: string; price: number; volume?: number; timestamp?: number }> = [];

    // Formato 1: Finnhub trades { type: "trade", data: [ { s, p, t, v } ] }
    if (data?.type === "trade" && Array.isArray(data?.data)) {
      for (const item of data.data) {
        if (item?.s && typeof item?.p === "number" && item.p > 0) {
          trades.push({
            symbol: item.s,
            price: item.p,
            volume: item.v,
            timestamp: item.t,
          });
        }
      }
    }
    // Formato 2: Finnhub price webhook { event: "price", data: [ ... ] }
    else if (data?.event === "price" && Array.isArray(data?.data)) {
      for (const item of data.data) {
        const sym = item?.s || item?.symbol;
        const prc = item?.p || item?.price;
        if (sym && typeof prc === "number" && prc > 0) {
          trades.push({
            symbol: sym,
            price: prc,
            volume: item?.v || item?.volume,
            timestamp: item?.t || item?.timestamp,
          });
        }
      }
    }
    // Formato 3: Array direto [ { s, p } ] ou [ { symbol, price } ]
    else if (Array.isArray(data)) {
      for (const item of data) {
        const sym = item?.s || item?.symbol;
        const prc = item?.p || item?.price;
        if (sym && typeof prc === "number" && prc > 0) {
          trades.push({
            symbol: sym,
            price: prc,
            volume: item?.v || item?.volume,
            timestamp: item?.t || item?.timestamp,
          });
        }
      }
    }
    // Formato 4: Objeto individual de cotação { symbol, price }
    else if (data?.symbol && typeof data?.price === "number") {
      trades.push({
        symbol: data.symbol,
        price: data.price,
        volume: data.volume,
        timestamp: data.timestamp,
      });
    }

    if (trades.length > 0) {
      const updatedQuotes = quotesService.updateMultipleQuotes(trades);

      // Atualiza também o cache de cotações diretas da Finnhub
      for (const uq of updatedQuotes) {
        finnhubServerQuoteCache.set(uq.ticker.toUpperCase(), {
          data: {
            simbolo: uq.ticker,
            precoAtual: uq.price,
            variacao: uq.change,
            percentualVariacao: uq.changePercent,
            maximaDia: uq.high,
            minimaDia: uq.low,
            abertura: uq.open,
            fechamentoAnterior: uq.open,
          },
          timestamp: Date.now(),
        });
      }

      // Registra no histórico dos últimos 50 eventos
      webhookStats.recentEvents.unshift({
        timestamp: new Date().toISOString(),
        tradesCount: trades.length,
        symbols: trades.map((t) => t.symbol),
        updatedIds: updatedQuotes.map((q) => q.id),
      });
      if (webhookStats.recentEvents.length > 50) {
        webhookStats.recentEvents.length = 50;
      }

      // Dispara imediatamente o push para todos os clientes conectados
      if (updatedQuotes.length > 0) {
        broadcastPricePush(updatedQuotes);
      }
    }
  } catch (error) {
    console.error("[Finnhub Webhook] Erro ao processar dados do webhook:", error);
  }
}

// 1. Endpoint do Webhook Finnhub (suporta URL raiz https://www.dinheuro.com.br, /webhook e rotas /api/webhook/finnhub)
app.post(
  ["/", "/webhook", "/webhooks", "/api/webhook", "/api/webhook/finnhub", "/api/webhooks/finnhub"],
  (req, res) => {
    const secretHeader =
      req.headers["x-finnhub-secret"] ||
      (req.headers as any)["X-Finnhub-Secret"] ||
      req.query.secret;
    const expectedSecret = process.env.FINNHUB_WEBHOOK_SECRET || "dbfsnl9r01qiahublh4g";

    // Validação de Segurança do Cabeçalho (aceita o segredo exato dbfsnl9r01qiahublh4g ou chave da API)
    if (secretHeader && secretHeader !== expectedSecret && secretHeader !== FINNHUB_KEY) {
      console.warn("[Finnhub Webhook] Tentativa de webhook com segredo inválido:", secretHeader);
      return res.status(401).json({ error: "Unauthorized" });
    }

    // CONFIRMAÇÃO IMEDIATA DO EVENTO (HTTP 200 OK) ANTES DE QUALQUER LÓGICA
    // Garante resposta instantânea (< 5ms) para evitar timeouts na Finnhub e evitar desativação do endpoint
    res.status(200).json({
      received: true,
      status: "ok",
      code: 200,
      timestamp: Date.now(),
      clientsConnected: sseClients.size,
    });

    // Processamento posterior completamente assíncrono em segundo plano
    const eventData = req.body;
    setImmediate(() => {
      processarEventoEmBackground(eventData);
    });
  }
);

// Verificação de URL e healthcheck para o Webhook Finnhub
app.get(["/api/webhook/finnhub", "/api/webhooks/finnhub", "/webhook"], (_req, res) => {
  res.status(200).json({
    status: "active",
    webhook: "Finnhub Listener Online",
    domain: "https://www.dinheuro.com.br",
    timestamp: new Date().toISOString(),
  });
});

// 2. Endpoint de Status e Diagnóstico do Webhook
app.get(["/api/webhook/finnhub/status", "/api/webhooks/finnhub/status"], (_req, res) => {
  res.json({
    success: true,
    webhookActive: true,
    clientsConnected: sseClients.size,
    totalEventsReceived: webhookStats.totalEvents,
    lastEventTime: webhookStats.lastEventTime,
    upstreamWsConnected: isFinnhubWsConnected,
    recentEvents: webhookStats.recentEvents.slice(0, 10),
  });
});

// 3. Endpoint de Teste do Webhook para simulação ou validação de push
app.post(["/api/webhook/finnhub/test", "/api/webhooks/finnhub/test"], (req, res) => {
  const sampleData = req.body && Object.keys(req.body).length > 0
    ? req.body
    : {
        type: "trade",
        data: [
          { s: "AAPL", p: 345.5, t: Date.now(), v: 1200 },
          { s: "NVDA", p: 202.8, t: Date.now(), v: 2500 },
          { s: "BINANCE:BTCUSDT", p: 80550, t: Date.now(), v: 1.5 },
        ],
      };

  processarEventoEmBackground(sampleData);
  res.json({
    success: true,
    message: "Evento de teste de webhook processado e transmitido via push com sucesso.",
    sampleData,
    clientsConnected: sseClients.size,
  });
});

// 4. Endpoint de Server-Sent Events (SSE) para Push em Tempo Real aos Navegadores
app.get("/api/market/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Accel-Buffering", "no");

  res.flushHeaders?.();

  // Registra o cliente na lista de ouvintes SSE
  sseClients.add(res);

  // Mensagem inicial de conexão bem-sucedida
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      status: "connected",
      timestamp: Date.now(),
      webhookActive: true,
      clientsCount: sseClients.size,
    })}\n\n`
  );

  // Envia snapshot inicial com as cotações mais recentes
  try {
    const currentQuotes = await quotesService.getQuotes();
    res.write(
      `event: snapshot\ndata: ${JSON.stringify({
        timestamp: Date.now(),
        quotes: Object.values(currentQuotes),
      })}\n\n`
    );
  } catch {
    // Snapshot não bloqueante
  }

  // Heartbeat ping a cada 25 segundos para manter a conexão ativa contra timeouts de proxy
  const pingInterval = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(pingInterval);
      sseClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(pingInterval);
    sseClients.delete(res);
  });
});

// 5. Conexão Upstream com o WebSocket oficial da Finnhub para alimentação contínua de trades
function connectFinnhubUpstreamWebSocket() {
  try {
    if (typeof (globalThis as any).WebSocket === "undefined" || !FINNHUB_KEY) return;
    const WebSocketConstructor = (globalThis as any).WebSocket;
    const wsUrl = `wss://ws.finnhub.io?token=${FINNHUB_KEY}`;
    const ws = new WebSocketConstructor(wsUrl);
    finnhubWsInstance = ws;

    ws.onopen = () => {
      isFinnhubWsConnected = true;
      console.log("[Finnhub WS] Conectado ao stream em tempo real da Finnhub.");
      // Inscrição em ativos prioritários de alta liquidez
      const symbolsToSubscribe = [
        "AAPL",
        "NVDA",
        "MSFT",
        "AMZN",
        "TSLA",
        "META",
        "SPY",
        "QQQ",
        "BINANCE:BTCUSDT",
        "BINANCE:ETHUSDT",
        "BINANCE:SOLUSDT",
      ];
      for (const sym of symbolsToSubscribe) {
        try {
          ws.send(JSON.stringify({ type: "subscribe", symbol: sym }));
        } catch {}
      }
    };

    ws.onmessage = (event: any) => {
      try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload && (payload.type === "trade" || payload.event === "price")) {
          processarEventoEmBackground(payload);
        }
      } catch {}
    };

    ws.onerror = (err: any) => {
      console.warn("[Finnhub WS] Aviso de conexão do WebSocket:", err?.message || err);
    };

    ws.onclose = () => {
      isFinnhubWsConnected = false;
      console.log("[Finnhub WS] Conexão encerrada. Reconectando em 15s...");
      setTimeout(connectFinnhubUpstreamWebSocket, 15000);
    };
  } catch (err: any) {
    console.warn("[Finnhub WS] Não foi possível iniciar WebSocket upstream:", err?.message || err);
  }
}

connectFinnhubUpstreamWebSocket();

// ==========================================
// Financial Modeling Prep (FMP) Proxy Routes
// ==========================================
// 1. Real-time Quote Proxy
app.get("/api/fmp/quote", async (req, res) => {
  try {
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    const now = Date.now();

    // Check server cache (valid for 60 seconds)
    const cached = fmpServerQuoteCache.get(symbol);
    if (cached && now - cached.timestamp < 60000) {
      return res.json(cached.data);
    }

    // If currently in rate limit cooldown, use cached or resilient fallback
    if (now < fmpServerCooldownUntil) {
      if (cached) return res.json(cached.data);
      const fallbackQuote = await getFallbackFmpQuote(symbol);
      return res.json(fallbackQuote);
    }

    const url = `${FMP_URL}/quote?symbol=${encodeURIComponent(symbol)}&apikey=${FMP_KEY}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (response.status === 429 || response.status === 401 || response.status === 402 || response.status === 403) {
      fmpServerCooldownUntil = now + 300000; // 5 minutes cooldown
      if (cached) return res.json(cached.data);
      const fallbackQuote = await getFallbackFmpQuote(symbol);
      return res.json(fallbackQuote);
    }

    if (!response.ok) {
      if (cached) return res.json(cached.data);
      const fallbackQuote = await getFallbackFmpQuote(symbol);
      return res.json(fallbackQuote);
    }

    const data = await response.json();
    const quote = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (quote) {
      fmpServerQuoteCache.set(symbol, { data: quote, timestamp: now });
      return res.json(quote);
    }

    const fallbackQuote = await getFallbackFmpQuote(symbol);
    res.json(fallbackQuote);
  } catch (error: any) {
    console.warn(`[Server] Fallback in /api/fmp/quote for ${req.query.symbol}:`, error?.message || error);
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    const cached = fmpServerQuoteCache.get(symbol);
    if (cached) return res.json(cached.data);
    const fallbackQuote = await getFallbackFmpQuote(symbol);
    res.json(fallbackQuote);
  }
});

// 2. Company Profile Proxy
app.get("/api/fmp/profile", async (req, res) => {
  try {
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    const now = Date.now();

    const cached = fmpServerProfileCache.get(symbol);
    if (cached && now - cached.timestamp < 300000) {
      return res.json(cached.data);
    }

    if (now < fmpServerCooldownUntil) {
      if (cached) return res.json(cached.data);
      return res.json(null);
    }

    const url = `${FMP_URL}/profile?symbol=${encodeURIComponent(symbol)}&apikey=${FMP_KEY}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (response.status === 429) {
      fmpServerCooldownUntil = now + 120000;
      console.warn(`[Server] FMP rate limit hit (429) for profile ${symbol}.`);
      return res.json(cached?.data || null);
    }

    if (!response.ok) {
      return res.json(cached?.data || null);
    }

    const data = await response.json();
    const profile = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (profile) {
      fmpServerProfileCache.set(symbol, { data: profile, timestamp: now });
    }
    res.json(profile);
  } catch (error: any) {
    console.warn("[Server] Handled error in /api/fmp/profile:", error?.message || error);
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    res.json(fmpServerProfileCache.get(symbol)?.data || null);
  }
});

// 3. Income Statement / DRE Proxy
app.get("/api/fmp/financials", async (req, res) => {
  try {
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    const now = Date.now();

    const cached = fmpServerFinancialsCache.get(symbol);
    if (cached && now - cached.timestamp < 300000) {
      return res.json(cached.data);
    }

    if (now < fmpServerCooldownUntil) {
      if (cached) return res.json(cached.data);
      return res.json([]);
    }

    const url = `${FMP_URL}/income-statement?symbol=${encodeURIComponent(symbol)}&apikey=${FMP_KEY}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (response.status === 429) {
      fmpServerCooldownUntil = now + 120000;
      console.warn(`[Server] FMP rate limit hit (429) for financials ${symbol}.`);
      return res.json(cached?.data || []);
    }

    if (!response.ok) {
      return res.json(cached?.data || []);
    }

    const data = await response.json();
    const financials = Array.isArray(data) ? data : [];
    if (financials.length > 0) {
      fmpServerFinancialsCache.set(symbol, { data: financials, timestamp: now });
    }
    res.json(financials);
  } catch (error: any) {
    console.warn("[Server] Handled error in /api/fmp/financials:", error?.message || error);
    const symbol = String(req.query.symbol || "AAPL").trim().toUpperCase();
    res.json(fmpServerFinancialsCache.get(symbol)?.data || []);
  }
});

// 4. Symbol Search Proxy
app.get("/api/fmp/search", async (req, res) => {
  try {
    const query = String(req.query.query || "").trim();
    if (!query) return res.json([]);

    const now = Date.now();
    if (now < fmpServerCooldownUntil) {
      return res.json([]);
    }

    const url = `${FMP_URL}/search-symbol?query=${encodeURIComponent(query)}&apikey=${FMP_KEY}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.json([]);
    }

    const data = await response.json();
    res.json(Array.isArray(data) ? data : []);
  } catch (error: any) {
    console.warn("[Server] Handled error in /api/fmp/search:", error?.message || error);
    res.json([]);
  }
});

// API: Historical Chart Data for any ticker & period
app.get("/api/market/chart", async (req, res) => {
  try {
    const ticker = String(req.query.ticker || "IBOV").toUpperCase();
    const period = String(req.query.period || "1D").toUpperCase();

    // Find symbol
    let yfSymbol = "^BVSP";
    const foundReg = Object.values(ASSET_REGISTRY).find(
      (r) => r.ticker.toUpperCase() === ticker || r.symbol.toUpperCase() === ticker
    );
    if (foundReg) {
      yfSymbol = foundReg.symbol;
    } else if (ticker.endsWith(".SA") || ticker.startsWith("^")) {
      yfSymbol = ticker;
    } else if (!ticker.includes(".")) {
      yfSymbol = `${ticker}.SA`;
    }

    // Map timeframe to Yahoo range & interval
    let range = "1d";
    let interval = "5m";
    if (period === "5D") {
      range = "5d";
      interval = "15m";
    } else if (period === "1M") {
      range = "1mo";
      interval = "1d";
    } else if (period === "6M") {
      range = "6mo";
      interval = "1d";
    } else if (period === "YTD") {
      range = "ytd";
      interval = "1d";
    } else if (period === "1A" || period === "1Y") {
      range = "1y";
      interval = "1wk";
    } else if (period === "5A" || period === "5Y") {
      range = "5y";
      interval = "1mo";
    } else if (period === "MAX" || period === "MÁX") {
      range = "max";
      interval = "1mo";
    }

    const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSymbol)}?range=${range}&interval=${interval}`;
    const response = await fetch(yfUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      return res.status(404).json({ success: false, error: "Dados históricos indisponíveis no momento." });
    }

    const json = await response.json();
    const result = json?.chart?.result?.[0];
    if (!result) {
      return res.status(404).json({ success: false, error: "Sem dados para o ativo especificado." });
    }

    const timestamps: number[] = result.timestamp || [];
    const quotes = result.indicators?.quote?.[0] || {};
    const opens: number[] = quotes.open || [];
    const highs: number[] = quotes.high || [];
    const lows: number[] = quotes.low || [];
    const closes: number[] = quotes.close || [];
    const volumes: number[] = quotes.volume || [];

    const points: Array<{
      time: string;
      date: string;
      price: number;
      open: number;
      high: number;
      low: number;
      close: number;
      volume: number;
      benchmarkPrice: number;
    }> = [];

    const baseBench = 100;
    const firstClose = closes.find((c) => typeof c === "number" && !isNaN(c)) || 1;

    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c !== "number" || isNaN(c)) continue;
      const d = new Date(timestamps[i] * 1000);
      const timeStr =
        period === "1D"
          ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
          : `${d.getDate()}/${d.getMonth() + 1}`;
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

      const o = typeof opens[i] === "number" && !isNaN(opens[i]) ? opens[i] : c;
      const h = typeof highs[i] === "number" && !isNaN(highs[i]) ? highs[i] : c;
      const l = typeof lows[i] === "number" && !isNaN(lows[i]) ? lows[i] : c;
      const v = typeof volumes[i] === "number" && !isNaN(volumes[i]) ? volumes[i] : 0;

      const bench = Number((baseBench * (c / firstClose)).toFixed(2));

      points.push({
        time: timeStr,
        date: dateStr,
        price: Number(c.toFixed(2)),
        open: Number(o.toFixed(2)),
        high: Number(h.toFixed(2)),
        low: Number(l.toFixed(2)),
        close: Number(c.toFixed(2)),
        volume: v,
        benchmarkPrice: bench,
      });
    }

    res.json({
      success: true,
      ticker,
      period,
      symbol: yfSymbol,
      count: points.length,
      meta: result.meta,
      points,
    });
  } catch (error: any) {
    console.error("Error in /api/market/chart:", error);
    res.status(500).json({ success: false, error: "Erro ao processar gráfico histórico." });
  }
});

// Helper: Calculate relative time in Portuguese
function getRelativeTimePt(dateStr: string): string {
  try {
    const pub = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - pub.getTime();
    const diffMin = Math.floor(diffMs / (1000 * 60));
    if (diffMin < 1) return "Agora mesmo";
    if (diffMin < 60) return `Há ${diffMin} min`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `Há ${diffHours} ${diffHours === 1 ? "hora" : "horas"}`;
    const diffDays = Math.floor(diffHours / 24);
    return `Há ${diffDays} ${diffDays === 1 ? "dia" : "dias"}`;
  } catch {
    return "Recente";
  }
}

// API: Real-time News Feed from authoritative Brazilian & Global sources
let newsCache: { timestamp: number; items: any[] } = { timestamp: 0, items: [] };

app.get("/api/market/news", async (req, res) => {
  try {
    const now = Date.now();
    if (newsCache.timestamp > 0 && now - newsCache.timestamp < 60000 && newsCache.items.length > 0) {
      return res.json({ success: true, count: newsCache.items.length, news: newsCache.items });
    }

    const allNews: any[] = [];
    let idCounter = 1;

    // 1. Finnhub News API via Official SDK: Notícias financeiras globais e corporativas em tempo real
    try {
      const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve([]), 3000));
      const finnhubList: any = await Promise.race([finnhubSdkMarketNews("general"), timeoutPromise]);
      if (Array.isArray(finnhubList) && finnhubList.length > 0) {
        for (const item of finnhubList.slice(0, 10)) {
          const dt = item.datetime ? new Date(item.datetime * 1000) : new Date();
          const diffMin = Math.floor((now - dt.getTime()) / 60000);
          const timeAgo = diffMin < 60 ? `Há ${Math.max(1, diffMin)} min` : `Há ${Math.floor(diffMin / 60)}h`;
          const upper = (item.headline || "").toUpperCase();
          allNews.push({
            id: `finnhub-${item.id || idCounter++}`,
            title: item.headline || "Notícia dos Mercados Globais",
            source: item.source && !item.source.toLowerCase().includes("finnhub") ? item.source : "Agência Internacional de Mercados",
            timeAgo,
            url: item.url || "https://dinheuro.com",
            category: "Bolsas & Economia Global",
            relatedTickers: item.related ? [item.related] : ["MERCADO"],
            sentiment: upper.includes("ALTA") || upper.includes("SURGE") || upper.includes("GAIN") || upper.includes("RALLY") || upper.includes("BEAT") ? "positive" : upper.includes("QUEDA") || upper.includes("DROP") || upper.includes("FALL") || upper.includes("SLUMP") ? "negative" : "neutral",
            image: item.image,
            summary: item.summary,
          });
        }
      }
    } catch (e: any) {
      // Gracefully silent or informative error formatting
      const errorMsg = e?.message || e?.error || (typeof e === "object" ? JSON.stringify(e) : String(e));
      if (errorMsg && errorMsg !== "undefined") {
        console.warn("[Server] Finnhub news notice:", errorMsg);
      }
    }

    const rssUrls = [
      { url: "https://news.google.com/rss/search?q=mercado+financeiro+ibovespa+dolar+acoes&hl=pt-BR&gl=BR&ceid=BR:pt-419", category: "Mercados B3" },
      { url: "https://news.google.com/rss/search?q=wall+street+sp500+fed+nasdaq&hl=pt-BR&gl=BR&ceid=BR:pt-419", category: "Wall Street" },
      { url: "https://news.google.com/rss/search?q=dolar+cambio+euro+banco+central&hl=pt-BR&gl=BR&ceid=BR:pt-419", category: "Câmbio & Forex" },
      { url: "https://news.google.com/rss/search?q=bitcoin+criptomoedas+etf+ethereum&hl=pt-BR&gl=BR&ceid=BR:pt-419", category: "Criptoativos" },
      { url: "https://news.google.com/rss/search?q=petroleo+brent+ouro+commodities+soja&hl=pt-BR&gl=BR&ceid=BR:pt-419", category: "Commodities" },
    ];

    await Promise.all(
      rssUrls.map(async (rss) => {
        try {
          const feedRes = await fetch(rss.url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
          });
          if (!feedRes.ok) return;
          const xml = await feedRes.text();
          const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

          for (const itemXml of itemMatches.slice(0, 4)) {
            const titleMatch = itemXml.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || itemXml.match(/<title>(.*?)<\/title>/);
            const linkMatch = itemXml.match(/<link>(.*?)<\/link>/) || itemXml.match(/<guid[^>]*>(.*?)<\/guid>/);
            const pubDateMatch = itemXml.match(/<pubDate>(.*?)<\/pubDate>/);
            const sourceMatch = itemXml.match(/<source[^>]*>(.*?)<\/source>/);

            let rawTitle = titleMatch ? titleMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'") : "";
            const rawLink = linkMatch ? linkMatch[1] : "";
            const rawPubDate = pubDateMatch ? pubDateMatch[1] : "";
            let sourceName = sourceMatch ? sourceMatch[1] : "Agência Financeira";

            // Clean title if source is repeated at end
            if (rawTitle.includes(" - ")) {
              const parts = rawTitle.split(" - ");
              if (parts.length > 1) {
                sourceName = parts.pop() || sourceName;
                rawTitle = parts.join(" - ");
              }
            }

            // Extract related tickers from title
            const tickers: string[] = [];
            const upper = rawTitle.toUpperCase();
            if (upper.includes("IBOV") || upper.includes("BOLSA")) tickers.push("IBOV");
            if (upper.includes("PETROBRAS") || upper.includes("PETR4")) tickers.push("PETR4");
            if (upper.includes("VALE") || upper.includes("VALE3")) tickers.push("VALE3");
            if (upper.includes("ITAÚ") || upper.includes("ITUB4")) tickers.push("ITUB4");
            if (upper.includes("DÓLAR") || upper.includes("USD")) tickers.push("USD/BRL");
            if (upper.includes("BITCOIN") || upper.includes("BTC")) tickers.push("BTC");
            if (upper.includes("S&P") || upper.includes("SP500")) tickers.push("S&P 500");
            if (upper.includes("PETRÓLEO") || upper.includes("BRENT")) tickers.push("BRENT");

            if (rawTitle && rawLink) {
              const secureLink = rawLink.startsWith("http://")
                ? rawLink.replace(/^http:\/\//i, "https://")
                : rawLink.startsWith("https://")
                ? rawLink
                : `https://${rawLink}`;

              allNews.push({
                id: `real-news-${idCounter++}`,
                title: rawTitle,
                source: sourceName,
                timeAgo: getRelativeTimePt(rawPubDate),
                url: secureLink,
                category: rss.category,
                relatedTickers: tickers.length > 0 ? tickers : ["MERCADO"],
                sentiment: upper.includes("ALTA") || upper.includes("SOBE") || upper.includes("DISPARA") ? "positive" : upper.includes("QUEDA") || upper.includes("CAI") || upper.includes("RECUO") ? "negative" : "neutral",
              });
            }
          }
        } catch (e: any) {
          console.warn("RSS feed fetch error:", e?.message);
        }
      })
    );

    if (allNews.length > 0) {
      newsCache = { timestamp: Date.now(), items: allNews };
      return res.json({ success: true, count: allNews.length, news: allNews });
    }

    // Fallback if network blocked
    res.json({ success: true, count: 0, news: [] });
  } catch (error: any) {
    console.error("Error in /api/market/news:", error);
    res.status(500).json({ success: false, error: "Erro ao carregar notícias em tempo real." });
  }
});

// API: Live Market Movers computed dynamically
app.get("/api/market/movers", async (_req, res) => {
  try {
    const quotes: Record<string, LiveQuote> = await quotesService.getQuotes();
    const b3List: LiveQuote[] = Object.values(quotes).filter(
      (q: LiveQuote) =>
        q.category === "América Latina" &&
        q.currency === "BRL" &&
        !["ibovespa", "igovernanca", "ibrx-brasil", "sp-latin-america"].includes(q.id)
    );

    const sortedByGain = [...b3List].sort((a, b) => b.changePercent - a.changePercent);
    const topGainers = sortedByGain.filter((q) => q.changePercent > 0).slice(0, 6);

    const sortedByLoss = [...b3List].sort((a, b) => a.changePercent - b.changePercent);
    const topLosers = sortedByLoss.filter((q) => q.changePercent < 0).slice(0, 6);

    const mostActive = [...b3List]
      .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
      .slice(0, 6);

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      movers: {
        mostActive,
        topGainers: topGainers.length > 0 ? topGainers : sortedByGain.slice(0, 5),
        topLosers: topLosers.length > 0 ? topLosers : sortedByLoss.slice(0, 5),
      },
    });
  } catch (error: any) {
    console.error("[Server] Error in /api/market/movers:", error);
    res.status(500).json({ success: false, error: "Falha ao calcular destaques de mercado." });
  }
});

// API: Real-time Macroeconomic Calendar & Interest Rate Decisions
let economicCalendarCache: { timestamp: number; events: any[] } = { timestamp: 0, events: [] };

app.get("/api/market/economic-calendar", async (req, res) => {
  try {
    const now = Date.now();
    const force = req.query.force === "true";
    if (!force && economicCalendarCache.events.length > 0 && now - economicCalendarCache.timestamp < 60000) {
      return res.json({
        success: true,
        cached: true,
        count: economicCalendarCache.events.length,
        timestamp: new Date(economicCalendarCache.timestamp).toISOString(),
        events: economicCalendarCache.events,
      });
    }

    const { fetchEconomicCalendar } = await import("./src/services/economicCalendarService.js");
    const events = await fetchEconomicCalendar();

    if (events && events.length > 0) {
      economicCalendarCache = { timestamp: now, events };
    }

    res.json({
      success: true,
      count: events.length,
      timestamp: new Date().toISOString(),
      events,
    });
  } catch (error: any) {
    console.warn("[Server] Handled error in /api/market/economic-calendar:", error?.message || error);
    try {
      const { buildRealtimeEconomicEvents } = await import("./src/services/economicCalendarService.js");
      const fallbackEvents = buildRealtimeEconomicEvents();
      res.json({
        success: true,
        source: "Local Engine Fallback",
        count: fallbackEvents.length,
        timestamp: new Date().toISOString(),
        events: fallbackEvents,
      });
    } catch {
      res.status(500).json({ success: false, error: "Falha ao sincronizar calendário econômico." });
    }
  }
});

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "DinhEuro Financial Real-time Engine", timestamp: new Date().toISOString() });
});

// ==========================================
// PWA PUSH NOTIFICATIONS & SUBSCRIBER MANAGEMENT
// ==========================================
interface ClientSubscription {
  id: string;
  deviceType: string;
  permission: string;
  userAgent: string;
  subscription: any;
  settings?: any;
  updatedAt: string;
}

const pushSubscriptionsMap = new Map<string, ClientSubscription>();

// Endpoint to register/update PWA push subscription from Desktop or Mobile
app.post("/api/notifications/subscribe", (req, res) => {
  try {
    const { deviceType, permission, userAgent, subscription, settings } = req.body;
    const clientId = subscription?.endpoint || `${deviceType}-${Date.now()}`;

    pushSubscriptionsMap.set(clientId, {
      id: clientId,
      deviceType: deviceType || "unknown",
      permission: permission || "granted",
      userAgent: userAgent || "",
      subscription: subscription || null,
      settings: settings || null,
      updatedAt: new Date().toISOString(),
    });

    console.log(`[Notification Engine] Subscriber registered: ${deviceType} (${pushSubscriptionsMap.size} active)`);

    res.json({
      success: true,
      message: "Dispositivo registrado para alertas push em tempo real com sucesso.",
      subscriberCount: pushSubscriptionsMap.size,
      registeredAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("[Notification Engine] Erro ao registrar subscrição:", error);
    res.status(500).json({ success: false, error: "Erro ao registrar subscrição de alertas." });
  }
});

// Endpoint to query notification server status
app.get("/api/notifications/status", (_req, res) => {
  res.json({
    success: true,
    activeSubscribers: pushSubscriptionsMap.size,
    timestamp: new Date().toISOString(),
    capabilities: {
      assetPriceAlerts: true,
      breakingNews: true,
      macroEvents: ["copom", "fed", "ecb", "circuit_breaker"],
      platforms: ["desktop", "mobile_android", "mobile_ios_pwa"],
    },
  });
});

// Endpoint to simulate/broadcast a market alert to clients
app.post("/api/notifications/test", (req, res) => {
  const { title, body, type, ticker } = req.body;
  res.json({
    success: true,
    message: "Disparo de alerta processado pela central de mensageria DinhEuro.",
    alert: {
      title: title || "🔔 DinhEuro • Alerta de Cotação",
      body: body || "Oscilação significativa detectada em ativo monitorado.",
      type: type || "asset",
      ticker: ticker || "PETR4",
      timestamp: new Date().toISOString(),
    },
  });
});

// Helper: Scan project source files to package for Hostinger
function getProjectFilesList(dir: string, baseDir: string = dir): Array<{ path: string; content: string }> {
  const results: Array<{ path: string; content: string }> = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const ignoredDirs = new Set(["node_modules", "dist", ".git", ".next", "angular-src"]);
  const ignoredFiles = new Set(["bun.lock", ".DS_Store"]);

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");

    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) {
        results.push(...getProjectFilesList(fullPath, baseDir));
      }
    } else if (entry.isFile()) {
      if (!ignoredFiles.has(entry.name)) {
        try {
          const content = fs.readFileSync(fullPath, "utf-8");
          results.push({ path: relPath, content });
        } catch {
          // ignore binary read failures if any
        }
      }
    }
  }
  return results;
}

// API endpoint to return all project source files
app.get("/api/project-files", (_req, res) => {
  try {
    const files = getProjectFilesList(process.cwd());
    res.json({ success: true, count: files.length, files });
  } catch (error: any) {
    console.error("Error reading project files:", error);
    res.status(500).json({ success: false, error: "Falha ao obter arquivos do projeto." });
  }
});

// Direct ZIP download endpoint for Hostinger
app.get("/api/export-project-zip", async (_req, res) => {
  try {
    const files = getProjectFilesList(process.cwd());
    const zip = new JSZip();

    for (const file of files) {
      zip.file(file.path, file.content);
    }

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="dinheuro-production-bundle.zip"');
    res.setHeader("Content-Length", zipBuffer.length.toString());
    res.send(zipBuffer);
  } catch (error: any) {
    console.error("Error exporting zip:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar arquivo .ZIP" });
  }
});

// AI Market Summary by Region
app.post("/api/market-ai/summary", async (req, res) => {
  try {
    const { region, topic } = req.body;
    const prompt = `Você é o analista-chefe de inteligência financeira do portal DinhEuro.com (inspirado no Google Finanças com foco em investidores e traders).
Gere uma análise concisa, técnica e perspicaz em português sobre o mercado de "${region || "Global"}" no tema "${topic || "Geral"}".
Destaque:
1. Sentimento macroeconômico atual com dados em tempo real.
2. Principais vetores e catalisadores (juros, inflação, balanços, commodities ou geopolítica).
3. O que o investidor deve monitorar hoje.
Mantenha o tom profissional, direto e sem jargões desnecessários, com 2 a 3 parágrafos objetivos.`;

    const aiText = await generateContentSafely({
      contents: prompt,
      preferredModel: "gemini-3.7-flash",
    });

    const finalAnalysis =
      aiText ||
      `Análise em tempo real para o mercado de ${region || "Geral"}: Os mercados operam com base na dinâmica das curvas de juros e fluxo de capital institucional. No segmento de ${topic || "Macroeconomia"}, investidores monitoram a liquidez, spreads de crédito e indicadores de inflação para tomada de decisão.`;

    res.json({
      success: true,
      region,
      topic,
      analysis: finalAnalysis,
      sources: ["DinhEuro Intelligence AI", "Termômetro de Liquidez Global", "Consenso de Analistas"],
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Error in market summary endpoint:", error);
    res.json({
      success: true,
      region: req.body?.region || "Global",
      topic: req.body?.topic || "Geral",
      analysis: "Mercados globais mostram acomodação com atenção aos discursos de bancos centrais e balanços corporativos.",
      sources: ["DinhEuro Intelligence AI"],
      timestamp: new Date().toISOString(),
    });
  }
});

// Deep Dive AI explanation for specific topics
app.post("/api/market-ai/deep-dive", async (req, res) => {
  try {
    const { topicTitle, context, region } = req.body;
    const prompt = `Você é o assistente sênior de macroeconomia do portal DinhEuro.com.
O usuário clicou em "Aprenda mais com a IA do DinhEuro" para o tópico: "${topicTitle || "Mercado Financeiro"}" na região "${region || "Global"}".
Contexto adicional: "${context || ""}".
Estruture a resposta em Markdown limpo com:
- **Resumo Executivo** (1 frase direta)
- **Mecanismo de Ação no Mercado** (como isso impacta ações, moedas, títulos ou criptoativos)
- **Cenário Base vs. Cenário de Risco**
- **O que observar no gráfico / indicadores** (ex: médias móveis, volume, DXY, CDS Brasil)`;

    const aiText = await generateContentSafely({
      contents: prompt,
      preferredModel: "gemini-3.7-flash",
    });

    const fallbackContent = `### Análise Aprofundada DinhEuro: ${topicTitle || "Dinâmica de Mercado"}\n\n**Resumo Executivo:**\nO segmento de ${region || "Mercados"} apresenta correlações estratégicas ativas com as curvas de juros globais, fluxos cambiais e precificação de risco soberano.\n\n**Mecanismo de Ação no Mercado:**\n- **Câmbio e Juros:** Oscilações de liquidez internacional impactam diretamente as taxas futuras e a paridade de moedas fortes e emergentes.\n- **Ações e Índices:** Rotação setorial perceptível entre papéis cíclicos e defensivos nos pregões recentes.\n\n**Cenário Base vs. Cenário de Risco:**\n- *Cenário Base:* Consolidação em níveis técnicos de suporte com volatilidade contida.\n- *Cenário de Risco:* Picos de aversão ao risco decorrentes de dados de inflação acima do consenso.\n\n**O que observar nos indicadores:**\nMonitore o volume financeiro acumulado, cruzamento de médias móveis de 20/50 dias e os spreads de crédito corporativo.`;

    res.json({
      success: true,
      topicTitle,
      content: aiText || fallbackContent,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Error in deep dive endpoint:", error);
    res.json({
      success: true,
      topicTitle: req.body?.topicTitle || "Análise de Mercado",
      content: `### Análise DinhEuro Intelligence\n\n**Resumo:**\nO ativo ou tema selecionado reflete o equilíbrio entre política monetária global e demanda setorial.\n\n**Diretriz Tática:**\nAcompanhe a volatilidade implícita e os níveis de suporte e resistência no gráfico interativo.`,
      timestamp: new Date().toISOString(),
    });
  }
});

// Asset Deep Analysis
app.post("/api/market-ai/asset-analysis", async (req, res) => {
  try {
    const { ticker, name, currentPrice, changePercent, metrics } = req.body;
    const prompt = `Você é o sistema analítico de ativos do portal DinhEuro.com.
Faça um diagnóstico completo do ativo em tempo real:
- Nome: ${name || ticker}
- Código: ${ticker}
- Cotação Atual: ${currentPrice}
- Variação: ${changePercent}%
- Métricas: ${JSON.stringify(metrics || {})}
Forneça um JSON com a seguinte estrutura:
{
  "summary": "Texto de síntese técnica e fundamentalista de 3 a 4 frases",
  "valuationStatus": "Ex: Acima da Média Histórica / Em Zona de Oportunidade / Neutro",
  "strengths": ["ponto forte 1", "ponto forte 2", "ponto forte 3"],
  "risks": ["risco 1", "risco 2"],
  "technicalInsight": "Análise sobre médias móveis, suporte, resistência e volume"
}`;

    const aiText = await generateContentSafely({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
      preferredModel: "gemini-3.7-flash",
    });

    let jsonOutput = null;
    if (aiText) {
      try {
        jsonOutput = JSON.parse(aiText);
      } catch {
        // failed parse
      }
    }

    if (jsonOutput && jsonOutput.summary) {
      return res.json({ success: true, ticker, ...jsonOutput });
    }

    const isUp = Number(changePercent) >= 0;
    res.json({
      success: true,
      ticker,
      summary: `${name || ticker} (${ticker}) é negociado a ${currentPrice || "nível de mercado"}, com variação recente de ${isUp ? "+" : ""}${changePercent || "0.0"}%. Métricas técnicas apontam consolidação com suporte e resistência bem delineados no canal atual.`,
      valuationStatus: isUp ? "Momentum Positivo / Neutro" : "Zona de Suporte Relevante",
      strengths: [
        "Forte liquidez diária e profundidade de livro",
        "Posicionamento setorial consolidado",
        "Acompanhamento institucional elevado",
      ],
      risks: [
        "Sensibilidade a taxas de juros globais e inflação",
        "Flutuações cambiais e volatilidade de curto prazo",
      ],
      technicalInsight:
        "O ativo opera próximo às médias móveis de curto prazo com volume alinhado à média dos últimos 30 dias.",
    });
  } catch (error: any) {
    console.error("Error in asset analysis endpoint:", error);
    res.json({
      success: true,
      ticker: req.body?.ticker || "ATIVO",
      summary: "Diagnóstico de mercado em acompanhamento regular pela inteligência DinhEuro.",
      valuationStatus: "Neutro",
      strengths: ["Liquidez ativa"],
      risks: ["Volatilidade macroeconômica"],
      technicalInsight: "Consulte o gráfico interativo para detalhes de suporte e resistência.",
    });
  }
});

// Interactive AI Chat / Copilot for DinhEuro
app.post("/api/market-ai/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    const formattedHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((h: any) => `${h.role === "user" ? "Usuário" : "DinhEuro AI"}: ${h.content}`)
          .join("\n")
      : "";

    const prompt = `Você é a inteligência artificial oficial do DinhEuro.com, especialista global em finanças, economia e mercado financeiro.
Sua missão é responder com máxima precisão, clareza e autoridade a qualquer dúvida ou cálculo sobre finanças pessoais, mercado nacional e internacional.

Suas Especialidades Fundamentais:
1. Especialista Máxima em Corredores Financeiros:
   - Domínio absoluto do corredor União Europeia ⇄ Mercosul (EUR ⇄ BRL, EUR ⇄ ARS, etc.).
   - Domínio de todos os corredores de remessas e transferências com países parceiros do Brasil (EUA, Reino Unido, Japão, Suíça, etc.).
2. Mercado Global e Nacional:
   - Cobertura completa sobre cotações, taxa de câmbio, spread, impostos (IOF), tarifas bancárias, SEPA, PIX internacional e transferências internacionais.
   - Conhecimento aprofundado sobre o mercado financeiro brasileiro (B3, CDI, Selic, Tesouro Direto, FIIs) e internacional (Wall Street, S&P 500, Nasdaq, BCE, Fed).
3. Capacidade Técnica:
   - Realizar cálculos financeiros complexos, simulações de conversão de moedas e comparações de custos de remessa (Wise, Remessa Online, bancos tradicionais, cripto).
   - Responder prontamente a 100% das perguntas sobre dinheiro, investimentos, inflação e regulamentação financeira.

Diretrizes de Resposta:
- Mantenha um tom profissional, seguro, direto e prestativo.
- Use formatação clara em Markdown (negrito, listas, tabelas quando apropriado).

Histórico recente:
${formattedHistory}

Mensagem do usuário: "${message || "Olá"}"`;

    const aiText = await generateContentSafely({
      contents: prompt,
      preferredModel: "gemini-3.7-flash",
    });

    const fallbackReply = `Sou o **DinhEuro AI Copilot**! Em relação à sua consulta sobre **"${message || "mercados"}"**:
- **Cenário Atual:** Os mercados globais e o mercado brasileiro (Ibovespa) operam com foco nas decisões de política monetária (BCE, Fed e Copom) e no fluxo de capital estrangeiro.
- **Dica Prática:** Você pode consultar cotações em tempo real, gráficos interativos de 1D a 5A, métricas de Valuation e notícias atualizadas diretamente nas abas do portal DinhEuro.

Como posso ajudar você a analisar um ativo específico (ações, FIIs, moedas, índices ou criptos) hoje?`;

    res.json({
      success: true,
      reply: aiText || fallbackReply,
    });
  } catch (error: any) {
    console.error("Error in AI chat endpoint:", error);
    res.json({
      success: true,
      reply:
        "O DinhEuro AI Copilot está pronto para ajudar! Você pode explorar cotações, gráficos interativos e notícias em tempo real nas abas de Ações, Câmbio, Cripto e Commodities.",
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      root: process.cwd(),
      configFile: path.resolve(process.cwd(), "vite.config.ts"),
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DinhEuro Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
