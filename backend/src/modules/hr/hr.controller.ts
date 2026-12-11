import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HrMenu, HrMenuGuard } from './hr-menu.guard.js';
import { HrRecruitmentDto, HrTrainingDto } from './hr.dto.js';
import { HrService } from './hr.service.js';

@ApiTags('hr') @ApiBearerAuth() @Controller('hr') @UseGuards(JwtAuthGuard, HrMenuGuard)
export class HrController {
  constructor(private readonly service: HrService) {}
  @Get('training/options') @HrMenu('training')
  trainingOptions() { return this.service.trainingOptions(); }
  @Post('training/report') @HrMenu('training')
  training(@Body() input: HrTrainingDto) { return this.service.training(input); }
  @Get('recruitment/:kind/options') @HrMenu('recruitment')
  recruitmentOptions(@Param('kind') kind: string) { return this.service.recruitmentOptions(kind); }
  @Post('recruitment/:kind/report') @HrMenu('recruitment')
  recruitment(@Param('kind') kind: string, @Body() input: HrRecruitmentDto) { return this.service.recruitment(kind, input); }
}
