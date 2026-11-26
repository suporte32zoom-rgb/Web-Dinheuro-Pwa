export type InsightLanguage = "pt" | "en" | "es";

export interface DailyInsightItem {
  id: string;
  tag: Record<InsightLanguage, string>;
  title: Record<InsightLanguage, string>;
  summary: Record<InsightLanguage, string>;
  date: string;
  author: Record<InsightLanguage, string>;
  imageUrl: string;
  imageAlt: Record<InsightLanguage, string>;
  fullContent: Record<InsightLanguage, string[]>;
  source: Record<InsightLanguage, string>;
}

export const INSIGHTS_UI_COPY: Record<
  InsightLanguage,
  {
    matrixTitle: string;
    matrixSubtitle: string;
    openSimulator: string;
    sectionTitle: string;
    sectionSubtitle: string;
    readArticleHint: string;
    sourceLabel: string;
    closeLabel: string;
    maxItemsNote: string;
    exchangeBuyLabel: string;
    executiveSummaryLabel: string;
  }
> = {
  pt: {
    matrixTitle: "Matriz Cambial Global",
    matrixSubtitle: "Referência cambial sincronizada",
    openSimulator: "Abrir Simulador Completo >",
    sectionTitle: "Insights do Dia",
    sectionSubtitle: "Curadoria macro, comércio exterior e política econômica",
    readArticleHint: "Ler análise completa",
    sourceLabel: "Fonte oficial",
    closeLabel: "Fechar",
    maxItemsNote: "Edição diária • Atualização editorial",
    exchangeBuyLabel: "Spot",
    executiveSummaryLabel: "Resumo Executivo",
  },
  en: {
    matrixTitle: "Global FX Matrix",
    matrixSubtitle: "Synchronized currency benchmark",
    openSimulator: "Open Full Simulator >",
    sectionTitle: "Daily Insights",
    sectionSubtitle: "Macro curation, foreign trade & economic policy",
    readArticleHint: "Read full brief",
    sourceLabel: "Official source",
    closeLabel: "Close",
    maxItemsNote: "Daily edition • Editorial desk",
    exchangeBuyLabel: "Spot",
    executiveSummaryLabel: "Executive Summary",
  },
  es: {
    matrixTitle: "Matriz Cambiaria Global",
    matrixSubtitle: "Referencia cambiaria sincronizada",
    openSimulator: "Abrir Simulador Completo >",
    sectionTitle: "Insights del Día",
    sectionSubtitle: "Curaduría macro, comercio exterior y política económica",
    readArticleHint: "Leer análisis completo",
    sourceLabel: "Fuente oficial",
    closeLabel: "Cerrar",
    maxItemsNote: "Edición diaria • Mesa editorial",
    exchangeBuyLabel: "Spot",
    executiveSummaryLabel: "Resumen Ejecutivo",
  },
};

/**
 * Base editorial estruturada para comportar até 6 notícias/insights diários.
 * Para adicionar novos itens (até o limite de 6 exibidos na barra lateral),
 * basta inserir um novo objeto seguindo a interface DailyInsightItem.
 */
export const DAILY_INSIGHTS_DATA: DailyInsightItem[] = [
  {
    id: "mdic-apex-acordo-mercosul-ue-2026",
    tag: {
      pt: "Comércio Exterior",
      en: "Foreign Trade",
      es: "Comercio Exterior",
    },
    title: {
      pt: "MDIC e ApexBrasil lançam websérie sobre oportunidades do Acordo Mercosul – União Europeia",
      en: "MDIC and ApexBrasil launch webseries on Mercosur – European Union Agreement opportunities",
      es: "MDIC y ApexBrasil lanzan webserie sobre oportunidades del Acuerdo Mercosur – Unión Europea",
    },
    summary: {
      pt: "Série 'Do Acordo ao Mercado' reúne 10 episódios às terças e quintas para orientar empresas brasileiras no acesso a um bloco de 700 milhões de consumidores e PIB de US$ 22 trilhões.",
      en: "The 10-episode series 'Do Acordo ao Mercado' airs Tuesdays and Thursdays to guide Brazilian companies into a 700-million consumer market with US$ 22 trillion GDP.",
      es: "La serie 'Do Acordo ao Mercado' reúne 10 episodios los martes y jueves para orientar a empresas brasileñas en un mercado de 700 millones de personas y PIB de US$ 22 billones.",
    },
    date: "04/11/2026",
    author: {
      pt: "Por Fabiana Ceyhan",
      en: "By Fabiana Ceyhan",
      es: "Por Fabiana Ceyhan",
    },
    imageUrl: "./assets/aistudio/Capturar-1_94d673b9.webp",
    imageAlt: {
      pt: "Comércio internacional e relações institucionais entre Mercosul e União Europeia",
      en: "International trade and institutional relations between Mercosur and the European Union",
      es: "Comercio internacional y relaciones institucionales entre el Mercosur y la Unión Europea",
    },
    source: {
      pt: "Ministério do Desenvolvimento, Indústria, Comércio e Serviços (MDIC)",
      en: "Ministry of Development, Industry, Trade and Services (MDIC)",
      es: "Ministerio de Desarrollo, Industria, Comercio y Servicios (MDIC)",
    },
    fullContent: {
      pt: [
        "O Ministério do Desenvolvimento, Indústria, Comércio e Serviços (MDIC) e a Agência Brasileira de Promoção de Exportações e Investimentos (ApexBrasil) lançaram a websérie “Do Acordo ao Mercado”, uma iniciativa estratégica voltada a preparar o setor produtivo nacional para aproveitar plenamente as oportunidades comerciais geradas pelo Acordo Mercosul – União Europeia.",
        "Composta por 10 episódios inéditos, exibidos sempre às terças e quintas-feiras, a produção apresenta análises práticas sobre desoneração tarifária, regras de origem, sustentabilidade, certificações sanitárias e posicionamento competitivo em cadeias globais de valor. O tratado conecta um mercado integrado superior a 700 milhões de pessoas e um Produto Interno Bruto (PIB) combinado de aproximadamente US$ 22 trilhões.",
        "Ao longo da programação, lideranças técnicas e institucionais conduzem os debates sobre os caminhos práticos de internacionalização. A websérie conta com a participação do secretário-executivo do MDIC, Márcio Elias Rosa; da secretária de Comércio Exterior, Tatiana Prazeres; da diretora de Negociações Internacionais e Sustentabilidade, Daniela Ferreira de Matos; e do gerente de Inteligência de Mercado e Relações Internacionais da ApexBrasil, Laudemir Müller.",
        "Segundo os especialistas envolvidos no projeto, o objetivo central é traduzir as cláusulas técnicas do acordo em inteligência acionável para exportadores brasileiros de diferentes portes — desde grandes indústrias e cooperativas do agronegócio até pequenas e médias empresas (PMEs) interessadas em diversificar receitas em moeda forte e consolidar presença no mercado europeu.",
        "Além de detalhar os cronogramas de redução de tarifas e cotas de acesso, a série aborda exigências regulatórias contemporâneas, rastreabilidade ambiental e oportunidades em transição energética, tecnologia industrial e serviços qualificados, reforçando a previsibilidade jurídica e o potencial de atração de investimentos produtivos para o Brasil.",
      ],
      en: [
        "Brazil's Ministry of Development, Industry, Trade and Services (MDIC) and the Brazilian Trade and Investment Promotion Agency (ApexBrasil) launched the webseries “Do Acordo ao Mercado” (From Agreement to Market), a strategic initiative designed to prepare domestic businesses to capture trade opportunities arising from the Mercosur – European Union Agreement.",
        "Spanning 10 episodes released every Tuesday and Thursday, the series delivers practical insights on tariff phase-outs, rules of origin, sustainability standards, sanitary certifications, and competitive positioning across global value chains. The trade partnership bridges an integrated consumer market of over 700 million people and a combined GDP of approximately US$ 22 trillion.",
        "Throughout the series, senior trade officials and market intelligence specialists map out actionable internationalization pathways. Featured participants include MDIC Executive Secretary Márcio Elias Rosa, Foreign Trade Secretary Tatiana Prazeres, Director of International Negotiations Daniela Ferreira de Matos, and ApexBrasil executive Laudemir Müller.",
        "According to the leadership behind the initiative, the core goal is to translate complex treaty provisions into clear commercial strategy for Brazilian exporters of all sizes—from major industrial players and agribusiness cooperatives to small and medium-sized enterprises seeking hard-currency revenue diversification in Europe.",
        "In addition to detailing tariff elimination schedules and market-access quotas, the episodes cover contemporary regulatory compliance, environmental traceability, and new openings across energy transition, industrial technology, and high-value services—strengthening legal predictability and productive investment inflows.",
      ],
      es: [
        "El Ministerio de Desarrollo, Industria, Comercio y Servicios (MDIC) y la Agencia Brasileña de Promoción de Exportaciones e Inversiones (ApexBrasil) lanzaron la webserie “Do Acordo ao Mercado”, una iniciativa estratégica destinada a preparar al sector productivo para aprovechar las oportunidades comerciales del Acuerdo Mercosur – Unión Europea.",
        "Compuesta por 10 episodios emitidos los martes y jueves, la producción ofrece análisis prácticos sobre desgravación arancelaria, reglas de origen, sostenibilidad, certificaciones sanitarias y posicionamiento competitivo en las cadenas globales de valor. El acuerdo integra un mercado de más de 700 millones de personas y un Producto Interno Bruto (PIB) combinado de US$ 22 billones.",
        "A lo largo de los capítulos, autoridades técnicas e institucionales abordan rutas concretas de internacionalización. La webserie cuenta con la participación del secretario ejecutivo del MDIC, Márcio Elias Rosa; la secretaria de Comercio Exterior, Tatiana Prazeres; Daniela Ferreira de Matos; y Laudemir Müller, en representación de ApexBrasil.",
        "Según los especialistas del proyecto, el propósito central es traducir las disposiciones técnicas del tratado en inteligencia comercial aplicable para exportadores brasileños de distintos tamaños, desde grandes industrias y cooperativas agroindustriales hasta pymes interesadas en diversificar ingresos en divisas fuertes dentro del mercado europeo.",
        "Además de detallar los cronogramas de reducción arancelaria y cupos de acceso, la serie examina requisitos regulatorios actuales, trazabilidad ambiental y oportunidades en transición energética, tecnología industrial y servicios especializados, fortaleciendo la previsibilidad jurídica y la atracción de inversiones.",
      ],
    },
  },
  {
    id: "ue-crescimento-energia-inflacao-2026",
    tag: {
      pt: "MACROECONOMIA & EUROPA",
      en: "MACROECONOMICS & EUROPE",
      es: "MACROECONOMÍA Y EUROPA",
    },
    title: {
      pt: "União Europeia cresce acima do previsto mas energia mantém inflação elevada",
      en: "European Union grows above forecast, but energy keeps inflation elevated",
      es: "La Unión Europea crece por encima de lo previsto, pero la energía mantiene alta la inflación",
    },
    summary: {
      pt: "A Comissão Europeia elevou a projeção de crescimento da UE para 1,4% este ano impulsionada por exportações de tecnologia e energia, mas alerta que a inflação seguirá acima de 3% até 2027 devido aos altos custos energéticos.",
      en: "The European Commission raised its EU growth projection to 1.4% this year driven by technology and energy exports, but warns that inflation will remain above 3% through 2027 due to high energy costs.",
      es: "La Comisión Europea elevó su proyección de crecimiento de la UE al 1,4% este año impulsada por exportaciones de tecnología y energía, pero advierte que la inflación seguirá por encima del 3% hasta 2027 debido a los altos costos energéticos.",
    },
    date: "17/11/2026",
    author: {
      pt: "Por Quirino Mealha",
      en: "By Quirino Mealha",
      es: "Por Quirino Mealha",
    },
    imageUrl: "./assets/aistudio/Capturar-1_94d673b9.webp",
    imageAlt: {
      pt: "Comissário Europeu da Economia Valdis Dombrovskis durante pronunciamento na Comissão Europeia",
      en: "European Commissioner for Economy Valdis Dombrovskis speaking at a European Commission press briefing",
      es: "El comisario europeo de Economía, Valdis Dombrovskis, durante una comparecencia en la Comisión Europea",
    },
    source: {
      pt: "Euronews / Comissão Europeia",
      en: "Euronews / European Commission",
      es: "Euronews / Comisión Europea",
    },
    fullContent: {
      pt: [
        "A Comissão Europeia prevê que a economia da UE cresça 1,4% este ano (acima dos 1,1% estimados em maio), enquanto a zona euro deve avançar 1,2% em 2026 e 2027. O crescimento foi impulsionado pelas exportações de equipamentos de geração de energia, arrefecimento e fabricação de chips para centros de dados de IA e redes elétricas globais.",
        "Por outro lado, a inflação média da UE deve ficar em 3,3% este ano e 3,2% em 2027 (ante 2,4% previstos anteriormente), atingindo pico acima de 4% na virada do ano e retornando a 2,3% apenas em 2028, pressionada pelos custos energéticos decorrentes do conflito com o Irã e pelo repasse nas faturas domésticas de gás, eletricidade e alimentos.",
        "Segundo o comissário europeu da Economia, Valdis Dombrovskis, os preços elevados pressionam famílias e empresas. Ainda assim, a Comissão observa que uma queda recente de cerca de 20% no petróleo e gás desde o fim de outubro pode aliviar a inflação do próximo ano caso se mantenha.",
        "No campo fiscal e trabalhista, o défice orçamental agregado da UE deve subir de 3,1% para 3,6% do PIB, com a dívida pública alcançando 85,6% até 2028 e os juros do BCE pressionando o crédito. Entre as maiores economias da zona euro, a Espanha lidera o crescimento (2,6%), seguida por Alemanha (1,3%), Itália (1,0%) e França (0,4%). O mercado de trabalho segue resiliente com a criação estimada de 800 mil empregos e desemprego próximo de 6%, embora os salários reais cresçam apenas 0,6%.",
      ],
      en: [
        "The European Commission forecasts the EU economy will grow 1.4% this year (above the 1.1% estimated in May), while the euro area is projected to expand 1.2% in both 2026 and 2027. Growth has been propelled by exports of power-generation hardware, cooling systems, and chip-manufacturing equipment bound for AI data centers and global electrical grids.",
        "On the other hand, average EU inflation is projected at 3.3% this year and 3.2% in 2027 (up from 2.4% previously forecast), peaking above 4% around the turn of the year and easing back to 2.3% only in 2028, driven by energy costs stemming from the conflict with Iran and pass-through into household gas, electricity, and food bills.",
        "According to European Commissioner for Economy Valdis Dombrovskis, elevated prices are squeezing households and businesses alike. Even so, the Commission notes that a recent drop of roughly 20% in oil and gas prices since late October could help ease next year's inflation if sustained.",
        "On the fiscal and labor front, the EU's aggregate budget deficit is expected to widen from 3.1% to 3.6% of GDP, with public debt reaching 85.6% by 2028 and ECB interest rates tightening credit conditions. Among the largest eurozone economies, Spain leads growth (2.6%), followed by Germany (1.3%), Italy (1.0%), and France (0.4%). The labor market remains resilient with an estimated 800,000 jobs added and unemployment near 6%, though real wages are rising by just 0.6%.",
      ],
      es: [
        "La Comisión Europea prevé que la economía de la UE crezca un 1,4% este año (por encima del 1,1% estimado en mayo), mientras que la zona euro avanzará un 1,2% en 2026 y 2027. El crecimiento fue impulsado por las exportaciones de equipos de generación energética, refrigeración y fabricación de chips para centros de datos de IA y redes eléctricas globales.",
        "Por otro lado, la inflación media de la UE se situaría en el 3,3% este año y el 3,2% en 2027 (frente al 2,4% previsto anteriormente), alcanzando un pico superior al 4% en el cambio de año y regresando al 2,3% recién en 2028, presionada por los costos energéticos derivados del conflicto con Irán y su traslado a las facturas domésticas de gas, electricidad y alimentos.",
        "Según el comisario europeo de Economía, Valdis Dombrovskis, los precios elevados presionan a familias y empresas. Aun así, la Comisión señala que una caída reciente cercana al 20% en el petróleo y el gas desde finales de octubre podría aliviar la inflación del próximo año si se mantiene.",
        "En el ámbito fiscal y laboral, el déficit presupuestario agregado de la UE subiría del 3,1% al 3,6% del PIB, con la deuda pública alcanzando el 85,6% hacia 2028 y los tipos del BCE presionando el crédito. Entre las mayores economías de la eurozona, España lidera el crecimiento (2,6%), seguida por Alemania (1,3%), Italia (1,0%) y Francia (0,4%). El mercado laboral sigue resiliente con la creación estimada de 800 mil empleos y un desempleo cercano al 6%, aunque los salarios reales crecen apenas un 0,6%.",
      ],
    },
  },
];
