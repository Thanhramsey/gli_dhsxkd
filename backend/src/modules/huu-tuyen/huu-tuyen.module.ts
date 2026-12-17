import { Module } from '@nestjs/common';
import { HuuTuyenController } from './huu-tuyen.controller.js';
import { HuuTuyenService } from './huu-tuyen.service.js';
import { HuuTuyenMenuGuard } from './huu-tuyen-menu.guard.js';

@Module({ controllers: [HuuTuyenController], providers: [HuuTuyenService, HuuTuyenMenuGuard] })
export class HuuTuyenModule {}
