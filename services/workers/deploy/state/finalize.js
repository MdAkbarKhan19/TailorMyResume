import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { Logger } from '@aws-lambda-powertools/logger';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { updateJobStatus } from '../lib/ddb.js';
import { generateGeneratedKey } from '../lib/s3.js';
const logger = new Logger({ serviceName: 'finalize' });
const s3Client = new S3Client({});
const GENERATED_BUCKET = process.env.GENERATED_BUCKET_NAME;
export const handler = async (input) => {
    // Check if this is an error handler call
    if (input.isErrorHandler) {
        const { jobId, errorMessage } = input;
        logger.info('Handling workflow error', {
            jobId,
            errorMessage
        });
        try {
            // Update job status to FAILED
            await updateJobStatus(jobId, 'FAILED', errorMessage || 'Workflow failed');
            logger.info('Job status updated to FAILED', { jobId });
            return {
                jobId,
                status: 'FAILED',
                errorMessage: errorMessage || 'Workflow failed',
                generatedKey: ''
            };
        }
        catch (error) {
            logger.error('Error updating job status to FAILED', { error, jobId });
            throw error;
        }
    }
    // Normal finalize processing
    const { jobId, userId, tailoredResume } = input;
    logger.info('Finalizing resume', {
        jobId,
        experienceCount: tailoredResume.experiences.length,
        skillsCount: tailoredResume.skills.length
    });
    try {
        // Generate DOCX document
        const docxBuffer = await generateDocx(tailoredResume);
        // Upload to S3
        const generatedKey = generateGeneratedKey(userId, jobId);
        await s3Client.send(new PutObjectCommand({
            Bucket: GENERATED_BUCKET,
            Key: generatedKey,
            Body: docxBuffer,
            ContentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ContentDisposition: 'attachment; filename="tailored_resume.docx"',
        }));
        // Update job status to COMPLETED
        await updateJobStatus(jobId, 'COMPLETED', undefined, generatedKey);
        logger.info('Resume finalized successfully', {
            jobId,
            generatedKey
        });
        return {
            jobId,
            generatedKey,
            status: 'COMPLETED'
        };
    }
    catch (error) {
        logger.error('Error finalizing resume', { error, jobId });
        // Update job status to FAILED
        try {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error during finalization';
            await updateJobStatus(jobId, 'FAILED', errorMessage);
        }
        catch (updateError) {
            logger.error('Failed to update job status after error', { updateError });
        }
        throw error;
    }
};
async function generateDocx(tailoredResume) {
    const { contact, summary, experiences, skills } = tailoredResume;
    const doc = new Document({
        sections: [
            {
                children: [
                    // Header with contact info
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: contact.name || 'Your Name',
                                bold: true,
                                size: 32,
                            }),
                        ],
                        heading: HeadingLevel.TITLE,
                        spacing: { after: 200 },
                    }),
                    // Contact information
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: [
                                    contact.email || '',
                                    contact.phone || '',
                                    contact.location || '',
                                    contact.linkedin || '',
                                ].filter(Boolean).join(' | '),
                                size: 20,
                            }),
                        ],
                        spacing: { after: 300 },
                    }),
                    // Professional Summary
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: 'PROFESSIONAL SUMMARY',
                                bold: true,
                                size: 24,
                            }),
                        ],
                        heading: HeadingLevel.HEADING_1,
                        spacing: { before: 200, after: 100 },
                    }),
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: summary,
                                size: 22,
                            }),
                        ],
                        spacing: { after: 300 },
                    }),
                    // Professional Experience
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: 'PROFESSIONAL EXPERIENCE',
                                bold: true,
                                size: 24,
                            }),
                        ],
                        heading: HeadingLevel.HEADING_1,
                        spacing: { before: 200, after: 100 },
                    }),
                    // Experience entries
                    ...experiences.flatMap((exp, index) => [
                        new Paragraph({
                            children: [
                                new TextRun({
                                    text: `${exp.role} - ${exp.company}`,
                                    bold: true,
                                    size: 22,
                                }),
                            ],
                            spacing: { before: index === 0 ? 0 : 200, after: 100 },
                        }),
                        ...exp.bullets.map(bullet => new Paragraph({
                            children: [
                                new TextRun({
                                    text: `• ${bullet}`,
                                    size: 22,
                                }),
                            ],
                            spacing: { after: 50 },
                        })),
                    ]),
                    // Skills
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: 'CORE SKILLS',
                                bold: true,
                                size: 24,
                            }),
                        ],
                        heading: HeadingLevel.HEADING_1,
                        spacing: { before: 300, after: 100 },
                    }),
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: skills.join(' • '),
                                size: 22,
                            }),
                        ],
                        spacing: { after: 200 },
                    }),
                ],
            },
        ],
    });
    return await Packer.toBuffer(doc);
}
