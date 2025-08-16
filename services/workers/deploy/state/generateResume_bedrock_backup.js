import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { Logger } from '@aws-lambda-powertools/logger';
import { resumeGenerationSchema } from '../../../api/src/domain/validation.js';
const logger = new Logger({ serviceName: 'generate-resume' });
const bedrockClient = new BedrockRuntimeClient({});
const MODEL_ID = 'anthropic.claude-3-5-sonnet-20240620-v1:0';
export const handler = async (input) => {
    const { jobId, resume, jd } = input;
    logger.info('Generating tailored resume', {
        jobId,
        experienceCount: resume.experiences.length,
        skillsCount: resume.skills.length
    });
    try {
        const generatedResume = await generateWithBedrock(resume, jd);
        logger.info('Resume generated successfully', {
            jobId,
            generatedExperienceCount: generatedResume.experiences.length,
            summaryLength: generatedResume.summary.length
        });
        return generatedResume;
    }
    catch (error) {
        logger.error('Error generating resume', { error, jobId });
        throw error;
    }
};
async function generateWithBedrock(resume, jd) {
    const systemPrompt = `You are a senior career coach and resume expert. Your task is to rewrite the user's resume content to be perfectly tailored for the target job description using the STAR methodology (Situation, Task, Action, Result).

Guidelines:
- Infuse JD keywords ONLY when truthful and relevant
- Use metrics and quantifiable outcomes wherever possible
- Keep each bullet point ≤ 28 words
- Use strong action verbs
- Focus on achievements, not just responsibilities
- Maintain honesty - never invent facts or experience

Return STRICT JSON with this structure:
{
  "summary": "Professional summary tailored to the JD (50-150 words)",
  "experiences": [
    {
      "company": "string",
      "role": "string", 
      "bullets": ["achievement-focused bullet using STAR", "another quantified achievement"]
    }
  ],
  "skills": ["skill relevant to JD", "another skill"]
}

Return ONLY valid JSON, no commentary.`;
    const userPrompt = `Please rewrite this resume content for the target job:

ORIGINAL RESUME:
Contact: ${JSON.stringify(resume.contact)}
Summary: ${resume.summary || 'No summary provided'}
Experience: ${JSON.stringify(resume.experiences)}
Skills: ${JSON.stringify(resume.skills)}

TARGET JOB:
Title: ${jd.title || 'Not specified'}
Company: ${jd.company || 'Not specified'} 
Required Skills: ${JSON.stringify(jd.skills)}
Responsibilities: ${JSON.stringify(jd.responsibilities)}
Keywords: ${JSON.stringify(jd.keywords)}

Rewrite the content to highlight relevant experience and skills for this position.`;
    const requestBody = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 4000,
        temperature: 0.1,
        system: systemPrompt,
        messages: [
            {
                role: "user",
                content: userPrompt
            }
        ]
    };
    const response = await bedrockClient.send(new InvokeModelCommand({
        modelId: MODEL_ID,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(requestBody),
    }));
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const generatedText = responseBody.content[0].text;
    try {
        const generatedData = JSON.parse(generatedText);
        // Validate against schema
        const validation = resumeGenerationSchema.safeParse(generatedData);
        if (!validation.success) {
            logger.error('Generation validation failed', {
                errors: validation.error.issues,
                generatedText: generatedText.substring(0, 500)
            });
            // Retry with repair prompt
            return await retryGenerationWithRepair(resume, jd, generatedText, validation.error.issues);
        }
        return validation.data;
    }
    catch (parseError) {
        logger.error('Failed to parse generation JSON', {
            parseError,
            generatedText: generatedText.substring(0, 500)
        });
        // Retry with repair prompt
        return await retryGenerationWithRepair(resume, jd, generatedText, []);
    }
}
async function retryGenerationWithRepair(resume, jd, previousAttempt, validationErrors) {
    logger.info('Retrying generation with repair prompt');
    const repairPrompt = `The previous generation attempt failed. Here was the attempt:
${previousAttempt}

Validation errors: ${JSON.stringify(validationErrors)}

Please provide a corrected version that follows the exact JSON schema. Ensure:
- Summary is 50+ characters
- Each bullet point is ≤200 characters
- All fields are properly formatted strings
- Return ONLY valid JSON.`;
    const requestBody = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 4000,
        temperature: 0.1,
        system: "You are an expert at fixing JSON generation errors. Return only valid JSON that matches the required schema.",
        messages: [
            {
                role: "user",
                content: repairPrompt
            }
        ]
    };
    const response = await bedrockClient.send(new InvokeModelCommand({
        modelId: MODEL_ID,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(requestBody),
    }));
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const repairedText = responseBody.content[0].text;
    const repairedData = JSON.parse(repairedText);
    const validation = resumeGenerationSchema.safeParse(repairedData);
    if (!validation.success) {
        throw new Error('Failed to repair generation after retry');
    }
    return validation.data;
}
