# Tailored Resume Generator

A full-stack AWS application that intelligently tailors resumes to job descriptions using AI.

## Architecture

- **Frontend**: Next.js 14 (App Router, TypeScript, Tailwind CSS, shadcn/ui)
- **Backend**: AWS API Gateway + Lambda (Node.js 20, TypeScript)
- **Workflow**: SQS + Step Functions
- **AI**: Amazon Bedrock (Claude 3.5 Sonnet) + Amazon Textract
- **Storage**: S3 + DynamoDB
- **Auth**: Amazon Cognito
- **CDN**: CloudFront + WAF
- **IaC**: AWS CDK v2 (TypeScript)
- **CI/CD**: GitHub Actions

## Quick Start

### Prerequisites
- Node.js 20+
- pnpm 9+
- AWS CLI configured
- CDK v2 installed globally

### Installation
```bash
# Use Node 20
nvm use 20

# Enable pnpm
corepack enable

# Install dependencies
pnpm install

# Bootstrap CDK (one-time per account/region)
cd infra
pnpm cdk bootstrap

# Deploy infrastructure
pnpm deploy

# Start development
pnpm dev
```

### Commands
```bash
# Build all packages
pnpm build

# Run tests
pnpm test

# Lint all packages
pnpm lint

# Deploy to dev
pnpm deploy:dev

# Deploy to prod (manual approval required)
pnpm deploy:prod
```

## Monorepo Structure

```
root/
├── infra/              # AWS CDK infrastructure
├── services/
│   ├── api/           # API Gateway Lambda handlers
│   └── workers/       # Step Functions task handlers
├── web/               # Next.js frontend
├── tests/             # E2E and load tests
└── .github/           # CI/CD workflows
```

## Development Workflow

1. **Upload Resume + Job Description**: Users paste JD and upload PDF/DOCX resume
2. **AI Processing**: Textract parses documents, Bedrock extracts info and generates tailored content
3. **Download**: Users get professionally formatted DOCX with tailored bullets and keywords

## Security

- All S3 buckets are private with SSE-S3 encryption
- API protected by Cognito JWT authentication
- WAF protection on CloudFront
- No PII in logs (only hashed IDs)
- Input validation and size limits

## Monitoring

- CloudWatch Logs & Metrics
- X-Ray distributed tracing
- Custom alarms for errors and performance
- Structured logging with correlation IDs
