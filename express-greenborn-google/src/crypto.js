import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export function createCipherBox(encryptionKey) {
  if (typeof encryptionKey !== 'string' || encryptionKey.length < 32) {
    throw new Error('encryptionKey es obligatoria y debe tener al menos 32 caracteres');
  }
  const key = createHash('sha256').update(encryptionKey).digest();

  return {
    // `context` liga el texto cifrado a su fila: no se puede copiar de un usuario a otro.
    encrypt(value, context) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(context));
      const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    decrypt(text, context) {
      const raw = Buffer.from(text, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(raw.subarray(12, 28));
      return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
    },
  };
}
