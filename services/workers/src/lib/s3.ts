// Local utility functions for workers service
export const generateGeneratedKey = (userId: string, jobId: string): string => {
  return `generated/${userId}/${jobId}/tailored-resume.docx`;
};
