import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(client);

const JOBS_TABLE = process.env.JOBS_TABLE_NAME!;

// Simple types for this service
type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export const updateJobStatus = async (
  jobId: string, 
  status: JobStatus, 
  errorMessage?: string,
  generatedKey?: string
): Promise<void> => {
  let updateExpression = 'SET #status = :status, #updatedAt = :updatedAt';
  const expressionAttributeNames: Record<string, string> = {
    '#status': 'status',
    '#updatedAt': 'updatedAt',
  };
  const expressionAttributeValues: Record<string, any> = {
    ':status': status,
    ':updatedAt': Date.now(),
  };

  if (errorMessage) {
    expressionAttributeNames['#errorMessage'] = 'errorMessage';
    expressionAttributeValues[':errorMessage'] = errorMessage;
    updateExpression += ', #errorMessage = :errorMessage';
  }

  if (generatedKey) {
    expressionAttributeNames['#generatedKey'] = 'generatedKey';
    expressionAttributeValues[':generatedKey'] = generatedKey;
    updateExpression += ', #generatedKey = :generatedKey';
  }

  await ddb.send(new UpdateCommand({
    TableName: JOBS_TABLE,
    Key: { jobId },
    UpdateExpression: updateExpression,
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
  }));
};
