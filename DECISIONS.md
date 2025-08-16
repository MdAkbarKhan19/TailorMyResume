# Architectural and Implementation Decisions

This document records key decisions made during implementation where the build script allowed flexibility.

## Technology Choices

### Frontend
- **UI Library**: shadcn/ui chosen for consistent, accessible components
- **State Management**: React Hook Form + TanStack Query for server state
- **Styling**: Tailwind CSS with neutral palette (slate/gray) for professional appearance
- **Animations**: Framer Motion for subtle micro-interactions

### Backend
- **Runtime**: Node.js 20 for all Lambda functions
- **Validation**: Zod schemas shared between frontend and backend
- **Logging**: Pino for structured JSON logs with correlation IDs
- **Error Handling**: Exponential backoff retries in Step Functions

### Infrastructure
- **Regions**: Defaulted to us-east-1 for Bedrock availability
- **Environment Naming**: `trg-{stage}` prefix for all resources
- **Lifecycle Policies**: 30-day retention for all S3 objects
- **Lambda Memory**: 1024MB for AI tasks, 512MB for API handlers

## Security Decisions

### Authentication
- **Cognito User Pool**: Email-based sign-in with hosted UI fallback
- **JWT Validation**: API Gateway built-in authorizer
- **Session Management**: Standard Cognito tokens (no custom refresh logic)

### Data Protection
- **Encryption**: SSE-S3 for all buckets, encryption at rest for DynamoDB
- **Access Control**: IAM roles with least privilege principle
- **PII Handling**: Never log resume content, only hash user identifiers

## AI/ML Decisions

### Bedrock Configuration
- **Model**: Claude 3.5 Sonnet (anthropic.claude-3-5-sonnet-20240620-v1:0)
- **Temperature**: 0.1 for consistent, professional output
- **Max Tokens**: 4000 for generation, 2000 for extraction
- **Guardrails**: JSON-only responses with schema validation

### Prompt Engineering
- **Extraction**: Strict JSON schema with no hallucination tolerance
- **Generation**: STAR methodology with 28-word bullet limit
- **Error Handling**: Auto-retry with repair prompts on invalid JSON

## Performance Decisions

### Caching
- **API Gateway**: 5-second cache on status endpoints
- **CloudFront**: Standard caching for static assets
- **No Application Cache**: All data freshness prioritized

### Scalability
- **SQS**: Decouples API from processing workflow
- **Step Functions**: Handles retries and long-running tasks
- **Lambda Concurrency**: Default limits (can be increased per region)

## Cost Optimization

### Resource Sizing
- **Lambda Memory**: Optimized per function type
- **Step Function**: Express workflows for short tasks
- **S3 Lifecycle**: Automatic cleanup after 30 days
- **DynamoDB**: On-demand billing for variable load

### Monitoring Limits
- **Bedrock Usage**: CloudWatch alarms at $50/month threshold
- **API Rate Limiting**: 1000 requests/minute per user
- **File Size Limits**: 5MB max upload size

## Development Decisions

### Testing Strategy
- **Unit Tests**: Focus on business logic and validators
- **Integration Tests**: Mock AWS services with aws-sdk-client-mock
- **E2E Tests**: Full user journey with real Cognito test user
- **Load Tests**: Basic Artillery profile for SQS validation

### CI/CD Pipeline
- **Branch Protection**: All changes via PR with required checks
- **Environment Promotion**: dev → prod with manual approval
- **Rollback Strategy**: CDK diff + deploy previous version
- **Secret Management**: GitHub Secrets for AWS credentials

## Defaults Applied

Where the build script didn't specify exact values:

1. **AWS Region**: us-east-1 (Bedrock model availability)
2. **Domain Names**: Generated CloudFront URLs (no custom domain)
3. **Cognito Domain**: Auto-generated prefix
4. **File Formats**: PDF and DOCX only (common resume formats)
5. **Color Scheme**: Neutral grays with blue accent (#3b82f6)
6. **Error Messages**: User-friendly without technical details
7. **Success Metrics**: 99% completion rate, <30s processing time
8. **Retention**: 30 days for all user data (privacy-focused)
