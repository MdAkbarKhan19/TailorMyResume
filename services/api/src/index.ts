// Export all handlers for CDK deployment
export { handler as generateHandler } from './routes/generate';
export { handler as statusHandler } from './routes/status';
export { handler as resultHandler } from './routes/result';
export { handler as testHandler } from './test';
