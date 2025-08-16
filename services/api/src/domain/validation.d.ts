import { z } from 'zod';
export declare const createTailorJobSchema: z.ZodObject<{
    jdText: z.ZodString;
    fileName: z.ZodString;
    contentType: z.ZodEnum<["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]>;
}, "strip", z.ZodTypeAny, {
    jdText: string;
    contentType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    fileName: string;
}, {
    jdText: string;
    contentType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    fileName: string;
}>;
export declare const jobIdSchema: z.ZodString;
export declare const resumeExtractionSchema: z.ZodObject<{
    resume: z.ZodObject<{
        contact: z.ZodObject<{
            name: z.ZodOptional<z.ZodString>;
            email: z.ZodOptional<z.ZodString>;
            phone: z.ZodOptional<z.ZodString>;
            location: z.ZodOptional<z.ZodString>;
            linkedin: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        }, {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        }>;
        summary: z.ZodOptional<z.ZodString>;
        experiences: z.ZodArray<z.ZodObject<{
            company: z.ZodString;
            role: z.ZodString;
            startDate: z.ZodString;
            endDate: z.ZodString;
            bullets: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }, {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }>, "many">;
        skills: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        contact: {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        };
        experiences: {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }[];
        skills: string[];
        summary?: string | undefined;
    }, {
        contact: {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        };
        experiences: {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }[];
        skills: string[];
        summary?: string | undefined;
    }>;
    jd: z.ZodObject<{
        title: z.ZodOptional<z.ZodString>;
        company: z.ZodOptional<z.ZodString>;
        skills: z.ZodArray<z.ZodString, "many">;
        responsibilities: z.ZodArray<z.ZodString, "many">;
        keywords: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        skills: string[];
        responsibilities: string[];
        keywords: string[];
        company?: string | undefined;
        title?: string | undefined;
    }, {
        skills: string[];
        responsibilities: string[];
        keywords: string[];
        company?: string | undefined;
        title?: string | undefined;
    }>;
}, "strip", z.ZodTypeAny, {
    resume: {
        contact: {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        };
        experiences: {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }[];
        skills: string[];
        summary?: string | undefined;
    };
    jd: {
        skills: string[];
        responsibilities: string[];
        keywords: string[];
        company?: string | undefined;
        title?: string | undefined;
    };
}, {
    resume: {
        contact: {
            name?: string | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            location?: string | undefined;
            linkedin?: string | undefined;
        };
        experiences: {
            company: string;
            role: string;
            startDate: string;
            endDate: string;
            bullets: string[];
        }[];
        skills: string[];
        summary?: string | undefined;
    };
    jd: {
        skills: string[];
        responsibilities: string[];
        keywords: string[];
        company?: string | undefined;
        title?: string | undefined;
    };
}>;
export declare const resumeGenerationSchema: z.ZodObject<{
    summary: z.ZodString;
    experiences: z.ZodArray<z.ZodObject<{
        company: z.ZodString;
        role: z.ZodString;
        bullets: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        company: string;
        role: string;
        bullets: string[];
    }, {
        company: string;
        role: string;
        bullets: string[];
    }>, "many">;
    skills: z.ZodArray<z.ZodString, "many">;
}, "strip", z.ZodTypeAny, {
    experiences: {
        company: string;
        role: string;
        bullets: string[];
    }[];
    summary: string;
    skills: string[];
}, {
    experiences: {
        company: string;
        role: string;
        bullets: string[];
    }[];
    summary: string;
    skills: string[];
}>;
export type CreateTailorJobInput = z.infer<typeof createTailorJobSchema>;
export type JobIdInput = z.infer<typeof jobIdSchema>;
export type ResumeExtractionOutput = z.infer<typeof resumeExtractionSchema>;
export type ResumeGenerationOutput = z.infer<typeof resumeGenerationSchema>;
