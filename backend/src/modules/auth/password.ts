import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const PREFIX = 'scrypt-v1';
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error); else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `${PREFIX}$${salt}$${(await derive(password, salt)).toString('hex')}`;
}

export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  const match = hash?.match(/^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/);
  if (!match) return false;
  return timingSafeEqual(await derive(password, match[1]!), Buffer.from(match[2]!, 'hex'));
}

export function passwordVersion(hash: string, secret: string): string {
  return createHmac('sha256', secret).update(hash).digest('hex');
}
