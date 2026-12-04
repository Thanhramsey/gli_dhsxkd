import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BscController } from './bsc.controller.js';
import { BscService } from './bsc.service.js';

@Module({ imports: [AuthModule], controllers: [BscController], providers: [BscService] })
export class BscModule {}
