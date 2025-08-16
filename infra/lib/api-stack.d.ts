import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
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
export declare class ApiStack extends cdk.Stack {
    readonly httpApi: apigateway.HttpApi;
    readonly apiUrl: string;
    constructor(scope: Construct, id: string, props: ApiStackProps);
}
