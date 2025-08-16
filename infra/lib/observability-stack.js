import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions';
export class ObservabilityStack extends cdk.Stack {
    constructor(scope, id, props) {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoib2JzZXJ2YWJpbGl0eS1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm9ic2VydmFiaWxpdHktc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsT0FBTyxLQUFLLEdBQUcsTUFBTSxhQUFhLENBQUM7QUFDbkMsT0FBTyxLQUFLLFVBQVUsTUFBTSw0QkFBNEIsQ0FBQztBQUt6RCxPQUFPLEtBQUssS0FBSyxNQUFNLHVCQUF1QixDQUFDO0FBQy9DLE9BQU8sS0FBSyxHQUFHLE1BQU0scUJBQXFCLENBQUM7QUFDM0MsT0FBTyxLQUFLLGlCQUFpQixNQUFNLG9DQUFvQyxDQUFDO0FBWXhFLE1BQU0sT0FBTyxrQkFBbUIsU0FBUSxHQUFHLENBQUMsS0FBSztJQUMvQyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQThCO1FBQ3RFLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxLQUFLLEVBQUUsT0FBTyxFQUFFLFlBQVksRUFBRSxPQUFPLEVBQUUsWUFBWSxFQUFFLFlBQVksRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVwRix1QkFBdUI7UUFDdkIsTUFBTSxXQUFXLEdBQUcsSUFBSSxHQUFHLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxhQUFhLEVBQUU7WUFDckQsU0FBUyxFQUFFLEdBQUcsT0FBTyxXQUFXLEtBQUssRUFBRTtZQUN2QyxXQUFXLEVBQUUsdUJBQXVCO1NBQ3JDLENBQUMsQ0FBQztRQUVILHFCQUFxQjtRQUNyQixNQUFNLE1BQU0sR0FBRyxJQUFJLEtBQUssQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLFFBQVEsRUFBRTtZQUNqRCxLQUFLLEVBQUUsWUFBWTtZQUNuQixhQUFhLEVBQUUsRUFBRSxLQUFLLEVBQUUsRUFBRSxFQUFFO1lBQzVCLEtBQUssRUFBRTtnQkFDTDtvQkFDRSxJQUFJLEVBQUUsOEJBQThCO29CQUNwQyxRQUFRLEVBQUUsQ0FBQztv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SyxFQUFFLE1BQU0sQ0FBQyxPQUFPO1lBQ3JCLFdBQVcsRUFBRSxpQkFBaUI7WUFDOUIsVUFBVSxFQUFFLEdBQUcsT0FBTyxnQkFBZ0IsS0FBSyxFQUFFO1NBQzlDLENBQUMsQ0FBQztJQUNMLENBQUM7Q0FDRiIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XHJcbmltcG9ydCAqIGFzIGNsb3Vkd2F0Y2ggZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gnO1xyXG5pbXBvcnQgKiBhcyBjbG91ZGZyb250IGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZGZyb250JztcclxuaW1wb3J0ICogYXMgYXBpZ2F0ZXdheSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtYXBpZ2F0ZXdheXYyJztcclxuaW1wb3J0ICogYXMgc3RlcGZ1bmN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc3RlcGZ1bmN0aW9ucyc7XHJcbmltcG9ydCAqIGFzIHNxcyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc3FzJztcclxuaW1wb3J0ICogYXMgd2FmdjIgZnJvbSAnYXdzLWNkay1saWIvYXdzLXdhZnYyJztcclxuaW1wb3J0ICogYXMgc25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zbnMnO1xyXG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoQWN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWR3YXRjaC1hY3Rpb25zJztcclxuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIE9ic2VydmFiaWxpdHlTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xyXG4gIHN0YWdlOiBzdHJpbmc7XHJcbiAgYXBwTmFtZTogc3RyaW5nO1xyXG4gIGRpc3RyaWJ1dGlvbjogY2xvdWRmcm9udC5EaXN0cmlidXRpb247XHJcbiAgaHR0cEFwaTogYXBpZ2F0ZXdheS5IdHRwQXBpO1xyXG4gIHN0YXRlTWFjaGluZTogc3RlcGZ1bmN0aW9ucy5TdGF0ZU1hY2hpbmU7XHJcbiAgcHJvY2Vzc1F1ZXVlOiBzcXMuUXVldWU7XHJcbn1cclxuXHJcbmV4cG9ydCBjbGFzcyBPYnNlcnZhYmlsaXR5U3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xyXG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBPYnNlcnZhYmlsaXR5U3RhY2tQcm9wcykge1xyXG4gICAgc3VwZXIoc2NvcGUsIGlkLCBwcm9wcyk7XHJcblxyXG4gICAgY29uc3QgeyBzdGFnZSwgYXBwTmFtZSwgZGlzdHJpYnV0aW9uLCBodHRwQXBpLCBzdGF0ZU1hY2hpbmUsIHByb2Nlc3NRdWV1ZSB9ID0gcHJvcHM7XHJcblxyXG4gICAgLy8gU05TIHRvcGljIGZvciBhbGVydHNcclxuICAgIGNvbnN0IGFsZXJ0c1RvcGljID0gbmV3IHNucy5Ub3BpYyh0aGlzLCAnQWxlcnRzVG9waWMnLCB7XHJcbiAgICAgIHRvcGljTmFtZTogYCR7YXBwTmFtZX0tYWxlcnRzLSR7c3RhZ2V9YCxcclxuICAgICAgZGlzcGxheU5hbWU6ICdUYWlsb3JNeVJlc3VtZSBBbGVydHMnLFxyXG4gICAgfSk7XHJcblxyXG4gICAgLy8gV0FGIGZvciBDbG91ZEZyb250XHJcbiAgICBjb25zdCB3ZWJBY2wgPSBuZXcgd2FmdjIuQ2ZuV2ViQUNMKHRoaXMsICdXZWJBY2wnLCB7XHJcbiAgICAgIHNjb3BlOiAnQ0xPVURGUk9OVCcsXHJcbiAgICAgIGRlZmF1bHRBY3Rpb246IHsgYWxsb3c6IHt9IH0sXHJcbiAgICAgIHJ1bGVzOiBbXHJcbiAgICAgICAge1xyXG4gICAgICAgICAgbmFtZTogJ0FXU01hbmFnZWRSdWxlc0NvbW1vblJ1bGVTZXQnLFxyXG4gICAgICAgICAgcHJpb3JpdHk6IDEsXHJcbiAgICAgICAgICBvdmVycmlkZUFjdGlvbjogeyBub25lOiB7fSB9LFxyXG4gICAgICAgICAgc3RhdGVtZW50OiB7XHJcbiAgICAgICAgICAgIG1hbmFnZWRSdWxlR3JvdXBTdGF0ZW1lbnQ6IHtcclxuICAgICAgICAgICAgICB2ZW5kb3JOYW1lOiAnQVdTJyxcclxuICAgICAgICAgICAgICBuYW1lOiAnQVdTTWFuYWdlZFJ1bGVzQ29tbW9uUnVsZVNldCcsXHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAgdmlzaWJpbGl0eUNvbmZpZzoge1xyXG4gICAgICAgICAgICBzYW1wbGVkUmVxdWVzdHNFbmFibGVkOiB0cnVlLFxyXG4gICAgICAgICAgICBjbG91ZFdhdGNoTWV0cmljc0VuYWJsZWQ6IHRydWUsXHJcbiAgICAgICAgICAgIG1ldHJpY05hbWU6ICdDb21tb25SdWxlU2V0TWV0cmljJyxcclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgfSxcclxuICAgICAgICB7XHJcbiAgICAgICAgICBuYW1lOiAnQVdTTWFuYWdlZFJ1bGVzS25vd25CYWRJbnB1dHNSdWxlU2V0JyxcclxuICAgICAgICAgIHByaW9yaXR5OiAyLFxyXG4gICAgICAgICAgb3ZlcnJpZGVBY3Rpb246IHsgbm9uZToge30gfSxcclxuICAgICAgICAgIHN0YXRlbWVudDoge1xyXG4gICAgICAgICAgICBtYW5hZ2VkUnVsZUdyb3VwU3RhdGVtZW50OiB7XHJcbiAgICAgICAgICAgICAgdmVuZG9yTmFtZTogJ0FXUycsXHJcbiAgICAgICAgICAgICAgbmFtZTogJ0FXU01hbmFnZWRSdWxlc0tub3duQmFkSW5wdXRzUnVsZVNldCcsXHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAgdmlzaWJpbGl0eUNvbmZpZzoge1xyXG4gICAgICAgICAgICBzYW1wbGVkUmVxdWVzdHNFbmFibGVkOiB0cnVlLFxyXG4gICAgICAgICAgICBjbG91ZFdhdGNoTWV0cmljc0VuYWJsZWQ6IHRydWUsXHJcbiAgICAgICAgICAgIG1ldHJpY05hbWU6ICdLbm93bkJhZElucHV0c01ldHJpYycsXHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgIH0sXHJcbiAgICAgIF0sXHJcbiAgICAgIHZpc2liaWxpdHlDb25maWc6IHtcclxuICAgICAgICBzYW1wbGVkUmVxdWVzdHNFbmFibGVkOiB0cnVlLFxyXG4gICAgICAgIGNsb3VkV2F0Y2hNZXRyaWNzRW5hYmxlZDogdHJ1ZSxcclxuICAgICAgICBtZXRyaWNOYW1lOiBgJHthcHBOYW1lfVdlYkFjbCR7c3RhZ2V9YCxcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIEFzc29jaWF0ZSBXQUYgd2l0aCBDbG91ZEZyb250XHJcbiAgICBuZXcgd2FmdjIuQ2ZuV2ViQUNMQXNzb2NpYXRpb24odGhpcywgJ1dlYkFjbEFzc29jaWF0aW9uJywge1xyXG4gICAgICB3ZWJBY2xBcm46IHdlYkFjbC5hdHRyQXJuLFxyXG4gICAgICByZXNvdXJjZUFybjogZGlzdHJpYnV0aW9uLmRpc3RyaWJ1dGlvbkFybixcclxuICAgIH0pO1xyXG5cclxuICAgIC8vIENsb3VkV2F0Y2ggQWxhcm1zXHJcblxyXG4gICAgLy8gQVBJIEdhdGV3YXkgNVhYIGVycm9yc1xyXG4gICAgY29uc3QgYXBpNXh4QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnQXBpNXh4QWxhcm0nLCB7XHJcbiAgICAgIGFsYXJtTmFtZTogYCR7YXBwTmFtZX0tYXBpLTV4eC1lcnJvcnMtJHtzdGFnZX1gLFxyXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnQVBJIEdhdGV3YXkgNVhYIGVycm9ycycsXHJcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheScsXHJcbiAgICAgICAgbWV0cmljTmFtZTogJzVYWEVycm9yJyxcclxuICAgICAgICBkaW1lbnNpb25zTWFwOiB7XHJcbiAgICAgICAgICBBcGlJZDogaHR0cEFwaS5odHRwQXBpSWQsXHJcbiAgICAgICAgfSxcclxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxyXG4gICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXHJcbiAgICAgIH0pLFxyXG4gICAgICB0aHJlc2hvbGQ6IDUsXHJcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxyXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6IGNsb3Vkd2F0Y2guQ29tcGFyaXNvbk9wZXJhdG9yLkdSRUFURVJfVEhBTl9PUl9FUVVBTF9UT19USFJFU0hPTEQsXHJcbiAgICB9KTtcclxuXHJcbiAgICBhcGk1eHhBbGFybS5hZGRBbGFybUFjdGlvbihuZXcgY2xvdWR3YXRjaEFjdGlvbnMuU25zQWN0aW9uKGFsZXJ0c1RvcGljKSk7XHJcblxyXG4gICAgLy8gU3RlcCBGdW5jdGlvbnMgZmFpbGVkIGV4ZWN1dGlvbnNcclxuICAgIGNvbnN0IHN0ZXBGdW5jdGlvbkZhaWx1cmVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdTdGVwRnVuY3Rpb25GYWlsdXJlQWxhcm0nLCB7XHJcbiAgICAgIGFsYXJtTmFtZTogYCR7YXBwTmFtZX0tc3RlcGZ1bmN0aW9uLWZhaWx1cmVzLSR7c3RhZ2V9YCxcclxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogJ1N0ZXAgRnVuY3Rpb25zIGV4ZWN1dGlvbiBmYWlsdXJlcycsXHJcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvU3RhdGVzJyxcclxuICAgICAgICBtZXRyaWNOYW1lOiAnRXhlY3V0aW9uc0ZhaWxlZCcsXHJcbiAgICAgICAgZGltZW5zaW9uc01hcDoge1xyXG4gICAgICAgICAgU3RhdGVNYWNoaW5lQXJuOiBzdGF0ZU1hY2hpbmUuc3RhdGVNYWNoaW5lQXJuLFxyXG4gICAgICAgIH0sXHJcbiAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcclxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxyXG4gICAgICB9KSxcclxuICAgICAgdGhyZXNob2xkOiAxLFxyXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMSxcclxuICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiBjbG91ZHdhdGNoLkNvbXBhcmlzb25PcGVyYXRvci5HUkVBVEVSX1RIQU5fT1JfRVFVQUxfVE9fVEhSRVNIT0xELFxyXG4gICAgfSk7XHJcblxyXG4gICAgc3RlcEZ1bmN0aW9uRmFpbHVyZUFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoQWN0aW9ucy5TbnNBY3Rpb24oYWxlcnRzVG9waWMpKTtcclxuXHJcbiAgICAvLyBTUVMgRGVhZCBMZXR0ZXIgUXVldWUgZGVwdGhcclxuICAgIGNvbnN0IGRscURlcHRoQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnRGxxRGVwdGhBbGFybScsIHtcclxuICAgICAgYWxhcm1OYW1lOiBgJHthcHBOYW1lfS1kbHEtZGVwdGgtJHtzdGFnZX1gLFxyXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnTWVzc2FnZXMgaW4gRGVhZCBMZXR0ZXIgUXVldWUnLFxyXG4gICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XHJcbiAgICAgICAgbmFtZXNwYWNlOiAnQVdTL1NRUycsXHJcbiAgICAgICAgbWV0cmljTmFtZTogJ0FwcHJveGltYXRlTnVtYmVyT2ZWaXNpYmxlTWVzc2FnZXMnLFxyXG4gICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcclxuICAgICAgICAgIFF1ZXVlTmFtZTogYCR7cHJvY2Vzc1F1ZXVlLnF1ZXVlTmFtZX0tZGxxYCxcclxuICAgICAgICB9LFxyXG4gICAgICAgIHN0YXRpc3RpYzogJ01heGltdW0nLFxyXG4gICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXHJcbiAgICAgIH0pLFxyXG4gICAgICB0aHJlc2hvbGQ6IDEsXHJcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxyXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6IGNsb3Vkd2F0Y2guQ29tcGFyaXNvbk9wZXJhdG9yLkdSRUFURVJfVEhBTl9PUl9FUVVBTF9UT19USFJFU0hPTEQsXHJcbiAgICB9KTtcclxuXHJcbiAgICBkbHFEZXB0aEFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoQWN0aW9ucy5TbnNBY3Rpb24oYWxlcnRzVG9waWMpKTtcclxuXHJcbiAgICAvLyBMYW1iZGEgZXJyb3IgcmF0ZVxyXG4gICAgY29uc3QgbGFtYmRhRXJyb3JBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdMYW1iZGFFcnJvckFsYXJtJywge1xyXG4gICAgICBhbGFybU5hbWU6IGAke2FwcE5hbWV9LWxhbWJkYS1lcnJvcnMtJHtzdGFnZX1gLFxyXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnTGFtYmRhIGZ1bmN0aW9uIGVycm9ycycsXHJcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvTGFtYmRhJyxcclxuICAgICAgICBtZXRyaWNOYW1lOiAnRXJyb3JzJyxcclxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxyXG4gICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXHJcbiAgICAgIH0pLFxyXG4gICAgICB0aHJlc2hvbGQ6IDUsXHJcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxyXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6IGNsb3Vkd2F0Y2guQ29tcGFyaXNvbk9wZXJhdG9yLkdSRUFURVJfVEhBTl9PUl9FUVVBTF9UT19USFJFU0hPTEQsXHJcbiAgICB9KTtcclxuXHJcbiAgICBsYW1iZGFFcnJvckFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoQWN0aW9ucy5TbnNBY3Rpb24oYWxlcnRzVG9waWMpKTtcclxuXHJcbiAgICAvLyBOb3RlOiBPcGVuQUkgdXNhZ2UgbW9uaXRvcmluZyB3b3VsZCBuZWVkIHRvIGJlIGltcGxlbWVudGVkIHZpYSBjdXN0b20gbWV0cmljc1xyXG4gICAgLy8gaWYgZGV0YWlsZWQgY29zdCB0cmFja2luZyBpcyByZXF1aXJlZFxyXG5cclxuICAgIC8vIENsb3VkV2F0Y2ggRGFzaGJvYXJkXHJcbiAgICBjb25zdCBkYXNoYm9hcmQgPSBuZXcgY2xvdWR3YXRjaC5EYXNoYm9hcmQodGhpcywgJ0Rhc2hib2FyZCcsIHtcclxuICAgICAgZGFzaGJvYXJkTmFtZTogYCR7YXBwTmFtZX0tJHtzdGFnZX1gLFxyXG4gICAgICB3aWRnZXRzOiBbXHJcbiAgICAgICAgW1xyXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xyXG4gICAgICAgICAgICB0aXRsZTogJ0FQSSBHYXRld2F5IFJlcXVlc3RzJyxcclxuICAgICAgICAgICAgbGVmdDogW1xyXG4gICAgICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XHJcbiAgICAgICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheScsXHJcbiAgICAgICAgICAgICAgICBtZXRyaWNOYW1lOiAnQ291bnQnLFxyXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBBcGlJZDogaHR0cEFwaS5odHRwQXBpSWQgfSxcclxuICAgICAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXHJcbiAgICAgICAgICAgICAgfSksXHJcbiAgICAgICAgICAgIF0sXHJcbiAgICAgICAgICAgIHJpZ2h0OiBbXHJcbiAgICAgICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcGlHYXRld2F5JyxcclxuICAgICAgICAgICAgICAgIG1ldHJpY05hbWU6ICc0WFhFcnJvcicsXHJcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IEFwaUlkOiBodHRwQXBpLmh0dHBBcGlJZCB9LFxyXG4gICAgICAgICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcclxuICAgICAgICAgICAgICB9KSxcclxuICAgICAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xyXG4gICAgICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXknLFxyXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJzVYWEVycm9yJyxcclxuICAgICAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgQXBpSWQ6IGh0dHBBcGkuaHR0cEFwaUlkIH0sXHJcbiAgICAgICAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxyXG4gICAgICAgICAgICAgIH0pLFxyXG4gICAgICAgICAgICBdLFxyXG4gICAgICAgICAgfSksXHJcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XHJcbiAgICAgICAgICAgIHRpdGxlOiAnU3RlcCBGdW5jdGlvbnMgRXhlY3V0aW9ucycsXHJcbiAgICAgICAgICAgIGxlZnQ6IFtcclxuICAgICAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xyXG4gICAgICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL1N0YXRlcycsXHJcbiAgICAgICAgICAgICAgICBtZXRyaWNOYW1lOiAnRXhlY3V0aW9uc1N0YXJ0ZWQnLFxyXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBTdGF0ZU1hY2hpbmVBcm46IHN0YXRlTWFjaGluZS5zdGF0ZU1hY2hpbmVBcm4gfSxcclxuICAgICAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXHJcbiAgICAgICAgICAgICAgfSksXHJcbiAgICAgICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9TdGF0ZXMnLFxyXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ0V4ZWN1dGlvbnNTdWNjZWVkZWQnLFxyXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBTdGF0ZU1hY2hpbmVBcm46IHN0YXRlTWFjaGluZS5zdGF0ZU1hY2hpbmVBcm4gfSxcclxuICAgICAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXHJcbiAgICAgICAgICAgICAgfSksXHJcbiAgICAgICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9TdGF0ZXMnLFxyXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ0V4ZWN1dGlvbnNGYWlsZWQnLFxyXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBTdGF0ZU1hY2hpbmVBcm46IHN0YXRlTWFjaGluZS5zdGF0ZU1hY2hpbmVBcm4gfSxcclxuICAgICAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXHJcbiAgICAgICAgICAgICAgfSksXHJcbiAgICAgICAgICAgIF0sXHJcbiAgICAgICAgICB9KSxcclxuICAgICAgICBdLFxyXG4gICAgICAgIFtcclxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLlNpbmdsZVZhbHVlV2lkZ2V0KHtcclxuICAgICAgICAgICAgdGl0bGU6ICdTUVMgUXVldWUgRGVwdGgnLFxyXG4gICAgICAgICAgICBtZXRyaWNzOiBbXHJcbiAgICAgICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcclxuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9TUVMnLFxyXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ0FwcHJveGltYXRlTnVtYmVyT2ZWaXNpYmxlTWVzc2FnZXMnLFxyXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBRdWV1ZU5hbWU6IHByb2Nlc3NRdWV1ZS5xdWV1ZU5hbWUgfSxcclxuICAgICAgICAgICAgICAgIHN0YXRpc3RpYzogJ01heGltdW0nLFxyXG4gICAgICAgICAgICAgIH0pLFxyXG4gICAgICAgICAgICBdLFxyXG4gICAgICAgICAgfSksXHJcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XHJcbiAgICAgICAgICAgIHRpdGxlOiAnQ2xvdWRGcm9udCBSZXF1ZXN0cyAoMjRoKScsXHJcbiAgICAgICAgICAgIG1ldHJpY3M6IFtcclxuICAgICAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xyXG4gICAgICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0Nsb3VkRnJvbnQnLFxyXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1JlcXVlc3RzJyxcclxuICAgICAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgRGlzdHJpYnV0aW9uSWQ6IGRpc3RyaWJ1dGlvbi5kaXN0cmlidXRpb25JZCB9LFxyXG4gICAgICAgICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcclxuICAgICAgICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLmhvdXJzKDI0KSxcclxuICAgICAgICAgICAgICB9KSxcclxuICAgICAgICAgICAgXSxcclxuICAgICAgICAgIH0pLFxyXG4gICAgICAgIF0sXHJcbiAgICAgIF0sXHJcbiAgICB9KTtcclxuXHJcbiAgICAvLyBPdXRwdXRzXHJcbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQWxlcnRzVG9waWNBcm4nLCB7XHJcbiAgICAgIHZhbHVlOiBhbGVydHNUb3BpYy50b3BpY0FybixcclxuICAgICAgZGVzY3JpcHRpb246ICdTTlMgVG9waWMgQVJOIGZvciBhbGVydHMnLFxyXG4gICAgICBleHBvcnROYW1lOiBgJHthcHBOYW1lfS1hbGVydHMtdG9waWMtJHtzdGFnZX1gLFxyXG4gICAgfSk7XHJcblxyXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0Rhc2hib2FyZFVybCcsIHtcclxuICAgICAgdmFsdWU6IGBodHRwczovLyR7dGhpcy5yZWdpb259LmNvbnNvbGUuYXdzLmFtYXpvbi5jb20vY2xvdWR3YXRjaC9ob21lP3JlZ2lvbj0ke3RoaXMucmVnaW9ufSNkYXNoYm9hcmRzOm5hbWU9JHtkYXNoYm9hcmQuZGFzaGJvYXJkTmFtZX1gLFxyXG4gICAgICBkZXNjcmlwdGlvbjogJ0Nsb3VkV2F0Y2ggRGFzaGJvYXJkIFVSTCcsXHJcbiAgICAgIGV4cG9ydE5hbWU6IGAke2FwcE5hbWV9LWRhc2hib2FyZC11cmwtJHtzdGFnZX1gLFxyXG4gICAgfSk7XHJcblxyXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1dlYkFjbEFybicsIHtcclxuICAgICAgdmFsdWU6IHdlYkFjbC5hdHRyQXJuLFxyXG4gICAgICBkZXNjcmlwdGlvbjogJ1dBRiBXZWIgQUNMIEFSTicsXHJcbiAgICAgIGV4cG9ydE5hbWU6IGAke2FwcE5hbWV9LXdlYi1hY2wtYXJuLSR7c3RhZ2V9YCxcclxuICAgIH0pO1xyXG4gIH1cclxufVxyXG4iXX0=