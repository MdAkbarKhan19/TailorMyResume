"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateGeneratedKey = exports.generateS3Key = exports.createPresignedDownloadUrl = exports.createPresignedUploadUrl = exports.GENERATED_BUCKET = exports.RESUMES_BUCKET = void 0;
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const s3Client = new client_s3_1.S3Client({});
exports.RESUMES_BUCKET = process.env.RESUMES_BUCKET_NAME;
exports.GENERATED_BUCKET = process.env.GENERATED_BUCKET_NAME;
const createPresignedUploadUrl = async (bucket, key, contentType, expiresIn = 300 // 5 minutes
) => {
    const command = new client_s3_1.PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
    });
    const url = await (0, s3_request_presigner_1.getSignedUrl)(s3Client, command, { expiresIn });
    return url;
};
exports.createPresignedUploadUrl = createPresignedUploadUrl;
const createPresignedDownloadUrl = async (bucket, key, expiresIn = 300 // 5 minutes
) => {
    const command = new client_s3_1.GetObjectCommand({
        Bucket: bucket,
        Key: key,
    });
    const url = await (0, s3_request_presigner_1.getSignedUrl)(s3Client, command, { expiresIn });
    return url;
};
exports.createPresignedDownloadUrl = createPresignedDownloadUrl;
const generateS3Key = (userId, jobId, fileName) => {
    // Remove any path-unsafe characters from fileName
    const safeName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    return `${userId}/${jobId}/${safeName}`;
};
exports.generateS3Key = generateS3Key;
const generateGeneratedKey = (userId, jobId) => {
    return `${userId}/${jobId}/tailored_resume.docx`;
};
exports.generateGeneratedKey = generateGeneratedKey;
