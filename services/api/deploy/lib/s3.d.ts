export declare const RESUMES_BUCKET: string;
export declare const GENERATED_BUCKET: string;
export declare const createPresignedUploadUrl: (bucket: string, key: string, contentType: string, expiresIn?: number) => Promise<string>;
export declare const createPresignedDownloadUrl: (bucket: string, key: string, expiresIn?: number) => Promise<string>;
export declare const generateS3Key: (userId: string, jobId: string, fileName: string) => string;
export declare const generateGeneratedKey: (userId: string, jobId: string) => string;
