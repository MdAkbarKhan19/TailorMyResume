import { Handler } from 'aws-lambda';
import { WorkflowInput, ParseDocumentOutput } from '../domain/dto.js';
export declare const handler: Handler<WorkflowInput, ParseDocumentOutput>;
