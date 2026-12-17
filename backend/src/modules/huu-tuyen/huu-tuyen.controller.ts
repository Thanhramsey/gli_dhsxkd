import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HuuTuyenMenuGuard } from './huu-tuyen-menu.guard.js';
import { HuuTuyenReportDto } from './huu-tuyen.dto.js';
import { HuuTuyenService } from './huu-tuyen.service.js';

@ApiTags('huu-tuyen') @ApiBearerAuth()
@UseGuards(JwtAuthGuard, HuuTuyenMenuGuard)
@Controller('dhsxkd/huu-tuyen')
export class HuuTuyenController {
  constructor(private readonly service: HuuTuyenService) {}
  @Post('report') @HttpCode(200)
  @ApiOperation({ summary: 'Báo cáo phát triển mới hữu tuyến trong một tháng' })
  report(@Body() input: HuuTuyenReportDto) { return this.service.report(input); }
}
