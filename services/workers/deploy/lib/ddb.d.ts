type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export declare const updateJobStatus: (jobId: string, status: JobStatus, errorMessage?: string, generatedKey?: string) => Promise<void>;
export {};
