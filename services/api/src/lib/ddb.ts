import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { 
  DynamoDBDocumentClient, 
  PutCommand, 
  GetCommand, 
  UpdateCommand,
  QueryCommand
} from '@aws-sdk/lib-dynamodb';
import { TailorJob } from '../domain/dto';

const ddbClient = new DynamoDBClient({});
export const ddb = DynamoDBDocumentClient.from(ddbClient);

export const JOBS_TABLE = process.env.JOBS_TABLE_NAME!;
export const JOBS_GSI_USER_ID = 'UserIdIndex';

export const putJob = async (job: TailorJob): Promise<void> => {
  await ddb.send(new PutCommand({
    TableName: JOBS_TABLE,
    Item: job,
  }));
};

export const getJob = async (jobId: string): Promise<TailorJob | null> => {
  const result = await ddb.send(new GetCommand({
    TableName: JOBS_TABLE,
    Key: { jobId },
  }));
  
  return result.Item as TailorJob || null;
};

export const updateJobStatus = async (
  jobId: string, 
  status: TailorJob['status'], 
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

export const getUserJobs = async (userId: string, limit = 20): Promise<TailorJob[]> => {
  const result = await ddb.send(new QueryCommand({
    TableName: JOBS_TABLE,
    IndexName: JOBS_GSI_USER_ID,
    KeyConditionExpression: 'userId = :userId',
    ExpressionAttributeValues: {
      ':userId': userId,
    },
    ScanIndexForward: false, // Most recent first
    Limit: limit,
  }));

  return result.Items as TailorJob[] || [];
};
