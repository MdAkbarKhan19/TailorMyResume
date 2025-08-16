import { Handler } from 'aws-lambda';
interface GenerateResumeInput {
    jobId: string;
    resume: any;
    jobDescription: any;
}
interface GenerateResumeOutput {
    jobId: string;
    tailoredResume: any;
}
export declare const handler: Handler<GenerateResumeInput, GenerateResumeOutput>;
export {};
