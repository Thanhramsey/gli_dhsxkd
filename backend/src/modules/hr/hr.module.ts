import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrController } from './hr.controller.js';
import { HrMenuGuard } from './hr-menu.guard.js';
import { HrService } from './hr.service.js';
import { HrImportController } from './hr-import.controller.js';
import { HrImportService } from './hr-import.service.js';

@Module({ imports: [AuthModule], controllers: [HrController, HrImportController], providers: [HrService, HrMenuGuard, HrImportService] })
export class HrModule {}
