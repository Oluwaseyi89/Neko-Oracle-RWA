import { NormalizedPrice } from "../../interfaces/normalized-price.interface";
import {
  OutlierReason,
  OutlierThresholdConfig,
} from "../../interfaces/outlier-result.interface";

export interface OutlierDetectorContext {
  thresholds: OutlierThresholdConfig;
}

export interface OutlierDetector {
  readonly strategy: OutlierReason["strategy"];
  detect(
    prices: NormalizedPrice[],
    context: OutlierDetectorContext,
  ): Map<number, OutlierReason[]>;
}
