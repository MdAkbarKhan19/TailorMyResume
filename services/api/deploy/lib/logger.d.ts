import { Logger } from '@aws-lambda-powertools/logger';
declare const logger: Logger;
export declare const createLogger: (requestId?: string) => Logger;
export { logger };
