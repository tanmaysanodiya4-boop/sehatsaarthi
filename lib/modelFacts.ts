/**
 * Single source of truth for every cost-model fact shown to users.
 *
 * All numbers come from /public/model/metrics.json (written by ml/train.py).
 * UI, i18n strings and docs must NOT hard-code tree counts, MAE, RMSE, R², row counts
 * or coverage — import from here instead. `lib/__tests__/modelHonesty.test.ts` enforces this.
 *
 * Honesty rule: the ML model may only be described as having "lower error" when
 * metrics.json shows its test MAE is lower than the formula baseline's.
 */
import intentRaw from "../public/model/intent_metrics.json";
import metricsRaw from "../public/model/metrics.json";
import triageRaw from "../public/model/triage_metrics.json";

type Lang = "en" | "hi";

interface MetricsJson {
  modelType: string;
  hyperparameters: { n_estimators: number; max_depth: number; learning_rate: number };
  totalRows: number;
  trainRows: number;
  testRows: number;
  maeInr: number;
  rmseInr: number;
  r2Inr: number;
  r2Log: number;
  intervalCalibration?: { calibratedCoverage80: number; avgIntervalWidthInr: number };
  baselineComparison: {
    formula: string;
    baselineMaeInr: number;
    baselineRmseInr: number;
    baselineR2Inr: number;
    mlMaeInr: number;
  };
  champion?: string;
  noiseFloorMaeInr: number;
  crossValidation: { folds: number; mlMaeInr: number; formulaMaeInr: number; foldsWonByMl: number };
  unseenTreatments: { mlMaeInr: number; formulaMaeInr: number };
}

const m = metricsRaw as unknown as MetricsJson;

const MODEL_TYPE_LABELS: Record<string, { en: string; hi: string }> = {
  GradientBoostingRegressor: { en: "Gradient Boosting", hi: "ग्रेडिएंट बूस्टिंग" },
};

export type ChampionName = "formula" | "ml" | "hybrid";

/** Champion = lowest test MAE. Uses metrics.champion when train.py exports it. */
function deriveChampion(): ChampionName {
  if (m.champion === "formula" || m.champion === "ml" || m.champion === "hybrid") return m.champion;
  return m.baselineComparison.mlMaeInr < m.baselineComparison.baselineMaeInr ? "ml" : "formula";
}

export const MODEL_FACTS = {
  modelType: m.modelType,
  modelTypeLabel: MODEL_TYPE_LABELS[m.modelType] ?? { en: m.modelType, hi: m.modelType },
  treeCount: m.hyperparameters.n_estimators,
  totalRows: m.totalRows,
  trainRows: m.trainRows,
  testRows: m.testRows,
  mlMaeInr: m.baselineComparison.mlMaeInr,
  mlRmseInr: m.rmseInr,
  mlR2Inr: m.r2Inr,
  mlR2Log: m.r2Log,
  formulaMaeInr: m.baselineComparison.baselineMaeInr,
  formulaRmseInr: m.baselineComparison.baselineRmseInr,
  formulaR2Inr: m.baselineComparison.baselineR2Inr,
  formulaDescription: m.baselineComparison.formula,
  coverage80: m.intervalCalibration?.calibratedCoverage80 ?? null,
  avgIntervalWidthInr: m.intervalCalibration?.avgIntervalWidthInr ?? null,
  champion: deriveChampion(),
} as const;

export const mlHasLowerError = MODEL_FACTS.mlMaeInr < MODEL_FACTS.formulaMaeInr;

export function formatInrPlain(value: number): string {
  return `Rs ${Math.round(value).toLocaleString("en-IN")}`;
}

function pct(v: number | null): string {
  return v == null ? "—" : `${(v * 100).toFixed(1)}%`;
}

/**
 * The generated comparison sentence. Switches automatically on the metrics:
 * only says the ML model has "lower error" if its MAE really is lower.
 */
export function modelComparisonSentence(lang: Lang = "en"): string {
  return comparisonSentenceFor(
    { mlMaeInr: MODEL_FACTS.mlMaeInr, formulaMaeInr: MODEL_FACTS.formulaMaeInr, testRows: MODEL_FACTS.testRows },
    lang
  );
}

/** Pure version (testable with any numbers). */
export function comparisonSentenceFor(
  x: { mlMaeInr: number; formulaMaeInr: number; testRows: number },
  lang: Lang = "en"
): string {
  const f = formatInrPlain(x.formulaMaeInr);
  const ml = formatInrPlain(x.mlMaeInr);
  const n = x.testRows.toLocaleString("en-IN");
  if (x.mlMaeInr < x.formulaMaeInr) {
    return lang === "hi"
      ? `हमारे ${n} सिंथेटिक टेस्ट मामलों पर ML मॉडल की औसत त्रुटि कम है (${ml}, जबकि सरल फॉर्मूला की ${f})। यह व्याख्या और अनिश्चितता सीमा भी देता है।`
      : `On our ${n} synthetic test cases the ML model has the lower average error (${ml} vs ${f} for the simple pricing formula). It also adds explainability and uncertainty ranges.`;
  }
  return lang === "hi"
    ? `हमारे ${n} सिंथेटिक टेस्ट मामलों पर अभी सरल मूल्य फॉर्मूला की औसत त्रुटि कम है (${f}, जबकि ML मॉडल की ${ml})। ML मॉडल व्याख्या और अनिश्चितता सीमा जोड़ता है, और इसे असली अस्पताल बिलों पर दोबारा प्रशिक्षित करने के लिए बनाया गया है।`
    : `On our ${n} synthetic test cases the simple pricing formula currently has the lower average error (${f} vs ${ml} for the ML model). The ML model adds explainability and uncertainty ranges, and is built to be retrained on real hospital bills.`;
}

/**
 * Which model lib/costEstimator.ts actually uses for the point estimate today.
 * Keep in sync with costEstimator.estimate(): formula price x learned correction.
 */
export const POINT_ESTIMATE_SOURCE: ChampionName = "hybrid";

const NAMES: Record<ChampionName, { en: string; hi: string }> = {
  formula: { en: "the simple formula", hi: "सरल फॉर्मूला" },
  ml: { en: "the ML model", hi: "ML मॉडल" },
  hybrid: { en: "the hybrid model (formula × learned correction)", hi: "हाइब्रिड मॉडल (फॉर्मूला × सीखा गया सुधार)" },
};

/** Says which model produces the estimate on /cost and whether it is the lowest-error one. */
export function championSentence(lang: Lang = "en"): string {
  const used = NAMES[POINT_ESTIMATE_SOURCE][lang];
  const best = NAMES[MODEL_FACTS.champion][lang];
  if (POINT_ESTIMATE_SOURCE === MODEL_FACTS.champion) {
    return lang === "hi"
      ? `दिखाया गया मुख्य अनुमान ${used} से है, जिसकी टेस्ट त्रुटि सबसे कम है।`
      : `The estimate shown comes from ${used}, which has the lowest test error.`;
  }
  return lang === "hi"
    ? `दिखाया गया मुख्य अनुमान ${used} से है। टेस्ट सेट पर ${best} की औसत त्रुटि कम है, इसलिए तुलना के लिए फॉर्मूला आंकड़ा भी साथ दिखाया गया है।`
    : `The estimate shown comes from ${used}. On the test set ${best} has the lower average error, so the formula figure is shown alongside for comparison.`;
}

/** How sturdy the result is: repeated splits, treatments never seen in training, and the best possible error. */
export function robustnessPoints(lang: Lang = "en"): string[] {
  const cv = m.crossValidation;
  const un = m.unseenTreatments;
  const r = formatInrPlain;
  return lang === "hi"
    ? [
        `${cv.folds} अलग-अलग बंटवारों में से ${cv.foldsWonByMl} में हाइब्रिड मॉडल की त्रुटि फॉर्मूला से कम रही (औसत ${r(cv.mlMaeInr)} बनाम ${r(cv.formulaMaeInr)})।`,
        `जो इलाज मॉडल ने कभी नहीं देखे, उन पर भी: ${r(un.mlMaeInr)} बनाम ${r(un.formulaMaeInr)}।`,
        `इस डेटा में संयोग (जटिलताएं, बिल का अंतर) के कारण कोई भी मॉडल लगभग ${r(m.noiseFloorMaeInr)} से कम त्रुटि नहीं पा सकता।`,
        "यह सब सिंथेटिक डेटा पर है। असली अस्पताल बिलों पर जांच अभी बाकी है।",
      ]
    : [
        `The hybrid model had lower error than the formula in ${cv.foldsWonByMl} of ${cv.folds} different splits (average ${r(cv.mlMaeInr)} vs ${r(cv.formulaMaeInr)}).`,
        `On treatments it never saw in training: ${r(un.mlMaeInr)} vs ${r(un.formulaMaeInr)}.`,
        `Chance (complications, billing differences) means no model could get below about ${r(m.noiseFloorMaeInr)} on this data.`,
        "All of this is on synthetic data. It has not been checked against real hospital bills yet.",
      ];
}

/** Saarthi's own model that works out what the user wants (ml/train_intent.py). */
export function intentModelPoint(lang: Lang = "en"): string {
  const pct = `${(intentRaw.accuracy * 100).toFixed(1)}%`;
  const guess = `${(intentRaw.guessBaseline * 100).toFixed(0)}%`;
  return lang === "hi"
    ? `सारथी का अपना छोटा मॉडल पहचानता है कि आप क्या चाहते हैं (${intentRaw.intents.length} तरह के काम)। ${intentRaw.testSentences} अनदेखे वाक्यों पर ${pct} सही, जबकि तुक्का ${guess} सही होता। ये वाक्य AI ने लिखे थे, असली लोगों से नहीं लिए गए।`
    : `Saarthi's own small model works out what you want (${intentRaw.intents.length} kinds of request). It was right on ${pct} of ${intentRaw.testSentences} sentences it had never seen, where guessing would get ${guess}. Those sentences were written by AI, not collected from real people.`;
}

/** Our own danger and department model (ml/triage). Scored once, inside the app, on messages it had never seen. */
export function triageModelPoint(lang: Lang = "en"): string {
  const pc = (v: number) => `${Math.round(v * 100)}%`;
  const { rulesOnly: a, rulesAndModel: b } = triageRaw;
  return lang === "hi"
    ? `खतरा पहचानने का हमारा अपना मॉडल: ${triageRaw.dangerMessages} खतरे वाले अनदेखे संदेशों में से ऐप ने ${pc(b.dangerFound)} पकड़े (सिर्फ़ नियमों से ${pc(a.dangerFound)})। सावधानी की कीमत: आम बीमारी के ${pc(b.falseAlarmOrdinaryIllness)} संदेश भी इमरजेंसी मान लिए गए (पहले ${pc(a.falseAlarmOrdinaryIllness)})। ${triageRaw.departments} में से सही विभाग ${pc(b.departmentRight)} बार चुना (पहले ${pc(a.departmentRight)})। संदेश AI ने लिखे थे, असली मरीज़ों के नहीं हैं, और किसी डॉक्टर ने इस मॉडल की जाँच नहीं की है। असल ज़िंदगी में यह चूक सकता है, इसलिए शक हो तो 108 पर कॉल कीजिए।`
    : `Our own danger model: the app caught ${pc(b.dangerFound)} of ${triageRaw.dangerMessages} dangerous messages it had never seen (fixed rules alone: ${pc(a.dangerFound)}). The price of being careful: ${pc(b.falseAlarmOrdinaryIllness)} of ordinary illness messages were also treated as an emergency (before: ${pc(a.falseAlarmOrdinaryIllness)}). It chose the right one of ${triageRaw.departments} departments ${pc(b.departmentRight)} of the time (before: ${pc(a.departmentRight)}). The messages were written by AI, not by real patients, and no doctor has checked this model. It can still miss a real emergency, so if in doubt, call 108.`;
}

/** Short one-line description of the model, e.g. for hero stats and badges. */
export function modelShortLabel(lang: Lang = "en"): string {
  const t = MODEL_FACTS.modelTypeLabel[lang];
  return lang === "hi"
    ? `${t} · ${MODEL_FACTS.treeCount} ट्री`
    : `${t} · ${MODEL_FACTS.treeCount} trees`;
}

/** Description of training data, generated from metrics. */
export function modelTrainingSentence(lang: Lang = "en", treatmentCount?: number): string {
  const rows = MODEL_FACTS.trainRows.toLocaleString("en-IN");
  const t = MODEL_FACTS.modelTypeLabel[lang];
  const tc = treatmentCount ? ` ${lang === "hi" ? `${treatmentCount} उपचारों के` : `across ${treatmentCount} treatments`}` : "";
  return lang === "hi"
    ? `${rows} सिंथेटिक टियर 2/3 मामलों${tc} पर प्रशिक्षित ${t} मॉडल (${MODEL_FACTS.treeCount} ट्री), सरल फॉर्मूला के साथ तुलना, P10–P90 सीमा और पारदर्शी विवरण।`
    : `A ${t} model (${MODEL_FACTS.treeCount} trees) trained on ${rows} synthetic Tier 2/3 episodes${tc}, checked against a simple pricing formula, with P10–P90 ranges and transparent breakdowns.`;
}

export function coverageSentence(lang: Lang = "en"): string {
  return lang === "hi"
    ? `80% सीमा ने टेस्ट मामलों में से ${pct(MODEL_FACTS.coverage80)} को सही ढंग से कवर किया।`
    : `The 80% range contained the true cost for ${pct(MODEL_FACTS.coverage80)} of test cases.`;
}
