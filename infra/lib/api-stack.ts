import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigatewayIntegrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as apigatewayAuthorizers from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export interface ApiStackProps extends cdk.StackProps {
  stage: string;
  appName: string;
  userPool: cognito.UserPool;
  userPoolClient: cognito.UserPoolClient;
  resumesBucket: s3.Bucket;
  generatedBucket: s3.Bucket;
  jobsTable: dynamodb.Table;
  processQueue: sqs.Queue;
}

export class ApiStack extends cdk.Stack {
  public readonly httpApi: apigateway.HttpApi;
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { stage, appName, userPool, userPoolClient, resumesBucket, generatedBucket, jobsTable, processQueue } = props;

    // Common environment variables for all Lambda functions
    const commonEnv = {
      JOBS_TABLE_NAME: jobsTable.tableName,
      RESUMES_BUCKET_NAME: resumesBucket.bucketName,
      GENERATED_BUCKET_NAME: generatedBucket.bucketName,
      PROCESS_QUEUE_URL: processQueue.queueUrl,
    };

    // Lambda functions for API routes
    const generateFunction = new lambda.Function(this, 'GenerateFunction', {
      functionName: `${appName}-api-generate-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.generateHandler',
      code: lambda.Code.fromAsset('../services/api/deploy'),
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    const statusFunction = new lambda.Function(this, 'StatusFunction', {
      functionName: `${appName}-api-status-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.statusHandler',
      code: lambda.Code.fromAsset('../services/api/deploy'),
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    const resultFunction = new lambda.Function(this, 'ResultFunction', {
      functionName: `${appName}-api-result-${stage}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.resultHandler',
      code: lambda.Code.fromAsset('../services/api/deploy'),
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: commonEnv,
      tracing: lambda.Tracing.ACTIVE,
    });

    // Grant permissions
    jobsTable.grantReadWriteData(generateFunction);
    jobsTable.grantReadData(statusFunction);
    jobsTable.grantReadData(resultFunction);
    processQueue.grantSendMessages(generateFunction);
    resumesBucket.grantWrite(generateFunction);
    generatedBucket.grantRead(resultFunction);

    // Create JWT authorizer
    const jwtAuthorizer = new apigatewayAuthorizers.HttpJwtAuthorizer(
      'JwtAuthorizer', 
      `https://cognito-idp.${cdk.Aws.REGION}.amazonaws.com/${userPool.userPoolId}`,
      {
        jwtAudience: [userPoolClient.userPoolClientId],
      }
    );

    // Create HTTP API
    this.httpApi = new apigateway.HttpApi(this, 'HttpApi', {
      apiName: `${appName}-api-${stage}`,
      description: 'Tailored Resume Generator API',
      corsPreflight: {
        allowOrigins: ['*'], // Will be restricted after web deployment
        allowMethods: [
          apigateway.CorsHttpMethod.GET,
          apigateway.CorsHttpMethod.POST,
          apigateway.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: [
          'Content-Type',
          'Authorization',
          'X-Amz-Date',
          'X-Api-Key',
          'X-Amz-Security-Token',
        ],
        maxAge: cdk.Duration.days(1),
      },
    });

    // Create integrations
    const generateIntegration = new apigatewayIntegrations.HttpLambdaIntegration('GenerateIntegration', generateFunction);
    const statusIntegration = new apigatewayIntegrations.HttpLambdaIntegration('StatusIntegration', statusFunction);
    const resultIntegration = new apigatewayIntegrations.HttpLambdaIntegration('ResultIntegration', resultFunction);

    // Add routes
    this.httpApi.addRoutes({
      path: '/api/tailor/generate',
      methods: [apigateway.HttpMethod.POST],
      integration: generateIntegration,
      authorizer: jwtAuthorizer,
    });

    this.httpApi.addRoutes({
      path: '/api/tailor/status/{jobId}',
      methods: [apigateway.HttpMethod.GET],
      integration: statusIntegration,
      authorizer: jwtAuthorizer,
    });

    this.httpApi.addRoutes({
      path: '/api/tailor/result/{jobId}',
      methods: [apigateway.HttpMethod.GET],
      integration: resultIntegration,
      authorizer: jwtAuthorizer,
    });

    // Store API URL
    this.apiUrl = this.httpApi.apiEndpoint;

    // Outputs
    new cdk.CfnOutput(this, 'ApiUrl', {
      value: this.apiUrl,
      description: 'HTTP API Gateway URL',
      exportName: `${appName}-api-url-${stage}`,
    });

    new cdk.CfnOutput(this, 'ApiId', {
      value: this.httpApi.httpApiId,
      description: 'HTTP API Gateway ID',
      exportName: `${appName}-api-id-${stage}`,
    });
  }
}
