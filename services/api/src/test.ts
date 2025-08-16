// Simple test handler
export const handler = async (event: any) => {
  console.log('Test handler called successfully');
  console.log('Event:', JSON.stringify(event, null, 2));
  
  try {
    // Test if we can import our modules
    const { createLogger } = await import('./lib/logger');
    console.log('Successfully imported logger module');
    
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        message: 'Lambda function is working correctly',
        timestamp: new Date().toISOString()
      })
    };
  } catch (error) {
    console.error('Error in test handler:', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        message: 'Error in Lambda function',
        error: error instanceof Error ? error.message : String(error)
      })
    };
  }
};
