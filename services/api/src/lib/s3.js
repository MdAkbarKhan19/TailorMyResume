import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
const s3Client = new S3Client({});
export const RESUMES_BUCKET = process.env.RESUMES_BUCKET_NAME;
export const GENERATED_BUCKET = process.env.GENERATED_BUCKET_NAME;
export const createPresignedUploadUrl = async (bucket, key, contentType, expiresIn = 300 // 5 minutes
) => {
    const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
    });
    // For upload, we need to use a different approach with POST policy
    // This is a simplified version - in production, use createPresignedPost
    const url = await getSignedUrl(s3Client, command, { expiresIn });
    return url;
};
export const createPresignedDownloadUrl = async (bucket, key, expiresIn = 300 // 5 minutes
) => {
    const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
    });
    const url = await getSignedUrl(s3Client, command, { expiresIn });
    return url;
};
export const generateS3Key = (userId, jobId, fileName) => {
    // Remove any path-unsafe characters from fileName
    const safeName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    return `${userId}/${jobId}/${safeName}`;
};
export const generateGeneratedKey = (userId, jobId) => {
    return `${userId}/${jobId}/tailored_resume.docx`;
};
