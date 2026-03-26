import { NormalizedPrice } from "./normalized-price.interface";

export interface OutlierThresholdConfig {
  minPrice: number;
  maxChangePercent: number;
  maxChangeWindowSeconds: number;
  iqrMultiplier: number;
  zScoreThreshold: number;
  madThreshold: number;
  minSamples: number;
}

export interface OutlierReason {
  strategy: "range" | "iqr" | "zscore" | "mad";
  code:
    | "NON_POSITIVE_PRICE"
    | "PRICE_CHANGE_TOO_LARGE"
    | "OUTSIDE_IQR_BOUNDS"
    | "ZSCORE_EXCEEDED"
    | "MAD_SCORE_EXCEEDED";
  message: string;
  value?: number;
  threshold?: number;
}

export interface OutlierResult {
  price: NormalizedPrice;
  isOutlier: boolean;
  reasons: OutlierReason[];
}

export interface SourceQualityMetric {
  source: string;
  totalCount: number;
  outlierCount: number;
  outlierRate: number;
}

export interface OutlierDetectionSummary {
  analyzedCount: number;
  outlierCount: number;
  cleanCount: number;
  thresholds: OutlierThresholdConfig;
}

export interface OutlierDetectionBatchResult {
  symbol: string;
  results: OutlierResult[];
  sourceMetrics: Record<string, SourceQualityMetric>;
  summary: OutlierDetectionSummary;
}
