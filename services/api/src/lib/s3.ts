import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3Client = new S3Client({});

export const RESUMES_BUCKET = process.env.RESUMES_BUCKET_NAME!;
export const GENERATED_BUCKET = process.env.GENERATED_BUCKET_NAME!;

export const createPresignedUploadUrl = async (
  bucket: string,
  key: string,
  contentType: string,
  expiresIn = 300 // 5 minutes
): Promise<string> => {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });

  const url = await getSignedUrl(s3Client, command, { expiresIn });
  return url;
};

export const createPresignedDownloadUrl = async (
  bucket: string,
  key: string,
  expiresIn = 300 // 5 minutes
): Promise<string> => {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  const url = await getSignedUrl(s3Client, command, { expiresIn });
  return url;
};

export const generateS3Key = (userId: string, jobId: string, fileName: string): string => {
  // Remove any path-unsafe characters from fileName
  const safeName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
  return `${userId}/${jobId}/${safeName}`;
};

export const generateGeneratedKey = (userId: string, jobId: string): string => {
  return `${userId}/${jobId}/tailored_resume.docx`;
};
