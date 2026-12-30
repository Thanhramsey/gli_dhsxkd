import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HuuTuyenReportDto } from '../huu-tuyen/huu-tuyen.dto.js';
import { BusinessCnttMenuGuard } from './business-cntt-menu.guard.js';
import { BusinessCnttService } from './business-cntt.service.js';

@ApiTags('business-cntt') @ApiBearerAuth()
@UseGuards(JwtAuthGuard, BusinessCnttMenuGuard)
@Controller('dhsxkd/cntt')
export class BusinessCnttController {
  constructor(private readonly service: BusinessCnttService) {}
  @Post('report') @HttpCode(200)
  @ApiOperation({ summary: 'Báo cáo dịch vụ CNTT theo khoảng ngày trong tháng' })
  report(@Body() input: HuuTuyenReportDto) { return this.service.report(input); }
}
