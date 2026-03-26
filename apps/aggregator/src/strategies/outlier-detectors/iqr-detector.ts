import { NormalizedPrice } from "../../interfaces/normalized-price.interface";
import { OutlierReason } from "../../interfaces/outlier-result.interface";
import {
  OutlierDetector,
  OutlierDetectorContext,
} from "./outlier-detector.interface";

export class IqrDetector implements OutlierDetector {
  readonly strategy = "iqr" as const;

  detect(
    prices: NormalizedPrice[],
    context: OutlierDetectorContext,
  ): Map<number, OutlierReason[]> {
    const reasons = new Map<number, OutlierReason[]>();
    if (prices.length < context.thresholds.minSamples) {
      return reasons;
    }

    const values = prices.map((p) => p.price);
    const sorted = values.slice().sort((a, b) => a - b);
    const q1 = this.quantile(sorted, 0.25);
    const q3 = this.quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerBound = q1 - context.thresholds.iqrMultiplier * iqr;
    const upperBound = q3 + context.thresholds.iqrMultiplier * iqr;

    prices.forEach((price, index) => {
      if (price.price < lowerBound || price.price > upperBound) {
        reasons.set(index, [
          {
            strategy: this.strategy,
            code: "OUTSIDE_IQR_BOUNDS",
            message: `Price outside IQR bounds [${lowerBound.toFixed(4)}, ${upperBound.toFixed(4)}]`,
            value: price.price,
            threshold: context.thresholds.iqrMultiplier,
          },
        ]);
      }
    });

    return reasons;
  }

  private quantile(sortedValues: number[], q: number): number {
    if (sortedValues.length === 0) {
      return 0;
    }
    const pos = (sortedValues.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;

    if (sortedValues[base + 1] !== undefined) {
      return (
        sortedValues[base] +
        rest * (sortedValues[base + 1] - sortedValues[base])
      );
    }
    return sortedValues[base];
  }
}
