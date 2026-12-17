import { BadRequestException } from '@nestjs/common';
import { IsString, Matches } from 'class-validator';

export class HuuTuyenReportDto {
  @IsString() @Matches(/^20\d{2}-\d{2}-\d{2}$/) fromDate!: string;
  @IsString() @Matches(/^20\d{2}-\d{2}-\d{2}$/) toDate!: string;
}

export function validateHuuTuyenRange(input: HuuTuyenReportDto): void {
  for (const value of [input.fromDate, input.toDate]) {
    if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)
      || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
      throw new BadRequestException('Ngày báo cáo không hợp lệ');
    }
  }
  if (input.fromDate > input.toDate) throw new BadRequestException('Từ ngày không được lớn hơn đến ngày');
  if (input.fromDate.slice(0, 7) !== input.toDate.slice(0, 7)) throw new BadRequestException('Chỉ được lấy dữ liệu trong cùng một tháng');
}
