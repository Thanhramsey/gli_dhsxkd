import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsString, Matches } from 'class-validator';

export class RecentTerminationsDto {
  @IsString() @Matches(/^20\d{2}-\d{2}-\d{2}$/) toDate!: string;
  @Type(() => Number) @IsInt() @IsIn([3,5,7]) days = 7;
}
export function recentTerminationRanges(input:RecentTerminationsDto) {
  if(typeof input.toDate!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(input.toDate)||Number.isNaN(Date.parse(input.toDate))||new Date(input.toDate).toISOString().slice(0,10)!==input.toDate||![3,5,7].includes(input.days)) throw new BadRequestException('Ngày hoặc khoảng cảnh báo thanh lý không hợp lệ');
  const shift=(days:number)=>{const date=new Date(`${input.toDate}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)};
  return {days:input.days,fromDate:shift(1-input.days),toDate:input.toDate,previousFromDate:shift(1-2*input.days),previousToDate:shift(-input.days),exclusiveEnd:shift(1)};
}
