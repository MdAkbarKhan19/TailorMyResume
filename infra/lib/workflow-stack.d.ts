import * as cdk from 'aws-cdk-lib';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as stepfunctions from 'aws-cdk-lib/aws-stepfunctions';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
export interface WorkflowStackProps extends cdk.StackProps {
    stage: string;
    appName: string;
    resumesBucket: s3.Bucket;
    generatedBucket: s3.Bucket;
    jobsTable: dynamodb.Table;
}
export declare class WorkflowStack extends cdk.Stack {
    readonly processQueue: sqs.Queue;
    readonly stateMachine: stepfunctions.StateMachine;
    constructor(scope: Construct, id: string, props: WorkflowStackProps);
}
