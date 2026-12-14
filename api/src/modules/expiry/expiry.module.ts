import { Module } from '@nestjs/common';
import { ExpiryAlertsController } from './expiry-alerts.controller';
import { ExpiryAlertsService } from './expiry-alerts.service';
import { ExpirySchedulerService } from './expiry-scheduler.service';
import { ExpiryThresholdsController } from './expiry-thresholds.controller';
import { ExpiryThresholdsService } from './expiry-thresholds.service';
import { PromotionPoliciesController } from './promotion-policies.controller';
import { PromotionPoliciesService } from './promotion-policies.service';

@Module({
  controllers: [ExpiryThresholdsController, ExpiryAlertsController, PromotionPoliciesController],
  providers: [ExpiryThresholdsService, ExpiryAlertsService, ExpirySchedulerService, PromotionPoliciesService],
  exports: [ExpiryThresholdsService, ExpiryAlertsService],
})
export class ExpiryModule {}
