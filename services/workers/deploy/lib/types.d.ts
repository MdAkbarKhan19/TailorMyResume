export interface WorkflowInput {
    jobId: string;
    userId: string;
    resumeS3Key: string;
    jdText: string;
    contentType: string;
}
export interface ParseDocumentOutput {
    jobId: string;
    resumeText: string;
    jdText: string;
}
export interface ExtractInfoOutput {
    jobId: string;
    resume: {
        contact: {
            name: string;
            email: string;
            phone: string;
            location: string;
            linkedin: string;
        };
        summary: string;
        experiences: Array<{
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }>;
        skills: string[];
        education: Array<{
            school: string;
            degree: string;
            year: string;
        }>;
        certifications: string[];
    };
    jobDescription: {
        title: string;
        company: string;
        requirements: string[];
        keywords: string[];
    };
}
export interface GenerateResumeOutput {
    jobId: string;
    tailoredResume: {
        contact: ExtractInfoOutput['resume']['contact'];
        summary: string;
        experiences: ExtractInfoOutput['resume']['experiences'];
        skills: string[];
        education: ExtractInfoOutput['resume']['education'];
        certifications: string[];
    };
}
export interface FinalizeOutput {
    jobId: string;
    generatedKey: string;
    status: 'COMPLETED';
}
export type FinalizeInput = WorkflowInput & ExtractInfoOutput & {
    tailoredResume: GenerateResumeOutput['tailoredResume'];
};
