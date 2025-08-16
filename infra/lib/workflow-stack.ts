import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as stepfunctions from 'aws-cdk-lib/aws-stepfunctions';
import * as stepfunctionsTasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import { Construct } from 'constructs';

export interface WorkflowStackProps extends cdk.StackProps {
  stage: string;
  appName: string;
  resumesBucket: s3.Bucket;
  generatedBucket: s3.Bucket;
  jobsTable: dynamodb.Table;
}

export class WorkflowStack extends cdk.Stack {
  public readonly processQueue: sqs.Queue;
  public readonly stateMachine: stepfunctions.StateMachine;

  constructor(scope: Construct, id: string, props: WorkflowStackProps) {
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
      code: lambda.Code.fromAsset('../services/workers/deploy'),
      timeout: cdk.Duration.minutes(5),
      memorySize: 1024,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    const extractInfoFunction = new lambda.Function(this, 'ExtractInfoFunction', {
      functionName: `${appName}-extract-info-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'state/extractInfo.handler',
      code: lambda.Code.fromAsset('../services/workers/deploy'),
      timeout: cdk.Duration.minutes(5),
      memorySize: 1024,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    const generateResumeFunction = new lambda.Function(this, 'GenerateResumeFunction', {
      functionName: `${appName}-generate-resume-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'state/generateResume.handler',
      code: lambda.Code.fromAsset('../services/workers/deploy'),
      timeout: cdk.Duration.minutes(5),
      memorySize: 1024,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    const finalizeFunction = new lambda.Function(this, 'FinalizeFunction', {
      functionName: `${appName}-finalize-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'state/finalize.handler',
      code: lambda.Code.fromAsset('../services/workers/deploy'),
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
      code: lambda.Code.fromAsset('../services/workers/deploy'),
      timeout: cdk.Duration.minutes(2),
      memorySize: 512,
      description: 'Queue processor function - v2',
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

    // Error handler task to update job status on failure
    const errorHandlerTask = new stepfunctionsTasks.LambdaInvoke(this, 'ErrorHandlerTask', {
      lambdaFunction: finalizeFunction,
      payload: stepfunctions.TaskInput.fromObject({
        jobId: stepfunctions.JsonPath.stringAt('$.jobId'),
        status: 'FAILED',
        errorMessage: stepfunctions.JsonPath.stringAt('$.Error'),
        isErrorHandler: true
      }),
      resultPath: stepfunctions.JsonPath.DISCARD,
    });

    // Define the workflow with error handling
    const definition = parseDocumentTask
      .addCatch(errorHandlerTask, {
        errors: ['States.ALL'],
        resultPath: '$.error'
      })
      .next(extractInfoTask
        .addCatch(errorHandlerTask, {
          errors: ['States.ALL'],
          resultPath: '$.error'
        }))
      .next(generateResumeTask
        .addCatch(errorHandlerTask, {
          errors: ['States.ALL'],
          resultPath: '$.error'
        }))
      .next(finalizeTask
        .addCatch(errorHandlerTask, {
          errors: ['States.ALL'],
          resultPath: '$.error'
        }));

    // Create the state machine with proper error handling
    this.stateMachine = new stepfunctions.StateMachine(this, 'TailorWorkflowV2', {
      stateMachineName: `${appName}-tailor-workflow-v2-${stage}`,
      definition,
      timeout: cdk.Duration.minutes(30),
      tracingEnabled: true,
      comment: 'Resume tailoring workflow with error handling v2', // Force CDK to detect change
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
