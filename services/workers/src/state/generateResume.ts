import { Handler } from 'aws-lambda';
import OpenAI from 'openai';
import { Logger } from '@aws-lambda-powertools/logger';

const logger = new Logger({ serviceName: 'generate-resume' });
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

// Simple types for this implementation
interface GenerateResumeInput {
  jobId: string;
  resume: any;
  jobDescription: any;
}

interface GenerateResumeOutput {
  jobId: string;
  tailoredResume: any;
}

export const handler: Handler<GenerateResumeInput, GenerateResumeOutput> = async (input) => {
  const { jobId, resume, jobDescription } = input;

  logger.info('Starting resume generation', { 
    jobId,
    company: jobDescription.company,
    role: jobDescription.title
  });

  try {
    const tailoredResume = await generateWithOpenAI(resume, jobDescription);
    
    logger.info('Resume generated successfully', { 
      jobId,
      experienceCount: tailoredResume.experiences?.length || 0
    });

    return {
      jobId,
      tailoredResume
    };

  } catch (error) {
    logger.error('Error generating resume', { error, jobId });
    throw error;
  }
};

async function generateWithOpenAI(resume: any, jobDescription: any): Promise<any> {
  const systemPrompt = `You are an expert resume writer. You will receive a resume and job description, and must return a tailored version that:

1. Keeps all factual information unchanged (dates, companies, schools, etc.)
2. Rewrites bullet points to emphasize relevant skills and achievements
3. Incorporates keywords from the job description naturally
4. Maintains professional tone and formatting
5. Focuses on quantifiable achievements when possible

Return ONLY a JSON object with this exact structure:

{
  "contact": {
    "name": "string",
    "email": "string",
    "phone": "string", 
    "location": "string",
    "linkedin": "string"
  },
  "summary": "tailored professional summary highlighting relevant skills",
  "experiences": [
    {
      "company": "exact company name",
      "role": "exact role title",
      "startDate": "exact date",
      "endDate": "exact date",
      "bullets": ["tailored bullet emphasizing relevant skills", "quantified achievement with job keywords"]
    }
  ],
  "skills": ["skill1", "skill2", "relevant skills from job description"],
  "education": [
    {
      "school": "exact school name",
      "degree": "exact degree", 
      "year": "exact year"
    }
  ],
  "certifications": ["cert1", "cert2"]
}

Do not invent experience or change factual details. Only improve the presentation and emphasis.`;

  const userPrompt = `Tailor this resume for the job description:

ORIGINAL RESUME:
${JSON.stringify(resume, null, 2)}

JOB DESCRIPTION:
Company: ${jobDescription.company}
Title: ${jobDescription.title}
Requirements: ${jobDescription.requirements.join(', ')}
Keywords: ${jobDescription.keywords.join(', ')}

Return the tailored resume JSON:`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ],
    temperature: 0.2,
    max_tokens: 3000,
  });

  const generatedText = response.choices[0].message.content;
  if (!generatedText) {
    throw new Error('No response from OpenAI');
  }

  try {
    // Clean up the response in case it has markdown formatting
    const cleanedText = generatedText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const tailoredResume = JSON.parse(cleanedText);
    
    return tailoredResume;

  } catch (parseError) {
    logger.error('Failed to parse generated resume JSON', { 
      parseError,
      generatedText: generatedText.substring(0, 500)
    });
    throw new Error('Failed to parse OpenAI response as JSON');
  }
}
