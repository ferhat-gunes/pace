import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { csrfMiddleware, sessionMiddleware } from './middleware';
import { authRoutes } from './routes/auth';
import { backupExportRoutes, habitsRoutes, statsRoutes } from './routes/habits';
import { notificationsRoutes } from './routes/notifications';
import { socialRoutes } from './routes/social';
import { type AppBindings, apiError } from './types';

export const app = new Hono<AppBindings>().basePath('/api/v1');

app.use('*', csrfMiddleware);
app.use('*', sessionMiddleware);

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: 'pace-api',
    version: 2,
    timestamp: new Date().toISOString(),
  }),
);

app.route('/auth', authRoutes);
app.route('/habits', habitsRoutes);
app.route('/backup', backupExportRoutes);
app.route('/notifications', notificationsRoutes);
app.route('/', socialRoutes);
app.route('/stats', statsRoutes);

app.notFound((c) => c.json(apiError('NOT_FOUND', 'İstenen API uç noktası bulunamadı.'), 404));

app.onError((err, c) => {
  console.error('[pace-api]', err);
  return c.json(apiError('INTERNAL_ERROR', 'Sunucu beklenmeyen bir hatayla karşılaştı.'), 500);
});

export const onRequest = handle(app);
