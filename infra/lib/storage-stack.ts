import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

export interface StorageStackProps extends cdk.StackProps {
  stage: string;
  appName: string;
}

export class StorageStack extends cdk.Stack {
  public readonly resumesBucket: s3.Bucket;
  public readonly generatedBucket: s3.Bucket;
  public readonly jobsTable: dynamodb.Table;

  constructor(scope: Construct, id: string, props: StorageStackProps) {
    super(scope, id, props);

    const { stage, appName } = props;

    // S3 Bucket for uploaded resumes
    this.resumesBucket = new s3.Bucket(this, 'ResumesBucket', {
      bucketName: `${appName}-resumes-${stage}-${cdk.Aws.ACCOUNT_ID}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: false,
      lifecycleRules: [
        {
          id: 'DeleteAfter30Days',
          enabled: true,
          expiration: cdk.Duration.days(30),
        },
      ],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.POST],
          allowedOrigins: ['*'], // Will be restricted after web stack deployment
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
      enforceSSL: true,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: stage !== 'prod',
    });

    // S3 Bucket for generated resumes
    this.generatedBucket = new s3.Bucket(this, 'GeneratedBucket', {
      bucketName: `${appName}-generated-${stage}-${cdk.Aws.ACCOUNT_ID}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: false,
      lifecycleRules: [
        {
          id: 'DeleteAfter30Days',
          enabled: true,
          expiration: cdk.Duration.days(30),
        },
      ],
      enforceSSL: true,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: stage !== 'prod',
    });

    // DynamoDB Table for tailor jobs
    this.jobsTable = new dynamodb.Table(this, 'JobsTable', {
      tableName: `${appName}-jobs-${stage}`,
      partitionKey: {
        name: 'jobId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecovery: stage === 'prod',
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      timeToLiveAttribute: 'ttl', // Auto-delete after 30 days
    });

    // GSI for querying jobs by userId
    this.jobsTable.addGlobalSecondaryIndex({
      indexName: 'UserIdIndex',
      partitionKey: {
        name: 'userId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.NUMBER,
      },
    });

    // Outputs
    new cdk.CfnOutput(this, 'ResumesBucketName', {
      value: this.resumesBucket.bucketName,
      description: 'S3 Bucket for uploaded resumes',
      exportName: `${appName}-resumes-bucket-${stage}`,
    });

    new cdk.CfnOutput(this, 'GeneratedBucketName', {
      value: this.generatedBucket.bucketName,
      description: 'S3 Bucket for generated resumes',
      exportName: `${appName}-generated-bucket-${stage}`,
    });

    new cdk.CfnOutput(this, 'JobsTableName', {
      value: this.jobsTable.tableName,
      description: 'DynamoDB Table for tailor jobs',
      exportName: `${appName}-jobs-table-${stage}`,
    });
  }
}
