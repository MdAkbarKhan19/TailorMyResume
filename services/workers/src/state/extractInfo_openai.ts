import { Handler } from 'aws-lambda';
import OpenAI from 'openai';
import { Logger } from '@aws-lambda-powertools/logger';

const logger = new Logger({ serviceName: 'extract-info' });
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

// Simple types for this implementation
interface ExtractInfoInput {
  jobId: string;
  jdText: string;
  resumeText: string;
}

interface ExtractInfoOutput {
  jobId: string;
  resume: any;
  jobDescription: any;
}

export const handler: Handler<ExtractInfoInput, ExtractInfoOutput> = async (input) => {
  const { jobId, jdText, resumeText } = input;

  logger.info('Starting information extraction', { 
    jobId,
    resumeLength: resumeText.length,
    jdLength: jdText.length
  });

  try {
    const extractionResult = await extractWithOpenAI(resumeText, jdText, jobId);
    
    logger.info('Information extracted successfully', { 
      jobId,
      experienceCount: extractionResult.resume.experiences?.length || 0,
      skillsCount: extractionResult.resume.skills?.length || 0
    });

    return extractionResult;

  } catch (error) {
    logger.error('Error extracting information', { error, jobId });
    throw error;
  }
};

async function extractWithOpenAI(resumeText: string, jdText: string, jobId: string): Promise<ExtractInfoOutput> {
  const systemPrompt = `You are an expert resume analyst. Extract information and return ONLY valid JSON with this exact structure:

{
  "resume": {
    "contact": {
      "name": "string",
      "email": "string", 
      "phone": "string",
      "location": "string",
      "linkedin": "string"
    },
    "summary": "string",
    "experiences": [
      {
        "company": "string",
        "role": "string",
        "startDate": "YYYY-MM-DD",
        "endDate": "YYYY-MM-DD or Present", 
        "bullets": ["bullet point 1", "bullet point 2"]
      }
    ],
    "skills": ["skill1", "skill2"],
    "education": [
      {
        "school": "string",
        "degree": "string", 
        "year": "string"
      }
    ],
    "certifications": ["cert1", "cert2"]
  },
  "jobDescription": {
    "title": "string",
    "company": "string",
    "requirements": ["req1", "req2"],
    "keywords": ["keyword1", "keyword2"]
  }
}

Rules:
- Return ONLY the JSON object, no markdown formatting or explanations
- Extract all information exactly as written
- Use "Present" for current positions
- If information is missing, use empty string or empty array`;

  const userPrompt = `Extract structured information from this resume and job description:

RESUME:
${resumeText}

JOB DESCRIPTION:  
${jdText}`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ],
    temperature: 0.1,
    max_tokens: 2500,
  });

  const extractedText = response.choices[0].message.content;
  if (!extractedText) {
    throw new Error('No response from OpenAI');
  }

  try {
    // Clean up the response in case it has markdown formatting
    const cleanedText = extractedText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const extractedData = JSON.parse(cleanedText);
    
    return {
      jobId,
      resume: extractedData.resume,
      jobDescription: extractedData.jobDescription
    };

  } catch (parseError) {
    logger.error('Failed to parse extraction JSON', { 
      parseError,
      extractedText: extractedText.substring(0, 500)
    });
    throw new Error('Failed to parse OpenAI response as JSON');
  }
}
