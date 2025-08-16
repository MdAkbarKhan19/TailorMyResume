import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';
export interface WebStackProps extends cdk.StackProps {
    stage: string;
    appName: string;
    apiUrl: string;
}
export declare class WebStack extends cdk.Stack {
    readonly distribution: cloudfront.Distribution;
    readonly webUrl: string;
    constructor(scope: Construct, id: string, props: WebStackProps);
}
