export interface WorkflowInput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
}
export interface ParseDocumentOutput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
    resumeText: string;
}
export interface ExtractInfoOutput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
    resumeText: string;
    extractedInfo: {
        name: string;
        email: string;
        phone: string;
        skills: string[];
        experience: Array<{
            title: string;
            company: string;
            duration: string;
            description: string;
        }>;
        education: Array<{
            degree: string;
            institution: string;
            year: string;
        }>;
    };
}
export interface GenerateResumeOutput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
    resumeText: string;
    extractedInfo: ExtractInfoOutput['extractedInfo'];
    tailoredResume: string;
}
export interface FinalizeOutput {
    jobId: string;
    userId: string;
    status: 'COMPLETED' | 'FAILED';
    resultKey?: string;
    error?: string;
}
