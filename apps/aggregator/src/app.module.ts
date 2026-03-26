import { Module } from "@nestjs/common";
import { NormalizationModule } from "./modules/normalization.module";
import { ConfigModule } from "@nestjs/config";
import { AggregationService } from "./services/aggregation.service";
import { HealthModule } from "./health/health.module";
import { MetricsModule } from "./metrics/metrics.module";
import { DebugModule } from "./debug/debug.module";
import { HttpModule } from "@nestjs/axios";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { DataReceptionService } from "./services/data-reception.service";
import { OutlierDetectionService } from "./services/outlier-detection.service";

@Module({
  imports: [
    NormalizationModule,
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" }),
    HealthModule,
    MetricsModule,
    DebugModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    EventEmitterModule.forRoot(),
  ],
  controllers: [],
  providers: [
    DataReceptionService,
    OutlierDetectionService,
    AggregationService,
  ],
  exports: [AggregationService],
})
export class AppModule {}
