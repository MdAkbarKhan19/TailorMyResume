import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { jobIdSchema } from '../domain/validation';
import { TailorResultResponse } from '../domain/dto';
import { getJob } from '../lib/ddb';
import { createPresignedDownloadUrl, GENERATED_BUCKET } from '../lib/s3';
import { extractUserIdFromEvent, hashUserId } from '../lib/auth';
import { createLogger } from '../lib/logger';

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  const logger = createLogger(event.requestContext.requestId);
  
  try {
    // Extract user ID from JWT claims
    const userId = extractUserIdFromEvent(event);
    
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
    const validation = jobIdSchema.safeParse(jobId);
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

    logger.info('Getting job result', { 
      jobId,
      userId: hashUserId(userId)
    });

    // Get job from DynamoDB
    const job = await getJob(jobId);
    
    if (!job) {
      logger.warn('Job not found', { jobId, userId: hashUserId(userId) });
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
        jobUserId: hashUserId(job.userId),
        requestUserId: hashUserId(userId)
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

    // Check if job is completed
    if (job.status !== 'COMPLETED') {
      logger.info('Job not yet completed', { 
        jobId, 
        status: job.status,
        userId: hashUserId(userId)
      });
      return {
        statusCode: 409,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Job not yet completed',
          status: job.status,
        }),
      };
    }

    // Check if generated key exists
    if (!job.generatedKey) {
      logger.error('Job marked completed but no generated key', { 
        jobId,
        userId: hashUserId(userId)
      });
      return {
        statusCode: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Generated file not found',
        }),
      };
    }

    // Generate presigned download URL
    const downloadUrl = await createPresignedDownloadUrl(
      GENERATED_BUCKET,
      job.generatedKey,
      300 // 5 minutes
    );

    logger.info('Job result URL generated', { 
      jobId,
      userId: hashUserId(userId)
    });

    const response: TailorResultResponse = {
      downloadUrl,
    };

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify(response),
    };

  } catch (error) {
    logger.error('Error getting job result', { error });
    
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
