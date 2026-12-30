import { Module } from '@nestjs/common';
import { BusinessCnttController } from './business-cntt.controller.js';
import { BusinessCnttService } from './business-cntt.service.js';
import { BusinessCnttMenuGuard } from './business-cntt-menu.guard.js';

@Module({ controllers: [BusinessCnttController], providers: [BusinessCnttService, BusinessCnttMenuGuard] })
export class BusinessCnttModule {}
