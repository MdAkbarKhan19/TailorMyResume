"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const uuid_1 = require("uuid");
const client_sqs_1 = require("@aws-sdk/client-sqs");
const validation_1 = require("../domain/validation");
const ddb_1 = require("../lib/ddb");
const s3_1 = require("../lib/s3");
const auth_1 = require("../lib/auth");
const logger_1 = require("../lib/logger");
const sqsClient = new client_sqs_1.SQSClient({});
const PROCESS_QUEUE_URL = process.env.PROCESS_QUEUE_URL;
const handler = async (event) => {
    const logger = (0, logger_1.createLogger)(event.requestContext.requestId);
    try {
        // Extract user ID from JWT claims
        const userId = (0, auth_1.extractUserIdFromEvent)(event);
        logger.info('Processing tailor job creation', {
            userId: (0, auth_1.hashUserId)(userId),
            userAgent: event.headers['user-agent']
        });
        // Parse and validate request body
        const body = JSON.parse(event.body || '{}');
        const validation = validation_1.createTailorJobSchema.safeParse(body);
        if (!validation.success) {
            logger.warn('Invalid request body', {
                errors: validation.error.issues,
                userId: (0, auth_1.hashUserId)(userId)
            });
            return {
                statusCode: 400,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
                body: JSON.stringify({
                    error: 'Validation failed',
                    details: validation.error.issues
                }),
            };
        }
        const { jdText, fileName, contentType } = validation.data;
        // Generate job ID and S3 key
        const jobId = (0, uuid_1.v4)();
        const resumeKey = (0, s3_1.generateS3Key)(userId, jobId, fileName);
        // Create job record
        const job = {
            jobId,
            userId,
            status: 'PENDING',
            jdText,
            fileName,
            contentType,
            resumeKey,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ttl: Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60), // 30 days from now
        };
        // Save job to DynamoDB
        await (0, ddb_1.putJob)(job);
        // Generate presigned upload URL
        const uploadUrl = await (0, s3_1.createPresignedUploadUrl)(s3_1.RESUMES_BUCKET, resumeKey, contentType);
        // Send message to SQS to start processing
        await sqsClient.send(new client_sqs_1.SendMessageCommand({
            QueueUrl: PROCESS_QUEUE_URL,
            MessageBody: JSON.stringify({
                jobId,
                userId,
                resumeS3Key: resumeKey,
                jdText,
                contentType,
            }),
            MessageAttributes: {
                jobId: {
                    DataType: 'String',
                    StringValue: jobId,
                },
                userId: {
                    DataType: 'String',
                    StringValue: userId,
                },
            },
        }));
        logger.info('Tailor job created successfully', {
            jobId,
            userId: (0, auth_1.hashUserId)(userId),
            fileName: fileName.substring(0, 50) // Log truncated filename
        });
        const response = {
            jobId,
            uploadUrl,
        };
        return {
            statusCode: 202,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify(response),
        };
    }
    catch (error) {
        logger.error('Error creating tailor job', { error });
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
