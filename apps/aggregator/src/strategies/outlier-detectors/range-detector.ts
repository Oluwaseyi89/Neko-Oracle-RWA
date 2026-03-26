import { NormalizedPrice } from "../../interfaces/normalized-price.interface";
import { OutlierReason } from "../../interfaces/outlier-result.interface";
import {
  OutlierDetector,
  OutlierDetectorContext,
} from "./outlier-detector.interface";

export class RangeDetector implements OutlierDetector {
  readonly strategy = "range" as const;

  detect(
    prices: NormalizedPrice[],
    context: OutlierDetectorContext,
  ): Map<number, OutlierReason[]> {
    const reasons = new Map<number, OutlierReason[]>();

    prices.forEach((price, index) => {
      if (price.price <= context.thresholds.minPrice) {
        this.addReason(reasons, index, {
          strategy: this.strategy,
          code: "NON_POSITIVE_PRICE",
          message: `Price must be greater than ${context.thresholds.minPrice}`,
          value: price.price,
          threshold: context.thresholds.minPrice,
        });
      }
    });

    const bySource = new Map<
      string,
      Array<{ index: number; item: NormalizedPrice }>
    >();

    prices.forEach((item, index) => {
      const list = bySource.get(item.source) ?? [];
      list.push({ index, item });
      bySource.set(item.source, list);
    });

    for (const entries of bySource.values()) {
      const sorted = entries
        .slice()
        .sort((a, b) => a.item.timestamp - b.item.timestamp);

      for (let i = 1; i < sorted.length; i++) {
        const previous = sorted[i - 1];
        const current = sorted[i];

        if (previous.item.price <= 0) {
          continue;
        }

        const seconds =
          Math.abs(current.item.timestamp - previous.item.timestamp) / 1000;
        if (seconds > context.thresholds.maxChangeWindowSeconds) {
          continue;
        }

        const pctChange =
          (Math.abs(current.item.price - previous.item.price) /
            previous.item.price) *
          100;

        if (pctChange > context.thresholds.maxChangePercent) {
          this.addReason(reasons, current.index, {
            strategy: this.strategy,
            code: "PRICE_CHANGE_TOO_LARGE",
            message:
              `Price changed ${pctChange.toFixed(2)}% in ${seconds.toFixed(2)}s ` +
              `(max ${context.thresholds.maxChangePercent}%)`,
            value: pctChange,
            threshold: context.thresholds.maxChangePercent,
          });
        }
      }
    }

    return reasons;
  }

  private addReason(
    reasons: Map<number, OutlierReason[]>,
    index: number,
    reason: OutlierReason,
  ): void {
    const existing = reasons.get(index) ?? [];
    existing.push(reason);
    reasons.set(index, existing);
  }
}
