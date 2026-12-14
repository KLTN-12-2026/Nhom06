import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { ReplacePromotionPoliciesDto } from './dto/promotion-policy.dto';
import { PromotionPoliciesService, PromotionPolicyResponse } from './promotion-policies.service';

@ApiTags('Expiry - Promotion policies')
@ApiBearerAuth()
@Controller('promotion-policies')
export class PromotionPoliciesController {
  constructor(private readonly service: PromotionPoliciesService) {}

  @Get()
  @Permissions('expiry.read')
  @ApiOperation({ summary: 'Xem chính sách khuyến mãi theo số ngày còn lại của lô' })
  list(): Promise<PromotionPolicyResponse[]> {
    return this.service.list();
  }

  @Put()
  @Permissions('expiry.manage')
  @ApiOperation({ summary: 'Cập nhật toàn bộ chính sách khuyến mãi (mức giảm tối đa theo khoảng ngày)' })
  replace(
    @Body() dto: ReplacePromotionPoliciesDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PromotionPolicyResponse[]> {
    return this.service.replace(dto, actor.id);
  }
}
