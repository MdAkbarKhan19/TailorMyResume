import { Handler } from 'aws-lambda';
import { ParseDocumentOutput, ExtractInfoOutput, WorkflowInput } from '../../../api/src/domain/dto.js';
type ExtractInfoInput = WorkflowInput & ParseDocumentOutput;
export declare const handler: Handler<ExtractInfoInput, ExtractInfoOutput>;
export {};
