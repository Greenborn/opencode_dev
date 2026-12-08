/**
 * Error devuelto por la Graph API de Meta (respuesta HTTP no exitosa).
 * `code` y `subcode` son los códigos de error oficiales de Meta.
 */
export class FacebookApiError extends Error {
  constructor({ message, status, code, subcode, type, body }) {
    super(message);
    this.name = 'FacebookApiError';
    this.status = status;
    this.code = code;
    this.subcode = subcode;
    this.type = type;
    this.body = body;
  }
}
