import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { of, firstValueFrom } from "rxjs";
import { NormalizedPrice } from "../interfaces/normalized-price.interface";
import { OutlierDetectionService } from "./outlier-detection.service";

describe("OutlierDetectionService", () => {
  let service: OutlierDetectionService;
  let config: Record<string, string>;

  beforeEach(async () => {
    config = {};

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutlierDetectionService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string): string | undefined => config[key],
          },
        },
      ],
    }).compile();

    service = module.get<OutlierDetectionService>(OutlierDetectionService);
  });

  const now = Date.now();

  const buildPrices = (
    values: Array<{ source: string; price: number; offsetMs?: number }>,
  ): NormalizedPrice[] =>
    values.map((value, index) => ({
      symbol: "AAPL",
      source: value.source,
      price: value.price,
      timestamp: now + (value.offsetMs ?? index * 1000),
    }));

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should detect non-positive prices", () => {
    const prices = buildPrices([
      { source: "alpha_vantage", price: 120 },
      { source: "finnhub", price: 0 },
      { source: "yahoo_finance", price: -10 },
    ]);

    const result = service.detect("AAPL", prices);
    const zeroPrice = result.results.find((item) => item.price.price === 0);
    const negativePrice = result.results.find(
      (item) => item.price.price === -10,
    );

    expect(zeroPrice?.isOutlier).toBe(true);
    expect(negativePrice?.isOutlier).toBe(true);
    expect(
      zeroPrice?.reasons.some((reason) => reason.code === "NON_POSITIVE_PRICE"),
    ).toBe(true);
    expect(
      negativePrice?.reasons.some(
        (reason) => reason.code === "NON_POSITIVE_PRICE",
      ),
    ).toBe(true);
  });

  it("should detect abrupt source price changes within configured window", () => {
    const prices = buildPrices([
      { source: "alpha_vantage", price: 100, offsetMs: 0 },
      { source: "alpha_vantage", price: 170, offsetMs: 2000 },
      { source: "finnhub", price: 101, offsetMs: 0 },
    ]);

    const result = service.detect("AAPL", prices);
    const changed = result.results.find((item) => item.price.price === 170);

    expect(changed?.isOutlier).toBe(true);
    expect(
      changed?.reasons.some(
        (reason) => reason.code === "PRICE_CHANGE_TOO_LARGE",
      ),
    ).toBe(true);
  });

  it("should implement IQR, Z-score and MAD detections", () => {
    const strictThresholds = {
      OUTLIER_ZSCORE_THRESHOLD: "1.9",
      OUTLIER_MAD_THRESHOLD: "2",
    };
    const localService = new OutlierDetectionService({
      get: (key: string): string | undefined => strictThresholds[key],
    } as ConfigService);

    const prices = buildPrices([
      { source: "s1", price: 100 },
      { source: "s2", price: 101 },
      { source: "s3", price: 99 },
      { source: "s4", price: 100 },
      { source: "s5", price: 300 },
    ]);

    const result = localService.detect("AAPL", prices);
    const extreme = result.results.find((item) => item.price.price === 300);

    expect(extreme?.isOutlier).toBe(true);
    expect(extreme?.reasons.some((reason) => reason.strategy === "iqr")).toBe(
      true,
    );
    expect(
      extreme?.reasons.some((reason) => reason.strategy === "zscore"),
    ).toBe(true);
    expect(extreme?.reasons.some((reason) => reason.strategy === "mad")).toBe(
      true,
    );
  });

  it("should keep all records and mark outliers instead of dropping them", () => {
    const prices = buildPrices([
      { source: "s1", price: 100 },
      { source: "s2", price: 101 },
      { source: "s3", price: -1 },
    ]);

    const result = service.detect("AAPL", prices);
    const clean = service.getCleanPrices(result);

    expect(result.summary.analyzedCount).toBe(3);
    expect(result.results).toHaveLength(3);
    expect(clean).toHaveLength(2);
  });

  it("should calculate source quality metrics", () => {
    const prices = buildPrices([
      { source: "alpha_vantage", price: 100 },
      { source: "alpha_vantage", price: -5 },
      { source: "finnhub", price: 102 },
    ]);

    const result = service.detect("AAPL", prices);

    expect(result.sourceMetrics.alpha_vantage.totalCount).toBe(2);
    expect(result.sourceMetrics.alpha_vantage.outlierCount).toBe(1);
    expect(result.sourceMetrics.alpha_vantage.outlierRate).toBeCloseTo(50, 3);
    expect(result.sourceMetrics.finnhub.outlierRate).toBe(0);
  });

  it("should handle empty and insufficient samples without crashing", () => {
    const empty = service.detect("AAPL", []);
    const small = service.detect(
      "AAPL",
      buildPrices([
        { source: "s1", price: 100 },
        { source: "s2", price: 100.1 },
      ]),
    );

    expect(empty.summary.analyzedCount).toBe(0);
    expect(empty.results).toHaveLength(0);
    expect(small.summary.analyzedCount).toBe(2);
    expect(() => small.results).not.toThrow();
  });

  it("should support RxJS stream processing", async () => {
    const prices = buildPrices([
      { source: "s1", price: 100 },
      { source: "s2", price: 105 },
      { source: "s3", price: -1 },
    ]);

    const stream$ = service.detectFromStream("AAPL", of(prices));
    const result = await firstValueFrom(stream$);

    expect(result.summary.analyzedCount).toBe(3);
    expect(result.summary.outlierCount).toBe(1);
  });
});
