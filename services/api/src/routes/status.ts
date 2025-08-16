import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { jobIdSchema } from '../domain/validation';
import { TailorStatusResponse } from '../domain/dto';
import { getJob } from '../lib/ddb';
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

    logger.info('Getting job status', { 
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

    const response: TailorStatusResponse = {
      status: job.status,
      errorMessage: job.errorMessage,
    };

    // Add progress indication for processing status
    if (job.status === 'PROCESSING') {
      response.progress = 50; // Simple progress indication
    } else if (job.status === 'COMPLETED') {
      response.progress = 100;
    }

    logger.info('Job status retrieved', { 
      jobId,
      status: job.status,
      userId: hashUserId(userId)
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

  } catch (error) {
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
