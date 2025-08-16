import OpenAI from 'openai';
import { Logger } from '@aws-lambda-powertools/logger';
import { resumeExtractionSchema } from '../../../api/src/domain/validation.js';
const logger = new Logger({ serviceName: 'extract-info' });
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});
export const handler = async (input) => {
    const { jobId, jdText, resumeText } = input;
    logger.info('Extracting information from resume and JD', {
        jobId,
        resumeLength: resumeText.length,
        jdLength: jdText.length
    });
    try {
        const extractionResult = await extractWithOpenAI(resumeText, jdText);
        logger.info('Information extracted successfully', {
            jobId,
            experienceCount: extractionResult.resume.experiences.length,
            skillsCount: extractionResult.resume.skills.length
        });
        return extractionResult;
    }
    catch (error) {
        logger.error('Error extracting information', { error, jobId });
        throw error;
    }
};
async function extractWithOpenAI(resumeText, jdText) {
    const systemPrompt = `You are an expert resume analyst. Extract STRICT JSON with these keys: {
  "resume": {
    "contact": { "name": "string", "email": "string", "phone": "string", "location": "string", "linkedin": "string" },
    "summary": "string",
    "experiences": [
      {
        "company": "string",
        "role": "string", 
        "startDate": "YYYY-MM-DD",
        "endDate": "YYYY-MM-DD or Present",
        "bullets": ["string", "string"]
      }
    ],
    "skills": ["string", "string"]
  },
  "jd": {
    "title": "string",
    "company": "string",
    "skills": ["string", "string"],
    "responsibilities": ["string", "string"],
    "keywords": ["string", "string"]
  }
}

Rules:
- Do not invent facts or add information not present in the documents
- Use ISO-8601 date format (YYYY-MM-DD) or "Present" for current positions
- Extract only factual information
- Return ONLY valid JSON, no commentary or explanation
- If information is missing, use empty string or empty array as appropriate`;
    const userPrompt = `Please extract structured information from this resume and job description:

RESUME:
${resumeText}

JOB DESCRIPTION:
${jdText}`;
    const requestBody = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 2000,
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
    const extractedText = responseBody.content[0].text;
    try {
        const extractedData = JSON.parse(extractedText);
        // Validate against schema
        const validation = resumeExtractionSchema.safeParse(extractedData);
        if (!validation.success) {
            logger.error('Extraction validation failed', {
                errors: validation.error.issues,
                extractedText: extractedText.substring(0, 500)
            });
            // Retry with repair prompt
            return await retryExtractionWithRepair(resumeText, jdText, extractedText, validation.error.issues);
        }
        return validation.data;
    }
    catch (parseError) {
        logger.error('Failed to parse extraction JSON', {
            parseError,
            extractedText: extractedText.substring(0, 500)
        });
        // Retry with repair prompt
        return await retryExtractionWithRepair(resumeText, jdText, extractedText, []);
    }
}
async function retryExtractionWithRepair(resumeText, jdText, previousAttempt, validationErrors) {
    logger.info('Retrying extraction with repair prompt');
    const repairPrompt = `The previous extraction attempt failed. Here was the attempt:
${previousAttempt}

Validation errors: ${JSON.stringify(validationErrors)}

Please provide a corrected version that follows the exact JSON schema. Return ONLY valid JSON.`;
    const requestBody = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 2000,
        temperature: 0.1,
        system: "You are an expert at fixing JSON extraction errors. Return only valid JSON that matches the required schema.",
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
    const validation = resumeExtractionSchema.safeParse(repairedData);
    if (!validation.success) {
        throw new Error('Failed to repair extraction after retry');
    }
    return validation.data;
}
