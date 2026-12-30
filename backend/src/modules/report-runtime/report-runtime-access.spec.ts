import 'reflect-metadata';
import { describe,it,expect } from 'vitest';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { ConfigService } from '@nestjs/config';
import { MenuAdminGuard } from '../menu/menu-admin.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ReportRuntimeController, InspectReportSourceDto } from './report-runtime.controller.js';
const context=(user:unknown)=>({switchToHttp:()=>({getRequest:()=>({user})})}) as ExecutionContext;
describe('manual source inspection access',()=>{
 it('requires JWT and administrator permission on the inspection endpoint',()=>{
 expect(Reflect.getMetadata(GUARDS_METADATA,ReportRuntimeController)).toContain(JwtAuthGuard);
 expect(Reflect.getMetadata(GUARDS_METADATA,ReportRuntimeController.prototype.inspect)).toContain(MenuAdminGuard);
 const guard=new MenuAdminGuard({get:(key:string)=>key==='app.menuAdminCode'?'MENU_MANAGEMENT':['0']} as ConfigService);
 expect(()=>guard.canActivate(context(undefined))).toThrow();
 expect(()=>guard.canActivate(context({menuCodes:['402'],groupIds:['4']}))).toThrow();
 expect(guard.canActivate(context({menuCodes:[],groupIds:['0']}))).toBe(true);
 expect(guard.canActivate(context({menuCodes:['MENU_MANAGEMENT'],groupIds:['4']}))).toBe(true);
 });
 it('rejects SQL syntax and arbitrary extra properties at the inspection boundary',async()=>{
 const pipe=new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true});
 for(const value of [{source:'APP.PKG.PROC;DELETE'},{source:'APP.PKG.PROC',sql:'SELECT * FROM X'},{source:'APP.PKG'},{source:42}])await expect(pipe.transform(value,{type:'body',metatype:InspectReportSourceDto})).rejects.toThrow();
 await expect(pipe.transform({source:'APP.PKG.PROC'},{type:'body',metatype:InspectReportSourceDto})).resolves.toMatchObject({source:'APP.PKG.PROC'});
 });
});
