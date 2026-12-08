import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { GoogleError, requerido } from './errors.js';

export async function buildMime(message) {
  requerido(message, 'message');
  const { from, to, cc, bcc, replyTo, subject, text, html, attachments, inReplyTo, references } = message;
  const compiled = new MailComposer({
    from, to, cc, bcc, replyTo, subject, text, html, attachments, inReplyTo, references,
    // Evita que un adjunto con `path` o `href` lea archivos del servidor o haga pedidos a la red.
    disableFileAccess: true,
    disableUrlAccess: true,
  }).compile();
  compiled.keepBcc = true; // Gmail toma los destinatarios ocultos del propio mensaje
  try {
    return await compiled.build();
  } catch (error) {
    console.log('[greenborn-google] no se pudo armar el correo:', error.message);
    throw new GoogleError('MENSAJE_INVALIDO', error.message);
  }
}
