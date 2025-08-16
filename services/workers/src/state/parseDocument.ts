import { Handler } from 'aws-lambda';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { TextractClient, DetectDocumentTextCommand } from '@aws-sdk/client-textract';
import { Logger } from '@aws-lambda-powertools/logger';
import * as mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import { WorkflowInput, ParseDocumentOutput } from '../domain/dto.js';

const logger = new Logger({ serviceName: 'parse-document' });
const s3Client = new S3Client({});
const textractClient = new TextractClient({});

const RESUMES_BUCKET = process.env.RESUMES_BUCKET_NAME!;

export const handler: Handler<WorkflowInput, ParseDocumentOutput> = async (input) => {
  const { jobId, resumeS3Key, contentType } = input;
  
  logger.info('Parsing document', { 
    jobId, 
    contentType,
    key: resumeS3Key.split('/').pop() // Log only filename for privacy
  });

  try {
    // Download file from S3
    const getObjectResponse = await s3Client.send(new GetObjectCommand({
      Bucket: RESUMES_BUCKET,
      Key: resumeS3Key,
    }));

    if (!getObjectResponse.Body) {
      throw new Error('File not found in S3');
    }

    const fileBuffer = await streamToBuffer(getObjectResponse.Body);
    let resumeText: string;

    // Normalize content type and also check file extension as fallback
    const fileName = resumeS3Key.toLowerCase();
    const isPdf = contentType === 'application/pdf' || fileName.endsWith('.pdf');
    const isDocx = contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
                   contentType === 'application/msword' || 
                   fileName.endsWith('.docx') || 
                   fileName.endsWith('.doc');

    if (isPdf) {
      // PDF Processing: Try Textract first, fallback to pdf-parse if unsupported format
      try {
        // Validate buffer size first
        if (fileBuffer.length === 0) {
          throw new Error('Empty file buffer');
        }
        
        // Check if buffer size exceeds Textract limits (5MB for synchronous)
        const bufferSizeMB = fileBuffer.length / (1024 * 1024);
        logger.info('File size check', { 
          jobId, 
          sizeBytes: fileBuffer.length, 
          sizeMB: bufferSizeMB.toFixed(2) 
        });
        
        if (bufferSizeMB > 5) {
          logger.info('File too large for Textract synchronous processing, using pdf-parse', { jobId, sizeMB: bufferSizeMB.toFixed(2) });
          resumeText = await extractTextFromPdfWithPdfParse(fileBuffer);
        } else {
          resumeText = await extractTextFromPdfWithTextract(fileBuffer);
          logger.info('PDF parsed successfully with AWS Textract', { jobId });
        }
      } catch (error: any) {
        logger.error('Textract processing failed', { 
          jobId, 
          errorName: error.name, 
          errorMessage: error.message,
          errorCode: error.$metadata?.httpStatusCode 
        });
        
        if (error.name === 'UnsupportedDocumentException' || 
            error.name === 'InvalidParameterException' ||
            error.name === 'DocumentTooLargeException') {
          logger.info('Using pdf-parse fallback due to Textract limitation', { 
            jobId, 
            reason: error.name 
          });
          resumeText = await extractTextFromPdfWithPdfParse(fileBuffer);
          logger.info('PDF parsed successfully with pdf-parse library', { jobId });
        } else {
          throw error;
        }
      }
    } else if (isDocx) {
      // Word Document Processing: Use mammoth for DOCX/DOC files
      resumeText = await extractTextFromDocx(fileBuffer);
      logger.info('Word document parsed successfully with mammoth', { jobId });
    } else {
      throw new Error(`Unsupported file format. Content-Type: ${contentType}, File: ${fileName}. Supported formats: PDF, DOCX, DOC`);
    }

    logger.info('Document parsed successfully', { 
      jobId,
      textLength: resumeText.length
    });

    return {
      ...input,
      resumeText,
    };

  } catch (error) {
    logger.error('Error parsing document', { error, jobId });
    throw error;
  }
};

async function extractTextFromPdfWithTextract(buffer: Buffer): Promise<string> {
  // Validate buffer before sending to Textract
  if (!buffer || buffer.length === 0) {
    throw new Error('Invalid or empty buffer provided to Textract');
  }
  
  // Check file header to ensure it's a valid PDF
  const pdfHeader = buffer.subarray(0, 4);
  if (pdfHeader.toString() !== '%PDF') {
    throw new Error('Invalid PDF file - missing PDF header');
  }
  
  logger.info('Sending document to Textract', {
    bufferSize: buffer.length,
    pdfHeader: pdfHeader.toString()
  });

  const response = await textractClient.send(new DetectDocumentTextCommand({
    Document: {
      Bytes: buffer,
    },
  }));

  if (!response.Blocks) {
    throw new Error('No text blocks found in PDF');
  }

  // Extract text from LINE blocks
  const textLines = response.Blocks
    .filter(block => block.BlockType === 'LINE')
    .map(block => block.Text || '')
    .join('\n');

  if (!textLines.trim()) {
    throw new Error('No readable text found in PDF');
  }

  return textLines;
}

async function extractTextFromPdfWithPdfParse(buffer: Buffer): Promise<string> {
  try {
    // Validate buffer before parsing
    if (!buffer || buffer.length === 0) {
      throw new Error('Invalid or empty buffer provided to pdf-parse');
    }
    
    // Check file header to ensure it's a valid PDF
    const pdfHeader = buffer.subarray(0, 4);
    if (pdfHeader.toString() !== '%PDF') {
      throw new Error('Invalid PDF file - missing PDF header');
    }
    
    logger.info('Parsing PDF with pdf-parse', {
      bufferSize: buffer.length,
      pdfHeader: pdfHeader.toString()
    });

    const data = await pdfParse(buffer, {
      // Add options to handle various PDF types
      max: 0 // Extract all pages (0 means no limit)
    });
    
    if (!data.text || !data.text.trim()) {
      throw new Error('No readable text found in PDF using pdf-parse');
    }
    
    logger.info('PDF-parse extraction successful', {
      textLength: data.text.length,
      pageCount: data.numpages
    });
    
    return data.text;
  } catch (error) {
    logger.error('Error extracting text with pdf-parse', { 
      error: error instanceof Error ? error.message : 'Unknown error',
      errorType: error instanceof Error ? error.constructor.name : 'Unknown'
    });
    throw new Error(`Failed to parse PDF with pdf-parse: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

async function extractTextFromDocx(buffer: Buffer): Promise<string> {
  try {
    // Validate buffer
    if (!buffer || buffer.length === 0) {
      throw new Error('Invalid or empty buffer provided for Word document');
    }
    
    logger.info('Parsing Word document with mammoth', {
      bufferSize: buffer.length
    });

    const result = await mammoth.extractRawText({ buffer });
    
    if (!result.value || !result.value.trim()) {
      throw new Error('No readable text found in Word document');
    }
    
    // Log any warnings from mammoth
    if (result.messages && result.messages.length > 0) {
      logger.info('Mammoth parsing warnings', {
        warnings: result.messages.map(m => m.message)
      });
    }
    
    logger.info('Word document extraction successful', {
      textLength: result.value.length
    });
    
    return result.value;
  } catch (error) {
    logger.error('Error extracting text from Word document', { 
      error: error instanceof Error ? error.message : 'Unknown error',
      errorType: error instanceof Error ? error.constructor.name : 'Unknown'
    });
    throw new Error(`Failed to parse Word document: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

async function streamToBuffer(stream: any): Promise<Buffer> {
  const chunks: Buffer[] = [];
  
  if (stream instanceof Buffer) {
    return stream;
  }

  return new Promise((resolve, reject) => {
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
