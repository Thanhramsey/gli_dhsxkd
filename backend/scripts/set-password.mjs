import oracledb from 'oracledb';
import { hashPassword } from '../src/modules/auth/password.ts';

// Password input is hidden and never passed on the command line or printed.
async function readSecret(prompt) {
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');
  try {
    return await new Promise((resolve, reject) => {
      let value = '';
      function read(chunk) {
        for (const character of chunk) {
          if (character === '\u0003') { cleanup(); reject(new Error('Đã hủy.')); return; }
          if (character === '\r' || character === '\n') { cleanup(); resolve(value); return; }
          if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
          else if (character >= ' ') value += character;
        }
      }
      function cleanup() { process.stdin.off('data', read); }
      process.stdin.on('data', read);
    });
  } finally {
    process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stdout.write('\n');
  }
}

async function main() {
  const account = process.argv[2]?.trim();
  if (!account || process.argv.length !== 3 || !process.stdin.isTTY) {
    throw new Error('Dùng terminal: node --env-file=.env scripts/set-password.mjs MA_ND');
  }
  const password = await readSecret('Mật khẩu mới (9–128 ký tự): ');
  if (password.length < 9 || password.length > 128) throw new Error('Mật khẩu cần từ 9 đến 128 ký tự.');
  if (password !== await readSecret('Nhập lại mật khẩu mới: ')) throw new Error('Mật khẩu nhập lại không khớp.');
  for (const name of ['ORACLE_USER', 'ORACLE_PASSWORD', 'ORACLE_HOST', 'ORACLE_PORT', 'ORACLE_SERVICE_NAME']) {
    if (!process.env[name]) throw new Error(`Thiếu cấu hình ${name}.`);
  }
  const connection = await oracledb.getConnection({
    user: process.env.ORACLE_USER, password: process.env.ORACLE_PASSWORD,
    connectString: `${process.env.ORACLE_HOST}:${process.env.ORACLE_PORT}/${process.env.ORACLE_SERVICE_NAME}`,
  });
  try {
    const result = await connection.execute(
      `UPDATE V_NGUOIDUNG_DIABAN SET MATKHAU = :hash
        WHERE UPPER(TRIM(MA_ND)) = UPPER(TRIM(:account))`,
      { hash: await hashPassword(password), account },
    );
    if (!result.rowsAffected) throw new Error('Không tìm thấy MA_ND. Chưa cập nhật mật khẩu.');
    await connection.commit();
    console.log(`Đã đặt mật khẩu cho ${account}. Các token cũ không còn hợp lệ.`);
  } finally { await connection.close(); }
}
main().catch(error => {
  console.error(error.errorNum ? `Không cập nhật được mật khẩu (Oracle ${error.errorNum}). Kiểm tra kết nối, quyền và độ dài cột MATKHAU theo file SQL hướng dẫn.` : error.message);
  process.exitCode = 1;
});
