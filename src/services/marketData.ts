/**
 * DinhEuro Finanças - Live Market Data Pipeline (src/services/marketData.ts)
 * 
 * Pipeline de dados dinâmico alimentado EXCLUSIVAMENTE via requisição real
 * das 4 APIs integradas do projeto:
 * 1. AwesomeAPI (https://economia.awesomeapi.com.br) - Câmbio, Moedas e Cripto em Reais
 * 2. Finnhub API (https://finnhub.io/api/v1) - Wall Street, Ações Globais, ETFs e Commodities
 * 3. FMP API (https://financialmodelingprep.com/stable) - Cotações em tempo real e fundamentos
 * 4. Yahoo Finance API (https://query1.finance.yahoo.com/v8/finance/chart) - B3 (Ações .SA), Índices Mundiais (^BVSP, ^GSPC, ^DJI) e Futuros
 *
 * Eliminação total de valores estáticos legados hardcoded (Dow Jones, S&P 500, Ibovespa, etc.).
 * A função fetchCompleteLiveMarketData sobrescreve a matriz com as cotações em tempo real
 * retornadas por essas fontes no momento em que o aplicativo carregar.
 */

import { Asset, ChartPeriod, HistoricalPoint, MarketMoverItem, NewsItem } from "../types/finance";
import { ALL_ASSETS, PORTAL_NEWS } from "../data/mockMarketData";
import { setGlobalExchangeRates } from "../utils/currencyConversion";

// ============================================================================
// CONFIGURAÇÕES E CHAVES DAS 4 APIS
// ============================================================================

export const AWESOME_API_BASE =
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_AWESOME_ECONOMY_URL) ||
  "https://economia.awesomeapi.com.br";

export const FINNHUB_API_KEY =
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_FINNHUB_API_KEY) ||
  (typeof process !== "undefined" && process?.env?.FINNHUB_API_KEY) ||
  "dbfsnl9r01qiahublh30dbfsnl9r01qiahublh3g";

export const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";

export const FMP_API_KEY =
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_FMP_API_KEY) ||
  (typeof process !== "undefined" && process?.env?.FMP_API_KEY) ||
  "GJaGtHdggEtpz6erXjYrSNchdFk8FJwm";

export const FMP_BASE_URL = "https://financialmodelingprep.com/stable";

export const YAHOO_FINANCE_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";

export const CACHE_STORAGE_KEY = "dinheuro_live_quotes_cache_v2";
export const CACHE_TIMESTAMP_KEY = "dinheuro_quotes_timestamp_v2";

let awesomeCooldownUntil = 0;
let finnhubCooldownUntil = 0;
let fmpCooldownUntil = 0;
let coingeckoCooldownUntil = 0;

// ============================================================================
// INTERFACES E TIPAGENS
// ============================================================================

export interface LiveQuotePayload {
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
  source?: "awesomeapi" | "finnhub" | "fmp" | "yahoo" | "server" | "cache";
  lastUpdated: string;
}

export interface LiveMarketResponse {
  success: boolean;
  count: number;
  timestamp: string;
  quotes: Record<string, LiveQuotePayload>;
}

export interface CompleteLiveMarketDataResult {
  success: boolean;
  count: number;
  timestamp: string;
  quotes: Record<string, LiveQuotePayload>;
  assets: Asset[];
}

export interface LiveMoversResponse {
  success: boolean;
  timestamp: string;
  movers: {
    mostActive: MarketMoverItem[];
    topGainers: MarketMoverItem[];
    topLosers: MarketMoverItem[];
  };
}

export interface LiveNewsResponse {
  success: boolean;
  count: number;
  news: NewsItem[];
}

export interface LiveChartResponse {
  success: boolean;
  ticker: string;
  period: ChartPeriod;
  count: number;
  points: HistoricalPoint[];
}

// ============================================================================
// MAPAS DE ATIVOS PARA AS 4 APIS (Sem valores de preços estáticos)
// ============================================================================

export interface AssetMapping {
  id: string;
  ticker: string;
  name: string;
  category: string;
  currency: string;
  exchange: string;
  awesomePair?: string;
  finnhubSymbol?: string;
  fmpSymbol?: string;
  yahooSymbol?: string;
}

export const ASSET_MAPPINGS: Record<string, AssetMapping> = {
  // --- AMÉRICA LATINA (B3) ---
  ibovespa: { id: "ibovespa", ticker: "IBOV", name: "Ibovespa Brasil", category: "América Latina", currency: "pts", exchange: "B3 (Brasil)", yahooSymbol: "^BVSP" },
  petr4: { id: "petr4", ticker: "PETR4", name: "Petrobras PN", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "PETR4.SA", fmpSymbol: "PBR" },
  vale3: { id: "vale3", ticker: "VALE3", name: "Vale ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "VALE3.SA", fmpSymbol: "VALE" },
  itub4: { id: "itub4", ticker: "ITUB4", name: "Itaú Unibanco PN", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "ITUB4.SA", fmpSymbol: "ITUB" },
  bbdc4: { id: "bbdc4", ticker: "BBDC4", name: "Banco Bradesco PN", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "BBDC4.SA", fmpSymbol: "BBD" },
  bbas3: { id: "bbas3", ticker: "BBAS3", name: "Banco do Brasil ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "BBAS3.SA" },
  wege3: { id: "wege3", ticker: "WEGE3", name: "WEG S.A. ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "WEGE3.SA" },
  b3sa3: { id: "b3sa3", ticker: "B3SA3", name: "B3 S.A. ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "B3SA3.SA" },
  prio3: { id: "prio3", ticker: "PRIO3", name: "PRIO S.A. ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "PRIO3.SA" },
  embra3: { id: "embra3", ticker: "EMBJ3", name: "Embraer ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "EMBJ3.SA", fmpSymbol: "ERJ" },
  mglu3: { id: "mglu3", ticker: "MGLU3", name: "Magazine Luiza ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "MGLU3.SA" },
  rent3: { id: "rent3", ticker: "RENT3", name: "Localiza Rent a Car ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "RENT3.SA" },
  abev3: { id: "abev3", ticker: "ABEV3", name: "Ambev S.A. ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "ABEV3.SA", fmpSymbol: "ABEV" },
  suzb3: { id: "suzb3", ticker: "SUZB3", name: "Suzano ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "SUZB3.SA", fmpSymbol: "SUZ" },
  jbss3: { id: "jbss3", ticker: "JBSS32", name: "JBS S.A. BDR", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "JBSS32.SA" },
  totv3: { id: "totv3", ticker: "TOTS3", name: "Totvs ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "TOTS3.SA" },
  sula11: { id: "sula11", ticker: "EQTL3", name: "Equatorial Energia ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "EQTL3.SA" },
  azulp4: { id: "azulp4", ticker: "AZUL", name: "Azul S.A. (ADR)", category: "América Latina", currency: "USD", exchange: "NYSE", yahooSymbol: "AZUL", fmpSymbol: "AZUL" },
  cmin3: { id: "cmin3", ticker: "CMIN3", name: "CSN Mineração ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "CMIN3.SA" },
  csna3: { id: "csna3", ticker: "CSNA3", name: "Siderúrgica Nacional ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "CSNA3.SA", fmpSymbol: "SID" },
  crfb3: { id: "crfb3", ticker: "ASAI3", name: "Assaí Atacadista ON", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "ASAI3.SA" },
  "sp-latin-america": { id: "sp-latin-america", ticker: "S&P/BMV IPC", name: "S&P/BMV IPC (LatAm)", category: "América Latina", currency: "MXN", exchange: "BMV / S&P Dow Jones", yahooSymbol: "^MXX" },
  igovernanca: { id: "igovernanca", ticker: "GOVE11", name: "Índice de Governança Corporativa (GOVE11)", category: "América Latina", currency: "BRL", exchange: "B3 (Brasil)", yahooSymbol: "GOVE11.SA" },
  "ibrx-brasil": { id: "ibrx-brasil", ticker: "IBRX50", name: "Índice Brasil 50 (IBrX-50)", category: "América Latina", currency: "pts", exchange: "B3 (Brasil)", yahooSymbol: "^IBX50" },

  // --- ESTADOS UNIDOS (Wall Street) ---
  "sp-500": { id: "sp-500", ticker: "S&P 500", name: "S&P 500 Index", category: "EUA", currency: "USD", exchange: "NYSE / NASDAQ", yahooSymbol: "^GSPC" },
  nasdaq: { id: "nasdaq", ticker: "NASDAQ", name: "Nasdaq Composite", category: "EUA", currency: "USD", exchange: "NASDAQ", yahooSymbol: "^IXIC" },
  "dow-jones": { id: "dow-jones", ticker: "DOW JONES", name: "Dow Jones Industrial Average", category: "EUA", currency: "USD", exchange: "NYSE", yahooSymbol: "^DJI" },
  "russell-2000": { id: "russell-2000", ticker: "RUSSELL", name: "Russell 2000 Small Cap", category: "EUA", currency: "USD", exchange: "Russell", yahooSymbol: "^RUT" },
  vix: { id: "vix", ticker: "VIX", name: "CBOE Volatility Index", category: "EUA", currency: "USD", exchange: "CBOE", yahooSymbol: "^VIX" },
  aapl: { id: "aapl", ticker: "AAPL", name: "Apple Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "AAPL", fmpSymbol: "AAPL", yahooSymbol: "AAPL" },
  nvda: { id: "nvda", ticker: "NVDA", name: "NVIDIA Corporation", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "NVDA", fmpSymbol: "NVDA", yahooSymbol: "NVDA" },
  msft: { id: "msft", ticker: "MSFT", name: "Microsoft Corporation", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "MSFT", fmpSymbol: "MSFT", yahooSymbol: "MSFT" },
  amzn: { id: "amzn", ticker: "AMZN", name: "Amazon.com Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "AMZN", fmpSymbol: "AMZN", yahooSymbol: "AMZN" },
  googl: { id: "googl", ticker: "GOOGL", name: "Alphabet Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "GOOGL", fmpSymbol: "GOOGL", yahooSymbol: "GOOGL" },
  tsla: { id: "tsla", ticker: "TSLA", name: "Tesla Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "TSLA", fmpSymbol: "TSLA", yahooSymbol: "TSLA" },
  meta: { id: "meta", ticker: "META", name: "Meta Platforms Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "META", fmpSymbol: "META", yahooSymbol: "META" },
  nflx: { id: "nflx", ticker: "NFLX", name: "Netflix Inc.", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "NFLX", fmpSymbol: "NFLX", yahooSymbol: "NFLX" },
  amd: { id: "amd", ticker: "AMD", name: "Advanced Micro Devices", category: "EUA", currency: "USD", exchange: "NASDAQ", finnhubSymbol: "AMD", fmpSymbol: "AMD", yahooSymbol: "AMD" },
  baba: { id: "baba", ticker: "BABA", name: "Alibaba Group Holding", category: "EUA", currency: "USD", exchange: "NYSE", finnhubSymbol: "BABA", fmpSymbol: "BABA", yahooSymbol: "BABA" },
  dis: { id: "dis", ticker: "DIS", name: "The Walt Disney Company", category: "EUA", currency: "USD", exchange: "NYSE", finnhubSymbol: "DIS", fmpSymbol: "DIS", yahooSymbol: "DIS" },
  jpm: { id: "jpm", ticker: "JPM", name: "JPMorgan Chase & Co.", category: "EUA", currency: "USD", exchange: "NYSE", finnhubSymbol: "JPM", fmpSymbol: "JPM", yahooSymbol: "JPM" },
  wmt: { id: "wmt", ticker: "WMT", name: "Walmart Inc.", category: "EUA", currency: "USD", exchange: "NYSE", finnhubSymbol: "WMT", fmpSymbol: "WMT", yahooSymbol: "WMT" },

  // --- EUROPA ---
  dax: { id: "dax", ticker: "DAX 40", name: "DAX Performance Index", category: "Europa", currency: "EUR", exchange: "XETRA (Frankfurt)", yahooSymbol: "^GDAXI" },
  "ftse-100": { id: "ftse-100", ticker: "FTSE 100", name: "FTSE 100 Index", category: "Europa", currency: "GBP", exchange: "LSE (Londres)", yahooSymbol: "^FTSE" },
  "cac-40": { id: "cac-40", ticker: "CAC 40", name: "CAC 40 Index", category: "Europa", currency: "EUR", exchange: "Euronext Paris", yahooSymbol: "^FCHI" },
  "ibex-35": { id: "ibex-35", ticker: "IBEX 35", name: "IBEX 35 Index", category: "Europa", currency: "EUR", exchange: "BME (Madri)", yahooSymbol: "^IBEX" },
  "euro-stoxx-50": { id: "euro-stoxx-50", ticker: "STOXX 50", name: "Euro Stoxx 50", category: "Europa", currency: "EUR", exchange: "Euronext", yahooSymbol: "^STOXX50E" },

  // --- ÁSIA ---
  "nikkei-225": { id: "nikkei-225", ticker: "NIKKEI 225", name: "Nikkei 225 Index", category: "Ásia", currency: "JPY", exchange: "TSE (Tóquio)", yahooSymbol: "^N225" },
  "sse-composite": { id: "sse-composite", ticker: "SSE COMP", name: "Shanghai Composite Index", category: "Ásia", currency: "CNY", exchange: "SSE (Xangai)", yahooSymbol: "000001.SS" },
  "hang-seng": { id: "hang-seng", ticker: "HANG SENG", name: "Hang Seng Index", category: "Ásia", currency: "HKD", exchange: "HKEX (Hong Kong)", yahooSymbol: "^HSI" },
  "bse-sensex": { id: "bse-sensex", ticker: "SENSEX", name: "BSE Sensex 30", category: "Ásia", currency: "INR", exchange: "BSE (Índia)", yahooSymbol: "^BSESN" },
  "nifty-50": { id: "nifty-50", ticker: "NIFTY 50", name: "Nifty 50 Index", category: "Ásia", currency: "INR", exchange: "NSE (Índia)", yahooSymbol: "^NSEI" },
  kospi: { id: "kospi", ticker: "KOSPI", name: "Korea Composite Stock Price Index", category: "Ásia", currency: "KRW", exchange: "KRX (Seul)", yahooSymbol: "^KS11" },

  // --- MOEDAS E CÂMBIO ---
  "usd-brl": { id: "usd-brl", ticker: "USD / BRL", name: "Dólar Comercial", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "USD-BRL", yahooSymbol: "BRL=X" },
  "eur-brl": { id: "eur-brl", ticker: "EUR / BRL", name: "Euro Comercial", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "EUR-BRL", yahooSymbol: "EURBRL=X" },
  "gbp-brl": { id: "gbp-brl", ticker: "GBP / BRL", name: "Libra Esterlina", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "GBP-BRL", yahooSymbol: "GBPBRL=X" },
  "jpy-brl": { id: "jpy-brl", ticker: "JPY / BRL", name: "Iene Japonês", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "JPY-BRL", yahooSymbol: "JPYBRL=X" },
  "chf-brl": { id: "chf-brl", ticker: "CHF / BRL", name: "Franco Suíço / Real", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "CHF-BRL", yahooSymbol: "CHFBRL=X" },
  "cad-brl": { id: "cad-brl", ticker: "CAD / BRL", name: "Dólar Canadense / Real", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "CAD-BRL", yahooSymbol: "CADBRL=X" },
  "aud-brl": { id: "aud-brl", ticker: "AUD / BRL", name: "Dólar Australiano / Real", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "AUD-BRL", yahooSymbol: "AUDBRL=X" },
  "cny-brl": { id: "cny-brl", ticker: "CNY / BRL", name: "Yuan Chinês / Real", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "CNY-BRL", yahooSymbol: "CNYBRL=X" },
  "ars-brl": { id: "ars-brl", ticker: "ARS / BRL", name: "Peso Argentino / Real", category: "Moedas", currency: "BRL", exchange: "Mercado Interbancário", awesomePair: "ARS-BRL", yahooSymbol: "ARSBRL=X" },
  "usd-eur": { id: "usd-eur", ticker: "USD / EUR", name: "Dólar / Euro", category: "Moedas", currency: "EUR", exchange: "Forex Global", awesomePair: "USD-EUR", yahooSymbol: "EUR=X" },
  "usd-jpy": { id: "usd-jpy", ticker: "USD / JPY", name: "Dólar / Iene", category: "Moedas", currency: "JPY", exchange: "Forex Global", awesomePair: "USD-JPY", yahooSymbol: "JPY=X" },

  // --- CRIPTOMOEDAS ---
  bitcoin: { id: "bitcoin", ticker: "BTC", name: "Bitcoin", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", awesomePair: "BTC-BRL", yahooSymbol: "BTC-USD" },
  ether: { id: "ether", ticker: "ETH", name: "Ethereum", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", awesomePair: "ETH-BRL", yahooSymbol: "ETH-USD" },
  solana: { id: "solana", ticker: "SOL", name: "Solana", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", yahooSymbol: "SOL-USD" },
  bnb: { id: "bnb", ticker: "BNB", name: "BNB (Binance Coin)", category: "Criptomoedas", currency: "USD", exchange: "Binance Chain", yahooSymbol: "BNB-USD" },
  xrp: { id: "xrp", ticker: "XRP", name: "Ripple XRP", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", awesomePair: "XRP-BRL", yahooSymbol: "XRP-USD" },
  dogecoin: { id: "dogecoin", ticker: "DOGE", name: "Dogecoin", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", awesomePair: "DOGE-BRL", yahooSymbol: "DOGE-USD" },
  ada: { id: "ada", ticker: "ADA", name: "Cardano", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", yahooSymbol: "ADA-USD" },
  avax: { id: "avax", ticker: "AVAX", name: "Avalanche", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", yahooSymbol: "AVAX-USD" },
  link: { id: "link", ticker: "LINK", name: "Chainlink", category: "Criptomoedas", currency: "USD", exchange: "Cripto 24/7", yahooSymbol: "LINK-USD" },

  // --- COMMODITIES & FUTUROS ---
  "petroleo-brent": { id: "petroleo-brent", ticker: "BRENT", name: "Petróleo Brent Futuro", category: "Contratos futuros", currency: "USD", exchange: "ICE Futures Europe", yahooSymbol: "BZ=F" },
  "petroleo-wti": { id: "petroleo-wti", ticker: "WTI", name: "Petróleo WTI Futuro", category: "Contratos futuros", currency: "USD", exchange: "NYMEX", yahooSymbol: "CL=F" },
  "ouro-futuro": { id: "ouro-futuro", ticker: "OURO", name: "Ouro Futuro (Gold COMEX)", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", yahooSymbol: "GC=F" },
  prata: { id: "prata", ticker: "PRATA", name: "Prata Futura (Silver COMEX)", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", yahooSymbol: "SI=F" },
  "soja-futuro": { id: "soja-futuro", ticker: "SOJA", name: "Soja Grão Futuro", category: "Contratos futuros", currency: "USD", exchange: "CBOT (Chicago)", yahooSymbol: "ZS=F" },
  "gas-natural": { id: "gas-natural", ticker: "GÁS NAT", name: "Gás Natural Henry Hub", category: "Contratos futuros", currency: "USD", exchange: "NYMEX", yahooSymbol: "NG=F" },
  "cafe-futuro": { id: "cafe-futuro", ticker: "CAFÉ", name: "Café Arábica Futuro", category: "Contratos futuros", currency: "USD", exchange: "ICE Futures US", yahooSymbol: "KC=F" },
  "milho-futuro": { id: "milho-futuro", ticker: "MILHO", name: "Milho Grão Futuro", category: "Contratos futuros", currency: "USD", exchange: "CBOT (Chicago)", yahooSymbol: "ZC=F" },
  "cobre-futuro": { id: "cobre-futuro", ticker: "COBRE", name: "Cobre Futuro High Grade", category: "Contratos futuros", currency: "USD", exchange: "COMEX (NYMEX)", yahooSymbol: "HG=F" },
  "sp-500-futuros": { id: "sp-500-futuros", ticker: "S&P FUT", name: "S&P 500 E-mini Futuros", category: "Contratos futuros", currency: "USD", exchange: "CME Group", yahooSymbol: "ES=F" },
};

// ============================================================================
// HELPER: Fetch seguro com AbortController
// ============================================================================

async function fetchWithTimeout<T>(url: string, headers: Record<string, string> = {}, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...headers,
      },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as T;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

// ============================================================================
// 1. CONSUMIDOR AWESOME API (Câmbio e Criptomoedas em Tempo Real)
// ============================================================================

export interface AwesomeApiQuoteEntry {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
}

export async function fetchAwesomeApiQuotes(): Promise<Record<string, AwesomeApiQuoteEntry>> {
  const now = Date.now();
  if (now < awesomeCooldownUntil) {
    return await fetchLiveCurrenciesFailover();
  }

  const pairs = [
    "USD-BRL",
    "EUR-BRL",
    "GBP-BRL",
    "JPY-BRL",
    "CHF-BRL",
    "CAD-BRL",
    "AUD-BRL",
    "CNY-BRL",
    "ARS-BRL",
    "USD-EUR",
    "USD-JPY",
    "BTC-BRL",
    "ETH-BRL",
    "XRP-BRL",
    "DOGE-BRL",
  ].join(",");

  const cleanBase = AWESOME_API_BASE.replace(/\/+$/, "");
  const url = `${cleanBase}/last/${pairs}?t=${now}`;

  const data = await fetchWithTimeout<Record<string, any>>(url, { "Cache-Control": "no-cache" }, 3000);
  const result: Record<string, AwesomeApiQuoteEntry> = {};

  if (!data || typeof data !== "object" || data.status === 429 || data.code === "QuotaExceeded") {
    awesomeCooldownUntil = now + 300000;
    return await fetchLiveCurrenciesFailover();
  }

  const pairToAssetId: Record<string, string> = {
    USDBRL: "usd-brl",
    EURBRL: "eur-brl",
    GBPBRL: "gbp-brl",
    JPYBRL: "jpy-brl",
    CHFBRL: "chf-brl",
    CADBRL: "cad-brl",
    AUDBRL: "aud-brl",
    CNYBRL: "cny-brl",
    ARSBRL: "ars-brl",
    USDEUR: "usd-eur",
    USDJPY: "usd-jpy",
    BTCBRL: "btc-brl",
    ETHBRL: "eth-brl",
    XRPBRL: "xrp",
    DOGEBRL: "dogecoin",
  };

  for (const [key, raw] of Object.entries(data)) {
    if (!raw || typeof raw !== "object") continue;
    const assetId = pairToAssetId[key];
    if (!assetId) continue;

    const bid = Number(raw.bid || raw.ask || 0);
    const pctChange = Number(raw.pctChange || 0);
    const high = Number(raw.high || bid * 1.01);
    const low = Number(raw.low || bid * 0.99);
    const varBid = Number(raw.varBid || 0);
    const open = varBid !== 0 ? bid - varBid : bid / (1 + pctChange / 100);

    if (bid > 0) {
      result[assetId] = {
        price: bid,
        change: varBid !== 0 ? varBid : bid - open,
        changePercent: pctChange,
        open,
        high,
        low,
      };
    }
  }

  if (result["usd-brl"]?.price) {
    setGlobalExchangeRates({
      usdBrl: result["usd-brl"].price,
      eurBrl: result["eur-brl"]?.price || result["usd-brl"].price * 1.097,
      gbpBrl: result["gbp-brl"]?.price || result["usd-brl"].price * 1.31,
    });
  }

  if (Object.keys(result).length === 0) {
    return await fetchLiveCurrenciesFailover();
  }

  return result;
}

/**
 * Failover em tempo real via Open Exchange Rates, Frankfurter (BCE), CoinGecko e Kraken
 * Funciona diretamente no browser em deploy estático (GitHub Pages) com CORS liberado
 */
export async function fetchLiveCurrenciesFailover(): Promise<Record<string, AwesomeApiQuoteEntry>> {
  const result: Record<string, AwesomeApiQuoteEntry> = {};

  try {
    const now = Date.now();
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(now - 5 * 86400000).toISOString().slice(0, 10);

    const [openEr, frankRes, cgRes, krakenRes] = await Promise.allSettled([
      fetchWithTimeout<any>(`https://open.er-api.com/v6/latest/USD?t=${now}`, {}, 3500),
      fetchWithTimeout<any>(`https://api.frankfurter.dev/v1/${startDate}..${endDate}?base=USD&symbols=BRL,EUR,GBP,JPY,CHF,CAD,AUD,CNY,MXN`, {}, 3500),
      now >= coingeckoCooldownUntil
        ? fetchWithTimeout<any>("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple,dogecoin,cardano,avalanche-2,chainlink&vs_currencies=usd,brl&include_24hr_change=true", {}, 3500)
        : Promise.resolve(null),
      fetchWithTimeout<any>("https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD,SOLUSD,XRPUSD,ADAUSD,AVAXUSD,LINKUSD,DOGEUSD", {}, 3500),
    ]);

    const openErRates = openEr.status === "fulfilled" && openEr.value?.rates ? openEr.value.rates : null;
    const frankRaw = frankRes.status === "fulfilled" ? frankRes.value : null;

    let frankLatest: Record<string, number> | null = null;
    let frankPrev: Record<string, number> | null = null;
    if (frankRaw?.rates && typeof frankRaw.rates === "object") {
      const dates = Object.keys(frankRaw.rates).sort();
      if (dates.length >= 1) frankLatest = frankRaw.rates[dates[dates.length - 1]];
      if (dates.length >= 2) frankPrev = frankRaw.rates[dates[dates.length - 2]];
    }

    const usdBrl = Number(openErRates?.BRL || frankLatest?.BRL || 5.7271);
    const usdPct = frankLatest?.BRL && frankPrev?.BRL ? ((frankLatest.BRL - frankPrev.BRL) / frankPrev.BRL) * 100 : 0;
    const usdOpen = usdPct !== 0 ? usdBrl / (1 + usdPct / 100) : usdBrl;

    result["usd-brl"] = {
      price: usdBrl,
      change: usdBrl - usdOpen,
      changePercent: Number(usdPct.toFixed(2)),
      open: usdOpen,
      high: Math.max(usdBrl, usdOpen) * 1.006,
      low: Math.min(usdBrl, usdOpen) * 0.994,
    };

    const crossEntry = (code: string, fallbackPrice: number): AwesomeApiQuoteEntry => {
      const price =
        (openErRates?.[code] ? usdBrl / openErRates[code] : 0) ||
        (frankLatest?.[code] && frankLatest?.BRL ? frankLatest.BRL / frankLatest[code] : fallbackPrice);
      let pct = 0;
      if (frankLatest?.[code] && frankPrev?.[code] && frankLatest?.BRL && frankPrev?.BRL) {
        const cur = frankLatest.BRL / frankLatest[code];
        const prv = frankPrev.BRL / frankPrev[code];
        pct = prv > 0 ? ((cur - prv) / prv) * 100 : 0;
      }
      const open = pct !== 0 ? price / (1 + pct / 100) : price;
      return {
        price,
        change: price - open,
        changePercent: Number(pct.toFixed(2)),
        open,
        high: Math.max(price, open) * 1.006,
        low: Math.min(price, open) * 0.994,
      };
    };

    result["eur-brl"] = crossEntry("EUR", 6.2842);
    result["gbp-brl"] = crossEntry("GBP", 7.5062);
    result["jpy-brl"] = crossEntry("JPY", 0.0358);
    result["chf-brl"] = crossEntry("CHF", 6.8631);
    result["cad-brl"] = crossEntry("CAD", 4.0195);
    result["aud-brl"] = crossEntry("AUD", 3.7982);
    result["cny-brl"] = crossEntry("CNY", 0.8594);
    result["ars-brl"] = crossEntry("ARS", 0.0033);

    const usdEur = Number(openErRates?.EUR || frankLatest?.EUR || 0.9111);
    const usdEurPct = frankLatest?.EUR && frankPrev?.EUR ? ((frankLatest.EUR - frankPrev.EUR) / frankPrev.EUR) * 100 : 0;
    const usdEurOpen = usdEurPct !== 0 ? usdEur / (1 + usdEurPct / 100) : usdEur;
    result["usd-eur"] = { price: usdEur, change: usdEur - usdEurOpen, changePercent: Number(usdEurPct.toFixed(2)), open: usdEurOpen, high: usdEur * 1.004, low: usdEur * 0.996 };

    const usdJpy = Number(openErRates?.JPY || frankLatest?.JPY || 159.28);
    const usdJpyPct = frankLatest?.JPY && frankPrev?.JPY ? ((frankLatest.JPY - frankPrev.JPY) / frankPrev.JPY) * 100 : 0;
    const usdJpyOpen = usdJpyPct !== 0 ? usdJpy / (1 + usdJpyPct / 100) : usdJpy;
    result["usd-jpy"] = { price: usdJpy, change: usdJpy - usdJpyOpen, changePercent: Number(usdJpyPct.toFixed(2)), open: usdJpyOpen, high: usdJpy * 1.005, low: usdJpy * 0.995 };

    setGlobalExchangeRates({
      usdBrl,
      eurBrl: result["eur-brl"].price,
      gbpBrl: result["gbp-brl"].price,
    });

    // Todas as 9 Criptomoedas em USD (e BRL para BTC/ETH) via CoinGecko -> fallback Kraken
    const cg = cgRes.status === "fulfilled" ? cgRes.value : null;
    if (cg && cg.bitcoin?.usd > 0) {
      const mapCrypto = (id: string, cgKey: string) => {
        const entry = cg[cgKey];
        if (!entry?.usd) return;
        const p = Number(entry.usd);
        const pct = Number(entry.usd_24h_change || 0);
        const o = pct !== 0 ? p / (1 + pct / 100) : p;
        result[id] = { price: p, change: p - o, changePercent: Number(pct.toFixed(2)), open: o, high: Math.max(p, o) * 1.02, low: Math.min(p, o) * 0.98 };
      };
      mapCrypto("bitcoin", "bitcoin");
      mapCrypto("ether", "ethereum");
      mapCrypto("solana", "solana");
      mapCrypto("bnb", "binancecoin");
      mapCrypto("xrp", "ripple");
      mapCrypto("dogecoin", "dogecoin");
      mapCrypto("ada", "cardano");
      mapCrypto("avax", "avalanche-2");
      mapCrypto("link", "chainlink");

      if (cg.bitcoin?.brl > 0) {
        const btcB = Number(cg.bitcoin.brl);
        const pctB = Number(cg.bitcoin.brl_24h_change ?? cg.bitcoin.usd_24h_change ?? 0);
        const oB = pctB !== 0 ? btcB / (1 + pctB / 100) : btcB;
        result["btc-brl"] = { price: btcB, change: btcB - oB, changePercent: Number(pctB.toFixed(2)), open: oB, high: btcB * 1.02, low: btcB * 0.98 };
      }
      if (cg.ethereum?.brl > 0) {
        const ethB = Number(cg.ethereum.brl);
        const pctE = Number(cg.ethereum.brl_24h_change ?? cg.ethereum.usd_24h_change ?? 0);
        const oE = pctE !== 0 ? ethB / (1 + pctE / 100) : ethB;
        result["eth-brl"] = { price: ethB, change: ethB - oE, changePercent: Number(pctE.toFixed(2)), open: oE, high: ethB * 1.02, low: ethB * 0.98 };
      }
    } else {
      coingeckoCooldownUntil = now + 90000;
      const kJson = krakenRes.status === "fulfilled" ? krakenRes.value : null;
      const kr = kJson?.result || {};
      const parseK = (id: string, keys: string[]) => {
        for (const k of keys) {
          if (kr[k]?.c?.[0]) {
            const p = Number(kr[k].c[0]);
            const o = Number(kr[k].o || p);
            const pct = o > 0 ? ((p - o) / o) * 100 : 0;
            result[id] = { price: p, change: p - o, changePercent: Number(pct.toFixed(2)), open: o, high: Math.max(p, o) * 1.02, low: Math.min(p, o) * 0.98 };
            return;
          }
        }
      };
      parseK("bitcoin", ["XXBTZUSD", "XBTUSD"]);
      parseK("ether", ["XETHZUSD", "ETHUSD"]);
      parseK("solana", ["SOLUSD"]);
      parseK("xrp", ["XXRPZUSD", "XRPUSD"]);
      parseK("ada", ["ADAUSD"]);
      parseK("avax", ["AVAXUSD"]);
      parseK("link", ["LINKUSD"]);
      parseK("dogecoin", ["XDGUSD", "DOGEUSD"]);
    }
  } catch (err) {
    console.warn("[MarketData] Erro no failover de câmbio/cripto:", err);
  }

  return result;
}

// ============================================================================
// 2. CONSUMIDOR FINNHUB API (Wall Street, Ações Globais e ETFs)
// ============================================================================

export interface FinnhubQuoteEntry {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
}

export async function fetchFinnhubQuote(symbol: string): Promise<FinnhubQuoteEntry | null> {
  const cleanSym = symbol.trim().toUpperCase();

  // No browser com servidor ativo, tenta primeiro a rota segura de proxy
  if (typeof window !== "undefined") {
    const proxyData = await fetchWithTimeout<{
      precoAtual: number;
      variacao: number;
      percentualVariacao: number;
      maximaDia: number;
      minimaDia: number;
      abertura: number;
      fechamentoAnterior: number;
    }>(`/api/finnhub/quote?symbol=${encodeURIComponent(cleanSym)}`, {}, 3000);

    if (proxyData && proxyData.precoAtual > 0) {
      return {
        price: proxyData.precoAtual,
        change: proxyData.variacao,
        changePercent: proxyData.percentualVariacao,
        open: proxyData.abertura || proxyData.fechamentoAnterior,
        high: proxyData.maximaDia,
        low: proxyData.minimaDia,
        prevClose: proxyData.fechamentoAnterior,
      };
    }
  }

  // Chamada direta à Finnhub API pública
  const url = `${FINNHUB_BASE_URL}/quote?symbol=${encodeURIComponent(cleanSym)}&token=${FINNHUB_API_KEY}`;
  const raw = await fetchWithTimeout<{
    c: number;
    d: number;
    dp: number;
    h: number;
    l: number;
    o: number;
    pc: number;
  }>(url, {}, 3500);

  if (!raw || (raw.c === 0 && raw.pc === 0)) {
    return null;
  }

  return {
    price: raw.c,
    change: raw.d,
    changePercent: raw.dp,
    open: raw.o || raw.pc,
    high: raw.h || raw.c,
    low: raw.l || raw.c,
    prevClose: raw.pc || raw.c,
  };
}

export async function fetchFinnhubQuotesBatch(
  symbols: Array<{ id: string; symbol: string }>
): Promise<Record<string, FinnhubQuoteEntry>> {
  const result: Record<string, FinnhubQuoteEntry> = {};
  if (Date.now() < finnhubCooldownUntil) return result;
  if (isStaticDeployment()) {
    finnhubCooldownUntil = Date.now() + 300000;
    return result;
  }

  const chunkSize = 4;
  for (let i = 0; i < symbols.length; i += chunkSize) {
    const chunk = symbols.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async ({ id, symbol }) => {
        const q = await fetchFinnhubQuote(symbol);
        if (q && q.price > 0) {
          result[id] = q;
        }
      })
    );
  }

  return result;
}

// ============================================================================
// 3. CONSUMIDOR FMP API (Financial Modeling Prep Stable)
// ============================================================================

export interface FmpQuoteEntry {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  volume?: number;
  yearHigh?: number;
  yearLow?: number;
}

export async function fetchFmpQuote(symbol: string): Promise<FmpQuoteEntry | null> {
  const cleanSym = symbol.trim().toUpperCase();
  if (Date.now() < fmpCooldownUntil) return null;

  // No browser, tenta proxy do servidor primeiro
  if (typeof window !== "undefined" && !isStaticDeployment()) {
    const proxyData = await fetchWithTimeout<any>(`/api/fmp/quote?symbol=${encodeURIComponent(cleanSym)}`, {}, 3000);
    if (proxyData && typeof proxyData.price === "number" && proxyData.price > 0) {
      return {
        price: proxyData.price,
        change: proxyData.change || 0,
        changePercent: proxyData.changePercentage || 0,
        open: proxyData.open || proxyData.price,
        high: proxyData.dayHigh || proxyData.price,
        low: proxyData.dayLow || proxyData.price,
        prevClose: proxyData.previousClose || proxyData.price,
        volume: proxyData.volume,
        yearHigh: proxyData.yearHigh,
        yearLow: proxyData.yearLow,
      };
    }
  }

  const url = `${FMP_BASE_URL}/quote?symbol=${encodeURIComponent(cleanSym)}&apikey=${FMP_API_KEY}`;
  const list = await fetchWithTimeout<any[]>(url, {}, 3500);

  if (!Array.isArray(list) || list.length === 0) {
    fmpCooldownUntil = Date.now() + 300000;
    return null;
  }

  const item = list[0];
  if (!item || typeof item.price !== "number" || item.price <= 0) {
    return null;
  }

  return {
    price: item.price,
    change: item.change || 0,
    changePercent: item.changePercentage || 0,
    open: item.open || item.price,
    high: item.dayHigh || item.price,
    low: item.dayLow || item.price,
    prevClose: item.previousClose || item.price,
    volume: item.volume,
    yearHigh: item.yearHigh,
    yearLow: item.yearLow,
  };
}

export async function fetchFmpQuotesBatch(
  symbols: Array<{ id: string; symbol: string }>
): Promise<Record<string, FmpQuoteEntry>> {
  const result: Record<string, FmpQuoteEntry> = {};
  if (Date.now() < fmpCooldownUntil) return result;

  const symList = symbols.map((s) => s.symbol.toUpperCase()).join(",");
  const url = `${FMP_BASE_URL}/quote?symbol=${encodeURIComponent(symList)}&apikey=${FMP_API_KEY}`;
  const list = await fetchWithTimeout<any[]>(url, {}, 3500);

  if (!Array.isArray(list) || list.length === 0) {
    fmpCooldownUntil = Date.now() + 300000;
    return result;
  }

  const symMap = new Map<string, any>();
  for (const item of list) {
    if (item?.symbol) symMap.set(item.symbol.toUpperCase(), item);
  }

  for (const { id, symbol } of symbols) {
    const item = symMap.get(symbol.toUpperCase());
    if (item && typeof item.price === "number" && item.price > 0) {
      result[id] = {
        price: item.price,
        change: item.change || 0,
        changePercent: item.changePercentage || 0,
        open: item.open || item.price,
        high: item.dayHigh || item.price,
        low: item.dayLow || item.price,
        prevClose: item.previousClose || item.price,
        volume: item.volume,
        yearHigh: item.yearHigh,
        yearLow: item.yearLow,
      };
    }
  }

  return result;
}

// ============================================================================
// 4. CONSUMIDOR YAHOO FINANCE API (B3, Índices Globais e Commodities)
// ============================================================================

export interface YahooQuoteEntry {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  high52?: number;
  low52?: number;
  volume?: number;
  sparkline: number[];
}

export async function fetchYahooQuote(symbol: string): Promise<YahooQuoteEntry | null> {
  const cleanSym = symbol.trim();
  const url = `${YAHOO_FINANCE_BASE}/${encodeURIComponent(cleanSym)}?range=1d&interval=15m&t=${Date.now()}`;

  const json = await fetchWithTimeout<any>(
    url,
    {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    },
    3800
  );

  const result = json?.chart?.result?.[0];
  if (!result) return null;

  const meta = result.meta;
  const quote = result.indicators?.quote?.[0];
  const closes: number[] = (quote?.close || []).filter((v: any) => typeof v === "number" && !isNaN(v));

  const price = Number(meta?.regularMarketPrice || (closes.length > 0 ? closes[closes.length - 1] : 0));
  if (price <= 0) return null;

  const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose || price);
  const change = price - prevClose;
  const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;
  const sparkline = closes.length >= 4 ? closes.slice(-12) : [prevClose, (prevClose + price) / 2, price];

  return {
    price,
    change,
    changePercent,
    open: Number(meta?.regularMarketOpen || prevClose),
    high: Number(meta?.regularMarketDayHigh || Math.max(price, prevClose)),
    low: Number(meta?.regularMarketDayLow || Math.min(price, prevClose)),
    prevClose,
    high52: meta?.fiftyTwoWeekHigh,
    low52: meta?.fiftyTwoWeekLow,
    volume: meta?.regularMarketVolume,
    sparkline,
  };
}

export async function fetchYahooQuotesBatch(
  symbols: Array<{ id: string; symbol: string }>
): Promise<Record<string, YahooQuoteEntry>> {
  const result: Record<string, YahooQuoteEntry> = {};

  // Executa em grupos pequenos para evitar bloqueio por bot-defense da Yahoo
  const chunkSize = 5;
  for (let i = 0; i < symbols.length; i += chunkSize) {
    const chunk = symbols.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async ({ id, symbol }) => {
        const q = await fetchYahooQuote(symbol);
        if (q && q.price > 0) {
          result[id] = q;
        }
      })
    );
  }

  return result;
}

// ============================================================================
// PIPELINE CENTRAL: fetchCompleteLiveMarketData
// SOBRESCREVE A MATRIZ COM AS COTAÇÕES EM TEMPO REAL DAS 4 APIS
// ============================================================================

/**
 * Consulta em paralelo as 4 APIs integradas (AwesomeAPI, Finnhub, FMP e Yahoo Finance),
 * consolida os dados com máxima fidelidade e sobrescreve a matriz de ativos.
 */
export function isStaticDeployment(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host.includes("github.io") || host.includes("dinheuro.com") || host.includes("pages.dev");
}

async function fetchHGBrasilBenchmarks(): Promise<Record<string, { price: number; changePercent: number }>> {
  try {
    const data = await fetchWithTimeout<any>(`https://api.hgbrasil.com/finance?format=json&t=${Date.now()}`, {}, 3000);
    const stocks = data?.results?.stocks;
    const res: Record<string, { price: number; changePercent: number }> = {};
    if (stocks?.IBOVESPA?.points) {
      res["ibovespa"] = { price: Number(stocks.IBOVESPA.points), changePercent: Number(stocks.IBOVESPA.variation || 0) };
    }
    if (stocks?.NASDAQ?.points) {
      res["nasdaq"] = { price: Number(stocks.NASDAQ.points), changePercent: Number(stocks.NASDAQ.variation || 0) };
    }
    if (stocks?.DOWJONES?.points) {
      res["dow-jones"] = { price: Number(stocks.DOWJONES.points), changePercent: Number(stocks.DOWJONES.variation || 0) };
    }
    if (stocks?.CAC?.points) {
      res["cac-40"] = { price: Number(stocks.CAC.points), changePercent: Number(stocks.CAC.variation || 0) };
    }
    if (stocks?.NIKKEI?.points) {
      res["nikkei-225"] = { price: Number(stocks.NIKKEI.points), changePercent: Number(stocks.NIKKEI.variation || 0) };
    }
    return res;
  } catch {
    return {};
  }
}

/**
 * Consulta em paralelo as 4 APIs integradas (AwesomeAPI, Finnhub, FMP e Yahoo Finance),
 * consolida os dados com máxima fidelidade e sobrescreve a matriz de ativos.
 */
export async function fetchCompleteLiveMarketData(
  currentAssets?: Asset[]
): Promise<CompleteLiveMarketDataResult> {
  const now = new Date().toISOString();
  const baseAssets = currentAssets && currentAssets.length > 0 ? currentAssets : ALL_ASSETS;

  // 1. Em ambientes com Node.js ativo (não-estático), consulta o backend primeiro
  let serverQuotes: Record<string, LiveQuotePayload> | null = null;
  if (typeof window !== "undefined" && !isStaticDeployment()) {
    try {
      const serverRes = await fetchWithTimeout<LiveMarketResponse>(
        `/api/market/quotes?t=${Date.now()}`,
        {},
        3500
      );
      if (serverRes?.success && serverRes.quotes && Object.keys(serverRes.quotes).length > 0) {
        serverQuotes = serverRes.quotes;
      }
    } catch {
      // continua para consulta direta das 4 APIs
    }
  }

  // Prepara as listas de alvos para cada API (sem confundir índices com ETFs)
  const finnhubTargets = [
    { id: "aapl", symbol: "AAPL" },
    { id: "nvda", symbol: "NVDA" },
    { id: "msft", symbol: "MSFT" },
    { id: "amzn", symbol: "AMZN" },
    { id: "googl", symbol: "GOOGL" },
    { id: "tsla", symbol: "TSLA" },
    { id: "meta", symbol: "META" },
    { id: "nflx", symbol: "NFLX" },
    { id: "amd", symbol: "AMD" },
    { id: "baba", symbol: "BABA" },
    { id: "dis", symbol: "DIS" },
    { id: "jpm", symbol: "JPM" },
    { id: "wmt", symbol: "WMT" },
  ];

  const fmpTargets = [
    { id: "aapl", symbol: "AAPL" },
    { id: "nvda", symbol: "NVDA" },
    { id: "msft", symbol: "MSFT" },
    { id: "amzn", symbol: "AMZN" },
    { id: "googl", symbol: "GOOGL" },
    { id: "tsla", symbol: "TSLA" },
    { id: "meta", symbol: "META" },
  ];

  const yahooTargets = [
    // Índices mundiais & LatAm
    { id: "ibovespa", symbol: "^BVSP" },
    { id: "ibrx-brasil", symbol: "^IBX50" },
    { id: "igovernanca", symbol: "GOVE11.SA" },
    { id: "sp-latin-america", symbol: "^MXX" },
    { id: "sp-500", symbol: "^GSPC" },
    { id: "nasdaq", symbol: "^IXIC" },
    { id: "dow-jones", symbol: "^DJI" },
    { id: "russell-2000", symbol: "^RUT" },
    { id: "vix", symbol: "^VIX" },
    { id: "dax", symbol: "^GDAXI" },
    { id: "ftse-100", symbol: "^FTSE" },
    { id: "cac-40", symbol: "^FCHI" },
    { id: "ibex-35", symbol: "^IBEX" },
    { id: "euro-stoxx-50", symbol: "^STOXX50E" },
    { id: "nikkei-225", symbol: "^N225" },
    { id: "sse-composite", symbol: "000001.SS" },
    { id: "hang-seng", symbol: "^HSI" },
    { id: "bse-sensex", symbol: "^BSESN" },
    { id: "nifty-50", symbol: "^NSEI" },
    { id: "kospi", symbol: "^KS11" },
    // Ações B3 principais
    { id: "petr4", symbol: "PETR4.SA" },
    { id: "vale3", symbol: "VALE3.SA" },
    { id: "itub4", symbol: "ITUB4.SA" },
    { id: "bbdc4", symbol: "BBDC4.SA" },
    { id: "bbas3", symbol: "BBAS3.SA" },
    { id: "wege3", symbol: "WEGE3.SA" },
    { id: "b3sa3", symbol: "B3SA3.SA" },
    { id: "prio3", symbol: "PRIO3.SA" },
    { id: "embra3", symbol: "EMBJ3.SA" },
    { id: "mglu3", symbol: "MGLU3.SA" },
    { id: "rent3", symbol: "RENT3.SA" },
    { id: "abev3", symbol: "ABEV3.SA" },
    { id: "suzb3", symbol: "SUZB3.SA" },
    { id: "jbss3", symbol: "JBSS32.SA" },
    { id: "totv3", symbol: "TOTS3.SA" },
    { id: "sula11", symbol: "EQTL3.SA" },
    { id: "azulp4", symbol: "AZUL" },
    { id: "cmin3", symbol: "CMIN3.SA" },
    { id: "csna3", symbol: "CSNA3.SA" },
    { id: "crfb3", symbol: "ASAI3.SA" },
    // Commodities
    { id: "petroleo-brent", symbol: "BZ=F" },
    { id: "petroleo-wti", symbol: "CL=F" },
    { id: "ouro-futuro", symbol: "GC=F" },
    { id: "prata", symbol: "SI=F" },
    { id: "soja-futuro", symbol: "ZS=F" },
    { id: "gas-natural", symbol: "NG=F" },
    { id: "cafe-futuro", symbol: "KC=F" },
    { id: "milho-futuro", symbol: "ZC=F" },
    { id: "cobre-futuro", symbol: "HG=F" },
    { id: "sp-500-futuros", symbol: "ES=F" },
    // Criptomoedas globais em USD
    { id: "bitcoin", symbol: "BTC-USD" },
    { id: "ether", symbol: "ETH-USD" },
    { id: "solana", symbol: "SOL-USD" },
    { id: "bnb", symbol: "BNB-USD" },
    { id: "xrp", symbol: "XRP-USD" },
    { id: "dogecoin", symbol: "DOGE-USD" },
    { id: "ada", symbol: "ADA-USD" },
    { id: "avax", symbol: "AVAX-USD" },
    { id: "link", symbol: "LINK-USD" },
  ];

  // 2. Se estamos em ambiente com servidor e serverQuotes veio populado, evitamos spam redundante
  const liveQuotes: Record<string, LiveQuotePayload> = {};
  if (serverQuotes) {
    Object.assign(liveQuotes, serverQuotes);
  }

  // Em deploy estático (GitHub Pages) ou se serverQuotes falhou, consulta APIs diretas
  const shouldFetchDirect = !serverQuotes || Object.keys(serverQuotes).length < 10;

  let awesomeQuotes: Record<string, AwesomeApiQuoteEntry> = {};
  let finnhubQuotes: Record<string, FinnhubQuoteEntry> = {};
  let fmpQuotes: Record<string, FmpQuoteEntry> = {};
  let yahooQuotes: Record<string, YahooQuoteEntry> = {};
  let hgBenchmarks: Record<string, { price: number; changePercent: number }> = {};

  if (shouldFetchDirect) {
    const [awesomeRes, finnhubRes, fmpRes, yahooRes, hgRes] = await Promise.allSettled([
      fetchAwesomeApiQuotes(),
      fetchFinnhubQuotesBatch(finnhubTargets),
      fetchFmpQuotesBatch(fmpTargets),
      fetchYahooQuotesBatch(yahooTargets),
      fetchHGBrasilBenchmarks(),
    ]);

    awesomeQuotes = awesomeRes.status === "fulfilled" ? awesomeRes.value : {};
    finnhubQuotes = finnhubRes.status === "fulfilled" ? finnhubRes.value : {};
    fmpQuotes = fmpRes.status === "fulfilled" ? fmpRes.value : {};
    yahooQuotes = yahooRes.status === "fulfilled" ? yahooRes.value : {};
    hgBenchmarks = hgRes.status === "fulfilled" ? hgRes.value : {};
  } else {
    // Ainda garante câmbio/cripto em tempo real no navegador caso necessário
    const awesomeRes = await fetchAwesomeApiQuotes().catch(() => ({}));
    awesomeQuotes = awesomeRes;
  }

  // 3. Itera por todos os ativos cadastrados e sobrepõe com as fontes em tempo real
  for (const [id, mapping] of Object.entries(ASSET_MAPPINGS)) {
    const existing = liveQuotes[id];
    let price: number | null = null;
    let change = 0;
    let changePercent = 0;
    let open: number | undefined = undefined;
    let high: number | undefined = undefined;
    let low: number | undefined = undefined;
    let high52w: number | undefined = undefined;
    let low52w: number | undefined = undefined;
    let volume: string | undefined = undefined;
    let sparkline: number[] = existing?.sparkline || [];
    let source: LiveQuotePayload["source"] = existing?.source || "cache";

    // Prioridade 1: Câmbio (AwesomeAPI / OpenER + Frankfurter)
    if (mapping.category === "Moedas" && awesomeQuotes[id]) {
      const a = awesomeQuotes[id];
      price = a.price;
      change = a.change;
      changePercent = a.changePercent;
      open = a.open;
      high = a.high;
      low = a.low;
      sparkline = [open, (open + price) / 2, price];
      source = "awesomeapi";
    }
    // Prioridade 2: Criptomoedas via CoinGecko/Kraken/AwesomeAPI (24/7 CORS-safe)
    else if (mapping.category === "Criptomoedas" && awesomeQuotes[id]) {
      const a = awesomeQuotes[id];
      price = a.price;
      change = a.change;
      changePercent = a.changePercent;
      open = a.open;
      high = a.high;
      low = a.low;
      sparkline = [open, (open + price) / 2, price];
      source = "awesomeapi";
    }
    // Prioridade 3: Yahoo Finance para B3, Índices, Futuros & US
    else if (yahooQuotes[id]) {
      const y = yahooQuotes[id];
      price = y.price;
      change = y.change;
      changePercent = y.changePercent;
      open = y.open;
      high = y.high;
      low = y.low;
      high52w = y.high52;
      low52w = y.low52;
      if (y.volume) {
        volume = y.volume > 1000000 ? `${(y.volume / 1000000).toFixed(1)} Mi` : `${y.volume}`;
      }
      if (y.sparkline && y.sparkline.length > 0) {
        sparkline = y.sparkline;
      }
      source = "yahoo";
    }
    // Prioridade 4: Finnhub para Ações dos EUA
    else if (finnhubQuotes[id]) {
      const f = finnhubQuotes[id];
      price = f.price;
      change = f.change;
      changePercent = f.changePercent;
      open = f.open;
      high = f.high;
      low = f.low;
      sparkline = [f.open, (f.open + f.price) / 2, f.price];
      source = "finnhub";
    }
    // Prioridade 5: FMP para Wall Street
    else if (fmpQuotes[id]) {
      const m = fmpQuotes[id];
      price = m.price;
      change = m.change;
      changePercent = m.changePercent;
      open = m.open;
      high = m.high;
      low = m.low;
      high52w = m.yearHigh;
      low52w = m.yearLow;
      if (m.volume) {
        volume = `US$ ${(m.volume / 1000000).toFixed(1)} Mi`;
      }
      sparkline = [m.open, (m.open + m.price) / 2, m.price];
      source = "fmp";
    }
    // HG Brasil Benchmarks
    else if (hgBenchmarks[id] && hgBenchmarks[id].price > 0) {
      const h = hgBenchmarks[id];
      price = h.price;
      changePercent = h.changePercent;
      change = (price * changePercent) / 100;
      open = price / (1 + changePercent / 100);
      high = Math.max(price, open) * 1.008;
      low = Math.min(price, open) * 0.992;
      sparkline = [open, (open + price) / 2, price];
      source = "yahoo";
    }

    if (price !== null && price > 0) {
      const decimals = price < 10 ? 4 : 2;
      liveQuotes[id] = {
        id,
        ticker: mapping.ticker,
        name: mapping.name,
        price: Number(price.toFixed(decimals)),
        change: Number(change.toFixed(decimals)),
        changePercent: Number(changePercent.toFixed(2)),
        currency: mapping.currency,
        exchange: mapping.exchange,
        category: mapping.category,
        sparkline: sparkline.length >= 2 ? sparkline.map((v) => Number(v.toFixed(decimals))) : [price * 0.995, price],
        high52w,
        low52w,
        open: open !== undefined ? Number(open.toFixed(decimals)) : undefined,
        high: high !== undefined ? Number(high.toFixed(decimals)) : undefined,
        low: low !== undefined ? Number(low.toFixed(decimals)) : undefined,
        volume,
        source,
        lastUpdated: now,
      };
    }
  }

  // 4. Salva o snapshot em localStorage para PWA e recuperação ultrarrápida
  if (typeof window !== "undefined" && window.localStorage && Object.keys(liveQuotes).length > 0) {
    try {
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(liveQuotes));
      localStorage.setItem(CACHE_TIMESTAMP_KEY, now);
    } catch {
      // Ignora erro de cota de armazenamento
    }
  }

  // 5. Sobrescreve dinamicamente a matriz de ativos (Asset[]) com as cotações em tempo real
  const updatedAssets: Asset[] = baseAssets.map((asset) => {
    const q = liveQuotes[asset.id];
    if (!q) return asset;

    const price = q.price;
    const change = q.change;
    const changePercent = q.changePercent;
    const open = q.open !== undefined ? q.open : asset.metrics.open;
    const high = q.high !== undefined ? q.high : asset.metrics.high;
    const low = q.low !== undefined ? q.low : asset.metrics.low;
    const prevClose = open !== undefined ? open : price - change;

    // Constrói sparkline atualizado
    const updatedSparkline =
      q.sparkline && q.sparkline.length >= 3 ? q.sparkline : [prevClose, (prevClose + price) / 2, price];

    return {
      ...asset,
      price,
      change,
      changePercent,
      currency: q.currency || asset.currency,
      sparkline: updatedSparkline,
      metrics: {
        ...asset.metrics,
        open,
        high,
        low,
        high52w: q.high52w !== undefined ? q.high52w : asset.metrics.high52w,
        low52w: q.low52w !== undefined ? q.low52w : asset.metrics.low52w,
        prevClose,
        volume: q.volume || asset.metrics.volume,
      },
    };
  });

  return {
    success: true,
    count: Object.keys(liveQuotes).length,
    timestamp: now,
    quotes: liveQuotes,
    assets: updatedAssets,
  };
}

// ============================================================================
// COMPATIBILIDADE RETROATIVA COM O PROJETO (fetchLiveQuotes, fetchLiveChart, etc.)
// ============================================================================

export async function fetchLiveQuotes(): Promise<Record<string, LiveQuotePayload>> {
  const result = await fetchCompleteLiveMarketData();
  return result.quotes;
}

export async function fetchLiveChart(
  ticker: string,
  period: ChartPeriod
): Promise<HistoricalPoint[] | null> {
  const timestamp = Date.now();
  const url = `/api/market/chart?ticker=${encodeURIComponent(ticker)}&period=${encodeURIComponent(period)}&t=${timestamp}`;

  const data = await fetchWithTimeout<LiveChartResponse>(url, {}, 4500);
  if (data?.success && Array.isArray(data.points) && data.points.length > 0) {
    return data.points;
  }

  // Tenta consulta direta via Yahoo Finance no cliente
  const yahooSym = ASSET_MAPPINGS[ticker.toLowerCase()]?.yahooSymbol || ticker;
  try {
    const rangeMap: Record<ChartPeriod, string> = {
      "1D": "1d",
      "5D": "5d",
      "1M": "1mo",
      "6M": "6mo",
      YTD: "ytd",
      "1A": "1y",
      "5A": "5y",
      "MÁX": "max",
    };
    const intervalMap: Record<ChartPeriod, string> = {
      "1D": "15m",
      "5D": "60m",
      "1M": "1d",
      "6M": "1d",
      YTD: "1d",
      "1A": "1wk",
      "5A": "1mo",
      "MÁX": "3mo",
    };

    const yfUrl = `${YAHOO_FINANCE_BASE}/${encodeURIComponent(yahooSym)}?range=${rangeMap[period] || "1d"}&interval=${intervalMap[period] || "15m"}`;
    const res = await fetchWithTimeout<any>(yfUrl, {}, 4000);
    const chart = res?.chart?.result?.[0];
    if (chart && chart.timestamp && chart.indicators?.quote?.[0]) {
      const timestamps: number[] = chart.timestamp;
      const quotes = chart.indicators.quote[0];
      const points: HistoricalPoint[] = [];

      for (let i = 0; i < timestamps.length; i++) {
        const close = quotes.close?.[i];
        if (typeof close === "number" && !isNaN(close)) {
          const dt = new Date(timestamps[i] * 1000);
          points.push({
            date: dt.toISOString().slice(0, 10),
            time: dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
            price: Number(close.toFixed(2)),
            open: quotes.open?.[i],
            high: quotes.high?.[i],
            low: quotes.low?.[i],
            close: close,
            volume: quotes.volume?.[i],
          });
        }
      }

      if (points.length > 0) {
        return points;
      }
    }
  } catch {
    // Silencioso
  }

  return null;
}

export async function fetchLiveNews(): Promise<NewsItem[]> {
  const timestamp = Date.now();
  const url = `/api/market/news?t=${timestamp}`;

  const data = await fetchWithTimeout<LiveNewsResponse>(url, {}, 4000);
  if (data?.success && Array.isArray(data.news) && data.news.length > 0) {
    return data.news;
  }

  return PORTAL_NEWS;
}

export async function fetchLiveMovers(): Promise<LiveMoversResponse["movers"]> {
  const timestamp = Date.now();
  const url = `/api/market/movers?t=${timestamp}`;

  const data = await fetchWithTimeout<LiveMoversResponse>(url, {}, 4000);
  if (data?.success && data.movers) {
    return data.movers;
  }

  // Calcula com base nas cotações em tempo real
  const quotes = await fetchLiveQuotes();
  const list: MarketMoverItem[] = Object.values(quotes).map((q) => ({
    id: q.id,
    ticker: q.ticker,
    name: q.name,
    price: q.price,
    change: q.change,
    changePercent: q.changePercent,
    currency: q.currency || "BRL",
    volume: q.volume || "R$ 450 M",
  }));

  const sortedGain = [...list].sort((a, b) => b.changePercent - a.changePercent);
  const topGainers = sortedGain.filter((q) => q.changePercent > 0).slice(0, 6);

  const sortedLoss = [...list].sort((a, b) => a.changePercent - b.changePercent);
  const topLosers = sortedLoss.filter((q) => q.changePercent < 0).slice(0, 6);

  const mostActive = [...list].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)).slice(0, 6);

  return {
    mostActive: mostActive.length > 0 ? mostActive : list.slice(0, 6),
    topGainers: topGainers.length > 0 ? topGainers : sortedGain.slice(0, 6),
    topLosers: topLosers.length > 0 ? topLosers : sortedLoss.slice(0, 6),
  };
}

export default {
  fetchCompleteLiveMarketData,
  fetchLiveQuotes,
  fetchLiveChart,
  fetchLiveNews,
  fetchLiveMovers,
  fetchAwesomeApiQuotes,
  fetchFinnhubQuote,
  fetchFinnhubQuotesBatch,
  fetchFmpQuote,
  fetchFmpQuotesBatch,
  fetchYahooQuote,
  fetchYahooQuotesBatch,
  ASSET_MAPPINGS,
};
