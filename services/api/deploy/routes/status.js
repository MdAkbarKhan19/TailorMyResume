"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const validation_1 = require("../domain/validation");
const ddb_1 = require("../lib/ddb");
const auth_1 = require("../lib/auth");
const logger_1 = require("../lib/logger");
const handler = async (event) => {
    const logger = (0, logger_1.createLogger)(event.requestContext.requestId);
    try {
        // Extract user ID from JWT claims
        const userId = (0, auth_1.extractUserIdFromEvent)(event);
        // Get job ID from path parameters
        const jobId = event.pathParameters?.jobId;
        if (!jobId) {
            return {
                statusCode: 400,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
                body: JSON.stringify({
                    error: 'Job ID is required',
                }),
            };
        }
        // Validate job ID format
        const validation = validation_1.jobIdSchema.safeParse(jobId);
        if (!validation.success) {
            return {
                statusCode: 400,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
                body: JSON.stringify({
                    error: 'Invalid job ID format',
                }),
            };
        }
        logger.info('Getting job status', {
            jobId,
            userId: (0, auth_1.hashUserId)(userId)
        });
        // Get job from DynamoDB
        const job = await (0, ddb_1.getJob)(jobId);
        if (!job) {
            logger.warn('Job not found', { jobId, userId: (0, auth_1.hashUserId)(userId) });
            return {
                statusCode: 404,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
                body: JSON.stringify({
                    error: 'Job not found',
                }),
            };
        }
        // Check if user owns this job
        if (job.userId !== userId) {
            logger.warn('Unauthorized access to job', {
                jobId,
                jobUserId: (0, auth_1.hashUserId)(job.userId),
                requestUserId: (0, auth_1.hashUserId)(userId)
            });
            return {
                statusCode: 403,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
                body: JSON.stringify({
                    error: 'Forbidden',
                }),
            };
        }
        const response = {
            status: job.status,
            errorMessage: job.errorMessage,
        };
        // Add progress indication for processing status
        if (job.status === 'PROCESSING') {
            response.progress = 50; // Simple progress indication
        }
        else if (job.status === 'COMPLETED') {
            response.progress = 100;
        }
        logger.info('Job status retrieved', {
            jobId,
            status: job.status,
            userId: (0, auth_1.hashUserId)(userId)
        });
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'max-age=5', // 5 second cache
            },
            body: JSON.stringify(response),
        };
    }
    catch (error) {
        logger.error('Error getting job status', { error });
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify({
                error: 'Internal server error',
            }),
        };
    }
};
exports.handler = handler;
