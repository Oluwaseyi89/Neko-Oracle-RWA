import { NormalizedPrice } from "../../interfaces/normalized-price.interface";
import { OutlierReason } from "../../interfaces/outlier-result.interface";
import {
  OutlierDetector,
  OutlierDetectorContext,
} from "./outlier-detector.interface";

export class ZscoreDetector implements OutlierDetector {
  readonly strategy = "zscore" as const;

  detect(
    prices: NormalizedPrice[],
    context: OutlierDetectorContext,
  ): Map<number, OutlierReason[]> {
    const reasons = new Map<number, OutlierReason[]>();
    if (prices.length < context.thresholds.minSamples) {
      return reasons;
    }

    const values = prices.map((p) => p.price);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
      values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) /
      values.length;
    const stdDev = Math.sqrt(variance);
    if (stdDev === 0) {
      return reasons;
    }

    prices.forEach((price, index) => {
      const zScore = Math.abs((price.price - mean) / stdDev);
      if (zScore > context.thresholds.zScoreThreshold) {
        reasons.set(index, [
          {
            strategy: this.strategy,
            code: "ZSCORE_EXCEEDED",
            message: `Absolute z-score ${zScore.toFixed(4)} exceeds threshold ${context.thresholds.zScoreThreshold}`,
            value: zScore,
            threshold: context.thresholds.zScoreThreshold,
          },
        ]);
      }
    });

    return reasons;
  }
}
