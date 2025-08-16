#!/usr/bin/env node
/// <reference types="node" />
import * as cdk from 'aws-cdk-lib';
import { AuthStack } from '../lib/auth-stack.js';
import { StorageStack } from '../lib/storage-stack.js';
import { WorkflowStack } from '../lib/workflow-stack.js';
import { ApiStack } from '../lib/api-stack.js';
import { WebStack } from '../lib/web-stack.js';
import { ObservabilityStack } from '../lib/observability-stack.js';

const app = new cdk.App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
};

const stage = process.env.STAGE || 'dev';
const appName = 'trg';

// Create stacks in dependency order
const authStack = new AuthStack(app, `${appName}-auth-${stage}`, {
  env,
  stage,
  appName,
});

const storageStack = new StorageStack(app, `${appName}-storage-${stage}`, {
  env,
  stage,
  appName,
});

const workflowStack = new WorkflowStack(app, `${appName}-workflow-${stage}`, {
  env,
  stage,
  appName,
  resumesBucket: storageStack.resumesBucket,
  generatedBucket: storageStack.generatedBucket,
  jobsTable: storageStack.jobsTable,
});

const apiStack = new ApiStack(app, `${appName}-api-${stage}`, {
  env,
  stage,
  appName,
  userPool: authStack.userPool,
  userPoolClient: authStack.userPoolClient,
  resumesBucket: storageStack.resumesBucket,
  generatedBucket: storageStack.generatedBucket,
  jobsTable: storageStack.jobsTable,
  processQueue: workflowStack.processQueue,
});

// Temporarily commented out for initial deployment
/*
const webStack = new WebStack(app, `${appName}-web-${stage}`, {
  env,
  stage,
  appName,
  apiUrl: apiStack.apiUrl,
});

const observabilityStack = new ObservabilityStack(app, `${appName}-observability-${stage}`, {
  env,
  stage,
  appName,
  distribution: webStack.distribution,
  httpApi: apiStack.httpApi,
  stateMachine: workflowStack.stateMachine,
  processQueue: workflowStack.processQueue,
});
*/
