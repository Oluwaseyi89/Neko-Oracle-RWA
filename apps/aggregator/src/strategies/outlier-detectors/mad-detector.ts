import { NormalizedPrice } from "../../interfaces/normalized-price.interface";
import { OutlierReason } from "../../interfaces/outlier-result.interface";
import {
  OutlierDetector,
  OutlierDetectorContext,
} from "./outlier-detector.interface";

export class MadDetector implements OutlierDetector {
  readonly strategy = "mad" as const;

  detect(
    prices: NormalizedPrice[],
    context: OutlierDetectorContext,
  ): Map<number, OutlierReason[]> {
    const reasons = new Map<number, OutlierReason[]>();
    if (prices.length < context.thresholds.minSamples) {
      return reasons;
    }

    const values = prices.map((p) => p.price);
    const median = this.median(values);
    const absoluteDeviations = values.map((value) => Math.abs(value - median));
    const mad = this.median(absoluteDeviations);
    if (mad === 0) {
      return reasons;
    }

    prices.forEach((price, index) => {
      const modifiedZScore = (0.6745 * Math.abs(price.price - median)) / mad;

      if (modifiedZScore > context.thresholds.madThreshold) {
        reasons.set(index, [
          {
            strategy: this.strategy,
            code: "MAD_SCORE_EXCEEDED",
            message:
              `Modified z-score ${modifiedZScore.toFixed(4)} exceeds threshold ` +
              `${context.thresholds.madThreshold}`,
            value: modifiedZScore,
            threshold: context.thresholds.madThreshold,
          },
        ]);
      }
    });

    return reasons;
  }

  private median(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }

    const sorted = values.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);

    if (sorted.length % 2 === 0) {
      return (sorted[middle - 1] + sorted[middle]) / 2;
    }

    return sorted[middle];
  }
}
