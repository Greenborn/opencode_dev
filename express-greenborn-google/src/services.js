import { Readable } from 'node:stream';
import { gmail as gmailApi } from '@googleapis/gmail';
import { drive as driveApi } from '@googleapis/drive';
import { sheets as sheetsApi } from '@googleapis/sheets';
import { calendar as calendarApi } from '@googleapis/calendar';
import { buildMime } from './mime.js';
import { GoogleError, requerido } from './errors.js';

export const defaultApis = {
  gmail: (auth) => gmailApi({ version: 'v1', auth }),
  drive: (auth) => driveApi({ version: 'v3', auth }),
  sheets: (auth) => sheetsApi({ version: 'v4', auth }),
  calendar: (auth) => calendarApi({ version: 'v3', auth }),
};

const FIELDS = 'id,name,mimeType,size,parents,modifiedTime,webViewLink,trashed';
const FOLDER = 'application/vnd.google-apps.folder';

const stream = (content) => (content instanceof Readable ? content : Readable.from([Buffer.from(content)]));

export function createServices({ auth, apis, userId }) {
  const usar = (nombre, fn) => auth.withClient(userId, async (client) => (await fn(apis[nombre](client))).data);

  // El mensaje se sube como media para admitir adjuntos grandes.
  const media = async (message) => ({ mimeType: 'message/rfc822', body: Readable.from([await buildMime(message)]) });

  const destinatarios = (m) => {
    if (!m?.to && !m?.cc && !m?.bcc) throw new GoogleError('PARAMETRO_REQUERIDO', 'Falta el destinatario (to, cc o bcc)');
  };

  // Envío (scope gmail.send) y creación de borradores (scope gmail.drafts.create). Este último no figura en la
  // referencia oficial de users.drafts.*: su funcionamiento está pendiente de verificación con la demo.
  const gmail = {
    async send(message) {
      destinatarios(message);
      const body = await media(message);
      return usar('gmail', (api) => api.users.messages.send({ userId: 'me', requestBody: { threadId: message.threadId }, media: body }));
    },
    async createDraft(message) {
      const body = await media(message);
      return usar('gmail', (api) => api.users.drafts.create({ userId: 'me', requestBody: { message: { threadId: message.threadId } }, media: body }));
    },
  };

  const drive = {
    async list({ query, pageSize = 100, pageToken, orderBy } = {}) {
      const q = query ? `(${query}) and trashed = false` : 'trashed = false';
      return usar('drive', (api) => api.files.list({ q, pageSize, pageToken, orderBy, fields: `nextPageToken,files(${FIELDS})` }));
    },
    async get(fileId) {
      requerido(fileId, 'fileId');
      return usar('drive', (api) => api.files.get({ fileId, fields: FIELDS }));
    },
    async upload({ name, content, mimeType, parentId } = {}) {
      requerido(name, 'name');
      requerido(content, 'content');
      requerido(mimeType, 'mimeType');
      return usar('drive', (api) => api.files.create({
        requestBody: { name, parents: parentId ? [parentId] : undefined },
        media: { mimeType, body: stream(content) },
        fields: FIELDS,
      }));
    },
    async update(fileId, { content, mimeType } = {}) {
      requerido(fileId, 'fileId');
      requerido(content, 'content');
      requerido(mimeType, 'mimeType');
      return usar('drive', (api) => api.files.update({ fileId, media: { mimeType, body: stream(content) }, fields: FIELDS }));
    },
    /** Devuelve un stream de lectura con el contenido (archivos que no son de Google Docs). */
    async download(fileId) {
      requerido(fileId, 'fileId');
      return usar('drive', (api) => api.files.get({ fileId, alt: 'media' }, { responseType: 'stream' }));
    },
    /** Exporta un documento de Google (Docs, Sheets...) al mimeType indicado. */
    async export(fileId, mimeType) {
      requerido(fileId, 'fileId');
      requerido(mimeType, 'mimeType');
      return usar('drive', (api) => api.files.export({ fileId, mimeType }, { responseType: 'stream' }));
    },
    async createFolder(name, { parentId } = {}) {
      requerido(name, 'name');
      return usar('drive', (api) => api.files.create({
        requestBody: { name, mimeType: FOLDER, parents: parentId ? [parentId] : undefined },
        fields: FIELDS,
      }));
    },
    async rename(fileId, name) {
      requerido(fileId, 'fileId');
      requerido(name, 'name');
      return usar('drive', (api) => api.files.update({ fileId, requestBody: { name }, fields: FIELDS }));
    },
    async move(fileId, parentId) {
      requerido(fileId, 'fileId');
      requerido(parentId, 'parentId');
      const { parents = [] } = await drive.get(fileId);
      if (parents.includes(parentId)) return drive.get(fileId);
      return usar('drive', (api) => api.files.update({ fileId, addParents: parentId, removeParents: parents.join(','), fields: FIELDS }));
    },
    async copy(fileId, { name, parentId } = {}) {
      requerido(fileId, 'fileId');
      return usar('drive', (api) => api.files.copy({ fileId, requestBody: { name, parents: parentId ? [parentId] : undefined }, fields: FIELDS }));
    },
    /** Por defecto manda a la papelera; con `permanent: true` borra sin posibilidad de recuperar. */
    async delete(fileId, { permanent = false } = {}) {
      requerido(fileId, 'fileId');
      if (permanent === true) {
        await usar('drive', (api) => api.files.delete({ fileId }));
        return;
      }
      await usar('drive', (api) => api.files.update({ fileId, requestBody: { trashed: true } }));
    },
    async share(fileId, { role, type, emailAddress, domain } = {}) {
      requerido(fileId, 'fileId');
      requerido(role, 'role');
      requerido(type, 'type');
      return usar('drive', (api) => api.permissions.create({ fileId, requestBody: { role, type, emailAddress, domain } }));
    },
  };

  const batch = (spreadsheetId, requests) => {
    requerido(spreadsheetId, 'spreadsheetId');
    requerido(requests, 'requests');
    return usar('sheets', (api) => api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }));
  };
  const rango = (spreadsheetId, range) => {
    requerido(spreadsheetId, 'spreadsheetId');
    requerido(range, 'range');
  };

  const sheets = {
    async create(title, { sheetTitles } = {}) {
      requerido(title, 'title');
      return usar('sheets', (api) => api.spreadsheets.create({
        requestBody: { properties: { title }, sheets: sheetTitles?.map((t) => ({ properties: { title: t } })) },
      }));
    },
    async getInfo(spreadsheetId) {
      requerido(spreadsheetId, 'spreadsheetId');
      return usar('sheets', (api) => api.spreadsheets.get({ spreadsheetId }));
    },
    async read(spreadsheetId, range, { valueRenderOption } = {}) {
      rango(spreadsheetId, range);
      const data = await usar('sheets', (api) => api.spreadsheets.values.get({ spreadsheetId, range, valueRenderOption }));
      return data.values ?? [];
    },
    // RAW por defecto: los datos no se interpretan como fórmulas.
    async write(spreadsheetId, range, values, { valueInputOption = 'RAW' } = {}) {
      rango(spreadsheetId, range);
      requerido(values, 'values');
      return usar('sheets', (api) => api.spreadsheets.values.update({ spreadsheetId, range, valueInputOption, requestBody: { values } }));
    },
    async append(spreadsheetId, range, values, { valueInputOption = 'RAW' } = {}) {
      rango(spreadsheetId, range);
      requerido(values, 'values');
      return usar('sheets', (api) => api.spreadsheets.values.append({ spreadsheetId, range, valueInputOption, requestBody: { values } }));
    },
    async clear(spreadsheetId, range) {
      rango(spreadsheetId, range);
      return usar('sheets', (api) => api.spreadsheets.values.clear({ spreadsheetId, range }));
    },
    async addSheet(spreadsheetId, title) {
      requerido(title, 'title');
      return batch(spreadsheetId, [{ addSheet: { properties: { title } } }]);
    },
    async deleteSheet(spreadsheetId, sheetId) {
      requerido(sheetId, 'sheetId');
      return batch(spreadsheetId, [{ deleteSheet: { sheetId } }]);
    },
    batchUpdate: async (spreadsheetId, requests) => batch(spreadsheetId, requests),
  };

  // Calendar (scope calendar.app.created): solo opera sobre calendarios creados por la app.
  const calendar = {
    async listCalendars({ maxResults } = {}) {
      return usar('calendar', (api) => api.calendarList.list({ maxResults }));
    },
    async createCalendar(summary, { timeZone } = {}) {
      requerido(summary, 'summary');
      return usar('calendar', (api) => api.calendars.insert({ requestBody: { summary, timeZone } }));
    },
    async deleteCalendar(calendarId) {
      requerido(calendarId, 'calendarId');
      return usar('calendar', (api) => api.calendars.delete({ calendarId }));
    },
    async listEvents(calendarId, { timeMin, timeMax, maxResults } = {}) {
      requerido(calendarId, 'calendarId');
      return usar('calendar', (api) => api.events.list({ calendarId, timeMin, timeMax, maxResults }));
    },
    async createEvent(calendarId, event) {
      requerido(calendarId, 'calendarId');
      requerido(event, 'event');
      return usar('calendar', (api) => api.events.insert({ calendarId, requestBody: event }));
    },
    async updateEvent(calendarId, eventId, event) {
      requerido(calendarId, 'calendarId');
      requerido(eventId, 'eventId');
      requerido(event, 'event');
      return usar('calendar', (api) => api.events.patch({ calendarId, eventId, requestBody: event }));
    },
    async deleteEvent(calendarId, eventId) {
      requerido(calendarId, 'calendarId');
      requerido(eventId, 'eventId');
      return usar('calendar', (api) => api.events.delete({ calendarId, eventId }));
    },
  };

  /** Acceso a los clientes oficiales para lo que no cubran los métodos anteriores. */
  const raw = (fn) => auth.withClient(userId, (client) => fn({
    gmail: apis.gmail(client), drive: apis.drive(client), sheets: apis.sheets(client), calendar: apis.calendar(client),
  }));

  return { gmail, drive, sheets, calendar, raw };
}
