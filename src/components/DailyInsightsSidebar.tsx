import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  BookOpen,
  ArrowRightLeft,
  ChevronRight,
  ExternalLink,
  Globe2,
  Building2,
  Calendar,
} from "lucide-react";
import { Asset } from "../types/finance";
import {
  DAILY_INSIGHTS_DATA,
  DailyInsightItem,
  INSIGHTS_UI_COPY,
  InsightLanguage,
} from "../data/dailyInsightsData";
import {
  DEFAULT_UNIFIED_CURRENCIES,
  economyItemToAsset,
  subscribeToUnifiedCurrencies,
} from "../services/unifiedCurrencyService";
import { AwesomeEconomyQuote, AwesomeEconomyResponse } from "../services/awesomeApi";

interface DailyInsightsSidebarProps {
  liveAssets?: Asset[];
  onSelectAsset?: (asset: Asset) => void;
  onOpenSimulator: () => void;
}

const FEATURED_FX_KEYS: Array<"USDBRL" | "EURBRL" | "GBPBRL" | "CHFBRL"> = [
  "USDBRL",
  "EURBRL",
  "GBPBRL",
  "CHFBRL",
];

export const DailyInsightsSidebar: React.FC<DailyInsightsSidebarProps> = ({
  liveAssets = [],
  onSelectAsset,
  onOpenSimulator,
}) => {
  const [lang, setLang] = useState<InsightLanguage>("pt");
  const [activeInsight, setActiveInsight] = useState<DailyInsightItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [fxQuotes, setFxQuotes] = useState<AwesomeEconomyResponse>(DEFAULT_UNIFIED_CURRENCIES);

  const ui = INSIGHTS_UI_COPY[lang];
  const visibleInsights = useMemo(() => DAILY_INSIGHTS_DATA.slice(0, 6), []);

  // Sincroniza cotações ao vivo da Matriz Cambial Global com o barramento unificado
  useEffect(() => {
    const unsubscribe = subscribeToUnifiedCurrencies((quotes) => {
      if (quotes && Object.keys(quotes).length > 0) {
        setFxQuotes(quotes);
      }
    });
    return () => unsubscribe();
  }, []);

  // Fecha o modal com Escape e bloqueia scroll do body enquanto aberto
  useEffect(() => {
    if (!activeInsight) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveInsight(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeInsight]);

  const matrixPairs = useMemo(() => {
    return FEATURED_FX_KEYS.map((key) => {
      const quote: AwesomeEconomyQuote | undefined = fxQuotes[key];
      const code = quote?.code || key.slice(0, 3);
      const codein = quote?.codein || key.slice(3, 6);
      const targetId = `${code.toLowerCase()}-${codein.toLowerCase()}`;

      const liveMatch = liveAssets.find(
        (asset) =>
          asset.id.toLowerCase() === targetId ||
          asset.ticker.toUpperCase().replace(/\s+/g, "") === `${code}/${codein}`
      );

      const rate = liveMatch?.price ?? Number(quote?.bid || 0);
      const pct = liveMatch?.changePercent ?? Number(quote?.pctChange || 0);

      return {
        key,
        pairLabel: `${code}/${codein}`,
        rate,
        pct,
        quote,
        liveMatch,
      };
    }).filter((item) => item.rate > 0);
  }, [fxQuotes, liveAssets]);

  const handleSelectFxPair = (pair: (typeof matrixPairs)[number]) => {
    if (!onSelectAsset) return;
    if (pair.liveMatch) {
      onSelectAsset(pair.liveMatch);
      return;
    }
    if (pair.quote) {
      onSelectAsset(economyItemToAsset(pair.quote));
    }
  };

  const handleImageError = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <>
      {/* Coluna Lateral Direita (Estritamente Desktop >= 1024px) */}
      <aside
        aria-label={ui.sectionTitle}
        className="hidden lg:block lg:w-[300px] xl:w-[320px] shrink-0 space-y-5"
      >
        {/* 1. Card Matriz Cambial Global */}
        <section className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 shadow-lg shadow-black/25">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#21262d]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-[#58a6ff] shrink-0" />
                <h3 className="text-sm font-bold text-[#e6edf3] tracking-tight truncate">
                  {ui.matrixTitle}
                </h3>
              </div>
              <p className="text-[11px] text-[#8b949e] mt-0.5">{ui.matrixSubtitle}</p>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#8b949e] shrink-0 pt-0.5">
              {ui.exchangeBuyLabel}
            </span>
          </div>

          <div className="divide-y divide-[#21262d]/70 mt-1">
            {matrixPairs.map((pair) => {
              const isUp = pair.pct >= 0;
              return (
                <button
                  key={pair.key}
                  type="button"
                  onClick={() => handleSelectFxPair(pair)}
                  className="w-full py-2.5 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between hover:bg-[#21262d]/60 transition-colors cursor-pointer text-left group"
                >
                  <span className="font-mono text-xs font-bold text-[#e6edf3] group-hover:text-[#58a6ff] transition-colors">
                    {pair.pairLabel}
                  </span>
                  <div className="flex items-center gap-3 tabular-nums font-mono">
                    <span className="text-xs font-semibold text-[#e6edf3]">
                      R$ {pair.rate.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                    </span>
                    <span
                      className={`text-[11px] font-semibold min-w-[54px] text-right ${
                        isUp ? "text-[#00c853]" : "text-[#ff5252]"
                      }`}
                    >
                      {isUp ? "+" : ""}
                      {pair.pct.toFixed(2)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenSimulator}
            className="mt-3 w-full py-2 px-3 rounded-xl bg-[#0e1117] hover:bg-[#21262d] border border-[#30363d] hover:border-[#58a6ff]/60 text-xs font-semibold text-[#58a6ff] hover:text-[#79c0ff] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>{ui.openSimulator}</span>
          </button>
        </section>

        {/* 2. Módulo Editorial: Insights do Dia (Imediatamente abaixo da Matriz Cambial Global) */}
        <section
          aria-labelledby="daily-insights-heading"
          className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 shadow-lg shadow-black/25"
        >
          {/* Header + Seletor Trilíngue (PT | EN | ES) */}
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#21262d]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#58a6ff] shrink-0" />
                <h2
                  id="daily-insights-heading"
                  className="text-sm font-bold text-[#e6edf3] tracking-tight"
                >
                  {ui.sectionTitle}
                </h2>
              </div>
              <p className="text-[11px] text-[#8b949e] mt-0.5 leading-snug">
                {ui.sectionSubtitle}
              </p>
            </div>

            {/* Switcher Trilíngue */}
            <div
              role="group"
              aria-label="Selecionar idioma dos Insights"
              className="inline-flex items-center bg-[#0e1117] border border-[#30363d] rounded-lg p-0.5 shrink-0"
            >
              {(["pt", "en", "es"] as InsightLanguage[]).map((code) => {
                const isActive = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    aria-pressed={isActive}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#1f6feb]/25 text-[#58a6ff]"
                        : "text-[#8b949e] hover:text-[#e6edf3]"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lista de Cards de Insights (até 6 itens) */}
          <div className="mt-3 space-y-2.5">
            {visibleInsights.map((insight) => {
              const hasImgError = Boolean(failedImages[insight.id]);
              return (
                <button
                  key={insight.id}
                  type="button"
                  onClick={() => setActiveInsight(insight)}
                  className="w-full text-left p-2.5 rounded-xl bg-[#0e1117]/80 hover:bg-[#1c2128] border border-[#30363d] hover:border-[#58a6ff]/50 transition-all duration-150 flex items-start gap-3 group cursor-pointer"
                >
                  {/* Miniatura Discreta */}
                  <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#30363d] bg-[#161b22] shrink-0 flex items-center justify-center">
                    {!hasImgError ? (
                      <img
                        src={insight.imageUrl}
                        alt={insight.imageAlt[lang]}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => handleImageError(insight.id)}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1f6feb]/25 to-[#0e1117] flex items-center justify-center text-[#58a6ff]">
                        <Globe2 className="w-5 h-5" />
                      </div>
                    )}
                  </div>

                  {/* Metadados + Título Conciso */}
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#58a6ff] truncate">
                        {insight.tag[lang]}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8b949e] group-hover:text-[#58a6ff] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>

                    <h3 className="text-[12.5px] font-semibold text-[#e6edf3] group-hover:text-[#58a6ff] transition-colors leading-snug line-clamp-3 mt-1">
                      {insight.title[lang]}
                    </h3>

                    <p className="text-[11px] text-[#8b949e] mt-1.5 truncate">
                      {insight.date} · {insight.author[lang]}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#21262d] flex items-center justify-between text-[10px] font-mono text-[#8b949e]">
            <span>{ui.maxItemsNote}</span>
            <span>{visibleInsights.length}/6</span>
          </div>
        </section>
      </aside>

      {/* Modal Interativo de Leitura Completa */}
      {activeInsight && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="insight-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-xs"
          onClick={() => setActiveInsight(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[90vh] bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header do Modal */}
            <div className="px-5 py-3.5 border-b border-[#21262d] bg-[#0e1117]/80 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-4 h-4 text-[#58a6ff] shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#58a6ff] truncate">
                  {activeInsight.tag[lang]}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  role="group"
                  aria-label="Selecionar idioma da leitura"
                  className="inline-flex items-center bg-[#161b22] border border-[#30363d] rounded-lg p-0.5"
                >
                  {(["pt", "en", "es"] as InsightLanguage[]).map((code) => {
                    const isActive = lang === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setLang(code)}
                        aria-pressed={isActive}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#1f6feb]/25 text-[#58a6ff]"
                            : "text-[#8b949e] hover:text-[#e6edf3]"
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveInsight(null)}
                  aria-label={ui.closeLabel}
                  className="p-1.5 rounded-lg text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Corpo com Rolagem */}
            <div className="overflow-y-auto flex-1">
              {/* Imagem em Destaque */}
              <div className="w-full aspect-16/9 max-h-[320px] bg-[#0e1117] border-b border-[#21262d] overflow-hidden flex items-center justify-center">
                {!failedImages[activeInsight.id] ? (
                  <img
                    src={activeInsight.imageUrl}
                    alt={activeInsight.imageAlt[lang]}
                    referrerPolicy="no-referrer"
                    onError={() => handleImageError(activeInsight.id)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#1f6feb]/20 via-[#161b22] to-[#0e1117] flex flex-col items-center justify-center gap-2 text-[#58a6ff]">
                    <Globe2 className="w-10 h-10" />
                    <span className="text-xs font-mono text-[#8b949e]">DinhEuro Editorial</span>
                  </div>
                )}
              </div>

              {/* Título, Metadados e Parágrafos */}
              <article className="p-5 sm:p-7 space-y-5">
                <header className="space-y-3 border-b border-[#21262d] pb-4">
                  <h2
                    id="insight-modal-title"
                    className="text-xl sm:text-2xl font-bold text-[#e6edf3] leading-tight tracking-tight"
                  >
                    {activeInsight.title[lang]}
                  </h2>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#8b949e]">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[#58a6ff] shrink-0" />
                      <span>
                        {activeInsight.date} • {activeInsight.author[lang]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#8b949e]">
                      <Building2 className="w-3.5 h-3.5 text-[#58a6ff] shrink-0" />
                      <span>
                        <strong className="text-[#c9d1d9] font-medium">{ui.sourceLabel}:</strong>{" "}
                        {activeInsight.source[lang]}
                      </span>
                    </div>
                  </div>
                </header>

                <div className="rounded-xl bg-[#0e1117] border border-[#30363d] p-4 space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#58a6ff]">
                    {ui.executiveSummaryLabel}
                  </div>
                  <p className="text-sm font-medium text-[#e6edf3] leading-relaxed">
                    {activeInsight.summary[lang]}
                  </p>
                </div>

                <div className="max-w-prose space-y-4 text-[15px] leading-[1.7] text-[#c9d1d9]">
                  {activeInsight.fullContent[lang].map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>
              </article>
            </div>

            {/* Footer do Modal */}
            <div className="px-5 py-3 border-t border-[#21262d] bg-[#0e1117]/80 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-[#8b949e] truncate flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5 text-[#58a6ff] shrink-0" />
                <span className="truncate">{activeInsight.source[lang]}</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveInsight(null)}
                className="px-4 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-semibold text-[#e6edf3] transition-colors cursor-pointer shrink-0"
              >
                {ui.closeLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default DailyInsightsSidebar;
