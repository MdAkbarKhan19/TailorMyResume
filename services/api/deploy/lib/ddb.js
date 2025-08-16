"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserJobs = exports.updateJobStatus = exports.getJob = exports.putJob = exports.JOBS_GSI_USER_ID = exports.JOBS_TABLE = exports.ddb = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const ddbClient = new client_dynamodb_1.DynamoDBClient({});
exports.ddb = lib_dynamodb_1.DynamoDBDocumentClient.from(ddbClient);
exports.JOBS_TABLE = process.env.JOBS_TABLE_NAME;
exports.JOBS_GSI_USER_ID = 'UserIdIndex';
const putJob = async (job) => {
    await exports.ddb.send(new lib_dynamodb_1.PutCommand({
        TableName: exports.JOBS_TABLE,
        Item: job,
    }));
};
exports.putJob = putJob;
const getJob = async (jobId) => {
    const result = await exports.ddb.send(new lib_dynamodb_1.GetCommand({
        TableName: exports.JOBS_TABLE,
        Key: { jobId },
    }));
    return result.Item || null;
};
exports.getJob = getJob;
const updateJobStatus = async (jobId, status, errorMessage, generatedKey) => {
    let updateExpression = 'SET #status = :status, #updatedAt = :updatedAt';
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
    await exports.ddb.send(new lib_dynamodb_1.UpdateCommand({
        TableName: exports.JOBS_TABLE,
        Key: { jobId },
        UpdateExpression: updateExpression,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
    }));
};
exports.updateJobStatus = updateJobStatus;
const getUserJobs = async (userId, limit = 20) => {
    const result = await exports.ddb.send(new lib_dynamodb_1.QueryCommand({
        TableName: exports.JOBS_TABLE,
        IndexName: exports.JOBS_GSI_USER_ID,
        KeyConditionExpression: 'userId = :userId',
        ExpressionAttributeValues: {
            ':userId': userId,
        },
        ScanIndexForward: false, // Most recent first
        Limit: limit,
    }));
    return result.Items || [];
};
exports.getUserJobs = getUserJobs;
