import 'reflect-metadata';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor.js';
import { OracleService } from '../../database/oracle.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HrMenuGuard } from './hr-menu.guard.js';
import { HrImportController } from './hr-import.controller.js';
import { HrImportService } from './hr-import.service.js';

describe('HR import HTTP boundary', () => {
  let app: INestApplication;
  const preview = vi.fn().mockResolvedValue({ previewId: 'test-preview', valid: 1 });
  const commit = vi.fn().mockResolvedValue({ inserted: 1, updated: 0, skipped: 0, failed: 0, rows: [] });
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [HrImportController], providers: [HrMenuGuard,
      { provide: HrImportService, useValue: { options: () => [], template: async () => Buffer.from('PK-template'), preview, commit } },
      { provide: OracleService, useValue: { executeQuery: async (_sql: string, binds: { path: string }) => [{ MENU_ID: binds.path.endsWith('upload') ? 'upload-menu' : 'other-menu' }] } },
    ] }).overrideGuard(JwtAuthGuard).useValue({ canActivate: (context: ExecutionContext) => {
      const req = context.switchToHttp().getRequest();
      if (!req.headers.authorization) throw new UnauthorizedException();
      req.user = { userId: 'http-user', menuCodes: [req.headers.authorization] }; return true;
    } }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
  });
  afterAll(async () => { await app?.close(); });
  it('requires the upload menu for preview and commit, not just report viewing rights', async () => {
    await request(app.getHttpServer()).get('/hr/import/options').expect(401);
    await request(app.getHttpServer()).post('/hr/import/preview/official').set('Authorization', 'other-menu').attach('file', Buffer.from('data'), 'file.xlsx').expect(403);
    await request(app.getHttpServer()).post('/hr/import/commit').set('Authorization', 'other-menu').send({ previewId: 'd266ed18-0633-45eb-b5e4-924abc29b373', mode: 'skip' }).expect(403);
    expect(commit).not.toHaveBeenCalled();
  });
  it('receives a multipart file and uses the authenticated user rather than a supplied owner', async () => {
    await request(app.getHttpServer()).post('/hr/import/preview/official').set('Authorization', 'upload-menu').attach('file', Buffer.from('data'), 'file.xlsx').expect(201);
    expect(preview).toHaveBeenLastCalledWith('official', 'http-user', 'file.xlsx', expect.any(Buffer));
    await request(app.getHttpServer()).post('/hr/import/preview/official').set('Authorization', 'upload-menu').field('owner', 'another-user').attach('file', Buffer.from('data'), 'file.xlsx').expect(400);
  });
  it('rejects missing/oversized files, unsupported modes and arbitrary write data', async () => {
    await request(app.getHttpServer()).post('/hr/import/preview/official').set('Authorization', 'upload-menu').expect(400);
    await request(app.getHttpServer()).post('/hr/import/preview/official').set('Authorization', 'upload-menu').attach('file', Buffer.alloc(5 * 1024 * 1024 + 1), 'file.xlsx').expect(413);
    for (const data of [{ previewId: 'invalid', mode: 'skip' }, { previewId: 'd266ed18-0633-45eb-b5e4-924abc29b373', mode: 'delete' }, { previewId: 'd266ed18-0633-45eb-b5e4-924abc29b373', mode: 'skip', table: 'OTHER', rows: [] }]) {
      await request(app.getHttpServer()).post('/hr/import/commit').set('Authorization', 'upload-menu').send(data).expect(400);
    }
  });
  it('serves the template as a download instead of wrapping its bytes in the JSON response envelope', async () => {
    const response = await request(app.getHttpServer()).get('/hr/import/template/official').set('Authorization', 'upload-menu').buffer(true).parse((response, done) => {
      const chunks: Buffer[] = []; response.on('data', (chunk: Buffer) => chunks.push(chunk)); response.on('end', () => done(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(response.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(response.headers['content-disposition']).toContain('Mau_import_official.xlsx');
    expect(response.body).toEqual(Buffer.from('PK-template'));
  });
});
