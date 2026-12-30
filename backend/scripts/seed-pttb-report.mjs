import oracledb from 'oracledb';
import { readFile } from 'node:fs/promises';

// Idempotent: create the example mapping only when its URL has not been configured.
// Never overwrite an administrator's existing report configuration.
const c = await oracledb.getConnection({ user: process.env.ORACLE_USER, password: process.env.ORACLE_PASSWORD,
  connectString: `${process.env.ORACLE_HOST}:${process.env.ORACLE_PORT}/${process.env.ORACLE_SERVICE_NAME}` });
try {
  const options = { outFormat: oracledb.OUT_FORMAT_OBJECT };
  const config = JSON.parse(await readFile(new URL('../sql/pttb-report.config.json', import.meta.url), 'utf8'));
  const path='/bao-cao/pttb';
  const columns=await c.execute("SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME='ONEBSS_NHOMBC_GLI' AND COLUMN_NAME='MENU_ID'",{},options);
  if(!columns.rows.length)throw new Error('Chạy scripts/migrate-report-group-menu.mjs trước khi seed');
  const menus = await c.execute(`SELECT MENU_ID FROM GLI_MENU WHERE RTRIM(TRIM(MENU_URL),'/') IN (:path,:relative)`, { path, relative: path.slice(1) }, options);
  if (menus.rows?.length!==1) throw new Error('Cần đúng một menu /bao-cao/pttb');
  await c.execute('LOCK TABLE ONEBSS_NHOMBC_GLI IN EXCLUSIVE MODE');
  await c.execute('LOCK TABLE ONEBSS_BAOCAO_GLI IN EXCLUSIVE MODE');
  const current = await c.execute('SELECT b.BAOCAO_ID,b.STRING_SQL FROM ONEBSS_BAOCAO_GLI b JOIN ONEBSS_NHOMBC_GLI g ON g.NHOMBC_ID=b.NHOMBC_ID WHERE g.MENU_ID=:menuId AND b.STRING_SQL IS NOT NULL', {menuId:menus.rows[0].MENU_ID}, { ...options, fetchInfo: { STRING_SQL: { type: oracledb.STRING } } });
  const existing = current.rows.find(row => { try { return JSON.parse(row.STRING_SQL).source === config.source; } catch { return false; } });
  if (existing) { console.log(`Nhóm đã có nguồn báo cáo mẫu, giữ nguyên báo cáo ${existing.BAOCAO_ID}.`); }
  else {
    const groupName = 'Phát triển thuê bao';
    const groups = await c.execute('SELECT NHOMBC_ID FROM ONEBSS_NHOMBC_GLI WHERE MENU_ID=:menuId', { menuId:menus.rows[0].MENU_ID }, options);
    let groupId = groups.rows[0]?.NHOMBC_ID;
    if (groupId == null) {
      groupId = (await c.execute('SELECT NVL(MAX(NHOMBC_ID),0)+1 AS ID FROM ONEBSS_NHOMBC_GLI', {}, options)).rows[0].ID;
      await c.execute('INSERT INTO ONEBSS_NHOMBC_GLI(NHOMBC_ID,NHOM_BC,GHICHU,MENU_ID) VALUES(:id,:name,:note,:menuId)', { id: groupId, name: groupName, note: 'Báo cáo theo địa bàn và nhân viên', menuId:menus.rows[0].MENU_ID });
    }
    const id = (await c.execute('SELECT NVL(MAX(BAOCAO_ID),0)+1 AS ID FROM ONEBSS_BAOCAO_GLI', {}, options)).rows[0].ID;
    await c.execute(`INSERT INTO ONEBSS_BAOCAO_GLI(BAOCAO_ID,TEN_BC,STRING_SQL,NHOMBC_ID,PROC_PK,RPT_VIEW,RPT_EXPORT,TM4,TM6,TM7) VALUES(:id,:name,:config,:groupId,1,1,1,0,0,0)`,
      { id, name: 'Báo cáo phát triển thuê bao hữu tuyến', config: { dir: oracledb.BIND_IN, type: oracledb.CLOB, val: JSON.stringify(config) }, groupId });
    await c.commit(); console.log(`Đã tạo báo cáo ${id}, nhóm ${groupId}, URL ${path}.`);
  }
} catch (error) { await c.rollback(); throw error; }
finally { await c.close(); }
