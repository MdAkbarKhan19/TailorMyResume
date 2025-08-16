import { Logger } from '@aws-lambda-powertools/logger';
import { randomUUID } from 'crypto';

const logger = new Logger({ serviceName: 'tailored-resume-api' });

export const createLogger = (requestId?: string) => {
  const correlationId = requestId || randomUUID();
  
  return logger.createChild({
    persistentLogAttributes: {
      correlationId,
      service: 'api',
    },
  });
};

export { logger };
