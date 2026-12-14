import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class PromotionPolicyItemDto {
  @ApiProperty({ description: 'Số ngày còn lại tối thiểu của khoảng (>= 0)' })
  @Type(() => Number)
  @IsInt({ message: 'Số ngày phải là số nguyên' })
  @Min(0, { message: 'Số ngày không được âm' })
  minDays!: number;

  @ApiProperty({ description: 'Số ngày còn lại tối đa của khoảng' })
  @Type(() => Number)
  @IsInt({ message: 'Số ngày phải là số nguyên' })
  @Min(0, { message: 'Số ngày không được âm' })
  maxDays!: number;

  @ApiProperty({ description: 'Mức giảm giá tối đa được phép đề xuất (%)' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Mức giảm không hợp lệ' })
  @Min(0, { message: 'Mức giảm không được âm' })
  @Max(100, { message: 'Mức giảm tối đa 100%' })
  maxDiscountPct!: number;
}

export class ReplacePromotionPoliciesDto {
  @ApiProperty({ type: [PromotionPolicyItemDto] })
  @IsArray({ message: 'Danh sách chính sách không hợp lệ' })
  @ArrayMaxSize(10, { message: 'Tối đa 10 khoảng chính sách' })
  @ValidateNested({ each: true })
  @Type(() => PromotionPolicyItemDto)
  items!: PromotionPolicyItemDto[];
}
