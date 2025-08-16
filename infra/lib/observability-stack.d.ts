import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as stepfunctions from 'aws-cdk-lib/aws-stepfunctions';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';
export interface ObservabilityStackProps extends cdk.StackProps {
    stage: string;
    appName: string;
    distribution: cloudfront.Distribution;
    httpApi: apigateway.HttpApi;
    stateMachine: stepfunctions.StateMachine;
    processQueue: sqs.Queue;
}
export declare class ObservabilityStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: ObservabilityStackProps);
}
