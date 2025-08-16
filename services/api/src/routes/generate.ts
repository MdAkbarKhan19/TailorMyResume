import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { createTailorJobSchema } from '../domain/validation';
import { TailorJob, CreateTailorJobResponse } from '../domain/dto';
import { putJob } from '../lib/ddb';
import { generateS3Key, RESUMES_BUCKET, createPresignedUploadUrl } from '../lib/s3';
import { extractUserIdFromEvent, hashUserId } from '../lib/auth';
import { createLogger } from '../lib/logger';

const sqsClient = new SQSClient({});
const PROCESS_QUEUE_URL = process.env.PROCESS_QUEUE_URL!;

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  const logger = createLogger(event.requestContext.requestId);
  
  try {
    // Extract user ID from JWT claims
    const userId = extractUserIdFromEvent(event);
    logger.info('Processing tailor job creation', { 
      userId: hashUserId(userId),
      userAgent: event.headers['user-agent'] 
    });

    // Parse and validate request body
    const body = JSON.parse(event.body || '{}');
    const validation = createTailorJobSchema.safeParse(body);
    
    if (!validation.success) {
      logger.warn('Invalid request body', { 
        errors: validation.error.issues,
        userId: hashUserId(userId)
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
    const jobId = uuidv4();
    const resumeKey = generateS3Key(userId, jobId, fileName);

    // Create job record
    const job: TailorJob = {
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
    await putJob(job);

    // Generate presigned upload URL
    const uploadUrl = await createPresignedUploadUrl(
      RESUMES_BUCKET,
      resumeKey,
      contentType
    );

    // Send message to SQS to start processing
    await sqsClient.send(new SendMessageCommand({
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
      userId: hashUserId(userId),
      fileName: fileName.substring(0, 50) // Log truncated filename
    });

    const response: CreateTailorJobResponse = {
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

  } catch (error) {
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
