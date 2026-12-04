import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { BscService } from './bsc.service.js';

export class BscMonthDto {
  @IsString()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  month!: string;
}

@ApiTags('bsc')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bsc')
export class BscController {
  constructor(private readonly service: BscService) {}
  @Get('units')
  @ApiOperation({ summary: 'Danh mục đầy đủ phòng, trung tâm, TTVT và VNPT, kể cả chưa có kết quả BSC' })
  units() { return this.service.units(); }
  @Get('months')
  @ApiOperation({ summary: 'Tháng có kết quả BSC tập thể' })
  months() { return this.service.months(); }
  @Post('report')
  @ApiOperation({ summary: 'Chi tiết KPI, tổng điểm và xếp hạng chung tất cả đơn vị trong tháng' })
  report(@Body() input: BscMonthDto) { return this.service.report(input.month); }
}
