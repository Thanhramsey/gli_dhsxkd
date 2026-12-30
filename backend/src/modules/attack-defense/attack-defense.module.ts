import { Module } from '@nestjs/common';
import { AttackDefenseController } from './attack-defense.controller.js';
import { AttackDefenseService } from './attack-defense.service.js';
import { AttackDefenseMenuGuard } from './attack-defense-menu.guard.js';

@Module({ controllers: [AttackDefenseController], providers: [AttackDefenseService, AttackDefenseMenuGuard] })
export class AttackDefenseModule {}
