import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Observable, map } from "rxjs";
import { NormalizedPrice } from "../interfaces/normalized-price.interface";
import {
  OutlierDetectionBatchResult,
  OutlierReason,
  OutlierThresholdConfig,
  SourceQualityMetric,
} from "../interfaces/outlier-result.interface";
import { IqrDetector } from "../strategies/outlier-detectors/iqr-detector";
import { MadDetector } from "../strategies/outlier-detectors/mad-detector";
import {
  OutlierDetector,
  OutlierDetectorContext,
} from "../strategies/outlier-detectors/outlier-detector.interface";
import { RangeDetector } from "../strategies/outlier-detectors/range-detector";
import { ZscoreDetector } from "../strategies/outlier-detectors/zscore-detector";

@Injectable()
export class OutlierDetectionService {
  private readonly logger = new Logger(OutlierDetectionService.name);
  private readonly detectors: OutlierDetector[];
  private readonly thresholds: OutlierThresholdConfig;

  constructor(private readonly configService: ConfigService) {
    this.detectors = [
      new RangeDetector(),
      new IqrDetector(),
      new ZscoreDetector(),
      new MadDetector(),
    ];

    this.thresholds = {
      minPrice: this.getNumberConfig("OUTLIER_MIN_PRICE", 0),
      maxChangePercent: this.getNumberConfig("OUTLIER_MAX_CHANGE_PERCENT", 50),
      maxChangeWindowSeconds: this.getNumberConfig(
        "OUTLIER_MAX_CHANGE_WINDOW_SECONDS",
        10,
      ),
      iqrMultiplier: this.getNumberConfig("OUTLIER_IQR_MULTIPLIER", 1.5),
      zScoreThreshold: this.getNumberConfig("OUTLIER_ZSCORE_THRESHOLD", 3),
      madThreshold: this.getNumberConfig("OUTLIER_MAD_THRESHOLD", 3.5),
      minSamples: this.getNumberConfig("OUTLIER_MIN_SAMPLES", 3),
    };
  }

  detect(
    symbol: string,
    prices: NormalizedPrice[],
  ): OutlierDetectionBatchResult {
    if (!prices || prices.length === 0) {
      return {
        symbol,
        results: [],
        sourceMetrics: {},
        summary: {
          analyzedCount: 0,
          outlierCount: 0,
          cleanCount: 0,
          thresholds: this.thresholds,
        },
      };
    }

    const context: OutlierDetectorContext = {
      thresholds: this.thresholds,
    };
    const reasonsByIndex = new Map<number, OutlierReason[]>();

    for (const detector of this.detectors) {
      const detectorReasons = detector.detect(prices, context);
      for (const [index, reasons] of detectorReasons.entries()) {
        const existing = reasonsByIndex.get(index) ?? [];
        reasonsByIndex.set(index, [...existing, ...reasons]);
      }
    }

    const results = prices.map((price, index) => {
      const reasons = reasonsByIndex.get(index) ?? [];
      const isOutlier = reasons.length > 0;

      if (isOutlier) {
        this.logger.warn(
          `Outlier detected: symbol=${price.symbol} source=${price.source} ` +
            `price=${price.price} reasons=${reasons
              .map((reason) => reason.code)
              .join(",")}`,
        );
      }

      return {
        price,
        isOutlier,
        reasons,
      };
    });

    const outlierCount = results.filter((result) => result.isOutlier).length;

    return {
      symbol,
      results,
      sourceMetrics: this.calculateSourceMetrics(results),
      summary: {
        analyzedCount: results.length,
        outlierCount,
        cleanCount: results.length - outlierCount,
        thresholds: this.thresholds,
      },
    };
  }

  getCleanPrices(result: OutlierDetectionBatchResult): NormalizedPrice[] {
    return result.results
      .filter((item) => !item.isOutlier)
      .map((item) => item.price);
  }

  detectFromStream(
    symbol: string,
    priceStream$: Observable<NormalizedPrice[]>,
  ): Observable<OutlierDetectionBatchResult> {
    return priceStream$.pipe(map((prices) => this.detect(symbol, prices)));
  }

  private calculateSourceMetrics(
    results: OutlierDetectionBatchResult["results"],
  ): Record<string, SourceQualityMetric> {
    const metrics = new Map<string, SourceQualityMetric>();

    for (const result of results) {
      const source = result.price.source;
      const sourceMetric = metrics.get(source) ?? {
        source,
        totalCount: 0,
        outlierCount: 0,
        outlierRate: 0,
      };

      sourceMetric.totalCount += 1;
      if (result.isOutlier) {
        sourceMetric.outlierCount += 1;
      }

      metrics.set(source, sourceMetric);
    }

    for (const sourceMetric of metrics.values()) {
      sourceMetric.outlierRate =
        sourceMetric.totalCount === 0
          ? 0
          : (sourceMetric.outlierCount / sourceMetric.totalCount) * 100;
    }

    return Object.fromEntries(Array.from(metrics.entries()));
  }

  private getNumberConfig(key: string, defaultValue: number): number {
    const value = this.configService.get<string>(key);
    if (value === undefined || value === null || value.trim() === "") {
      return defaultValue;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
  }
}
