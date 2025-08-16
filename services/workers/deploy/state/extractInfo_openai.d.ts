import { Handler } from 'aws-lambda';
interface ExtractInfoInput {
    jobId: string;
    jdText: string;
    resumeText: string;
}
interface ExtractInfoOutput {
    jobId: string;
    resume: any;
    jobDescription: any;
}
export declare const handler: Handler<ExtractInfoInput, ExtractInfoOutput>;
export {};
