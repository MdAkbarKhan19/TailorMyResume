import { z } from 'zod';

// Request validation schemas
export const createTailorJobSchema = z.object({
  jdText: z.string()
    .min(100, 'Job description must be at least 100 characters')
    .max(20000, 'Job description must be less than 20,000 characters'),
  fileName: z.string()
    .min(3, 'File name must be at least 3 characters')
    .max(255, 'File name must be less than 255 characters'),
  contentType: z.enum([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ], {
    errorMap: () => ({ message: 'File must be PDF or DOCX format' })
  })
});

// Job ID validation
export const jobIdSchema = z.string()
  .uuid('Invalid job ID format');

// Resume content validation for extraction
export const resumeExtractionSchema = z.object({
  resume: z.object({
    contact: z.object({
      name: z.string().optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      location: z.string().optional(),
      linkedin: z.string().url().optional(),
    }),
    summary: z.string().optional(),
    experiences: z.array(z.object({
      company: z.string(),
      role: z.string(),
      startDate: z.string(), // ISO date format
      endDate: z.string(),   // ISO date format or "Present"
      bullets: z.array(z.string()),
    })),
    skills: z.array(z.string()),
  }),
  jd: z.object({
    title: z.string().optional(),
    company: z.string().optional(),
    skills: z.array(z.string()),
    responsibilities: z.array(z.string()),
    keywords: z.array(z.string()),
  }),
});

// Resume generation validation
export const resumeGenerationSchema = z.object({
  summary: z.string().min(50, 'Summary must be at least 50 characters'),
  experiences: z.array(z.object({
    company: z.string(),
    role: z.string(),
    bullets: z.array(z.string().max(200, 'Bullet point must be less than 200 characters')),
  })),
  skills: z.array(z.string()),
});

export type CreateTailorJobInput = z.infer<typeof createTailorJobSchema>;
export type JobIdInput = z.infer<typeof jobIdSchema>;
export type ResumeExtractionOutput = z.infer<typeof resumeExtractionSchema>;
export type ResumeGenerationOutput = z.infer<typeof resumeGenerationSchema>;
