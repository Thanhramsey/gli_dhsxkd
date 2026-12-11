import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class HrPageDto {
  @IsOptional() @IsString() @MaxLength(500) unit?: string;
  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @Type(() => Number) @IsInt() @IsIn([20, 50, 100, 200, 500]) pageSize = 20;
}
export class HrTrainingDto extends HrPageDto {
  @IsString() @MaxLength(4096) @Matches(/^[A-Za-z0-9_-]+$/) courseId!: string;
  @IsOptional() @IsIn(['completed', 'pending']) status?: 'completed' | 'pending';
}
export class HrRecruitmentDetailFiltersDto {
  @IsOptional() @IsString() @MaxLength(500) gender?: string | null;
  @IsOptional() @IsString() @MaxLength(500) qualification?: string | null;
  @IsOptional() @IsString() @MaxLength(500) job?: string | null;
}
export class HrRecruitmentDto extends HrPageDto {
  @Type(() => Number) @IsInt() @Min(1900) @Max(2199) year!: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => HrRecruitmentDetailFiltersDto) detailFilters?: HrRecruitmentDetailFiltersDto;
}
