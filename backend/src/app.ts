import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './shared/config.js';
import { errorHandler, sendError } from './shared/errors.js';
import { healthRouter } from './modules/health/router.js';
import { authRouter } from './modules/auth/router.js';
import { sseRouter } from './modules/sse/router.js';
import { settingsRouter } from './modules/settings/router.js';
import { patientsRouter } from './modules/patients/router.js';
import { linksRouter } from './modules/links/router.js';
import { allergiesRouter } from './modules/allergies/router.js';
import { medicinesRouter } from './modules/medicines/router.js';
import { savingsRouter } from './modules/savings/router.js';
import { refillRouter } from './modules/refill/router.js';
import { prescriptionsRouter } from './modules/prescriptions/router.js';
import { schedulesRouter } from './modules/schedules/router.js';
import { dosesRouter } from './modules/doses/router.js';
import { vitalsRouter } from './modules/vitals/router.js';
import { summaryCardRouter } from './modules/summary-card/router.js';
import { alertsRouter } from './modules/alerts/router.js';
import { adminRouter } from './modules/admin/router.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();
  api.use((req, res, next) => {
    if (req.path !== '/health') {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  api.use(healthRouter);
  api.use(authRouter);
  api.use(sseRouter);
  api.use(settingsRouter);
  api.use(patientsRouter);
  api.use(linksRouter);
  api.use(allergiesRouter);
  api.use(medicinesRouter);
  api.use(savingsRouter);
  api.use(refillRouter);
  api.use(prescriptionsRouter);
  api.use(schedulesRouter);
  api.use(dosesRouter);
  api.use(vitalsRouter);
  api.use(summaryCardRouter);
  api.use(alertsRouter);
  api.use(adminRouter);

  app.use('/api/v1', api);

  app.use((_req, res) => {
    sendError(
      res,
      404,
      'NOT_FOUND',
      'অনুরোধকৃত এন্ডপয়েন্ট পাওয়া যায়নি।',
      'Requested endpoint not found.',
    );
  });

  app.use(errorHandler);
  return app;
}
