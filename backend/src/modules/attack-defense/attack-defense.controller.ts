import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HuuTuyenReportDto } from '../huu-tuyen/huu-tuyen.dto.js';
import { AttackDefenseMenuGuard } from './attack-defense-menu.guard.js';
import { AttackDefenseService } from './attack-defense.service.js';
import { RecentTerminationsDto } from './recent-terminations.dto.js';

@ApiTags('attack-defense') @ApiBearerAuth()
@UseGuards(JwtAuthGuard, AttackDefenseMenuGuard)
@Controller('dhsxkd/tancong-phongthu')
export class AttackDefenseController {
  constructor(private readonly service: AttackDefenseService) {}
  @Post('report') @HttpCode(200)
  @ApiOperation({ summary: 'Tấn công–phòng thủ thuê bao, kỳ hiện tại và kỳ trước trong một tháng' })
  report(@Body() input: HuuTuyenReportDto) { return this.service.report(input); }
  @Post('recent-terminations') @HttpCode(200)
  @ApiOperation({summary:'Thanh lý theo khu vực trong 3/5/7 ngày gần nhất và khoảng liền trước cùng độ dài'})
  recentTerminations(@Body() input:RecentTerminationsDto) { return this.service.recentTerminations(input); }
}
