export const SQP_ID_V83_WEIGHTS = {
  businessQuality: 12,
  economicMoat: 8,
  financialStrength: 15,
  cashFlowQuality: 15,
  profitabilityValueCreation: 10,
  managementGovernance: 10,
  valuationAttractiveness: 10,
  dividendSustainability: 5,
  risk: 10,
  liquidityPortfolioFit: 5
} as const;
export type SqpDimension = keyof typeof SQP_ID_V83_WEIGHTS;
export type Confidence = "HIGH" | "MEDIUM" | "LOW";
export type DimensionEvidence = { score: number | null; rationale: string; evidenceRefs: string[] };
export type SqpScoreInput = Record<SqpDimension, DimensionEvidence>;
export type SqpScoreResult = {
  status: "COMPLETE" | "INCOMPLETE";
  score: number | null;
  dimensions: { key: SqpDimension; weight: number; score: number | null; weightedPoints: number | null; rationale: string; evidenceRefs: string[] }[];
  confidence: Confidence | null;
  minimumMosPct: number | null;
  band: "SUPERIOR" | "GOOD" | "AVERAGE" | "BELOW_AVERAGE" | "POOR" | null;
  missing: SqpDimension[];
};
export const SQP_DIMENSIONS = Object.keys(SQP_ID_V83_WEIGHTS) as SqpDimension[];
export function calculateSqpV83(input: SqpScoreInput, confidence: Confidence | null): SqpScoreResult {
  const dimensions = SQP_DIMENSIONS.map((key) => {
    const item = input[key];
    const score = item?.score;
    const valid = typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 100;
    return { key, weight: SQP_ID_V83_WEIGHTS[key], score: valid ? score : null,
      weightedPoints: valid ? (score * SQP_ID_V83_WEIGHTS[key]) / 100 : null,
      rationale: item?.rationale ?? "", evidenceRefs: item?.evidenceRefs ?? [] };
  });
  const missing = dimensions.filter(x => x.score === null || !x.rationale.trim() || x.evidenceRefs.length === 0).map(x=>x.key);
  const weightsTotal = Object.values(SQP_ID_V83_WEIGHTS).reduce((a,b)=>a+b,0);
  if (weightsTotal !== 100) throw new Error("Bobot SQP-ID V8.3 harus tepat 100%");
  const complete = missing.length === 0;
  const score = complete ? dimensions.reduce((sum,x)=>sum+(x.weightedPoints ?? 0),0) : null;
  const band = score === null ? null : score >= 90 ? "SUPERIOR" : score >= 70 ? "GOOD" : score >= 50 ? "AVERAGE" : score >= 30 ? "BELOW_AVERAGE" : "POOR";
  const minimumMosPct = confidence === "HIGH" ? 15 : confidence === "MEDIUM" ? 25 : confidence === "LOW" ? 35 : null;
  return { status: complete && confidence !== null ? "COMPLETE" : "INCOMPLETE", score, dimensions, confidence, minimumMosPct, band, missing };
}
