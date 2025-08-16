import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as stepfunctions from 'aws-cdk-lib/aws-stepfunctions';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Construct } from 'constructs';

export interface ObservabilityStackProps extends cdk.StackProps {
  stage: string;
  appName: string;
  distribution: cloudfront.Distribution;
  httpApi: apigateway.HttpApi;
  stateMachine: stepfunctions.StateMachine;
  processQueue: sqs.Queue;
}

export class ObservabilityStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ObservabilityStackProps) {
    super(scope, id, props);

    const { stage, appName, distribution, httpApi, stateMachine, processQueue } = props;

    // SNS topic for alerts
    const alertsTopic = new sns.Topic(this, 'AlertsTopic', {
      topicName: `${appName}-alerts-${stage}`,
      displayName: 'TailorMyResume Alerts',
    });

    // WAF for CloudFront
    const webAcl = new wafv2.CfnWebACL(this, 'WebAcl', {
      scope: 'CLOUDFRONT',
      defaultAction: { allow: {} },
      rules: [
        {
          name: 'AWSManagedRulesCommonRuleSet',
          priority: 1,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: 'AWS',
              name: 'AWSManagedRulesCommonRuleSet',
            },
          },
          visibilityConfig: {
            sampledRequestsEnabled: true,
            cloudWatchMetricsEnabled: true,
            metricName: 'CommonRuleSetMetric',
          },
        },
        {
          name: 'AWSManagedRulesKnownBadInputsRuleSet',
          priority: 2,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: 'AWS',
              name: 'AWSManagedRulesKnownBadInputsRuleSet',
            },
          },
          visibilityConfig: {
            sampledRequestsEnabled: true,
            cloudWatchMetricsEnabled: true,
            metricName: 'KnownBadInputsMetric',
          },
        },
      ],
      visibilityConfig: {
        sampledRequestsEnabled: true,
        cloudWatchMetricsEnabled: true,
        metricName: `${appName}WebAcl${stage}`,
      },
    });

    // Associate WAF with CloudFront
    new wafv2.CfnWebACLAssociation(this, 'WebAclAssociation', {
      webAclArn: webAcl.attrArn,
      resourceArn: distribution.distributionArn,
    });

    // CloudWatch Alarms

    // API Gateway 5XX errors
    const api5xxAlarm = new cloudwatch.Alarm(this, 'Api5xxAlarm', {
      alarmName: `${appName}-api-5xx-errors-${stage}`,
      alarmDescription: 'API Gateway 5XX errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGateway',
        metricName: '5XXError',
        dimensionsMap: {
          ApiId: httpApi.httpApiId,
        },
        statistic: 'Sum',
        period: cdk.Duration.minutes(5),
      }),
      threshold: 5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    api5xxAlarm.addAlarmAction(new cloudwatchActions.SnsAction(alertsTopic));

    // Step Functions failed executions
    const stepFunctionFailureAlarm = new cloudwatch.Alarm(this, 'StepFunctionFailureAlarm', {
      alarmName: `${appName}-stepfunction-failures-${stage}`,
      alarmDescription: 'Step Functions execution failures',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/States',
        metricName: 'ExecutionsFailed',
        dimensionsMap: {
          StateMachineArn: stateMachine.stateMachineArn,
        },
        statistic: 'Sum',
        period: cdk.Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    stepFunctionFailureAlarm.addAlarmAction(new cloudwatchActions.SnsAction(alertsTopic));

    // SQS Dead Letter Queue depth
    const dlqDepthAlarm = new cloudwatch.Alarm(this, 'DlqDepthAlarm', {
      alarmName: `${appName}-dlq-depth-${stage}`,
      alarmDescription: 'Messages in Dead Letter Queue',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/SQS',
        metricName: 'ApproximateNumberOfVisibleMessages',
        dimensionsMap: {
          QueueName: `${processQueue.queueName}-dlq`,
        },
        statistic: 'Maximum',
        period: cdk.Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    dlqDepthAlarm.addAlarmAction(new cloudwatchActions.SnsAction(alertsTopic));

    // Lambda error rate
    const lambdaErrorAlarm = new cloudwatch.Alarm(this, 'LambdaErrorAlarm', {
      alarmName: `${appName}-lambda-errors-${stage}`,
      alarmDescription: 'Lambda function errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/Lambda',
        metricName: 'Errors',
        statistic: 'Sum',
        period: cdk.Duration.minutes(5),
      }),
      threshold: 5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    lambdaErrorAlarm.addAlarmAction(new cloudwatchActions.SnsAction(alertsTopic));

    // Note: OpenAI usage monitoring would need to be implemented via custom metrics
    // if detailed cost tracking is required

    // CloudWatch Dashboard
    const dashboard = new cloudwatch.Dashboard(this, 'Dashboard', {
      dashboardName: `${appName}-${stage}`,
      widgets: [
        [
          new cloudwatch.GraphWidget({
            title: 'API Gateway Requests',
            left: [
              new cloudwatch.Metric({
                namespace: 'AWS/ApiGateway',
                metricName: 'Count',
                dimensionsMap: { ApiId: httpApi.httpApiId },
                statistic: 'Sum',
              }),
            ],
            right: [
              new cloudwatch.Metric({
                namespace: 'AWS/ApiGateway',
                metricName: '4XXError',
                dimensionsMap: { ApiId: httpApi.httpApiId },
                statistic: 'Sum',
              }),
              new cloudwatch.Metric({
                namespace: 'AWS/ApiGateway',
                metricName: '5XXError',
                dimensionsMap: { ApiId: httpApi.httpApiId },
                statistic: 'Sum',
              }),
            ],
          }),
          new cloudwatch.GraphWidget({
            title: 'Step Functions Executions',
            left: [
              new cloudwatch.Metric({
                namespace: 'AWS/States',
                metricName: 'ExecutionsStarted',
                dimensionsMap: { StateMachineArn: stateMachine.stateMachineArn },
                statistic: 'Sum',
              }),
              new cloudwatch.Metric({
                namespace: 'AWS/States',
                metricName: 'ExecutionsSucceeded',
                dimensionsMap: { StateMachineArn: stateMachine.stateMachineArn },
                statistic: 'Sum',
              }),
              new cloudwatch.Metric({
                namespace: 'AWS/States',
                metricName: 'ExecutionsFailed',
                dimensionsMap: { StateMachineArn: stateMachine.stateMachineArn },
                statistic: 'Sum',
              }),
            ],
          }),
        ],
        [
          new cloudwatch.SingleValueWidget({
            title: 'SQS Queue Depth',
            metrics: [
              new cloudwatch.Metric({
                namespace: 'AWS/SQS',
                metricName: 'ApproximateNumberOfVisibleMessages',
                dimensionsMap: { QueueName: processQueue.queueName },
                statistic: 'Maximum',
              }),
            ],
          }),
          new cloudwatch.SingleValueWidget({
            title: 'CloudFront Requests (24h)',
            metrics: [
              new cloudwatch.Metric({
                namespace: 'AWS/CloudFront',
                metricName: 'Requests',
                dimensionsMap: { DistributionId: distribution.distributionId },
                statistic: 'Sum',
                period: cdk.Duration.hours(24),
              }),
            ],
          }),
        ],
      ],
    });

    // Outputs
    new cdk.CfnOutput(this, 'AlertsTopicArn', {
      value: alertsTopic.topicArn,
      description: 'SNS Topic ARN for alerts',
      exportName: `${appName}-alerts-topic-${stage}`,
    });

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
      description: 'CloudWatch Dashboard URL',
      exportName: `${appName}-dashboard-url-${stage}`,
    });

    new cdk.CfnOutput(this, 'WebAclArn', {
      value: webAcl.attrArn,
      description: 'WAF Web ACL ARN',
      exportName: `${appName}-web-acl-arn-${stage}`,
    });
  }
}
