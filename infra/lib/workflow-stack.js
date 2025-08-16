import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as stepfunctions from 'aws-cdk-lib/aws-stepfunctions';
import * as stepfunctionsTasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
export class WorkflowStack extends cdk.Stack {
    processQueue;
    stateMachine;
    constructor(scope, id, props) {
        super(scope, id, props);
        const { stage, appName, resumesBucket, generatedBucket, jobsTable } = props;
        // Dead Letter Queue
        const deadLetterQueue = new sqs.Queue(this, 'ProcessDeadLetterQueue', {
            queueName: `${appName}-process-dlq-${stage}`,
            retentionPeriod: cdk.Duration.days(14),
        });
        // Main processing queue
        this.processQueue = new sqs.Queue(this, 'ProcessQueue', {
            queueName: `${appName}-process-${stage}`,
            visibilityTimeout: cdk.Duration.minutes(15),
            deadLetterQueue: {
                queue: deadLetterQueue,
                maxReceiveCount: 5,
            },
        });
        // Common environment variables
        const commonEnv = {
            JOBS_TABLE_NAME: jobsTable.tableName,
            RESUMES_BUCKET_NAME: resumesBucket.bucketName,
            GENERATED_BUCKET_NAME: generatedBucket.bucketName,
            OPENAI_API_KEY: process.env.OPENAI_API_KEY || 'your-openai-api-key-here',
        };
        // Lambda functions for Step Functions tasks
        const parseDocumentFunction = new lambda.Function(this, 'ParseDocumentFunction', {
            functionName: `${appName}-parse-document-${stage}`,
            runtime: lambda.Runtime.NODEJS_20_X,
            handler: 'state/parseDocument.handler',
            code: lambda.Code.fromAsset('../services/workers/src'),
            timeout: cdk.Duration.minutes(5),
            memorySize: 1024,
            environment: commonEnv,
            tracing: lambda.Tracing.ACTIVE,
        });
        const extractInfoFunction = new lambda.Function(this, 'ExtractInfoFunction', {
            functionName: `${appName}-extract-info-${stage}`,
            runtime: lambda.Runtime.NODEJS_20_X,
            handler: 'state/extractInfo.handler',
            code: lambda.Code.fromAsset('../services/workers/src'),
            timeout: cdk.Duration.minutes(5),
            memorySize: 1024,
            environment: commonEnv,
            tracing: lambda.Tracing.ACTIVE,
        });
        const generateResumeFunction = new lambda.Function(this, 'GenerateResumeFunction', {
            functionName: `${appName}-generate-resume-${stage}`,
            runtime: lambda.Runtime.NODEJS_20_X,
            handler: 'state/generateResume.handler',
            code: lambda.Code.fromAsset('../services/workers/src'),
            timeout: cdk.Duration.minutes(5),
            memorySize: 1024,
            environment: commonEnv,
            tracing: lambda.Tracing.ACTIVE,
        });
        const finalizeFunction = new lambda.Function(this, 'FinalizeFunction', {
            functionName: `${appName}-finalize-${stage}`,
            runtime: lambda.Runtime.NODEJS_20_X,
            handler: 'state/finalize.handler',
            code: lambda.Code.fromAsset('../services/workers/src'),
            timeout: cdk.Duration.minutes(5),
            memorySize: 1024,
            environment: commonEnv,
            tracing: lambda.Tracing.ACTIVE,
        });
        // Queue processor function
        const processorFunction = new lambda.Function(this, 'ProcessorFunction', {
            functionName: `${appName}-processor-${stage}`,
            runtime: lambda.Runtime.NODEJS_20_X,
            handler: 'processor.handler',
            code: lambda.Code.fromAsset('../services/workers/src'),
            timeout: cdk.Duration.minutes(2),
            memorySize: 512,
            environment: {
                ...commonEnv,
                STATE_MACHINE_ARN: '', // Will be set after state machine creation
            },
            tracing: lambda.Tracing.ACTIVE,
        });
        // Grant permissions to Lambda functions
        resumesBucket.grantRead(parseDocumentFunction);
        generatedBucket.grantWrite(finalizeFunction);
        jobsTable.grantReadWriteData(processorFunction);
        jobsTable.grantReadWriteData(finalizeFunction);
        // Grant Textract permissions
        parseDocumentFunction.addToRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                'textract:DetectDocumentText',
                'textract:AnalyzeDocument',
            ],
            resources: ['*'],
        }));
        // Note: OpenAI API key will be provided via environment variables
        // No additional AWS permissions needed for OpenAI integration
        // Create Step Functions tasks
        const parseDocumentTask = new stepfunctionsTasks.LambdaInvoke(this, 'ParseDocumentTask', {
            lambdaFunction: parseDocumentFunction,
            payloadResponseOnly: true,
            retryOnServiceExceptions: true,
        });
        const extractInfoTask = new stepfunctionsTasks.LambdaInvoke(this, 'ExtractInfoTask', {
            lambdaFunction: extractInfoFunction,
            payloadResponseOnly: true,
            retryOnServiceExceptions: true,
        });
        const generateResumeTask = new stepfunctionsTasks.LambdaInvoke(this, 'GenerateResumeTask', {
            lambdaFunction: generateResumeFunction,
            payloadResponseOnly: true,
            retryOnServiceExceptions: true,
        });
        const finalizeTask = new stepfunctionsTasks.LambdaInvoke(this, 'FinalizeTask', {
            lambdaFunction: finalizeFunction,
            payloadResponseOnly: true,
            retryOnServiceExceptions: true,
        });
        // Define the workflow
        const definition = parseDocumentTask
            .next(extractInfoTask)
            .next(generateResumeTask)
            .next(finalizeTask);
        // Create the state machine
        this.stateMachine = new stepfunctions.StateMachine(this, 'TailorWorkflow', {
            stateMachineName: `${appName}-tailor-workflow-${stage}`,
            definition,
            timeout: cdk.Duration.minutes(30),
            tracingEnabled: true,
        });
        // Update processor function environment with state machine ARN
        processorFunction.addEnvironment('STATE_MACHINE_ARN', this.stateMachine.stateMachineArn);
        // Grant processor function permission to start executions
        this.stateMachine.grantStartExecution(processorFunction);
        // Connect SQS to processor function
        processorFunction.addEventSource(new lambdaEventSources.SqsEventSource(this.processQueue, {
            batchSize: 1,
            maxBatchingWindow: cdk.Duration.seconds(5),
        }));
        // Outputs
        new cdk.CfnOutput(this, 'ProcessQueueUrl', {
            value: this.processQueue.queueUrl,
            description: 'SQS Queue URL for processing jobs',
            exportName: `${appName}-process-queue-url-${stage}`,
        });
        new cdk.CfnOutput(this, 'StateMachineArn', {
            value: this.stateMachine.stateMachineArn,
            description: 'Step Functions State Machine ARN',
            exportName: `${appName}-state-machine-arn-${stage}`,
        });
    }
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoid29ya2Zsb3ctc3RhY2suanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ3b3JrZmxvdy1zdGFjay50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEtBQUssR0FBRyxNQUFNLGFBQWEsQ0FBQztBQUNuQyxPQUFPLEtBQUssTUFBTSxNQUFNLHdCQUF3QixDQUFDO0FBQ2pELE9BQU8sS0FBSyxHQUFHLE1BQU0scUJBQXFCLENBQUM7QUFDM0MsT0FBTyxLQUFLLGFBQWEsTUFBTSwrQkFBK0IsQ0FBQztBQUMvRCxPQUFPLEtBQUssa0JBQWtCLE1BQU0scUNBQXFDLENBQUM7QUFHMUUsT0FBTyxLQUFLLEdBQUcsTUFBTSxxQkFBcUIsQ0FBQztBQUMzQyxPQUFPLEtBQUssa0JBQWtCLE1BQU0sc0NBQXNDLENBQUM7QUFXM0UsTUFBTSxPQUFPLGFBQWMsU0FBUSxHQUFHLENBQUMsS0FBSztJQUMxQixZQUFZLENBQVk7SUFDeEIsWUFBWSxDQUE2QjtJQUV6RCxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQXlCO1FBQ2pFLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxLQUFLLEVBQUUsT0FBTyxFQUFFLGFBQWEsRUFBRSxlQUFlLEVBQUUsU0FBUyxFQUFFLEdBQUcsS0FBSyxDQUFDO1FBRTVFLG9CQUFvQjtRQUNwQixNQUFNLGVBQWUsR0FBRyxJQUFJLEdBQUcsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLHdCQUF3QixFQUFFO1lBQ3BFLFNBQVMsRUFBRSxHQUFHLE9BQU8sZ0JBQWdCLEtBQUssRUFBRTtZQUM1QyxlQUFlLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDO1NBQ3ZDLENBQUMsQ0FBQztRQUVILHdCQUF3QjtRQUN4QixJQUFJLENBQUMsWUFBWSxHQUFHLElBQUksR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsY0FBYyxFQUFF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QUFDO0lBQ0wsQ0FBQztDQUNGIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcclxuaW1wb3J0ICogYXMgbGFtYmRhIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sYW1iZGEnO1xyXG5pbXBvcnQgKiBhcyBzcXMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNxcyc7XHJcbmltcG9ydCAqIGFzIHN0ZXBmdW5jdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXN0ZXBmdW5jdGlvbnMnO1xyXG5pbXBvcnQgKiBhcyBzdGVwZnVuY3Rpb25zVGFza3MgZnJvbSAnYXdzLWNkay1saWIvYXdzLXN0ZXBmdW5jdGlvbnMtdGFza3MnO1xyXG5pbXBvcnQgKiBhcyBzMyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtczMnO1xyXG5pbXBvcnQgKiBhcyBkeW5hbW9kYiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZHluYW1vZGInO1xyXG5pbXBvcnQgKiBhcyBpYW0gZnJvbSAnYXdzLWNkay1saWIvYXdzLWlhbSc7XHJcbmltcG9ydCAqIGFzIGxhbWJkYUV2ZW50U291cmNlcyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbGFtYmRhLWV2ZW50LXNvdXJjZXMnO1xyXG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgV29ya2Zsb3dTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xyXG4gIHN0YWdlOiBzdHJpbmc7XHJcbiAgYXBwTmFtZTogc3RyaW5nO1xyXG4gIHJlc3VtZXNCdWNrZXQ6IHMzLkJ1Y2tldDtcclxuICBnZW5lcmF0ZWRCdWNrZXQ6IHMzLkJ1Y2tldDtcclxuICBqb2JzVGFibGU6IGR5bmFtb2RiLlRhYmxlO1xyXG59XHJcblxyXG5leHBvcnQgY2xhc3MgV29ya2Zsb3dTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XHJcbiAgcHVibGljIHJlYWRvbmx5IHByb2Nlc3NRdWV1ZTogc3FzLlF1ZXVlO1xyXG4gIHB1YmxpYyByZWFkb25seSBzdGF0ZU1hY2hpbmU6IHN0ZXBmdW5jdGlvbnMuU3RhdGVNYWNoaW5lO1xyXG5cclxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogV29ya2Zsb3dTdGFja1Byb3BzKSB7XHJcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcclxuXHJcbiAgICBjb25zdCB7IHN0YWdlLCBhcHBOYW1lLCByZXN1bWVzQnVja2V0LCBnZW5lcmF0ZWRCdWNrZXQsIGpvYnNUYWJsZSB9ID0gcHJvcHM7XHJcblxyXG4gICAgLy8gRGVhZCBMZXR0ZXIgUXVldWVcclxuICAgIGNvbnN0IGRlYWRMZXR0ZXJRdWV1ZSA9IG5ldyBzcXMuUXVldWUodGhpcywgJ1Byb2Nlc3NEZWFkTGV0dGVyUXVldWUnLCB7XHJcbiAgICAgIHF1ZXVlTmFtZTogYCR7YXBwTmFtZX0tcHJvY2Vzcy1kbHEtJHtzdGFnZX1gLFxyXG4gICAgICByZXRlbnRpb25QZXJpb2Q6IGNkay5EdXJhdGlvbi5kYXlzKDE0KSxcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIE1haW4gcHJvY2Vzc2luZyBxdWV1ZVxyXG4gICAgdGhpcy5wcm9jZXNzUXVldWUgPSBuZXcgc3FzLlF1ZXVlKHRoaXMsICdQcm9jZXNzUXVldWUnLCB7XHJcbiAgICAgIHF1ZXVlTmFtZTogYCR7YXBwTmFtZX0tcHJvY2Vzcy0ke3N0YWdlfWAsXHJcbiAgICAgIHZpc2liaWxpdHlUaW1lb3V0OiBjZGsuRHVyYXRpb24ubWludXRlcygxNSksXHJcbiAgICAgIGRlYWRMZXR0ZXJRdWV1ZToge1xyXG4gICAgICAgIHF1ZXVlOiBkZWFkTGV0dGVyUXVldWUsXHJcbiAgICAgICAgbWF4UmVjZWl2ZUNvdW50OiA1LFxyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcblxyXG4gICAgLy8gQ29tbW9uIGVudmlyb25tZW50IHZhcmlhYmxlc1xyXG4gICAgY29uc3QgY29tbW9uRW52ID0ge1xyXG4gICAgICBKT0JTX1RBQkxFX05BTUU6IGpvYnNUYWJsZS50YWJsZU5hbWUsXHJcbiAgICAgIFJFU1VNRVNfQlVDS0VUX05BTUU6IHJlc3VtZXNCdWNrZXQuYnVja2V0TmFtZSxcclxuICAgICAgR0VORVJBVEVEX0JVQ0tFVF9OQU1FOiBnZW5lcmF0ZWRCdWNrZXQuYnVja2V0TmFtZSxcclxuICAgICAgT1BFTkFJX0FQSV9LRVk6IHByb2Nlc3MuZW52Lk9QRU5BSV9BUElfS0VZIHx8ICd5b3VyLW9wZW5haS1hcGkta2V5LWhlcmUnLFxyXG4gICAgfTtcclxuXHJcbiAgICAvLyBMYW1iZGEgZnVuY3Rpb25zIGZvciBTdGVwIEZ1bmN0aW9ucyB0YXNrc1xyXG4gICAgY29uc3QgcGFyc2VEb2N1bWVudEZ1bmN0aW9uID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnUGFyc2VEb2N1bWVudEZ1bmN0aW9uJywge1xyXG4gICAgICBmdW5jdGlvbk5hbWU6IGAke2FwcE5hbWV9LXBhcnNlLWRvY3VtZW50LSR7c3RhZ2V9YCxcclxuICAgICAgcnVudGltZTogbGFtYmRhLlJ1bnRpbWUuTk9ERUpTXzIwX1gsXHJcbiAgICAgIGhhbmRsZXI6ICdzdGF0ZS9wYXJzZURvY3VtZW50LmhhbmRsZXInLFxyXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tQXNzZXQoJy4uL3NlcnZpY2VzL3dvcmtlcnMvc3JjJyksXHJcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxyXG4gICAgICBtZW1vcnlTaXplOiAxMDI0LFxyXG4gICAgICBlbnZpcm9ubWVudDogY29tbW9uRW52LFxyXG4gICAgICB0cmFjaW5nOiBsYW1iZGEuVHJhY2luZy5BQ1RJVkUsXHJcbiAgICB9KTtcclxuXHJcbiAgICBjb25zdCBleHRyYWN0SW5mb0Z1bmN0aW9uID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnRXh0cmFjdEluZm9GdW5jdGlvbicsIHtcclxuICAgICAgZnVuY3Rpb25OYW1lOiBgJHthcHBOYW1lfS1leHRyYWN0LWluZm8tJHtzdGFnZX1gLFxyXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMjBfWCxcclxuICAgICAgaGFuZGxlcjogJ3N0YXRlL2V4dHJhY3RJbmZvLmhhbmRsZXInLFxyXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tQXNzZXQoJy4uL3NlcnZpY2VzL3dvcmtlcnMvc3JjJyksXHJcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxyXG4gICAgICBtZW1vcnlTaXplOiAxMDI0LFxyXG4gICAgICBlbnZpcm9ubWVudDogY29tbW9uRW52LFxyXG4gICAgICB0cmFjaW5nOiBsYW1iZGEuVHJhY2luZy5BQ1RJVkUsXHJcbiAgICB9KTtcclxuXHJcbiAgICBjb25zdCBnZW5lcmF0ZVJlc3VtZUZ1bmN0aW9uID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnR2VuZXJhdGVSZXN1bWVGdW5jdGlvbicsIHtcclxuICAgICAgZnVuY3Rpb25OYW1lOiBgJHthcHBOYW1lfS1nZW5lcmF0ZS1yZXN1bWUtJHtzdGFnZX1gLFxyXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMjBfWCxcclxuICAgICAgaGFuZGxlcjogJ3N0YXRlL2dlbmVyYXRlUmVzdW1lLmhhbmRsZXInLFxyXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tQXNzZXQoJy4uL3NlcnZpY2VzL3dvcmtlcnMvc3JjJyksXHJcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxyXG4gICAgICBtZW1vcnlTaXplOiAxMDI0LFxyXG4gICAgICBlbnZpcm9ubWVudDogY29tbW9uRW52LFxyXG4gICAgICB0cmFjaW5nOiBsYW1iZGEuVHJhY2luZy5BQ1RJVkUsXHJcbiAgICB9KTtcclxuXHJcbiAgICBjb25zdCBmaW5hbGl6ZUZ1bmN0aW9uID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnRmluYWxpemVGdW5jdGlvbicsIHtcclxuICAgICAgZnVuY3Rpb25OYW1lOiBgJHthcHBOYW1lfS1maW5hbGl6ZS0ke3N0YWdlfWAsXHJcbiAgICAgIHJ1bnRpbWU6IGxhbWJkYS5SdW50aW1lLk5PREVKU18yMF9YLFxyXG4gICAgICBoYW5kbGVyOiAnc3RhdGUvZmluYWxpemUuaGFuZGxlcicsXHJcbiAgICAgIGNvZGU6IGxhbWJkYS5Db2RlLmZyb21Bc3NldCgnLi4vc2VydmljZXMvd29ya2Vycy9zcmMnKSxcclxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXHJcbiAgICAgIG1lbW9yeVNpemU6IDEwMjQsXHJcbiAgICAgIGVudmlyb25tZW50OiBjb21tb25FbnYsXHJcbiAgICAgIHRyYWNpbmc6IGxhbWJkYS5UcmFjaW5nLkFDVElWRSxcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIFF1ZXVlIHByb2Nlc3NvciBmdW5jdGlvblxyXG4gICAgY29uc3QgcHJvY2Vzc29yRnVuY3Rpb24gPSBuZXcgbGFtYmRhLkZ1bmN0aW9uKHRoaXMsICdQcm9jZXNzb3JGdW5jdGlvbicsIHtcclxuICAgICAgZnVuY3Rpb25OYW1lOiBgJHthcHBOYW1lfS1wcm9jZXNzb3ItJHtzdGFnZX1gLFxyXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMjBfWCxcclxuICAgICAgaGFuZGxlcjogJ3Byb2Nlc3Nvci5oYW5kbGVyJyxcclxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUFzc2V0KCcuLi9zZXJ2aWNlcy93b3JrZXJzL3NyYycpLFxyXG4gICAgICB0aW1lb3V0OiBjZGsuRHVyYXRpb24ubWludXRlcygyKSxcclxuICAgICAgbWVtb3J5U2l6ZTogNTEyLFxyXG4gICAgICBlbnZpcm9ubWVudDoge1xyXG4gICAgICAgIC4uLmNvbW1vbkVudixcclxuICAgICAgICBTVEFURV9NQUNISU5FX0FSTjogJycsIC8vIFdpbGwgYmUgc2V0IGFmdGVyIHN0YXRlIG1hY2hpbmUgY3JlYXRpb25cclxuICAgICAgfSxcclxuICAgICAgdHJhY2luZzogbGFtYmRhLlRyYWNpbmcuQUNUSVZFLFxyXG4gICAgfSk7XHJcblxyXG4gICAgLy8gR3JhbnQgcGVybWlzc2lvbnMgdG8gTGFtYmRhIGZ1bmN0aW9uc1xyXG4gICAgcmVzdW1lc0J1Y2tldC5ncmFudFJlYWQocGFyc2VEb2N1bWVudEZ1bmN0aW9uKTtcclxuICAgIGdlbmVyYXRlZEJ1Y2tldC5ncmFudFdyaXRlKGZpbmFsaXplRnVuY3Rpb24pO1xyXG4gICAgam9ic1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YShwcm9jZXNzb3JGdW5jdGlvbik7XHJcbiAgICBqb2JzVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKGZpbmFsaXplRnVuY3Rpb24pO1xyXG5cclxuICAgIC8vIEdyYW50IFRleHRyYWN0IHBlcm1pc3Npb25zXHJcbiAgICBwYXJzZURvY3VtZW50RnVuY3Rpb24uYWRkVG9Sb2xlUG9saWN5KG5ldyBpYW0uUG9saWN5U3RhdGVtZW50KHtcclxuICAgICAgZWZmZWN0OiBpYW0uRWZmZWN0LkFMTE9XLFxyXG4gICAgICBhY3Rpb25zOiBbXHJcbiAgICAgICAgJ3RleHRyYWN0OkRldGVjdERvY3VtZW50VGV4dCcsXHJcbiAgICAgICAgJ3RleHRyYWN0OkFuYWx5emVEb2N1bWVudCcsXHJcbiAgICAgIF0sXHJcbiAgICAgIHJlc291cmNlczogWycqJ10sXHJcbiAgICB9KSk7XHJcblxyXG4gICAgLy8gTm90ZTogT3BlbkFJIEFQSSBrZXkgd2lsbCBiZSBwcm92aWRlZCB2aWEgZW52aXJvbm1lbnQgdmFyaWFibGVzXHJcbiAgICAvLyBObyBhZGRpdGlvbmFsIEFXUyBwZXJtaXNzaW9ucyBuZWVkZWQgZm9yIE9wZW5BSSBpbnRlZ3JhdGlvblxyXG5cclxuICAgIC8vIENyZWF0ZSBTdGVwIEZ1bmN0aW9ucyB0YXNrc1xyXG4gICAgY29uc3QgcGFyc2VEb2N1bWVudFRhc2sgPSBuZXcgc3RlcGZ1bmN0aW9uc1Rhc2tzLkxhbWJkYUludm9rZSh0aGlzLCAnUGFyc2VEb2N1bWVudFRhc2snLCB7XHJcbiAgICAgIGxhbWJkYUZ1bmN0aW9uOiBwYXJzZURvY3VtZW50RnVuY3Rpb24sXHJcbiAgICAgIHBheWxvYWRSZXNwb25zZU9ubHk6IHRydWUsXHJcbiAgICAgIHJldHJ5T25TZXJ2aWNlRXhjZXB0aW9uczogdHJ1ZSxcclxuICAgIH0pO1xyXG5cclxuICAgIGNvbnN0IGV4dHJhY3RJbmZvVGFzayA9IG5ldyBzdGVwZnVuY3Rpb25zVGFza3MuTGFtYmRhSW52b2tlKHRoaXMsICdFeHRyYWN0SW5mb1Rhc2snLCB7XHJcbiAgICAgIGxhbWJkYUZ1bmN0aW9uOiBleHRyYWN0SW5mb0Z1bmN0aW9uLFxyXG4gICAgICBwYXlsb2FkUmVzcG9uc2VPbmx5OiB0cnVlLFxyXG4gICAgICByZXRyeU9uU2VydmljZUV4Y2VwdGlvbnM6IHRydWUsXHJcbiAgICB9KTtcclxuXHJcbiAgICBjb25zdCBnZW5lcmF0ZVJlc3VtZVRhc2sgPSBuZXcgc3RlcGZ1bmN0aW9uc1Rhc2tzLkxhbWJkYUludm9rZSh0aGlzLCAnR2VuZXJhdGVSZXN1bWVUYXNrJywge1xyXG4gICAgICBsYW1iZGFGdW5jdGlvbjogZ2VuZXJhdGVSZXN1bWVGdW5jdGlvbixcclxuICAgICAgcGF5bG9hZFJlc3BvbnNlT25seTogdHJ1ZSxcclxuICAgICAgcmV0cnlPblNlcnZpY2VFeGNlcHRpb25zOiB0cnVlLFxyXG4gICAgfSk7XHJcblxyXG4gICAgY29uc3QgZmluYWxpemVUYXNrID0gbmV3IHN0ZXBmdW5jdGlvbnNUYXNrcy5MYW1iZGFJbnZva2UodGhpcywgJ0ZpbmFsaXplVGFzaycsIHtcclxuICAgICAgbGFtYmRhRnVuY3Rpb246IGZpbmFsaXplRnVuY3Rpb24sXHJcbiAgICAgIHBheWxvYWRSZXNwb25zZU9ubHk6IHRydWUsXHJcbiAgICAgIHJldHJ5T25TZXJ2aWNlRXhjZXB0aW9uczogdHJ1ZSxcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIERlZmluZSB0aGUgd29ya2Zsb3dcclxuICAgIGNvbnN0IGRlZmluaXRpb24gPSBwYXJzZURvY3VtZW50VGFza1xyXG4gICAgICAubmV4dChleHRyYWN0SW5mb1Rhc2spXHJcbiAgICAgIC5uZXh0KGdlbmVyYXRlUmVzdW1lVGFzaylcclxuICAgICAgLm5leHQoZmluYWxpemVUYXNrKTtcclxuXHJcbiAgICAvLyBDcmVhdGUgdGhlIHN0YXRlIG1hY2hpbmVcclxuICAgIHRoaXMuc3RhdGVNYWNoaW5lID0gbmV3IHN0ZXBmdW5jdGlvbnMuU3RhdGVNYWNoaW5lKHRoaXMsICdUYWlsb3JXb3JrZmxvdycsIHtcclxuICAgICAgc3RhdGVNYWNoaW5lTmFtZTogYCR7YXBwTmFtZX0tdGFpbG9yLXdvcmtmbG93LSR7c3RhZ2V9YCxcclxuICAgICAgZGVmaW5pdGlvbixcclxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoMzApLFxyXG4gICAgICB0cmFjaW5nRW5hYmxlZDogdHJ1ZSxcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIFVwZGF0ZSBwcm9jZXNzb3IgZnVuY3Rpb24gZW52aXJvbm1lbnQgd2l0aCBzdGF0ZSBtYWNoaW5lIEFSTlxyXG4gICAgcHJvY2Vzc29yRnVuY3Rpb24uYWRkRW52aXJvbm1lbnQoJ1NUQVRFX01BQ0hJTkVfQVJOJywgdGhpcy5zdGF0ZU1hY2hpbmUuc3RhdGVNYWNoaW5lQXJuKTtcclxuXHJcbiAgICAvLyBHcmFudCBwcm9jZXNzb3IgZnVuY3Rpb24gcGVybWlzc2lvbiB0byBzdGFydCBleGVjdXRpb25zXHJcbiAgICB0aGlzLnN0YXRlTWFjaGluZS5ncmFudFN0YXJ0RXhlY3V0aW9uKHByb2Nlc3NvckZ1bmN0aW9uKTtcclxuXHJcbiAgICAvLyBDb25uZWN0IFNRUyB0byBwcm9jZXNzb3IgZnVuY3Rpb25cclxuICAgIHByb2Nlc3NvckZ1bmN0aW9uLmFkZEV2ZW50U291cmNlKG5ldyBsYW1iZGFFdmVudFNvdXJjZXMuU3FzRXZlbnRTb3VyY2UodGhpcy5wcm9jZXNzUXVldWUsIHtcclxuICAgICAgYmF0Y2hTaXplOiAxLFxyXG4gICAgICBtYXhCYXRjaGluZ1dpbmRvdzogY2RrLkR1cmF0aW9uLnNlY29uZHMoNSksXHJcbiAgICB9KSk7XHJcblxyXG4gICAgLy8gT3V0cHV0c1xyXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1Byb2Nlc3NRdWV1ZVVybCcsIHtcclxuICAgICAgdmFsdWU6IHRoaXMucHJvY2Vzc1F1ZXVlLnF1ZXVlVXJsLFxyXG4gICAgICBkZXNjcmlwdGlvbjogJ1NRUyBRdWV1ZSBVUkwgZm9yIHByb2Nlc3Npbmcgam9icycsXHJcbiAgICAgIGV4cG9ydE5hbWU6IGAke2FwcE5hbWV9LXByb2Nlc3MtcXVldWUtdXJsLSR7c3RhZ2V9YCxcclxuICAgIH0pO1xyXG5cclxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdTdGF0ZU1hY2hpbmVBcm4nLCB7XHJcbiAgICAgIHZhbHVlOiB0aGlzLnN0YXRlTWFjaGluZS5zdGF0ZU1hY2hpbmVBcm4sXHJcbiAgICAgIGRlc2NyaXB0aW9uOiAnU3RlcCBGdW5jdGlvbnMgU3RhdGUgTWFjaGluZSBBUk4nLFxyXG4gICAgICBleHBvcnROYW1lOiBgJHthcHBOYW1lfS1zdGF0ZS1tYWNoaW5lLWFybi0ke3N0YWdlfWAsXHJcbiAgICB9KTtcclxuICB9XHJcbn1cclxuIl19