import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';

console.log('1. Starting server initialization...');
dotenv.config();

console.log('2. Loading WebSockets & Middleware...');
import { setupVoiceSocket } from './websocket/voiceSocketHandler';
import { clerkMiddleware } from '@clerk/express';
import { setupDeepgramSocket } from './websocket/deepgramSocket';
import { attachWebSocketUpgradeHandler } from './websocket/upgradeHandler';
import { requestIdMiddleware } from './middleware/requestId';
import { createCorsOptions } from './config/cors';
import { errorHandler } from './middleware/errorHandler';
import { setupGracefulShutdown, GracefulShutdownController } from './lifecycle/shutdown';

const app = express();

// Correlation ID middleware must be first so all subsequent middleware and logs have requestId
app.use(requestIdMiddleware);

// Configurable CORS allowlist with secure defaults and credentials support
app.use(cors(createCorsOptions()));

// Request body parsing
app.use(express.json());

// Clerk authentication middleware
app.use(clerkMiddleware());

let shutdownManager: GracefulShutdownController | null = null;

app.get('/', (req, res) => {
  res.json({ name: 'PrepPilot AI API', status: 'ok' });
});

app.get('/health', (req, res) => {
  if (shutdownManager?.isShuttingDown()) {
    return res.status(503).json({ status: 'shutting_down' });
  }
  res.json({ status: 'ok' });
});

console.log('3. Registering API Routes...');
import interviewRoutes from './routes/interviewRoutes';
import resumeRoutes from './routes/resumeRoutes';
import sessionRoutes from './routes/sessionRoutes';
import reportRoutes from './routes/interviewReportRoutes';
import voiceRoutes from './routes/voiceRoutes';
import replayRoutes from './routes/replayRoutes';
import reviewRoutes from './routes/reviewRoutes';
import careerRoutes from './routes/careerRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import achievementRoutes from './routes/achievementRoutes';
import assessmentRoutes from './routes/assessmentRoutes';
import codingRoutes from './routes/codingRoutes';
import settingsRoutes from './routes/settingsRoutes';
import authRoutes from './routes/authRoutes';
import subscriptionRoutes from './routes/subscriptionRoutes';
import profileRoutes from './routes/profileRoutes';
import onboardingRoutes from './routes/onboardingRoutes';

app.use('/api/interviews', interviewRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/interview-sessions', sessionRoutes);
app.use('/api/interview-sessions', replayRoutes);
app.use('/api/interview-reports', reportRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/career', careerRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/achievements', achievementRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/coding', codingRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/onboarding', onboardingRoutes);

// Centralized error-handling middleware (must follow all routes)
app.use(errorHandler);

console.log('4. Creating HTTP server...');
const server = http.createServer(app);

console.log('5. Attaching WebSockets...');
const voiceWs = setupVoiceSocket(server);
const deepgramWs = setupDeepgramSocket(server);
attachWebSocketUpgradeHandler(server, { voiceWs, deepgramWs });

// Idempotent graceful shutdown handling with bounded deadline
shutdownManager = setupGracefulShutdown({
  server,
  wsServers: [voiceWs, deepgramWs],
  timeoutMs: parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '10000', 10),
});

const PORT = process.env.PORT || 3001;
if (process.env.NODE_ENV !== 'test') {
  console.log(`6. Binding to PORT ${PORT}...`);
  server.listen(PORT, () => {
    console.log(`Backend server listening on port ${PORT}`);
  });
}

export { app, server, shutdownManager };
