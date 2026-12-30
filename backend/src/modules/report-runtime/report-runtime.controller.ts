import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsObject, IsString, Matches, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { MenuAdminGuard } from '../menu/menu-admin.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { REPORT_PATH } from './report-runtime.config.js';
import { ReportRuntimeService } from './report-runtime.service.js';
export class RunReportDto {
  @IsString() @MaxLength(255) @Matches(REPORT_PATH) path!: string;
  @IsString() @Matches(/^\d+$/) reportId!: string;
  @IsObject() values!: Record<string, unknown>;
}
export class InspectReportSourceDto {
  @IsString() @MaxLength(386) @Matches(/^[A-Z][A-Z0-9_$#]{0,127}\.[A-Z][A-Z0-9_$#]{0,127}\.[A-Z][A-Z0-9_$#]{0,127}$/)
  source!: string;
}
@Controller('report-runtime')
@UseGuards(JwtAuthGuard)
export class ReportRuntimeController {
  constructor(private readonly service: ReportRuntimeService) {}
  @Post('source/inspect') @UseGuards(MenuAdminGuard)
  inspect(@Body() input: InspectReportSourceDto) { return this.service.inspectSource(input.source); }
  @Get('catalog')
  catalog(@Query('path') path:string,@Req() request:AuthenticatedRequest){return this.service.catalog(path,request.user);}
  @Get('definition')
  definition(@Query('path') path: string, @Query('reportId') reportId:string, @Req() request: AuthenticatedRequest) { return this.service.definition(path, reportId, request.user); }
  @Post('run')
  run(@Body() input: RunReportDto, @Req() request: AuthenticatedRequest) { return this.service.run(input.path, input.reportId, input.values, request.user); }
}
