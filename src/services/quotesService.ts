/**
 * DinhEuro Finanças - Comprehensive Real-Time Quotes & Market Data Service
 *
 * Multi-provider pipeline:
 * 1. Yahoo Finance Chart API (Primary for B3 .SA, global indices, futures, US stocks & FX crosses)
 * 2. AwesomeAPI / Open Exchange Rates / Frankfurter (ECB FX + daily deltas)
 * 3. HG Brasil Finance (Live IBOVESPA, indices & BRL currencies)
 * 4. CoinGecko & Kraken/Coinbase Public APIs (24/7 crypto in USD & BRL)
 * 5. Finnhub / FMP / BRAPI (when valid keys/quotas are active, with 401/429 circuit breakers)
 */

import { setGlobalExchangeRates } from "../utils/currencyConversion";

export interface LiveQuote {
  id: string;
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  exchange: string;
  category: string;
  sparkline: number[];
  high52w?: number;
  low52w?: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: string;
  lastUpdated: string;
  source?: string;
}

export interface AssetRegistryItem {
  ticker: string;
  name: string;
  symbol: string;
  category: string;
  currency: string;
  exchange: string;
  type: "yf" | "crypto" | "fx";
  basePrice: number;
}

export const ASSET_REGISTRY: Record<string, AssetRegistryItem> = {
  // América Latina (B3 & Latam)
  ibovespa: { ticker: "IBOV", name: "Ibovespa Brasil", symbol: "^BVSP", category: "América Latina", currency: "pts", exchange: "B3 (Brasil)", type: "yf", basePrice: 173270.86 },
  petr4: { ticker: "PETR4", name: "Petrobras PN", symbol: "PETR4.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 42.97 },
  vale3: { ticker: "VALE3", name: "Vale ON", symbol: "VALE3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 58.41 },
  itub4: { ticker: "ITUB4", name: "Itaú Unibanco PN", symbol: "ITUB4.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 41.57 },
  bbdc4: { ticker: "BBDC4", name: "Banco Bradesco PN", symbol: "BBDC4.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 15.24 },
  bbas3: { ticker: "BBAS3", name: "Banco do Brasil ON", symbol: "BBAS3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 15.62 },
  wege3: { ticker: "WEGE3", name: "WEG S.A. ON", symbol: "WEGE3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 50.46 },
  b3sa3: { ticker: "B3SA3", name: "B3 S.A. ON", symbol: "B3SA3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 15.56 },
  prio3: { ticker: "PRIO3", name: "PRIO S.A. ON", symbol: "PRIO3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 61.78 },
  embra3: { ticker: "EMBJ3", name: "Embraer ON", symbol: "EMBJ3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 102.41 },
  mglu3: { ticker: "MGLU3", name: "Magazine Luiza ON", symbol: "MGLU3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 9.54 },
  rent3: { ticker: "RENT3", name: "Localiza Rent a Car ON", symbol: "RENT3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 31.56 },
  abev3: { ticker: "ABEV3", name: "Ambev S.A. ON", symbol: "ABEV3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 16.26 },
  suzb3: { ticker: "SUZB3", name: "Suzano ON", symbol: "SUZB3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 55.24 },
  jbss3: { ticker: "JBSS32", name: "JBS S.A. BDR", symbol: "JBSS32.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 71.66 },
  totv3: { ticker: "TOTS3", name: "Totvs ON", symbol: "TOTS3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 34.32 },
  sula11: { ticker: "EQTL3", name: "Equatorial Energia ON", symbol: "EQTL3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 36.74 },
  azulp4: { ticker: "AZUL", name: "Azul S.A. (ADR)", symbol: "AZUL", category: "América Latina", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 3.79 },
  cmin3: { ticker: "CMIN3", name: "CSN Mineração ON", symbol: "CMIN3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 5.00 },
  csna3: { ticker: "CSNA3", name: "Siderúrgica Nacional ON", symbol: "CSNA3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 3.70 },
  crfb3: { ticker: "ASAI3", name: "Assaí Atacadista ON", symbol: "ASAI3.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 10.44 },
  "sp-latin-america": { ticker: "S&P/BMV IPC", name: "S&P/BMV IPC (LatAm)", symbol: "^MXX", category: "América Latina", currency: "MXN", exchange: "BMV / S&P Dow Jones", type: "yf", basePrice: 70543.37 },
  igovernanca: { ticker: "GOVE11", name: "Índice de Governança Corporativa (GOVE11)", symbol: "GOVE11.SA", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", type: "yf", basePrice: 74.43 },
  "ibrx-brasil": { ticker: "IBRX50", name: "Índice Brasil 50 (IBrX-50)", symbol: "^IBX50", category: "América Latina", currency: "pts", exchange: "B3 (Brasil)", type: "yf", basePrice: 29250.55 },

  // EUA (Wall Street & Big Tech)
  "sp-500": { ticker: "S&P 500", name: "S&P 500 Index", symbol: "^GSPC", category: "EUA", currency: "USD", exchange: "NYSE / NASDAQ", type: "yf", basePrice: 7182.78 },
  nasdaq: { ticker: "NASDAQ", name: "Nasdaq Composite", symbol: "^IXIC", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 23585.80 },
  "dow-jones": { ticker: "DOW JONES", name: "Dow Jones Industrial Average", symbol: "^DJI", category: "EUA", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 50182.95 },
  "russell-2000": { ticker: "RUSSELL", name: "Russell 2000 Small Cap", symbol: "^RUT", category: "EUA", currency: "USD", exchange: "Russell", type: "yf", basePrice: 2704.06 },
  vix: { ticker: "VIX", name: "CBOE Volatility Index", symbol: "^VIX", category: "EUA", currency: "USD", exchange: "CBOE", type: "yf", basePrice: 26.68 },
  aapl: { ticker: "AAPL", name: "Apple Inc.", symbol: "AAPL", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 355.58 },
  nvda: { ticker: "NVDA", name: "NVIDIA Corporation", symbol: "NVDA", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 149.30 },
  msft: { ticker: "MSFT", name: "Microsoft Corporation", symbol: "MSFT", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 489.93 },
  amzn: { ticker: "AMZN", name: "Amazon.com Inc.", symbol: "AMZN", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 244.43 },
  googl: { ticker: "GOOGL", name: "Alphabet Inc.", symbol: "GOOGL", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 273.10 },
  tsla: { ticker: "TSLA", name: "Tesla Inc.", symbol: "TSLA", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 380.14 },
  meta: { ticker: "META", name: "Meta Platforms Inc.", symbol: "META", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 609.89 },
  nflx: { ticker: "NFLX", name: "Netflix Inc.", symbol: "NFLX", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 59.41 },
  amd: { ticker: "AMD", name: "Advanced Micro Devices", symbol: "AMD", category: "EUA", currency: "USD", exchange: "NASDAQ", type: "yf", basePrice: 406.03 },
  baba: { ticker: "BABA", name: "Alibaba Group Holding", symbol: "BABA", category: "EUA", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 86.26 },
  dis: { ticker: "DIS", name: "The Walt Disney Company", symbol: "DIS", category: "EUA", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 125.60 },
  jpm: { ticker: "JPM", name: "JPMorgan Chase & Co.", symbol: "JPM", category: "EUA", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 316.74 },
  wmt: { ticker: "WMT", name: "Walmart Inc.", symbol: "WMT", category: "EUA", currency: "USD", exchange: "NYSE", type: "yf", basePrice: 131.94 },

  // Europa
  dax: { ticker: "DAX 40", name: "DAX Performance Index", symbol: "^GDAXI", category: "Europa", currency: "EUR", exchange: "XETRA (Frankfurt)", type: "yf", basePrice: 25262.75 },
  "ftse-100": { ticker: "FTSE 100", name: "FTSE 100 Index", symbol: "^FTSE", category: "Europa", currency: "GBP", exchange: "LSE (Londres)", type: "yf", basePrice: 10631.35 },
  "cac-40": { ticker: "CAC 40", name: "CAC 40 Index", symbol: "^FCHI", category: "Europa", currency: "EUR", exchange: "Euronext Paris", type: "yf", basePrice: 8125.75 },
  "ibex-35": { ticker: "IBEX 35", name: "IBEX 35 Index", symbol: "^IBEX", category: "Europa", currency: "EUR", exchange: "BME (Madri)", type: "yf", basePrice: 19107.20 },
  "euro-stoxx-50": { ticker: "STOXX 50", name: "Euro Stoxx 50", symbol: "^STOXX50E", category: "Europa", currency: "EUR", exchange: "Euronext", type: "yf", basePrice: 6029.68 },

  // Ásia
  "nikkei-225": { ticker: "NIKKEI 225", name: "Nikkei 225 Index", symbol: "^N225", category: "Ásia", currency: "JPY", exchange: "TSE (Tóquio)", type: "yf", basePrice: 57499.16 },
  "sse-composite": { ticker: "SSE COMP", name: "Shanghai Composite Index", symbol: "000001.SS", category: "Ásia", currency: "CNY", exchange: "SSE (Xangai)", type: "yf", basePrice: 3476.88 },
  "hang-seng": { ticker: "HANG SENG", name: "Hang Seng Index", symbol: "^HSI", category: "Ásia", currency: "HKD", exchange: "HKEX (Hong Kong)", type: "yf", basePrice: 22226.88 },
  "bse-sensex": { ticker: "SENSEX", name: "BSE Sensex 30", symbol: "^BSESN", category: "Ásia", currency: "INR", exchange: "BSE (Índia)", type: "yf", basePrice: 84328.59 },
  "nifty-50": { ticker: "NIFTY 50", name: "Nifty 50 Index", symbol: "^NSEI", category: "Ásia", currency: "INR", exchange: "NSE (Índia)", type: "yf", basePrice: 25884.50 },
  kospi: { ticker: "KOSPI", name: "Korea Composite Stock Price Index", symbol: "^KS11", category: "Ásia", currency: "KRW", exchange: "KRX (Seul)", type: "yf", basePrice: 4711.21 },

  // Moedas & Câmbio
  "usd-brl": { ticker: "USD / BRL", name: "Dólar Comercial", symbol: "BRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 5.7271 },
  "eur-brl": { ticker: "EUR / BRL", name: "Euro Comercial", symbol: "EURBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 6.2842 },
  "gbp-brl": { ticker: "GBP / BRL", name: "Libra Esterlina", symbol: "GBPBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 7.5062 },
  "jpy-brl": { ticker: "JPY / BRL", name: "Iene Japonês", symbol: "JPYBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 0.0358 },
  "chf-brl": { ticker: "CHF / BRL", name: "Franco Suíço / Real", symbol: "CHFBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 6.8631 },
  "cad-brl": { ticker: "CAD / BRL", name: "Dólar Canadense / Real", symbol: "CADBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 4.0195 },
  "aud-brl": { ticker: "AUD / BRL", name: "Dólar Australiano / Real", symbol: "AUDBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 3.7982 },
  "cny-brl": { ticker: "CNY / BRL", name: "Yuan Chinês / Real", symbol: "CNYBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 0.8594 },
  "ars-brl": { ticker: "ARS / BRL", name: "Peso Argentino / Real", symbol: "ARSBRL=X", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", type: "fx", basePrice: 0.0033 },
  "usd-eur": { ticker: "USD / EUR", name: "Dólar / Euro", symbol: "EUR=X", category: "Moedas", currency: "EUR", exchange: "Forex Global", type: "fx", basePrice: 0.9111 },
  "usd-jpy": { ticker: "USD / JPY", name: "Dólar / Iene", symbol: "JPY=X", category: "Moedas", currency: "JPY", exchange: "Forex Global", type: "fx", basePrice: 159.28 },

  // Criptomoedas
  bitcoin: { ticker: "BTC", name: "Bitcoin", symbol: "BTC-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 60355.00 },
  ether: { ticker: "ETH", name: "Ethereum", symbol: "ETH-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 1684.61 },
  solana: { ticker: "SOL", name: "Solana", symbol: "SOL-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 70.58 },
  bnb: { ticker: "BNB", name: "BNB (Binance Coin)", symbol: "BNB-USD", category: "Criptomoedas", currency: "USD", exchange: "Binance Chain", type: "crypto", basePrice: 548.59 },
  xrp: { ticker: "XRP", name: "Ripple XRP", symbol: "XRP-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 0.9423 },
  dogecoin: { ticker: "DOGE", name: "Dogecoin", symbol: "DOGE-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 0.0563 },
  ada: { ticker: "ADA", name: "Cardano", symbol: "ADA-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 0.1475 },
  avax: { ticker: "AVAX", name: "Avalanche", symbol: "AVAX-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 6.54 },
  link: { ticker: "LINK", name: "Chainlink", symbol: "LINK-USD", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", type: "crypto", basePrice: 9.13 },

  // Contratos futuros & Commodities
  "petroleo-brent": { ticker: "BRENT", name: "Petróleo Brent Futuro", symbol: "BZ=F", category: "Contratos futuros", currency: "USD", exchange: "ICE Futures Europe", type: "yf", basePrice: 91.46 },
  "petroleo-wti": { ticker: "WTI", name: "Petróleo WTI Futuro", symbol: "CL=F", category: "Contratos futuros", currency: "USD", exchange: "NYMEX", type: "yf", basePrice: 84.94 },
  "ouro-futuro": { ticker: "OURO", name: "Ouro Futuro (Gold COMEX)", symbol: "GC=F", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", type: "yf", basePrice: 3598.70 },
  prata: { ticker: "PRATA", name: "Prata Futura (Silver COMEX)", symbol: "SI=F", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", type: "yf", basePrice: 41.87 },
  "soja-futuro": { ticker: "SOJA", name: "Soja Grão Futuro", symbol: "ZS=F", category: "Contratos futuros", currency: "USD", exchange: "CBOT (Chicago)", type: "yf", basePrice: 1243.25 },
  "gas-natural": { ticker: "GÁS NAT", name: "Gás Natural Henry Hub", symbol: "NG=F", category: "Contratos futuros", currency: "USD", exchange: "NYMEX", type: "yf", basePrice: 3.63 },
  "cafe-futuro": { ticker: "CAFÉ", name: "Café Arábica Futuro", symbol: "KC=F", category: "Contratos futuros", currency: "USD", exchange: "ICE Futures US", type: "yf", basePrice: 265.65 },
  "milho-futuro": { ticker: "MILHO", name: "Milho Grão Futuro", symbol: "ZC=F", category: "Contratos futuros", currency: "USD", exchange: "CBOT (Chicago)", type: "yf", basePrice: 439.50 },
  "cobre-futuro": { ticker: "COBRE", name: "Cobre Futuro High Grade", symbol: "HG=F", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", type: "yf", basePrice: 5.46 },
  "sp-500-futuros": { ticker: "S&P FUT", name: "S&P 500 E-mini Futuros", symbol: "ES=F", category: "Contratos futuros", currency: "USD", exchange: "CME Group", type: "yf", basePrice: 7248.25 },
};

export interface FxRateEntry {
  price: number;
  changePct: number;
  high: number;
  low: number;
  open?: number;
}

export interface CryptoRateEntry {
  price: number;
  brlPrice?: number;
  change24h: number;
  brlChange24h?: number;
}

class QuotesService {
  private cache: {
    timestamp: number;
    data: Record<string, LiveQuote>;
  } = {
    timestamp: 0,
    data: {},
  };

  private extendedFxCache: Record<string, FxRateEntry> = {};
  private isFetching = false;
  private backgroundIntervalId: any = null;

  private awesomeCooldownUntil = 0;
  private finnhubCooldownUntil = 0;
  private fmpCooldownUntil = 0;
  private brapiCooldownUntil = 0;

  private cryptoCache: { timestamp: number; data: Record<string, CryptoRateEntry> | null } = { timestamp: 0, data: null };
  private cryptoCooldownUntil = 0;

  private hgCache: {
    timestamp: number;
    data: {
      ibovespa?: { price: number; variation: number };
      nasdaq?: { price: number; variation: number };
      dowjones?: { price: number; variation: number };
      cac?: { price: number; variation: number };
      nikkei?: { price: number; variation: number };
      currencies?: Record<string, { buy: number; variation: number }>;
    } | null;
  } = { timestamp: 0, data: null };
  private hgCooldownUntil = 0;

  constructor() {
    this.startBackgroundPoller();
  }

  private getAwesomeApiBase(): string {
    const envUrl = (process.env.VITE_AWESOME_ECONOMY_URL || process.env.AWESOME_API_URL)?.trim();
    if (envUrl && envUrl.length > 0) {
      return envUrl.replace(/\/$/, "");
    }
    return "https://economia.awesomeapi.com.br/json";
  }

  public getExtendedFxRates(): Record<string, FxRateEntry> {
    return { ...this.extendedFxCache };
  }

  /**
   * 1. Fetch FX & BRL pairs (AwesomeAPI -> Yahoo Finance + OpenER + Frankfurter failover)
   */
  public async fetchAwesomeApiQuotes(): Promise<Record<string, FxRateEntry> | null> {
    const timestamp = Date.now();

    if (timestamp < this.awesomeCooldownUntil) {
      return this.fetchLiveExchangeFailover();
    }

    const baseUrl = this.getAwesomeApiBase();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const url = `${baseUrl}/last/USD-BRL,EUR-BRL,GBP-BRL,JPY-BRL,CAD-BRL,CHF-BRL,AUD-BRL,CNY-BRL,ARS-BRL,CLP-BRL,MXN-BRL,BTC-BRL,ETH-BRL,XRP-BRL,DOGE-BRL,USD-EUR?t=${timestamp}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Accept: "application/json",
          "User-Agent": "DinhEuro-Node/1.0",
        },
      });
      clearTimeout(timeoutId);

      if (!res.ok || res.status === 429) {
        this.awesomeCooldownUntil = timestamp + 300000;
        return this.fetchLiveExchangeFailover();
      }

      const data = await res.json();
      if (!data || data.status === 429 || data.code === "QuotaExceeded") {
        this.awesomeCooldownUntil = timestamp + 300000;
        return this.fetchLiveExchangeFailover();
      }

      const result: Record<string, FxRateEntry> = {};
      const parseEntry = (item: any): FxRateEntry | null => {
        if (!item) return null;
        const bid = Number(item.bid || item.ask || item.price || 0);
        const pct = Number(item.pctChange || item.changePct || 0);
        const high = Number(item.high || bid * 1.01);
        const low = Number(item.low || bid * 0.99);
        const open = Number(item.varBid ? bid - Number(item.varBid) : bid);
        if (bid > 0) return { price: bid, changePct: pct, high, low, open };
        return null;
      };

      const pairMap: Record<string, string> = {
        USDBRL: "usd-brl",
        EURBRL: "eur-brl",
        GBPBRL: "gbp-brl",
        JPYBRL: "jpy-brl",
        CADBRL: "cad-brl",
        CHFBRL: "chf-brl",
        AUDBRL: "aud-brl",
        CNYBRL: "cny-brl",
        ARSBRL: "ars-brl",
        CLPBRL: "clp-brl",
        MXNBRL: "mxn-brl",
        USDEUR: "usd-eur",
        BTCBRL: "btc-brl",
        ETHBRL: "eth-brl",
      };

      for (const [key, id] of Object.entries(pairMap)) {
        const parsed = parseEntry(data[key]);
        if (parsed) result[id] = parsed;
      }

      if (result["usd-brl"]?.price) {
        this.extendedFxCache = { ...this.extendedFxCache, ...result };
        setGlobalExchangeRates({
          usdBrl: result["usd-brl"].price,
          eurBrl: result["eur-brl"]?.price || result["usd-brl"].price * 1.097,
          gbpBrl: result["gbp-brl"]?.price || result["usd-brl"].price * 1.31,
        });
        return result;
      }
    } catch {
      this.awesomeCooldownUntil = timestamp + 300000;
    }

    return this.fetchLiveExchangeFailover();
  }

  /**
   * High-precision live FX failover via Yahoo Finance FX crosses, OpenER & Frankfurter (ECB daily change)
   */
  private async fetchLiveExchangeFailover(): Promise<Record<string, FxRateEntry> | null> {
    try {
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);

      const [
        openErRes,
        frankRes,
        yfUsd,
        yfEur,
        yfGbp,
        yfJpy,
        yfChf,
        yfCad,
        yfAud,
        yfCny,
        yfArs,
        yfEurUsd,
        yfUsdJpy,
      ] = await Promise.all([
        fetch(`https://open.er-api.com/v6/latest/USD?t=${Date.now()}`).then((r) => r.json()).catch(() => null),
        fetch(`https://api.frankfurter.dev/v1/${startDate}..${endDate}?base=USD&symbols=BRL,EUR,GBP,JPY,CHF,CAD,AUD,CNY,MXN`).then((r) => r.json()).catch(() => null),
        this.fetchYahooQuote("BRL=X"),
        this.fetchYahooQuote("EURBRL=X"),
        this.fetchYahooQuote("GBPBRL=X"),
        this.fetchYahooQuote("JPYBRL=X"),
        this.fetchYahooQuote("CHFBRL=X"),
        this.fetchYahooQuote("CADBRL=X"),
        this.fetchYahooQuote("AUDBRL=X"),
        this.fetchYahooQuote("CNYBRL=X"),
        this.fetchYahooQuote("ARSBRL=X"),
        this.fetchYahooQuote("EUR=X"),
        this.fetchYahooQuote("JPY=X"),
      ]);

      // Extract last two dates from Frankfurter for accurate cross-currency % change
      let frankLatest: Record<string, number> | null = null;
      let frankPrev: Record<string, number> | null = null;
      if (frankRes?.rates && typeof frankRes.rates === "object") {
        const dates = Object.keys(frankRes.rates).sort();
        if (dates.length >= 1) frankLatest = frankRes.rates[dates[dates.length - 1]];
        if (dates.length >= 2) frankPrev = frankRes.rates[dates[dates.length - 2]];
      }

      const openRates = openErRes?.rates || {};
      const usdBrlRate = yfUsd?.price || Number(openRates.BRL || frankLatest?.BRL || ASSET_REGISTRY["usd-brl"].basePrice);

      const crossToBrl = (yf: { price: number; prevClose: number; high?: number; low?: number; open?: number } | null, code: string, fallbackPrice: number): FxRateEntry => {
        const price =
          (yf && yf.price > 0 ? yf.price : 0) ||
          (openRates[code] ? usdBrlRate / openRates[code] : 0) ||
          (frankLatest?.[code] && frankLatest?.BRL ? frankLatest.BRL / frankLatest[code] : fallbackPrice);

        let changePct = 0;
        if (yf && yf.prevClose > 0) {
          changePct = ((yf.price - yf.prevClose) / yf.prevClose) * 100;
        } else if (frankLatest?.[code] && frankPrev?.[code] && frankLatest?.BRL && frankPrev?.BRL) {
          const currCross = frankLatest.BRL / frankLatest[code];
          const prevCross = frankPrev.BRL / frankPrev[code];
          changePct = prevCross > 0 ? ((currCross - prevCross) / prevCross) * 100 : 0;
        }

        const open = yf?.open || yf?.prevClose || (changePct !== 0 ? price / (1 + changePct / 100) : price);
        return {
          price,
          changePct: Number(changePct.toFixed(2)),
          high: yf?.high || Math.max(price, open) * 1.005,
          low: yf?.low || Math.min(price, open) * 0.995,
          open,
        };
      };

      const result: Record<string, FxRateEntry> = {};

      const usdChg = yfUsd && yfUsd.prevClose > 0
        ? ((yfUsd.price - yfUsd.prevClose) / yfUsd.prevClose) * 100
        : frankLatest?.BRL && frankPrev?.BRL
        ? ((frankLatest.BRL - frankPrev.BRL) / frankPrev.BRL) * 100
        : 0;

      result["usd-brl"] = {
        price: usdBrlRate,
        changePct: Number(usdChg.toFixed(2)),
        high: yfUsd?.high || usdBrlRate * 1.006,
        low: yfUsd?.low || usdBrlRate * 0.994,
        open: yfUsd?.open || yfUsd?.prevClose || (usdChg !== 0 ? usdBrlRate / (1 + usdChg / 100) : usdBrlRate),
      };

      result["eur-brl"] = crossToBrl(yfEur, "EUR", ASSET_REGISTRY["eur-brl"].basePrice);
      result["gbp-brl"] = crossToBrl(yfGbp, "GBP", ASSET_REGISTRY["gbp-brl"].basePrice);
      result["jpy-brl"] = crossToBrl(yfJpy, "JPY", ASSET_REGISTRY["jpy-brl"].basePrice);
      result["chf-brl"] = crossToBrl(yfChf, "CHF", ASSET_REGISTRY["chf-brl"].basePrice);
      result["cad-brl"] = crossToBrl(yfCad, "CAD", ASSET_REGISTRY["cad-brl"].basePrice);
      result["aud-brl"] = crossToBrl(yfAud, "AUD", ASSET_REGISTRY["aud-brl"].basePrice);
      result["cny-brl"] = crossToBrl(yfCny, "CNY", ASSET_REGISTRY["cny-brl"].basePrice);
      result["ars-brl"] = crossToBrl(yfArs, "ARS", ASSET_REGISTRY["ars-brl"].basePrice);
      result["clp-brl"] = crossToBrl(null, "CLP", 0.0057);
      result["mxn-brl"] = crossToBrl(null, "MXN", 0.293);

      // USD/EUR (e.g. 0.9111 EUR per 1 USD, matching Yahoo EUR=X and OpenER rates.EUR)
      const usdEurPrice = yfEurUsd?.price || Number(openRates.EUR || frankLatest?.EUR || ASSET_REGISTRY["usd-eur"].basePrice);
      const usdEurChg = yfEurUsd && yfEurUsd.prevClose > 0
        ? ((yfEurUsd.price - yfEurUsd.prevClose) / yfEurUsd.prevClose) * 100
        : frankLatest?.EUR && frankPrev?.EUR
        ? ((frankLatest.EUR - frankPrev.EUR) / frankPrev.EUR) * 100
        : 0;
      result["usd-eur"] = {
        price: usdEurPrice,
        changePct: Number(usdEurChg.toFixed(2)),
        high: yfEurUsd?.high || usdEurPrice * 1.004,
        low: yfEurUsd?.low || usdEurPrice * 0.996,
        open: yfEurUsd?.open || yfEurUsd?.prevClose || usdEurPrice,
      };

      const usdJpyPrice = yfUsdJpy?.price || Number(openRates.JPY || frankLatest?.JPY || ASSET_REGISTRY["usd-jpy"].basePrice);
      const usdJpyChg = yfUsdJpy && yfUsdJpy.prevClose > 0
        ? ((yfUsdJpy.price - yfUsdJpy.prevClose) / yfUsdJpy.prevClose) * 100
        : frankLatest?.JPY && frankPrev?.JPY
        ? ((frankLatest.JPY - frankPrev.JPY) / frankPrev.JPY) * 100
        : 0;
      result["usd-jpy"] = {
        price: usdJpyPrice,
        changePct: Number(usdJpyChg.toFixed(2)),
        high: yfUsdJpy?.high || usdJpyPrice * 1.005,
        low: yfUsdJpy?.low || usdJpyPrice * 0.995,
        open: yfUsdJpy?.open || yfUsdJpy?.prevClose || usdJpyPrice,
      };

      this.extendedFxCache = result;
      setGlobalExchangeRates({
        usdBrl: result["usd-brl"].price,
        eurBrl: result["eur-brl"].price,
        gbpBrl: result["gbp-brl"].price,
      });

      return result;
    } catch (err: any) {
      console.warn("[QuotesService] Error in currency failover:", err?.message);
      return null;
    }
  }

  /**
   * 2. Fetch from BRAPI (brapi.dev) only when configured / not in cooldown
   */
  public async fetchBrapiQuotes(): Promise<Record<string, { price: number; changePct: number; high: number; low: number; volume?: number }> | null> {
    const now = Date.now();
    if (now < this.brapiCooldownUntil) return null;

    const token = process.env.BRAPI_TOKEN || process.env.VITE_BRAPI_TOKEN;
    if (!token) {
      this.brapiCooldownUntil = now + 600000;
      return null;
    }

    try {
      const tickers = "%5EBVSP,PETR4,VALE3,ITUB4,BBAS3,B3SA3,MGLU3,WEGE3,PRIO3,EMBJ3,EQTL3,TOTS3,CMIN3,CSNA3,ASAI3";
      const url = `https://brapi.dev/api/quote/${tickers}?token=${encodeURIComponent(token)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "Cache-Control": "no-cache", Accept: "application/json" },
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 429) {
          this.brapiCooldownUntil = now + 300000;
        }
        return null;
      }

      const data = await res.json();
      if (!data?.results || !Array.isArray(data.results)) return null;

      const result: Record<string, { price: number; changePct: number; high: number; low: number; volume?: number }> = {};
      for (const item of data.results) {
        if (!item?.symbol) continue;
        const sym = item.symbol.toUpperCase();
        let id = sym.toLowerCase();
        if (sym === "^BVSP" || sym === "%5EBVSP") id = "ibovespa";
        if (sym === "EMBJ3") id = "embra3";
        if (sym === "ASAI3") id = "crfb3";
        if (sym === "EQTL3") id = "sula11";
        if (sym === "TOTS3") id = "totv3";
        const price = Number(item.regularMarketPrice || 0);
        const changePct = Number(item.regularMarketChangePercent || 0);
        const high = Number(item.regularMarketDayHigh || price * 1.01);
        const low = Number(item.regularMarketDayLow || price * 0.99);
        if (price > 0) {
          result[id] = { price, changePct, high, low, volume: item.regularMarketVolume };
        }
      }
      return Object.keys(result).length > 0 ? result : null;
    } catch {
      return null;
    }
  }

  /**
   * 3. Fetch from HG Brasil Finance (Public Real-Time IBOVESPA, NASDAQ, DOWJONES, CAC, NIKKEI, Currencies)
   */
  public async fetchHGBrasilQuotes(): Promise<{
    ibovespa?: { price: number; variation: number };
    nasdaq?: { price: number; variation: number };
    dowjones?: { price: number; variation: number };
    cac?: { price: number; variation: number };
    nikkei?: { price: number; variation: number };
    currencies?: Record<string, { buy: number; variation: number }>;
  } | null> {
    const now = Date.now();
    if (this.hgCache.data && now - this.hgCache.timestamp < 90000) {
      return this.hgCache.data;
    }
    if (now < this.hgCooldownUntil && this.hgCache.data) {
      return this.hgCache.data;
    }

    let timeoutId: any = null;
    try {
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(`https://api.hgbrasil.com/finance?format=json&t=${now}`, {
        signal: controller.signal,
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        if (res.status === 429 || res.status === 403) {
          this.hgCooldownUntil = now + 120000;
        }
        return this.hgCache.data;
      }

      const json = await res.json();
      const stocks = json?.results?.stocks;
      const currencies = json?.results?.currencies;

      const result = {
        ibovespa: stocks?.IBOVESPA ? { price: Number(stocks.IBOVESPA.points), variation: Number(stocks.IBOVESPA.variation || 0) } : undefined,
        nasdaq: stocks?.NASDAQ ? { price: Number(stocks.NASDAQ.points), variation: Number(stocks.NASDAQ.variation || 0) } : undefined,
        dowjones: stocks?.DOWJONES ? { price: Number(stocks.DOWJONES.points), variation: Number(stocks.DOWJONES.variation || 0) } : undefined,
        cac: stocks?.CAC ? { price: Number(stocks.CAC.points), variation: Number(stocks.CAC.variation || 0) } : undefined,
        nikkei: stocks?.NIKKEI ? { price: Number(stocks.NIKKEI.points), variation: Number(stocks.NIKKEI.variation || 0) } : undefined,
        currencies: currencies || {},
      };

      this.hgCache = { timestamp: now, data: result };
      return result;
    } catch {
      if (timeoutId) clearTimeout(timeoutId);
      this.hgCooldownUntil = now + 45000;
      return this.hgCache.data || null;
    }
  }

  /**
   * 4. Fetch from CoinGecko + Kraken fallback for 24/7 crypto rates in USD and BRL
   */
  public async fetchCryptoRates(): Promise<Record<string, CryptoRateEntry> | null> {
    const now = Date.now();
    if (this.cryptoCache.data && now - this.cryptoCache.timestamp < 45000) {
      return this.cryptoCache.data;
    }

    if (now >= this.cryptoCooldownUntil) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const url = `https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple,dogecoin,cardano,avalanche-2,chainlink&vs_currencies=usd,brl&include_24hr_change=true&t=${now}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { "Cache-Control": "no-cache", Accept: "application/json" },
        });
        clearTimeout(timeoutId);

        if (res.status === 429) {
          this.cryptoCooldownUntil = now + 120000;
        } else if (res.ok) {
          const data = await res.json();
          const mapped: Record<string, CryptoRateEntry> = {};
          const add = (id: string, cgKey: string) => {
            const entry = data?.[cgKey];
            if (entry?.usd > 0) {
              mapped[id] = {
                price: Number(entry.usd),
                brlPrice: entry.brl ? Number(entry.brl) : undefined,
                change24h: Number(entry.usd_24h_change || 0),
                brlChange24h: entry.brl_24h_change !== undefined ? Number(entry.brl_24h_change) : undefined,
              };
            }
          };
          add("bitcoin", "bitcoin");
          add("ether", "ethereum");
          add("solana", "solana");
          add("bnb", "binancecoin");
          add("xrp", "ripple");
          add("dogecoin", "dogecoin");
          add("ada", "cardano");
          add("avax", "avalanche-2");
          add("link", "chainlink");

          if (Object.keys(mapped).length > 0) {
            this.cryptoCache = { timestamp: now, data: mapped };
            return mapped;
          }
        }
      } catch {
        // Fallback to Kraken below
      }
    }

    // Fallback to Kraken Public Ticker API
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const kRes = await fetch("https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD,SOLUSD,XRPUSD,ADAUSD,AVAXUSD,LINKUSD,DOGEUSD", {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (kRes.ok) {
        const kJson = await kRes.json();
        const r = kJson?.result || {};
        const parseKraken = (keys: string[]) => {
          for (const k of keys) {
            if (r[k]?.c?.[0]) {
              const price = Number(r[k].c[0]);
              const open = Number(r[k].o || price);
              const change24h = open > 0 ? ((price - open) / open) * 100 : 0;
              return { price, change24h };
            }
          }
          return null;
        };
        const out: Record<string, CryptoRateEntry> = {};
        const pairs: Array<[string, string[]]> = [
          ["bitcoin", ["XXBTZUSD", "XBTUSD"]],
          ["ether", ["XETHZUSD", "ETHUSD"]],
          ["solana", ["SOLUSD"]],
          ["xrp", ["XXRPZUSD", "XRPUSD"]],
          ["ada", ["ADAUSD"]],
          ["avax", ["AVAXUSD"]],
          ["link", ["LINKUSD"]],
          ["dogecoin", ["XDGUSD", "DOGEUSD"]],
        ];
        for (const [id, keys] of pairs) {
          const item = parseKraken(keys);
          if (item && item.price > 0) out[id] = item;
        }
        if (Object.keys(out).length > 0) {
          this.cryptoCache = { timestamp: now, data: out };
          return out;
        }
      }
    } catch {
      // ignore
    }

    return this.cryptoCache.data;
  }

  /**
   * 5. Fetch from Yahoo Finance Chart API with timeout & resilience
   */
  public async fetchYahooQuote(symbol: string): Promise<{
    price: number;
    prevClose: number;
    open?: number;
    high?: number;
    low?: number;
    high52?: number;
    low52?: number;
    volume?: number;
    sparkline: number[];
  } | null> {
    try {
      const timestamp = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=15m&t=${timestamp}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "application/json",
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      });

      clearTimeout(timeoutId);
      if (!res.ok) return null;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result) return null;

      const meta = result.meta;
      const quote = result.indicators?.quote?.[0];
      const closes: number[] = (quote?.close || []).filter((v: any) => typeof v === "number" && !isNaN(v));

      const price = Number(meta?.regularMarketPrice || (closes.length > 0 ? closes[closes.length - 1] : 0));
      if (!price || price <= 0) return null;

      const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose || price);
      const sparkline = closes.length >= 6 ? closes.slice(-12) : [prevClose, (prevClose + price) / 2, price];

      return {
        price,
        prevClose,
        open: meta?.regularMarketOpen,
        high: meta?.regularMarketDayHigh,
        low: meta?.regularMarketDayLow,
        high52: meta?.fiftyTwoWeekHigh,
        low52: meta?.fiftyTwoWeekLow,
        volume: meta?.regularMarketVolume,
        sparkline,
      };
    } catch {
      return null;
    }
  }

  /**
   * 6. Fetch from Finnhub API (with 401/429 circuit breaker)
   */
  public async fetchFinnhubQuote(symbol: string): Promise<{
    price: number;
    prevClose: number;
    open: number;
    high: number;
    low: number;
    change: number;
    changePercent: number;
  } | null> {
    const now = Date.now();
    if (now < this.finnhubCooldownUntil) return null;

    try {
      const apiKey = process.env.FINNHUB_API_KEY || "dbfsnl9r01qiahublh30dbfsnl9r01qiahublh3g";
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${apiKey}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      clearTimeout(timeoutId);

      if (res.status === 401 || res.status === 403 || res.status === 429) {
        this.finnhubCooldownUntil = now + 300000;
        return null;
      }
      if (!res.ok) return null;

      const data = await res.json();
      if (!data || (data.c === 0 && data.pc === 0 && data.h === 0)) return null;

      return {
        price: data.c,
        prevClose: data.pc || data.c,
        open: data.o || data.c,
        high: data.h || data.c,
        low: data.l || data.c,
        change: data.d,
        changePercent: data.dp,
      };
    } catch {
      return null;
    }
  }

  /**
   * 7. Fetch from Financial Modeling Prep (with 401/429 circuit breaker)
   */
  public async fetchFMPQuote(symbol: string): Promise<{
    price: number;
    prevClose: number;
    open: number;
    high: number;
    low: number;
    change: number;
    changePercent: number;
    volume?: number;
    yearHigh?: number;
    yearLow?: number;
  } | null> {
    const now = Date.now();
    if (now < this.fmpCooldownUntil) return null;

    try {
      const apiKey = process.env.FMP_API_KEY || "GJaGtHdggEtpz6erXjYrSNchdFk8FJwm";
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const url = `https://financialmodelingprep.com/stable/quote?symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      clearTimeout(timeoutId);

      if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 429) {
        this.fmpCooldownUntil = now + 300000;
        return null;
      }
      if (!res.ok) return null;

      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) return null;

      const q = data[0];
      if (!q || typeof q.price !== "number" || q.price <= 0) return null;

      return {
        price: q.price,
        prevClose: q.previousClose || (q.change ? q.price - q.change : q.price),
        open: q.open || q.price,
        high: q.dayHigh || q.price,
        low: q.dayLow || q.price,
        change: q.change || 0,
        changePercent: q.changePercentage || 0,
        volume: q.volume,
        yearHigh: q.yearHigh,
        yearLow: q.yearLow,
      };
    } catch {
      return null;
    }
  }

  /**
   * Master Update: Refreshes all tracked quotes in parallel batches
   */
  public async updateAllQuotes(forceRefresh = false): Promise<Record<string, LiveQuote>> {
    const now = Date.now();

    if (!forceRefresh && this.cache.timestamp > 0 && now - this.cache.timestamp < 10000 && Object.keys(this.cache.data).length > 0) {
      return this.cache.data;
    }

    if (this.isFetching && Object.keys(this.cache.data).length > 0) {
      return this.cache.data;
    }

    this.isFetching = true;

    try {
      const [fxData, brapiData, hgData, cryptoData] = await Promise.all([
        this.fetchAwesomeApiQuotes().catch(() => null),
        this.fetchBrapiQuotes().catch(() => null),
        this.fetchHGBrasilQuotes().catch(() => null),
        this.fetchCryptoRates().catch(() => null),
      ]);

      const entries = Object.entries(ASSET_REGISTRY);
      const updatedQuotes: Record<string, LiveQuote> = {};

      const chunkSize = 12;
      for (let i = 0; i < entries.length; i += chunkSize) {
        const chunk = entries.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map(async ([id, reg]) => {
            try {
              let price = reg.basePrice;
              let prevClose = reg.basePrice;
              let sparkline: number[] = [reg.basePrice * 0.995, reg.basePrice * 1.002, reg.basePrice];
              let open = reg.basePrice;
              let high = reg.basePrice * 1.01;
              let low = reg.basePrice * 0.99;
              let high52 = reg.basePrice * 1.25;
              let low52 = reg.basePrice * 0.8;
              let volumeStr: string | undefined = undefined;
              let dataSource = "default";

              // 1. FX assets: use fxData (Yahoo FX + AwesomeAPI + OpenER + Frankfurter)
              if (reg.type === "fx" && fxData && fxData[id] && fxData[id].price > 0) {
                const aData = fxData[id];
                price = aData.price;
                const changePct = aData.changePct;
                prevClose = aData.open || (changePct !== 0 ? price / (1 + changePct / 100) : price);
                open = prevClose;
                high = aData.high || Math.max(price, prevClose);
                low = aData.low || Math.min(price, prevClose);
                sparkline = [prevClose, (prevClose + price) / 2, price];
                dataSource = "fx-live";
              }
              // 2. Crypto assets: CoinGecko / Kraken first, Yahoo fallback
              else if (reg.type === "crypto" && cryptoData && cryptoData[id] && cryptoData[id].price > 0) {
                const cInfo = cryptoData[id];
                price = cInfo.price;
                const pct = cInfo.change24h;
                prevClose = pct !== 0 ? price / (1 + pct / 100) : price;
                open = prevClose;
                sparkline = [prevClose, (prevClose + price) / 2, price];
                high = Math.max(price, prevClose) * 1.02;
                low = Math.min(price, prevClose) * 0.98;
                dataSource = "coingecko";
              }
              // 3. US Stocks: try Finnhub/FMP if active, otherwise Yahoo Finance
              else if (reg.category === "EUA" && !reg.symbol.startsWith("^")) {
                const finnhubData = await this.fetchFinnhubQuote(reg.symbol);
                const fmpData = !finnhubData ? await this.fetchFMPQuote(reg.symbol) : null;

                if (finnhubData && finnhubData.price > 0) {
                  price = finnhubData.price;
                  prevClose = finnhubData.prevClose || price;
                  open = finnhubData.open || prevClose;
                  high = finnhubData.high || Math.max(price, prevClose);
                  low = finnhubData.low || Math.min(price, prevClose);
                  sparkline = [prevClose, (prevClose + price) / 2, price];
                  dataSource = "finnhub";
                } else if (fmpData && fmpData.price > 0) {
                  price = fmpData.price;
                  prevClose = fmpData.prevClose || price;
                  open = fmpData.open || prevClose;
                  high = fmpData.high || Math.max(price, prevClose);
                  low = fmpData.low || Math.min(price, prevClose);
                  high52 = fmpData.yearHigh || price * 1.25;
                  low52 = fmpData.yearLow || price * 0.75;
                  if (fmpData.volume) volumeStr = `US$ ${(fmpData.volume / 1000000).toFixed(1)} Mi`;
                  sparkline = [prevClose, (prevClose + price) / 2, price];
                  dataSource = "fmp";
                } else {
                  const yfData = await this.fetchYahooQuote(reg.symbol);
                  if (yfData && yfData.price > 0) {
                    price = yfData.price;
                    prevClose = yfData.prevClose || price;
                    sparkline = yfData.sparkline;
                    open = yfData.open || prevClose;
                    high = yfData.high || Math.max(price, prevClose);
                    low = yfData.low || Math.min(price, prevClose);
                    high52 = yfData.high52 || price * 1.2;
                    low52 = yfData.low52 || price * 0.8;
                    if (yfData.volume) volumeStr = `US$ ${(yfData.volume / 1000000).toFixed(1)} Mi`;
                    dataSource = "yahoofinance";
                  }
                }
              }
              // 4. B3 stocks from BRAPI if active
              else if (brapiData && brapiData[id]) {
                const bData = brapiData[id];
                price = bData.price;
                const changePct = bData.changePct;
                prevClose = changePct !== 0 ? price / (1 + changePct / 100) : price;
                open = prevClose;
                high = bData.high || Math.max(price, prevClose);
                low = bData.low || Math.min(price, prevClose);
                sparkline = [prevClose, (prevClose + price) / 2, price];
                if (bData.volume) volumeStr = `R$ ${(bData.volume / 1000000).toFixed(1)} Mi`;
                dataSource = "brapi";
              }
              // 5. All remaining Indices, B3 stocks, Futures -> Yahoo Finance primary
              else {
                const yfData = await this.fetchYahooQuote(reg.symbol);
                if (yfData && yfData.price > 0) {
                  price = yfData.price;
                  prevClose = yfData.prevClose || price;
                  sparkline = yfData.sparkline;
                  open = yfData.open || prevClose;
                  high = yfData.high || Math.max(price, prevClose);
                  low = yfData.low || Math.min(price, prevClose);
                  high52 = yfData.high52 || price * 1.2;
                  low52 = yfData.low52 || price * 0.8;
                  if (yfData.volume) {
                    volumeStr = reg.currency === "BRL"
                      ? `R$ ${(yfData.volume / 1000000).toFixed(1)} Mi`
                      : `US$ ${(yfData.volume / 1000000).toFixed(1)} Mi`;
                  }
                  dataSource = "yahoofinance";
                } else if (id === "ibovespa" && hgData?.ibovespa?.price) {
                  price = hgData.ibovespa.price;
                  const varPct = hgData.ibovespa.variation;
                  prevClose = price / (1 + varPct / 100);
                  open = prevClose;
                  sparkline = [prevClose * 0.998, (prevClose + price) / 2, price];
                  high = Math.max(price, prevClose) * 1.008;
                  low = Math.min(price, prevClose) * 0.992;
                  volumeStr = "R$ 28,4 Bi";
                  dataSource = "hgbrasil";
                } else if (id === "nasdaq" && hgData?.nasdaq?.price) {
                  price = hgData.nasdaq.price;
                  prevClose = price / (1 + hgData.nasdaq.variation / 100);
                  open = prevClose;
                  dataSource = "hgbrasil";
                } else if (id === "dow-jones" && hgData?.dowjones?.price) {
                  price = hgData.dowjones.price;
                  prevClose = price / (1 + hgData.dowjones.variation / 100);
                  open = prevClose;
                  dataSource = "hgbrasil";
                } else if (id === "cac-40" && hgData?.cac?.price) {
                  price = hgData.cac.price;
                  prevClose = price / (1 + hgData.cac.variation / 100);
                  open = prevClose;
                  dataSource = "hgbrasil";
                } else if (id === "nikkei-225" && hgData?.nikkei?.price) {
                  price = hgData.nikkei.price;
                  prevClose = price / (1 + hgData.nikkei.variation / 100);
                  open = prevClose;
                  dataSource = "hgbrasil";
                } else if (this.cache.data[id]) {
                  const prevItem = this.cache.data[id];
                  price = prevItem.price;
                  prevClose = prevItem.open || prevItem.price;
                  open = prevClose;
                  sparkline = prevItem.sparkline;
                  dataSource = "cached";
                }
              }

              const change = price - prevClose;
              const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;
              const decimals = price < 10 ? 4 : 2;

              updatedQuotes[id] = {
                id,
                ticker: reg.ticker,
                name: reg.name,
                price: Number(price.toFixed(decimals)),
                change: Number(change.toFixed(decimals)),
                changePercent: Number(changePercent.toFixed(2)),
                currency: reg.currency,
                exchange: reg.exchange,
                category: reg.category,
                sparkline: sparkline.map((v) => Number(v.toFixed(decimals))),
                open: Number(open.toFixed(decimals)),
                high: Number(high.toFixed(decimals)),
                low: Number(low.toFixed(decimals)),
                high52w: Number((high52 || price * 1.2).toFixed(decimals)),
                low52w: Number((low52 || price * 0.8).toFixed(decimals)),
                volume: volumeStr,
                lastUpdated: new Date().toISOString(),
                source: dataSource,
              };
            } catch (err: any) {
              console.warn(`[QuotesService] Error processing quote for ${id}:`, err?.message || err);
            }
          })
        );
      }

      // Compute & expose BTC/BRL and ETH/BRL directly inside cache for downstream consumers
      const usdBrlLive = updatedQuotes["usd-brl"]?.price || ASSET_REGISTRY["usd-brl"].basePrice;
      const btcQuote = updatedQuotes["bitcoin"];
      const ethQuote = updatedQuotes["ether"];

      if (btcQuote) {
        const cgBtc = cryptoData?.bitcoin;
        const btcBrlPrice = cgBtc?.brlPrice || Number((btcQuote.price * usdBrlLive).toFixed(2));
        const btcBrlPct = cgBtc?.brlChange24h ?? btcQuote.changePercent;
        const btcBrlPrev = btcBrlPct !== 0 ? btcBrlPrice / (1 + btcBrlPct / 100) : btcBrlPrice;
        updatedQuotes["btc-brl"] = {
          id: "btc-brl",
          ticker: "BTC/BRL",
          name: "Bitcoin em Reais",
          price: Number(btcBrlPrice.toFixed(2)),
          change: Number((btcBrlPrice - btcBrlPrev).toFixed(2)),
          changePercent: Number(btcBrlPct.toFixed(2)),
          currency: "BRL",
          exchange: "Mercado Spot Cripto",
          category: "Criptomoedas",
          sparkline: [btcBrlPrev, (btcBrlPrev + btcBrlPrice) / 2, btcBrlPrice],
          open: Number(btcBrlPrev.toFixed(2)),
          high: Number((btcBrlPrice * 1.02).toFixed(2)),
          low: Number((btcBrlPrice * 0.98).toFixed(2)),
          lastUpdated: new Date().toISOString(),
          source: btcQuote.source,
        };
      }

      if (ethQuote) {
        const cgEth = cryptoData?.ether;
        const ethBrlPrice = cgEth?.brlPrice || Number((ethQuote.price * usdBrlLive).toFixed(2));
        const ethBrlPct = cgEth?.brlChange24h ?? ethQuote.changePercent;
        const ethBrlPrev = ethBrlPct !== 0 ? ethBrlPrice / (1 + ethBrlPct / 100) : ethBrlPrice;
        updatedQuotes["eth-brl"] = {
          id: "eth-brl",
          ticker: "ETH/BRL",
          name: "Ethereum em Reais",
          price: Number(ethBrlPrice.toFixed(2)),
          change: Number((ethBrlPrice - ethBrlPrev).toFixed(2)),
          changePercent: Number(ethBrlPct.toFixed(2)),
          currency: "BRL",
          exchange: "Mercado Spot Cripto",
          category: "Criptomoedas",
          sparkline: [ethBrlPrev, (ethBrlPrev + ethBrlPrice) / 2, ethBrlPrice],
          open: Number(ethBrlPrev.toFixed(2)),
          high: Number((ethBrlPrice * 1.02).toFixed(2)),
          low: Number((ethBrlPrice * 0.98).toFixed(2)),
          lastUpdated: new Date().toISOString(),
          source: ethQuote.source,
        };
      }

      if (updatedQuotes["usd-brl"]?.price) {
        setGlobalExchangeRates({
          usdBrl: updatedQuotes["usd-brl"].price,
          eurBrl: updatedQuotes["eur-brl"]?.price || updatedQuotes["usd-brl"].price * 1.097,
          gbpBrl: updatedQuotes["gbp-brl"]?.price || updatedQuotes["usd-brl"].price * 1.31,
        });
      }

      this.cache = {
        timestamp: Date.now(),
        data: updatedQuotes,
      };

      return this.cache.data;
    } catch (error: any) {
      console.error("[QuotesService] Fatal error updating quotes:", error?.message || error);
      return this.cache.data;
    } finally {
      this.isFetching = false;
    }
  }

  private startBackgroundPoller() {
    if (this.backgroundIntervalId) return;

    this.updateAllQuotes(true).catch((err) => {
      console.warn("[QuotesService] Initial background quote fetch:", err?.message);
    });

    this.backgroundIntervalId = setInterval(() => {
      this.updateAllQuotes(true).catch((err) => {
        console.warn("[QuotesService] Periodic background quote fetch:", err?.message);
      });
    }, 20000);

    if (this.backgroundIntervalId?.unref) {
      this.backgroundIntervalId.unref();
    }
  }

  public async getQuotes(): Promise<Record<string, LiveQuote>> {
    return this.updateAllQuotes(false);
  }

  public resolveSymbolToId(symbol: string): string {
    const sym = symbol.trim().toUpperCase();

    if (sym.includes("BTCUSDT") || sym === "BTC" || sym === "BTCUSD") return "bitcoin";
    if (sym.includes("ETHUSDT") || sym === "ETH" || sym === "ETHUSD") return "ether";
    if (sym.includes("SOLUSDT") || sym === "SOL" || sym === "SOLUSD") return "solana";
    if (sym.includes("BNBUSDT") || sym === "BNB") return "bnb";
    if (sym.includes("XRPUSDT") || sym === "XRP") return "xrp";
    if (sym.includes("DOGEUSDT") || sym === "DOGE") return "dogecoin";

    if (sym === "SPY" || sym === "SP500" || sym === "S&P 500") return "sp-500";
    if (sym === "QQQ" || sym === "NASDAQ") return "nasdaq";
    if (sym === "DIA" || sym === "DOW" || sym === "DOW JONES") return "dow-jones";
    if (sym === "IWM" || sym === "RUSSELL") return "russell-2000";
    if (sym === "EWZ" || sym === "IBOV" || sym === "IBOVESPA") return "ibovespa";
    if (sym === "GLD" || sym === "GOLD" || sym === "GC=F") return "ouro-futuro";
    if (sym === "USO" || sym === "BRENT" || sym === "BZ=F") return "petroleo-brent";

    const foundEntry = Object.entries(ASSET_REGISTRY).find(
      ([, reg]) =>
        reg.ticker.toUpperCase() === sym ||
        reg.symbol.toUpperCase() === sym ||
        reg.ticker.replace(/[^A-Z0-9]/g, "").toUpperCase() === sym.replace(/[^A-Z0-9]/g, "")
    );
    if (foundEntry) return foundEntry[0];

    return symbol.toLowerCase();
  }

  public updateQuotePrice(
    symbol: string,
    newPrice: number,
    volume?: number,
    _timestamp?: number
  ): LiveQuote | null {
    if (typeof newPrice !== "number" || isNaN(newPrice) || newPrice <= 0) return null;

    const id = this.resolveSymbolToId(symbol);
    const reg = ASSET_REGISTRY[id];

    let current = this.cache.data[id];
    if (!current) {
      const basePrice = reg ? reg.basePrice : newPrice;
      current = {
        id,
        ticker: reg ? reg.ticker : symbol.toUpperCase(),
        name: reg ? reg.name : symbol.toUpperCase(),
        price: basePrice,
        change: 0,
        changePercent: 0,
        currency: reg ? reg.currency : "USD",
        exchange: reg ? reg.exchange : "Finnhub Live",
        category: reg ? reg.category : "Ações Globais",
        sparkline: [basePrice * 0.99, basePrice, basePrice],
        high52w: basePrice * 1.15,
        low52w: basePrice * 0.85,
        open: basePrice,
        high: basePrice,
        low: basePrice,
        volume: volume ? String(volume) : "50.000.000",
        lastUpdated: new Date().toISOString(),
        source: "finnhub-webhook",
      };
      this.cache.data[id] = current;
    }

    const prevClose = current.open || current.price;
    const change = newPrice - prevClose;
    const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;
    const decimals = newPrice < 10 ? 4 : 2;

    const updatedSparkline = current.sparkline && current.sparkline.length > 0
      ? [...current.sparkline.slice(-14), newPrice]
      : [newPrice];

    const updatedQuote: LiveQuote = {
      ...current,
      price: Number(newPrice.toFixed(decimals)),
      change: Number(change.toFixed(decimals)),
      changePercent: Number(changePercent.toFixed(2)),
      high: Math.max(current.high || newPrice, newPrice),
      low: Math.min(current.low || newPrice, newPrice),
      sparkline: updatedSparkline,
      volume: volume !== undefined ? String(volume) : current.volume,
      lastUpdated: new Date().toISOString(),
      source: "finnhub-webhook",
    };

    this.cache.data[id] = updatedQuote;

    const usdBrlRate = this.cache.data["usd-brl"]?.price || ASSET_REGISTRY["usd-brl"].basePrice;
    if (id === "bitcoin") {
      const btcBrlPrice = Number((newPrice * usdBrlRate).toFixed(2));
      const btcBrlCurrent = this.cache.data["btc-brl"];
      const btcBrlPrev = btcBrlCurrent?.open || btcBrlPrice;
      const btcBrlChange = btcBrlPrice - btcBrlPrev;
      this.cache.data["btc-brl"] = {
        ...(btcBrlCurrent || updatedQuote),
        id: "btc-brl",
        ticker: "BTC/BRL",
        name: "Bitcoin em Reais",
        price: btcBrlPrice,
        change: Number(btcBrlChange.toFixed(2)),
        changePercent: Number(changePercent.toFixed(2)),
        currency: "BRL",
        lastUpdated: new Date().toISOString(),
        source: "finnhub-webhook",
      };
    } else if (id === "ether") {
      const ethBrlPrice = Number((newPrice * usdBrlRate).toFixed(2));
      const ethBrlCurrent = this.cache.data["eth-brl"];
      const ethBrlPrev = ethBrlCurrent?.open || ethBrlPrice;
      const ethBrlChange = ethBrlPrice - ethBrlPrev;
      this.cache.data["eth-brl"] = {
        ...(ethBrlCurrent || updatedQuote),
        id: "eth-brl",
        ticker: "ETH/BRL",
        name: "Ethereum em Reais",
        price: ethBrlPrice,
        change: Number(ethBrlChange.toFixed(2)),
        changePercent: Number(changePercent.toFixed(2)),
        currency: "BRL",
        lastUpdated: new Date().toISOString(),
        source: "finnhub-webhook",
      };
    }

    return updatedQuote;
  }

  public updateMultipleQuotes(
    trades: Array<{ symbol: string; price: number; volume?: number; timestamp?: number }>
  ): LiveQuote[] {
    const updatedList: LiveQuote[] = [];
    for (const trade of trades) {
      if (trade.symbol && typeof trade.price === "number") {
        const quote = this.updateQuotePrice(trade.symbol, trade.price, trade.volume, trade.timestamp);
        if (quote) {
          updatedList.push(quote);
        }
      }
    }
    return updatedList;
  }
}

export const quotesService = new QuotesService();
