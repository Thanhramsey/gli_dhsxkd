import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HuuTuyenReportDto } from '../huu-tuyen/huu-tuyen.dto.js';
import { AttackDefenseMenuGuard } from './attack-defense-menu.guard.js';
import { AttackDefenseService } from './attack-defense.service.js';

@ApiTags('attack-defense') @ApiBearerAuth()
@UseGuards(JwtAuthGuard, AttackDefenseMenuGuard)
@Controller('dhsxkd/tancong-phongthu')
export class AttackDefenseController {
  constructor(private readonly service: AttackDefenseService) {}
  @Post('report') @HttpCode(200)
  @ApiOperation({ summary: 'Tấn công–phòng thủ thuê bao, kỳ hiện tại và kỳ trước trong một tháng' })
  report(@Body() input: HuuTuyenReportDto) { return this.service.report(input); }
}
