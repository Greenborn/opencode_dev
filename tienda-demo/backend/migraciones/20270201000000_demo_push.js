import { createPushSubscriptionsMigration } from '@greenborn/express-greenborn-notificaciones';

export const { up, down } = createPushSubscriptionsMigration({ userTable: 'user' });
