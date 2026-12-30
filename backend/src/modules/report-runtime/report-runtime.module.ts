import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MenuAdminGuard } from '../menu/menu-admin.guard.js';
import { ReportRuntimeService } from './report-runtime.service.js';
import { ReportRuntimeController } from './report-runtime.controller.js';
@Module({ imports: [AuthModule], providers: [ReportRuntimeService, MenuAdminGuard], controllers: [ReportRuntimeController], exports: [ReportRuntimeService] })
export class ReportRuntimeModule {}
