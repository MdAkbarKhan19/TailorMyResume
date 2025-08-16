"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resumeGenerationSchema = exports.resumeExtractionSchema = exports.jobIdSchema = exports.createTailorJobSchema = void 0;
const zod_1 = require("zod");
// Request validation schemas
exports.createTailorJobSchema = zod_1.z.object({
    jdText: zod_1.z.string()
        .min(100, 'Job description must be at least 100 characters')
        .max(20000, 'Job description must be less than 20,000 characters'),
    fileName: zod_1.z.string()
        .min(3, 'File name must be at least 3 characters')
        .max(255, 'File name must be less than 255 characters'),
    contentType: zod_1.z.enum([
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ], {
        errorMap: () => ({ message: 'File must be PDF or DOCX format' })
    })
});
// Job ID validation
exports.jobIdSchema = zod_1.z.string()
    .uuid('Invalid job ID format');
// Resume content validation for extraction
exports.resumeExtractionSchema = zod_1.z.object({
    resume: zod_1.z.object({
        contact: zod_1.z.object({
            name: zod_1.z.string().optional(),
            email: zod_1.z.string().email().optional(),
            phone: zod_1.z.string().optional(),
            location: zod_1.z.string().optional(),
            linkedin: zod_1.z.string().url().optional(),
        }),
        summary: zod_1.z.string().optional(),
        experiences: zod_1.z.array(zod_1.z.object({
            company: zod_1.z.string(),
            role: zod_1.z.string(),
            startDate: zod_1.z.string(), // ISO date format
            endDate: zod_1.z.string(), // ISO date format or "Present"
            bullets: zod_1.z.array(zod_1.z.string()),
        })),
        skills: zod_1.z.array(zod_1.z.string()),
    }),
    jd: zod_1.z.object({
        title: zod_1.z.string().optional(),
        company: zod_1.z.string().optional(),
        skills: zod_1.z.array(zod_1.z.string()),
        responsibilities: zod_1.z.array(zod_1.z.string()),
        keywords: zod_1.z.array(zod_1.z.string()),
    }),
});
// Resume generation validation
exports.resumeGenerationSchema = zod_1.z.object({
    summary: zod_1.z.string().min(50, 'Summary must be at least 50 characters'),
    experiences: zod_1.z.array(zod_1.z.object({
        company: zod_1.z.string(),
        role: zod_1.z.string(),
        bullets: zod_1.z.array(zod_1.z.string().max(200, 'Bullet point must be less than 200 characters')),
    })),
    skills: zod_1.z.array(zod_1.z.string()),
});
