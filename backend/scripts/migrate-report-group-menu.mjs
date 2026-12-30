import oracledb from 'oracledb';
const c=await oracledb.getConnection({user:process.env.ORACLE_USER,password:process.env.ORACLE_PASSWORD,connectString:`${process.env.ORACLE_HOST}:${process.env.ORACLE_PORT}/${process.env.ORACLE_SERVICE_NAME}`});
const options={outFormat:oracledb.OUT_FORMAT_OBJECT};
try{
  const columns=await c.execute("SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME='ONEBSS_NHOMBC_GLI' AND COLUMN_NAME='MENU_ID'",{},options);
  if(!columns.rows.length)await c.execute('ALTER TABLE ONEBSS_NHOMBC_GLI ADD (MENU_ID NUMBER)');
  const indexes=await c.execute("SELECT INDEX_NAME FROM USER_INDEXES WHERE INDEX_NAME='UX_ONEBSS_NHOMBC_MENU'",{},options);
  if(!indexes.rows.length)await c.execute('CREATE UNIQUE INDEX UX_ONEBSS_NHOMBC_MENU ON ONEBSS_NHOMBC_GLI(MENU_ID)');
  const reports=await c.execute('SELECT NHOMBC_ID,STRING_SQL FROM ONEBSS_BAOCAO_GLI WHERE NHOMBC_ID IS NOT NULL AND STRING_SQL IS NOT NULL',{}, {...options,fetchInfo:{STRING_SQL:{type:oracledb.STRING}}});
  const paths=new Map();
  for(const row of reports.rows){try{const config=JSON.parse(row.STRING_SQL);if(config.kind==='procedure-report'&&typeof config.path==='string'){const key=String(row.NHOMBC_ID);if(!paths.has(key))paths.set(key,new Set());paths.get(key).add(config.path);}}catch{}}
  for(const [id,values]of paths){if(values.size!==1){console.log(`Nhóm ${id}: nhiều URL cũ; giữ nguyên để quản trị chọn menu.`);continue;}const path=[...values][0];const menus=await c.execute("SELECT MENU_ID FROM GLI_MENU WHERE RTRIM(TRIM(MENU_URL),'/') IN (:path,:relative)",{path,relative:path.slice(1)},options);if(menus.rows.length!==1){console.log(`Nhóm ${id}: cần chọn menu trong cấu hình.`);continue;}
    const changed=await c.execute('UPDATE ONEBSS_NHOMBC_GLI SET MENU_ID=:menuId WHERE NHOMBC_ID=:id AND MENU_ID IS NULL',{menuId:menus.rows[0].MENU_ID,id});if(changed.rowsAffected)console.log(`Đã gán nhóm ${id} vào menu ${menus.rows[0].MENU_ID}.`);}
  await c.commit();console.log('Đã cập nhật liên kết menu theo nhóm; dữ liệu báo cáo được giữ nguyên.');
}catch(e){await c.rollback();throw e;}finally{await c.close();}
