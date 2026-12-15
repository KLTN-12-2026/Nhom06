import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { trimOptionalToNull, trimOptionalToUndefined } from '../../../catalog/dto/catalog-common.dto';
import { PROPOSAL_ACTION_TYPES, ProposalActionType } from '../domain/rules';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class ApproveProposalDto {
  @ApiPropertyOptional({ nullable: true, description: 'Lưu ý cho người thực hiện phương án' })
  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString({ message: 'Ý kiến không hợp lệ' })
  note?: string | null;

  @ApiPropertyOptional({
    description: 'ID người phụ trách thực hiện (mặc định là người phê duyệt)',
  })
  @IsOptional()
  @Transform(trimOptionalToUndefined)
  @IsUUID('4', { message: 'Mã người phụ trách không đúng định dạng UUID' })
  responsibleUserId?: string;

  @ApiPropertyOptional({
    enum: PROPOSAL_ACTION_TYPES,
    description: 'Phương án quản lý chọn (phải thuộc danh sách phương án được phép); bỏ trống = phương án theo quy tắc',
  })
  @IsOptional()
  @IsIn(PROPOSAL_ACTION_TYPES, { message: 'Phương án không hợp lệ' })
  actionType?: ProposalActionType;
}

export class PlanPreviewQueryDto {
  @ApiProperty({ enum: PROPOSAL_ACTION_TYPES, description: 'Phương án cần xem trước kế hoạch' })
  @IsIn(PROPOSAL_ACTION_TYPES, { message: 'Phương án không hợp lệ' })
  actionType!: ProposalActionType;
}

export class RejectProposalDto {
  @ApiProperty({ description: 'Lý do từ chối đề xuất (bắt buộc)' })
  @Transform(trimString)
  @IsString({ message: 'Vui lòng nhập lý do từ chối' })
  @IsNotEmpty({ message: 'Vui lòng nhập lý do từ chối' })
  reason!: string;
}
