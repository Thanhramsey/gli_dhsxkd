import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { OracleService } from './oracle.service.js';
function fixture(fail=false){
 const events:string[]=[];
 const connection={rollback:vi.fn(async()=>{events.push('rollback')}),close:vi.fn(async()=>{events.push('close')}),execute:vi.fn(async(sql:string)=>{events.push(sql);if(fail&&sql.startsWith('BEGIN'))throw new Error('query failed');return {outBinds:{P_RESULT:[]}}})};
 const service=new OracleService({} as ConfigService);
 Object.assign(service,{pool:{getConnection:async()=>connection}});
 return {service,connection,events};
}
describe('read-only report procedure execution',()=>{
 it('starts read-only before execution and rolls back before returning the connection',async()=>{
 const f=fixture();await f.service.executeProcedure('APP.REPORTS','GET_DATA',{}, {readOnly:true});
 expect(f.events).toEqual(['rollback','SET TRANSACTION READ ONLY','BEGIN APP.REPORTS.GET_DATA(); END;','rollback','close']);
 });
 it('rolls back and closes on failure without committing',async()=>{
 const f=fixture(true);await expect(f.service.executeProcedure('APP.REPORTS','GET_DATA',{}, {readOnly:true})).rejects.toThrow('query failed');expect(f.events.slice(-2)).toEqual(['rollback','close']);
 });
 it('preserves existing calls that do not request a read-only transaction',async()=>{
 const f=fixture();await f.service.executeProcedure('APP.REPORTS','GET_DATA',{});expect(f.connection.rollback).not.toHaveBeenCalled();expect(f.events).toEqual(['BEGIN APP.REPORTS.GET_DATA(); END;','close']);
 });
});
