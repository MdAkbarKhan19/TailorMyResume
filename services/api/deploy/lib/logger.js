"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.createLogger = void 0;
const logger_1 = require("@aws-lambda-powertools/logger");
const crypto_1 = require("crypto");
const logger = new logger_1.Logger({ serviceName: 'tailored-resume-api' });
exports.logger = logger;
const createLogger = (requestId) => {
    const correlationId = requestId || (0, crypto_1.randomUUID)();
    return logger.createChild({
        persistentLogAttributes: {
            correlationId,
            service: 'api',
        },
    });
};
exports.createLogger = createLogger;
