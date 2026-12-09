// Pruebas de la demo CLI, agrupadas por permiso (scope) de Google.
// Cada prueba declara el scope que necesita; la CLI no la ejecuta si el usuario no lo concedió.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCOPES = Object.freeze({
  gmail: 'https://www.googleapis.com/auth/gmail.send',
  gmail_drafts: 'https://www.googleapis.com/auth/gmail.drafts.create',
  drive: 'https://www.googleapis.com/auth/drive.file',
  sheets: 'https://www.googleapis.com/auth/spreadsheets',
  calendar: 'https://www.googleapis.com/auth/calendar.app.created',
});

// Ids de los recursos creados por las pruebas (carpeta, archivo, hoja), para encadenar pruebas entre reinicios.
const ESTADO_PATH = fileURLToPath(new URL('../data/demo-estado.json', import.meta.url));

export function leerEstado() {
  if (!existsSync(ESTADO_PATH)) return {};
  try {
    return JSON.parse(readFileSync(ESTADO_PATH, 'utf8'));
  } catch (error) {
    console.log(`[demo] No se pudo leer ${ESTADO_PATH}: ${error.message}`);
    return {};
  }
}

export function guardarEstado(estado) {
  mkdirSync(dirname(ESTADO_PATH), { recursive: true });
  writeFileSync(ESTADO_PATH, JSON.stringify(estado, null, 2));
}

async function leerStream(stream) {
  const partes = [];
  for await (const parte of stream) partes.push(Buffer.from(parte));
  return Buffer.concat(partes).toString('utf8');
}

const requiereEstado = (estado, clave, nombre) => {
  if (!estado[clave]) {
    console.log(`Primero ejecutá la prueba que crea ${nombre}.`);
    return false;
  }
  return true;
};

// Cada prueba recibe ctx = { ops, preguntar, confirmar }, donde ops = google.forUser('demo').
export const PRUEBAS = [
  {
    grupo: 'Gmail',
    titulo: 'Enviar correo de prueba',
    scope: SCOPES.gmail,
    ejecutar: async ({ ops, preguntar, confirmar }) => {
      const to = (await preguntar('Destinatario: ')).trim();
      if (!to) return console.log('Cancelado: falta el destinatario.');
      if (!(await confirmar(`¿Enviar un correo de prueba a ${to}?`))) return console.log('Cancelado.');
      const mensaje = await ops.gmail.send({ to, subject: 'Prueba express-greenborn-google', text: 'Correo de prueba enviado desde la demo CLI.' });
      console.log(`Enviado. id=${mensaje.id}`);
    },
  },
  {
    grupo: 'Gmail',
    titulo: 'Borrador: crear',
    scope: SCOPES.gmail_drafts,
    ejecutar: async ({ ops }) => {
      // Se verifica al correrla: gmail.drafts.create no figura en la referencia oficial de users.drafts.*.
      const borrador = await ops.gmail.createDraft({ to: 'borrador@example.com', subject: 'Borrador de prueba', text: 'Creado desde la demo CLI.' });
      console.log(`Borrador creado id=${borrador.id}`);
    },
  },
  {
    grupo: 'Drive',
    titulo: 'Listar archivos creados por la app',
    scope: SCOPES.drive,
    ejecutar: async ({ ops }) => {
      const { files } = await ops.drive.list({ pageSize: 20 });
      if (files.length === 0) return console.log('No hay archivos (drive.file solo ve los creados por la app).');
      for (const archivo of files) console.log(`- ${archivo.name} | ${archivo.mimeType} | id=${archivo.id}`);
    },
  },
  {
    grupo: 'Drive',
    titulo: 'Crear carpeta y subir archivo de prueba',
    scope: SCOPES.drive,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      const carpeta = await ops.drive.createFolder(`greenborn-demo ${new Date().toISOString()}`);
      const archivo = await ops.drive.upload({
        name: 'prueba.txt',
        content: `Archivo de prueba creado el ${new Date().toISOString()}`,
        mimeType: 'text/plain',
        parentId: carpeta.id,
      });
      guardarEstado({ ...estado, folderId: carpeta.id, fileId: archivo.id });
      console.log(`Carpeta id=${carpeta.id}`);
      console.log(`Archivo ${archivo.name} id=${archivo.id} (${archivo.webViewLink})`);
    },
  },
  {
    grupo: 'Drive',
    titulo: 'Descargar contenido del archivo de prueba',
    scope: SCOPES.drive,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'fileId', 'el archivo de prueba')) return;
      const stream = await ops.drive.download(estado.fileId);
      console.log(`Contenido: ${await leerStream(stream)}`);
    },
  },
  {
    grupo: 'Drive',
    titulo: 'Renombrar y enviar a la papelera el archivo de prueba',
    scope: SCOPES.drive,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'fileId', 'el archivo de prueba')) return;
      const renombrado = await ops.drive.rename(estado.fileId, 'renombrado.txt');
      console.log(`Renombrado a ${renombrado.name}`);
      await ops.drive.delete(estado.fileId);
      console.log('Enviado a la papelera (no se borró definitivamente).');
    },
  },
  {
    grupo: 'Drive',
    titulo: 'Compartir carpeta de prueba con un email',
    scope: SCOPES.drive,
    ejecutar: async ({ ops, preguntar, confirmar }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'folderId', 'la carpeta de prueba')) return;
      const emailAddress = (await preguntar('Email a compartir (lector): ')).trim();
      if (!emailAddress) return console.log('Cancelado: falta el email.');
      if (!(await confirmar(`¿Compartir la carpeta con ${emailAddress}?`))) return console.log('Cancelado.');
      const permiso = await ops.drive.share(estado.folderId, { role: 'reader', type: 'user', emailAddress });
      console.log(`Permiso creado id=${permiso.id}`);
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Crear hoja de cálculo de prueba',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const hoja = await ops.sheets.create(`greenborn-demo ${new Date().toISOString()}`, { sheetTitles: ['datos'] });
      guardarEstado({ ...leerEstado(), spreadsheetId: hoja.spreadsheetId });
      console.log(`Hoja creada id=${hoja.spreadsheetId}`);
      console.log(hoja.spreadsheetUrl);
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Escribir valores (con fórmulas interpretadas)',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'spreadsheetId', 'la hoja de prueba')) return;
      await ops.sheets.write(estado.spreadsheetId, 'datos!A1:B3', [
        ['nombre', 'valor'],
        ['a', 1],
        ['suma', '=SUM(B2:B2)'],
      ], { valueInputOption: 'USER_ENTERED' });
      console.log('Escritas 3 filas en datos!A1:B3.');
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Leer valores',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'spreadsheetId', 'la hoja de prueba')) return;
      const filas = await ops.sheets.read(estado.spreadsheetId, 'datos!A1:B10');
      for (const fila of filas) console.log(fila.join(' | '));
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Agregar fila al final',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'spreadsheetId', 'la hoja de prueba')) return;
      const respuesta = await ops.sheets.append(estado.spreadsheetId, 'datos!A:B', [['agregado', new Date().toISOString()]]);
      console.log(`Filas agregadas: ${respuesta.updates?.updatedRows ?? 0}`);
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Agregar y eliminar una pestaña',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'spreadsheetId', 'la hoja de prueba')) return;
      const respuesta = await ops.sheets.addSheet(estado.spreadsheetId, 'temporal');
      const sheetId = respuesta.replies[0].addSheet.properties.sheetId;
      console.log(`Pestaña "temporal" creada (sheetId=${sheetId}).`);
      await ops.sheets.deleteSheet(estado.spreadsheetId, sheetId);
      console.log('Pestaña eliminada.');
    },
  },
  {
    grupo: 'Sheets',
    titulo: 'Limpiar rango de datos',
    scope: SCOPES.sheets,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'spreadsheetId', 'la hoja de prueba')) return;
      await ops.sheets.clear(estado.spreadsheetId, 'datos!A1:B10');
      console.log('Rango datos!A1:B10 limpiado.');
    },
  },
  {
    grupo: 'Calendar',
    titulo: 'Calendario: crear calendario de prueba',
    scope: SCOPES.calendar,
    ejecutar: async ({ ops }) => {
      const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const calendario = await ops.calendar.createCalendar(`greenborn-demo ${new Date().toISOString()}`, { timeZone: zona });
      guardarEstado({ ...leerEstado(), calendarId: calendario.id });
      console.log(`Calendario creado id=${calendario.id} (zona ${zona})`);
    },
  },
  {
    grupo: 'Calendar',
    titulo: 'Calendario: crear, modificar y borrar evento',
    scope: SCOPES.calendar,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'calendarId', 'el calendario de prueba')) return;
      const inicio = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const fin = new Date(inicio.getTime() + 60 * 60 * 1000);
      const evento = await ops.calendar.createEvent(estado.calendarId, {
        summary: 'Evento de prueba',
        start: { dateTime: inicio.toISOString() },
        end: { dateTime: fin.toISOString() },
      });
      console.log(`Evento creado id=${evento.id}`);
      const modificado = await ops.calendar.updateEvent(estado.calendarId, evento.id, { summary: 'Evento de prueba (modificado)' });
      console.log(`Evento modificado: ${modificado.summary}`);
      await ops.calendar.deleteEvent(estado.calendarId, evento.id);
      console.log('Evento eliminado.');
    },
  },
  {
    grupo: 'Calendar',
    titulo: 'Calendario: borrar calendario de prueba',
    scope: SCOPES.calendar,
    ejecutar: async ({ ops }) => {
      const estado = leerEstado();
      if (!requiereEstado(estado, 'calendarId', 'el calendario de prueba')) return;
      await ops.calendar.deleteCalendar(estado.calendarId);
      const { calendarId: _borrado, ...resto } = estado;
      guardarEstado(resto);
      console.log('Calendario de prueba eliminado.');
    },
  },
];
