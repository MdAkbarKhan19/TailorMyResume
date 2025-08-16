import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { updateJobStatus } from './lib/ddb.js';
import { Logger } from '@aws-lambda-powertools/logger';
const logger = new Logger({ serviceName: 'tailored-resume-processor' });
const stepFunctions = new SFNClient({});
const STATE_MACHINE_ARN = process.env.STATE_MACHINE_ARN;
export const handler = async (event) => {
    logger.info('Processing SQS messages', { messageCount: event.Records.length });
    for (const record of event.Records) {
        try {
            const message = JSON.parse(record.body);
            const { jobId, userId, resumeS3Key, jdText, contentType } = message;
            logger.info('Starting workflow for job', {
                jobId,
                userId: userId.slice(0, 8) + '***'
            });
            // Update job status to PROCESSING
            await updateJobStatus(jobId, 'PROCESSING');
            // Start Step Functions execution
            const executionName = `job-${jobId}-${Date.now()}`;
            await stepFunctions.send(new StartExecutionCommand({
                stateMachineArn: STATE_MACHINE_ARN,
                name: executionName,
                input: JSON.stringify({
                    jobId,
                    userId,
                    resumeS3Key,
                    jdText,
                    contentType,
                }),
            }));
            logger.info('Workflow started successfully', {
                jobId,
                executionName
            });
        }
        catch (error) {
            logger.error('Error processing message', {
                error,
                messageId: record.messageId
            });
            // If we can extract jobId, mark job as failed
            try {
                const message = JSON.parse(record.body);
                if (message.jobId) {
                    await updateJobStatus(message.jobId, 'FAILED', 'Failed to start processing workflow');
                }
            }
            catch (updateError) {
                logger.error('Failed to update job status after error', { updateError });
            }
            // Re-throw to send message to DLQ
            throw error;
        }
    }
};
