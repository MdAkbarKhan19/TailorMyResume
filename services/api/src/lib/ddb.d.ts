import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { TailorJob } from '../domain/dto.js';
export declare const ddb: DynamoDBDocumentClient;
export declare const JOBS_TABLE: string;
export declare const JOBS_GSI_USER_ID = "UserIdIndex";
export declare const putJob: (job: TailorJob) => Promise<void>;
export declare const getJob: (jobId: string) => Promise<TailorJob | null>;
export declare const updateJobStatus: (jobId: string, status: TailorJob["status"], errorMessage?: string, generatedKey?: string) => Promise<void>;
export declare const getUserJobs: (userId: string, limit?: number) => Promise<TailorJob[]>;
