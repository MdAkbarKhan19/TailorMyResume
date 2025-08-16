import { Handler } from 'aws-lambda';
import { ExtractInfoOutput, GenerateResumeOutput, WorkflowInput } from '../../../api/src/domain/dto.js';
type GenerateResumeInput = WorkflowInput & ExtractInfoOutput;
export declare const handler: Handler<GenerateResumeInput, GenerateResumeOutput>;
export {};
