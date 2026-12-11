import { BadRequestException, Body, Controller, Get, Param, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsUUID } from 'class-validator';
import type { Response } from 'express';
import type {} from 'multer';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HrMenu, HrMenuGuard } from './hr-menu.guard.js';
import { HrImportService } from './hr-import.service.js';
import { IMPORT_MAX_BYTES } from './hr-import.parser.js';

export class HrImportCommitDto {
  @IsUUID('4') previewId!: string;
  @IsIn(['skip', 'update']) mode!: 'skip' | 'update';
}
@ApiTags('hr-import') @ApiBearerAuth() @Controller('hr/import') @UseGuards(JwtAuthGuard, HrMenuGuard) @HrMenu('upload')
export class HrImportController {
  constructor(private readonly service: HrImportService) {}
  @Get('options') options() { return this.service.options(); }
  @Get('template/:kind')
  async template(@Param('kind') kind: string, @Res() response: Response) {
    const buffer = await this.service.template(kind);
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', `attachment; filename="Mau_import_${kind}.xlsx"`);
    response.setHeader('Cache-Control', 'no-store');
    response.end(buffer);
  }
  @Post('preview/:kind')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1, fields: 0 } }))
  preview(@Param('kind') kind: string, @UploadedFile() file: Express.Multer.File | undefined, @Req() request: AuthenticatedRequest) {
    if (!file?.buffer.length) throw new BadRequestException('Vui lòng chọn file XLSX.');
    return this.service.preview(kind, request.user!.userId, file.originalname, file.buffer);
  }
  @Post('commit') commit(@Body() input: HrImportCommitDto, @Req() request: AuthenticatedRequest) {
    return this.service.commit(request.user!.userId, input.previewId, input.mode);
  }
}
