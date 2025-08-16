// Local utility functions for workers service
export const generateGeneratedKey = (userId, jobId) => {
    return `generated/${userId}/${jobId}/tailored-resume.docx`;
};
