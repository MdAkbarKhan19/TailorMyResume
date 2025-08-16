import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
export interface StorageStackProps extends cdk.StackProps {
    stage: string;
    appName: string;
}
export declare class StorageStack extends cdk.Stack {
    readonly resumesBucket: s3.Bucket;
    readonly generatedBucket: s3.Bucket;
    readonly jobsTable: dynamodb.Table;
    constructor(scope: Construct, id: string, props: StorageStackProps);
}
