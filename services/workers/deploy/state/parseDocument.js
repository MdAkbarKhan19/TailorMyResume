import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { TextractClient, DetectDocumentTextCommand } from '@aws-sdk/client-textract';
import { Logger } from '@aws-lambda-powertools/logger';
import * as mammoth from 'mammoth';
const logger = new Logger({ serviceName: 'parse-document' });
const s3Client = new S3Client({});
const textractClient = new TextractClient({});
const RESUMES_BUCKET = process.env.RESUMES_BUCKET_NAME;
export const handler = async (input) => {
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
        let resumeText;
        if (contentType === 'application/pdf') {
            // Use Textract for PDF
            resumeText = await extractTextFromPdfWithTextract(fileBuffer);
        }
        else if (contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
            // Use mammoth for DOCX
            resumeText = await extractTextFromDocx(fileBuffer);
        }
        else {
            throw new Error(`Unsupported content type: ${contentType}`);
        }
        logger.info('Document parsed successfully', {
            jobId,
            textLength: resumeText.length
        });
        return {
            ...input,
            resumeText,
        };
    }
    catch (error) {
        logger.error('Error parsing document', { error, jobId });
        throw error;
    }
};
async function extractTextFromPdfWithTextract(buffer) {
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
    return textLines;
}
async function extractTextFromDocx(buffer) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
}
async function streamToBuffer(stream) {
    const chunks = [];
    if (stream instanceof Buffer) {
        return stream;
    }
    return new Promise((resolve, reject) => {
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
}
