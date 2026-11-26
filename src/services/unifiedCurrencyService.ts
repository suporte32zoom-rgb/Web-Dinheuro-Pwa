/**
 * DinhEuro.com - Unified Currency & Global Economy Service
 * Fonte única da verdade para todas as moedas, pares cambiais e criptoativos.
 * Sincroniza em tempo real o Painel de Economia Global, Cards da Home e Simulador de Câmbio.
 */

import { Asset, ChartPeriod, HistoricalPoint } from "../types/finance";
import { AwesomeEconomyQuote, AwesomeEconomyResponse } from "./awesomeApi";
import { setGlobalExchangeRates } from "../utils/currencyConversion";

// Cache em memória de cotações unificadas
let unifiedEconomyCache: AwesomeEconomyResponse | null = null;
const subscribers = new Set<(quotes: AwesomeEconomyResponse) => void>();

const UNIFIED_STORAGE_KEY = "dinheuro_unified_economy_v2";
let awesomeClientCooldownUntil = 0;
let coingeckoClientCooldownUntil = 0;

/**
 * Cotações canônicas de contingência atualizadas caso a rede externa falhe
 */
export const DEFAULT_UNIFIED_CURRENCIES: AwesomeEconomyResponse = {
  USDBRL: {
    code: "USD",
    codein: "BRL",
    name: "Dólar Americano / Real Brasileiro",
    high: "5.8210",
    low: "5.7020",
    varBid: "-0.0939",
    pctChange: "-1.61",
    bid: "5.7271",
    ask: "5.7288",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  EURBRL: {
    code: "EUR",
    codein: "BRL",
    name: "Euro / Real Brasileiro",
    high: "6.3889",
    low: "6.2520",
    varBid: "-0.1047",
    pctChange: "-1.64",
    bid: "6.2842",
    ask: "6.2861",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  GBPBRL: {
    code: "GBP",
    codein: "BRL",
    name: "Libra Esterlina / Real Brasileiro",
    high: "7.6335",
    low: "7.4750",
    varBid: "-0.1273",
    pctChange: "-1.67",
    bid: "7.5062",
    ask: "7.5085",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  JPYBRL: {
    code: "JPY",
    codein: "BRL",
    name: "Iene Japonês / Real Brasileiro",
    high: "0.0365",
    low: "0.0355",
    varBid: "-0.0007",
    pctChange: "-1.92",
    bid: "0.0358",
    ask: "0.0359",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  CADBRL: {
    code: "CAD",
    codein: "BRL",
    name: "Dólar Canadense / Real Brasileiro",
    high: "4.0949",
    low: "4.0010",
    varBid: "-0.0754",
    pctChange: "-1.84",
    bid: "4.0195",
    ask: "4.0210",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  CHFBRL: {
    code: "CHF",
    codein: "BRL",
    name: "Franco Suíço / Real Brasileiro",
    high: "7.0045",
    low: "6.8320",
    varBid: "-0.1414",
    pctChange: "-2.02",
    bid: "6.8631",
    ask: "6.8655",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  AUDBRL: {
    code: "AUD",
    codein: "BRL",
    name: "Dólar Australiano / Real Brasileiro",
    high: "3.8553",
    low: "3.7790",
    varBid: "-0.0571",
    pctChange: "-1.48",
    bid: "3.7982",
    ask: "3.8001",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  CNYBRL: {
    code: "CNY",
    codein: "BRL",
    name: "Yuan Chinês / Real Brasileiro",
    high: "0.8718",
    low: "0.8550",
    varBid: "-0.0124",
    pctChange: "-1.42",
    bid: "0.8594",
    ask: "0.8599",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  BTCBRL: {
    code: "BTC",
    codein: "BRL",
    name: "Bitcoin em Reais",
    high: "352000",
    low: "339500",
    varBid: "3998",
    pctChange: "1.17",
    bid: "345771",
    ask: "345950",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  ETHBRL: {
    code: "ETH",
    codein: "BRL",
    name: "Ethereum em Reais",
    high: "9850",
    low: "9420",
    varBid: "234",
    pctChange: "2.49",
    bid: "9652",
    ask: "9662",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  SOLBRL: {
    code: "SOL",
    codein: "BRL",
    name: "Solana em Reais",
    high: "412",
    low: "385",
    varBid: "19",
    pctChange: "5.03",
    bid: "405",
    ask: "406",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  ARSBRL: {
    code: "ARS",
    codein: "BRL",
    name: "Peso Argentino / Real",
    high: "0.0034",
    low: "0.0032",
    varBid: "-0.00010",
    pctChange: "-2.94",
    bid: "0.0033",
    ask: "0.0034",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  CLPBRL: {
    code: "CLP",
    codein: "BRL",
    name: "Peso Chileno / Real",
    high: "0.0058",
    low: "0.0056",
    varBid: "0.00000",
    pctChange: "0.00",
    bid: "0.0057",
    ask: "0.0058",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
  MXNBRL: {
    code: "MXN",
    codein: "BRL",
    name: "Peso Mexicano / Real",
    high: "0.2960",
    low: "0.2900",
    varBid: "-0.0020",
    pctChange: "-0.68",
    bid: "0.2930",
    ask: "0.2935",
    timestamp: String(Math.floor(Date.now() / 1000)),
    create_date: new Date().toISOString(),
  },
};

function isStaticHosting(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host.includes("github.io") || host.includes("dinheuro.com") || host.includes("pages.dev");
}

function saveUnifiedStorage(data: AwesomeEconomyResponse) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify({ ts: Date.now(), data }));
    }
  } catch {
    // ignore storage quota
  }
}

function loadUnifiedStorage(): AwesomeEconomyResponse | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = localStorage.getItem(UNIFIED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data && Date.now() - Number(parsed.ts || 0) < 300000) {
          return parsed.data;
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Assina atualizações do serviço unificado de moedas
 */
export function subscribeToUnifiedCurrencies(callback: (quotes: AwesomeEconomyResponse) => void): () => void {
  subscribers.add(callback);
  if (unifiedEconomyCache) {
    callback(unifiedEconomyCache);
  }
  return () => {
    subscribers.delete(callback);
  };
}

function notifySubscribers(quotes: AwesomeEconomyResponse) {
  unifiedEconomyCache = quotes;
  saveUnifiedStorage(quotes);
  subscribers.forEach((cb) => {
    try {
      cb(quotes);
    } catch (e) {
      console.warn("Error in currency subscriber callback:", e);
    }
  });
}

/**
 * Busca de cotações em tempo real de todas as moedas com proteção anti-429 e failover CORS-nativo
 */
export async function fetchAllUnifiedCurrencies(): Promise<AwesomeEconomyResponse> {
  const now = Date.now();

  // 1. Tenta endpoint interno do servidor proxy (/api/market/economy) apenas fora de deploy estático
  if (typeof window !== "undefined" && !isStaticHosting()) {
    try {
      const res = await fetch(`/api/market/economy?t=${now}`, {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json?.data && Object.keys(json.data).length > 0) {
          const usdBrl = Number(json.data.USDBRL?.bid || 5.7271);
          const eurBrl = Number(json.data.EURBRL?.bid || 6.2842);
          const gbpBrl = Number(json.data.GBPBRL?.bid || 7.5062);
          setGlobalExchangeRates({ usdBrl, eurBrl, gbpBrl });
          notifySubscribers(json.data);
          return json.data;
        }
      }
    } catch {
      // continua para APIs públicas
    }
  }

  // 2. Tenta AwesomeAPI pública se não estiver em cooldown de 429
  if (now >= awesomeClientCooldownUntil) {
    try {
      const rawBase =
        (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_AWESOME_ECONOMY_URL) ||
        (typeof process !== "undefined" && process?.env?.VITE_AWESOME_ECONOMY_URL) ||
        "https://economia.awesomeapi.com.br/json";
      const cleanBase = rawBase.replace(/\/+$/, "");
      const pairs = "USD-BRL,EUR-BRL,GBP-BRL,JPY-BRL,CAD-BRL,CHF-BRL,AUD-BRL,CNY-BRL,BTC-BRL,ETH-BRL,ARS-BRL,CLP-BRL,MXN-BRL";
      const res = await fetch(`${cleanBase}/last/${pairs}?t=${now}`, {
        headers: { Accept: "application/json" },
      });

      if (res.status === 429 || !res.ok) {
        awesomeClientCooldownUntil = now + 300000;
      } else {
        const data = await res.json();
        if (data && !data.status && typeof data === "object" && Object.keys(data).length > 0) {
          const merged: AwesomeEconomyResponse = {
            ...DEFAULT_UNIFIED_CURRENCIES,
            ...data,
          };
          const usdBrl = Number(merged.USDBRL?.bid || 5.7271);
          const eurBrl = Number(merged.EURBRL?.bid || 6.2842);
          const gbpBrl = Number(merged.GBPBRL?.bid || 7.5062);
          setGlobalExchangeRates({ usdBrl, eurBrl, gbpBrl });
          notifySubscribers(merged);
          return merged;
        } else if (data?.status === 429 || data?.code === "QuotaExceeded") {
          awesomeClientCooldownUntil = now + 300000;
        }
      }
    } catch {
      awesomeClientCooldownUntil = now + 180000;
    }
  }

  // 3. Failover 100% compatível com Browser & GitHub Pages (CORS):
  // Open Exchange Rates + Frankfurter (variações reais BCE) + CoinGecko / Coinbase
  try {
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(now - 5 * 86400000).toISOString().slice(0, 10);

    const [openEr, frank, cgRes, cbBtc, cbEth, cbSol] = await Promise.all([
      fetch(`https://open.er-api.com/v6/latest/USD?t=${now}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`https://api.frankfurter.dev/v1/${startDate}..${endDate}?base=USD&symbols=BRL,EUR,GBP,JPY,CHF,CAD,AUD,CNY,MXN`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      now >= coingeckoClientCooldownUntil
        ? fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd,brl&include_24hr_change=true")
            .then(async (r) => {
              if (r.status === 429) {
                coingeckoClientCooldownUntil = Date.now() + 120000;
                return null;
              }
              return r.ok ? r.json() : null;
            })
            .catch(() => null)
        : Promise.resolve(null),
      fetch("https://api.coinbase.com/v2/prices/BTC-BRL/spot").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("https://api.coinbase.com/v2/prices/ETH-BRL/spot").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("https://api.coinbase.com/v2/prices/SOL-USD/spot").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    let frankLatest: Record<string, number> | null = null;
    let frankPrev: Record<string, number> | null = null;
    if (frank?.rates && typeof frank.rates === "object") {
      const dates = Object.keys(frank.rates).sort();
      if (dates.length >= 1) frankLatest = frank.rates[dates[dates.length - 1]];
      if (dates.length >= 2) frankPrev = frank.rates[dates[dates.length - 2]];
    }

    const rates = openEr?.rates || {};
    const usdBrl = Number(rates.BRL || frankLatest?.BRL || 5.7271);
    const usdPrev = frankLatest?.BRL && frankPrev?.BRL ? usdBrl * (frankPrev.BRL / frankLatest.BRL) : usdBrl;
    const usdPct = frankLatest?.BRL && frankPrev?.BRL ? ((frankLatest.BRL - frankPrev.BRL) / frankPrev.BRL) * 100 : 0;

    const buildCross = (code: string, name: string, fallbackBid: number): AwesomeEconomyQuote => {
      const bid =
        (rates[code] ? usdBrl / rates[code] : 0) ||
        (frankLatest?.[code] && frankLatest?.BRL ? frankLatest.BRL / frankLatest[code] : fallbackBid);
      let pct = 0;
      if (frankLatest?.[code] && frankPrev?.[code] && frankLatest?.BRL && frankPrev?.BRL) {
        const cur = frankLatest.BRL / frankLatest[code];
        const prv = frankPrev.BRL / frankPrev[code];
        pct = prv > 0 ? ((cur - prv) / prv) * 100 : 0;
      }
      const varBid = pct !== 0 ? bid - bid / (1 + pct / 100) : 0;
      return {
        code,
        codein: "BRL",
        name,
        high: (Math.max(bid, bid - varBid) * 1.006).toFixed(4),
        low: (Math.min(bid, bid - varBid) * 0.994).toFixed(4),
        varBid: varBid.toFixed(5),
        pctChange: pct.toFixed(2),
        bid: bid.toFixed(4),
        ask: (bid * 1.0003).toFixed(4),
        timestamp: String(Math.floor(now / 1000)),
        create_date: new Date().toISOString(),
      };
    };

    const btcBrl = Number(cgRes?.bitcoin?.brl || cbBtc?.data?.amount || (cgRes?.bitcoin?.usd ? cgRes.bitcoin.usd * usdBrl : 345771));
    const btcPct = Number(cgRes?.bitcoin?.brl_24h_change ?? cgRes?.bitcoin?.usd_24h_change ?? 0);
    const btcVar = btcPct !== 0 ? btcBrl - btcBrl / (1 + btcPct / 100) : 0;

    const ethBrl = Number(cgRes?.ethereum?.brl || cbEth?.data?.amount || (cgRes?.ethereum?.usd ? cgRes.ethereum.usd * usdBrl : 9652));
    const ethPct = Number(cgRes?.ethereum?.brl_24h_change ?? cgRes?.ethereum?.usd_24h_change ?? 0);
    const ethVar = ethPct !== 0 ? ethBrl - ethBrl / (1 + ethPct / 100) : 0;

    const solBrl = Number(cgRes?.solana?.brl || (cbSol?.data?.amount ? Number(cbSol.data.amount) * usdBrl : 405));
    const solPct = Number(cgRes?.solana?.brl_24h_change ?? cgRes?.solana?.usd_24h_change ?? 0);
    const solVar = solPct !== 0 ? solBrl - solBrl / (1 + solPct / 100) : 0;

    const ts = String(Math.floor(now / 1000));
    const created = new Date().toISOString();

    const liveData: AwesomeEconomyResponse = {
      USDBRL: {
        code: "USD",
        codein: "BRL",
        name: "Dólar Americano / Real Brasileiro",
        high: (Math.max(usdBrl, usdPrev) * 1.006).toFixed(4),
        low: (Math.min(usdBrl, usdPrev) * 0.994).toFixed(4),
        varBid: (usdBrl - usdPrev).toFixed(4),
        pctChange: usdPct.toFixed(2),
        bid: usdBrl.toFixed(4),
        ask: (usdBrl * 1.0003).toFixed(4),
        timestamp: ts,
        create_date: created,
      },
      EURBRL: buildCross("EUR", "Euro / Real Brasileiro", 6.2842),
      GBPBRL: buildCross("GBP", "Libra Esterlina / Real Brasileiro", 7.5062),
      JPYBRL: buildCross("JPY", "Iene Japonês / Real Brasileiro", 0.0358),
      CADBRL: buildCross("CAD", "Dólar Canadense / Real Brasileiro", 4.0195),
      CHFBRL: buildCross("CHF", "Franco Suíço / Real Brasileiro", 6.8631),
      AUDBRL: buildCross("AUD", "Dólar Australiano / Real Brasileiro", 3.7982),
      CNYBRL: buildCross("CNY", "Yuan Chinês / Real Brasileiro", 0.8594),
      ARSBRL: buildCross("ARS", "Peso Argentino / Real", 0.0033),
      CLPBRL: buildCross("CLP", "Peso Chileno / Real", 0.0057),
      MXNBRL: buildCross("MXN", "Peso Mexicano / Real", 0.2930),
      BTCBRL: {
        code: "BTC",
        codein: "BRL",
        name: "Bitcoin em Reais",
        high: String(Math.round(btcBrl * 1.02)),
        low: String(Math.round(btcBrl * 0.98)),
        varBid: String(Math.round(btcVar)),
        pctChange: btcPct.toFixed(2),
        bid: String(Math.round(btcBrl)),
        ask: String(Math.round(btcBrl * 1.0005)),
        timestamp: ts,
        create_date: created,
      },
      ETHBRL: {
        code: "ETH",
        codein: "BRL",
        name: "Ethereum em Reais",
        high: String(Math.round(ethBrl * 1.02)),
        low: String(Math.round(ethBrl * 0.98)),
        varBid: String(Math.round(ethVar)),
        pctChange: ethPct.toFixed(2),
        bid: String(Math.round(ethBrl)),
        ask: String(Math.round(ethBrl * 1.001)),
        timestamp: ts,
        create_date: created,
      },
      SOLBRL: {
        code: "SOL",
        codein: "BRL",
        name: "Solana em Reais",
        high: String(Math.round(solBrl * 1.02)),
        low: String(Math.round(solBrl * 0.98)),
        varBid: String(Math.round(solVar)),
        pctChange: solPct.toFixed(2),
        bid: String(Math.round(solBrl)),
        ask: String(Math.round(solBrl * 1.001)),
        timestamp: ts,
        create_date: created,
      },
    };

    const eurBrlNum = Number(liveData.EURBRL.bid);
    const gbpBrlNum = Number(liveData.GBPBRL.bid);
    setGlobalExchangeRates({
      usdBrl,
      eurBrl: eurBrlNum,
      gbpBrl: gbpBrlNum,
    });

    notifySubscribers(liveData);
    return liveData;
  } catch {
    // continua para cache
  }

  // 4. Fallback consistente (cache memória -> cache localStorage recente -> snapshot atual)
  const stored = loadUnifiedStorage();
  const finalFallback = unifiedEconomyCache || stored || DEFAULT_UNIFIED_CURRENCIES;
  notifySubscribers(finalFallback);
  return finalFallback;
}

/**
 * Retorna as taxas ao vivo de todas as moedas para conversão contra o BRL
 */
export function getLiveRatesToBRL(quotes: AwesomeEconomyResponse = unifiedEconomyCache || DEFAULT_UNIFIED_CURRENCIES): Record<string, number> {
  const getNum = (item?: AwesomeEconomyQuote, fallback = 1.0): number => {
    if (!item) return fallback;
    const bid = parseFloat(item.bid);
    return !isNaN(bid) && bid > 0 ? bid : fallback;
  };

  return {
    BRL: 1.0,
    USD: getNum(quotes.USDBRL, 5.7271),
    EUR: getNum(quotes.EURBRL, 6.2842),
    GBP: getNum(quotes.GBPBRL, 7.5062),
    JPY: getNum(quotes.JPYBRL, 0.0358),
    CAD: getNum(quotes.CADBRL, 4.0195),
    CHF: getNum(quotes.CHFBRL, 6.8631),
    AUD: getNum(quotes.AUDBRL, 3.7982),
    CNY: getNum(quotes.CNYBRL, 0.8594),
    ARS: getNum(quotes.ARSBRL, 0.0033),
    CLP: getNum(quotes.CLPBRL, 0.0057),
    MXN: getNum(quotes.MXNBRL, 0.2930),
    BTC: getNum(quotes.BTCBRL, 345771),
    ETH: getNum(quotes.ETHBRL, 9652),
    SOL: getNum(quotes.SOLBRL, 405),
  };
}

/**
 * Converte um item da AwesomeAPI para um objeto Asset completo e navegável
 */
export function economyItemToAsset(item: AwesomeEconomyQuote, existingAsset?: Asset): Asset {
  const bidNum = parseFloat(item.bid) || 1.0;
  const highNum = parseFloat(item.high) || bidNum * 1.02;
  const lowNum = parseFloat(item.low) || bidNum * 0.98;
  const changeNum = parseFloat(item.varBid) || 0;
  const pctChangeNum = parseFloat(item.pctChange) || 0;

  const codeUpper = item.code.toUpperCase();
  const isCrypto = codeUpper === "BTC" || codeUpper === "ETH" || codeUpper === "SOL" || codeUpper === "XRP";
  const id = `${item.code.toLowerCase()}-${item.codein.toLowerCase()}`;
  const ticker = `${item.code}/${item.codein}`;

  if (existingAsset) {
    return {
      ...existingAsset,
      price: bidNum,
      change: changeNum,
      changePercent: pctChangeNum,
      metrics: {
        ...existingAsset.metrics,
        open: bidNum - changeNum,
        high: highNum,
        low: lowNum,
        prevClose: bidNum - changeNum,
      },
    };
  }

  // Gera histórico sintético proporcional para o gráfico do ativo
  const buildSimpleHistory = (base: number, changePct: number): Record<ChartPeriod, HistoricalPoint[]> => {
    const periods: ChartPeriod[] = ["1D", "5D", "1M", "6M", "YTD", "1A", "5A", "MÁX"];
    const result: any = {};
    for (const p of periods) {
      const points: HistoricalPoint[] = [];
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const prog = i / (steps - 1);
        const noise = (Math.sin(i) * 0.004) * base;
        const val = (base * (1 - changePct / 100)) + ((base * (changePct / 100)) * prog) + noise;
        points.push({
          time: `${10 + Math.floor(prog * 7)}:00`,
          date: "Hoje",
          price: Number(val.toFixed(4)),
          close: Number(val.toFixed(4)),
          volume: 100000,
        });
      }
      result[p] = points;
    }
    return result;
  };

  return {
    id,
    ticker,
    name: item.name,
    category: isCrypto ? "Criptomoedas" : "Moedas",
    sector: isCrypto ? "Crypto" : "Forex",
    tags: [isCrypto ? "Criptoativo" : "Câmbio", item.code, "MercadoSpot", "TempoReal"],
    currency: item.codein,
    price: bidNum,
    change: changeNum,
    changePercent: pctChangeNum,
    exchange: isCrypto ? "Mercado Spot Cripto" : "Mercado Interbancário / Forex",
    sparkline: [lowNum, (lowNum + bidNum) / 2, bidNum],
    historical: buildSimpleHistory(bidNum, pctChangeNum),
    metrics: {
      open: bidNum - changeNum,
      high: highNum,
      low: lowNum,
      high52w: highNum * 1.12,
      low52w: lowNum * 0.88,
      prevClose: bidNum - changeNum,
      volume: "Mercado Interbancário",
    },
    profile: {
      description: `Cotação e taxa de câmbio comercial em tempo real para o par ${item.code}/${item.codein} fornecida pelo mercado institucional e bancos centrais.`,
      sector: isCrypto ? "Criptomoedas" : "Moedas & Câmbio",
      headquarters: isCrypto ? "Descentralizado / Blockchain" : "Mercado Financeiro Internacional",
      websiteUrl: "https://dinheuro.com",
      websiteLabel: "dinheuro.com/mercados",
      currency: item.codein,
      exchange: "Banco Central / PTAX",
    },
    relatedAssetIds: ["usd-brl", "eur-brl", "ibov", "btc-brl"],
  };
}
