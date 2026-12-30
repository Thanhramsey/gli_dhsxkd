import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.js';
import appConfig from './config/app.config.js';
import databaseConfig from './config/database.config.js';
import { validateEnvironment } from './config/environment.validation.js';
import { OracleModule } from './database/oracle.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { BroadbandModule } from './modules/broadband/broadband.module.js';
import { CnttModule } from './modules/cntt/cntt.module.js';
import { KpiModule } from './modules/kpi/kpi.module.js';
import { BscModule } from './modules/bsc/bsc.module.js';
import { HrModule } from './modules/hr/hr.module.js';
import { HuuTuyenModule } from './modules/huu-tuyen/huu-tuyen.module.js';
import { BusinessCnttModule } from './modules/business-cntt/business-cntt.module.js';
import { AttackDefenseModule } from './modules/attack-defense/attack-defense.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: process.env.NODE_ENV === 'production' ? ['.env.production'] : ['.env.local', '.env'],
      load: [appConfig, databaseConfig],
      validate: validateEnvironment,
    }),
    OracleModule,
    AuthModule,
    AdminModule,
    BroadbandModule,
    CnttModule,
    KpiModule,
    BscModule,
    HrModule,
    HuuTuyenModule,
    BusinessCnttModule,
    AttackDefenseModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
