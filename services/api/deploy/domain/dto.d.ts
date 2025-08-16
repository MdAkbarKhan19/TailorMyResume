export interface CreateTailorJobRequest {
    jdText: string;
    fileName: string;
    contentType: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}
export interface CreateTailorJobResponse {
    jobId: string;
    uploadUrl: string;
    uploadFields?: Record<string, string>;
}
export interface TailorStatusResponse {
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    errorMessage?: string;
    progress?: number;
}
export interface TailorResultResponse {
    downloadUrl: string;
}
export interface TailorJob {
    jobId: string;
    userId: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    jdText: string;
    fileName: string;
    contentType: string;
    resumeKey: string;
    generatedKey?: string;
    errorMessage?: string;
    createdAt: number;
    updatedAt: number;
    ttl: number;
}
export interface WorkflowInput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
}
export interface ParseDocumentOutput {
    resumeText: string;
}
export interface ExtractInfoOutput {
    resume: {
        contact: {
            name?: string;
            email?: string;
            phone?: string;
            location?: string;
            linkedin?: string;
        };
        summary?: string;
        experiences: Array<{
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }>;
        skills: string[];
    };
    jd: {
        title?: string;
        company?: string;
        skills: string[];
        responsibilities: string[];
        keywords: string[];
    };
}
export interface GenerateResumeOutput {
    summary: string;
    experiences: Array<{
        company: string;
        role: string;
        bullets: string[];
    }>;
    skills: string[];
}
export interface FinalizeOutput {
    generatedKey: string;
}
