import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import apiRoutes from './routes/index.js';
import { NotFoundError } from './utils/errors.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-doctor-provision-secret'],
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', apiRateLimiter, apiRoutes);

  app.use((_req, _res, next) => {
    next(new NotFoundError('Endpoint not found'));
  });

  app.use(errorHandler);

  return app;
}
