import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
const ddbClient = new DynamoDBClient({});
export const ddb = DynamoDBDocumentClient.from(ddbClient);
export const JOBS_TABLE = process.env.JOBS_TABLE_NAME;
export const JOBS_GSI_USER_ID = 'UserIdIndex';
export const putJob = async (job) => {
    await ddb.send(new PutCommand({
        TableName: JOBS_TABLE,
        Item: job,
    }));
};
export const getJob = async (jobId) => {
    const result = await ddb.send(new GetCommand({
        TableName: JOBS_TABLE,
        Key: { jobId },
    }));
    return result.Item || null;
};
export const updateJobStatus = async (jobId, status, errorMessage, generatedKey) => {
    const updateExpression = 'SET #status = :status, #updatedAt = :updatedAt';
    const expressionAttributeNames = {
        '#status': 'status',
        '#updatedAt': 'updatedAt',
    };
    const expressionAttributeValues = {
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
export const getUserJobs = async (userId, limit = 20) => {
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
    return result.Items || [];
};
