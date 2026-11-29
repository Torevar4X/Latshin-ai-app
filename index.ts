import dotenv from 'dotenv';
import { config, higgsfield } from '@higgsfield/client/v2';

// Load environment variables from .env.local with fallback to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

async function main() {
  const credentials = process.env.HF_CREDENTIALS || process.env.HF_KEY;

  if (!credentials || credentials === 'your-key-id:your-key-secret' || !credentials.includes(':')) {
    console.error('================================================================================');
    console.error('ERROR: Higgsfield credentials are not configured.');
    console.error('Please configure your HF_CREDENTIALS in .env.local using the format:');
    console.error('  HF_CREDENTIALS=key-id:key-secret');
    console.error('================================================================================');
    process.exit(1);
  }

  // Initialize client with credentials loaded safely at runtime
  config({
    credentials,
  });

  console.log('Submitting video generation request...');
  console.log('Model: bytedance/seedance-2.5/text-to-video');
  console.log('Prompt: "A cinematic scene at sunset"');
  console.log('Duration: 5s | Resolution: 720p | Aspect Ratio: 16:9');
  console.log('Waiting for completion (polling)...');

  try {
    const result = await higgsfield.subscribe(
      'bytedance/seedance-2.5/text-to-video',
      {
        input: {
          prompt: 'A cinematic scene at sunset',
          duration: 5,
          resolution: '720p',
          aspect_ratio: '16:9',
        },
        withPolling: true,
      }
    );

    // Evaluate response status
    if (result.status === 'completed') {
      const videoUrl =
        result.video?.url ||
        (result as Record<string, any>).videos?.[0]?.url ||
        (result as Record<string, any>).output?.video?.url ||
        (result as Record<string, any>).output?.url;

      if (videoUrl) {
        console.log('Generation completed successfully!');
        console.log('Video URL:', videoUrl);
      } else {
        console.error('Status is completed, but video URL was not found in response payload.');
        console.error('Response status:', result.status, 'Request ID:', result.request_id);
        process.exit(1);
      }
    } else if (result.status === 'nsfw') {
      console.error('Generation was blocked or moderated (NSFW content filter triggered).');
      console.error('Request ID:', result.request_id);
      process.exit(1);
    } else if (result.status === 'failed') {
      console.error('Video generation request failed.');
      console.error('Request ID:', result.request_id);
      process.exit(1);
    } else if ((result.status as string) === 'canceled') {
      console.error('Video generation request was canceled.');
      console.error('Request ID:', result.request_id);
      process.exit(1);
    } else {
      console.error(`Generation ended with unhandled status: ${result.status}`);
      console.error('Request ID:', result.request_id);
      process.exit(1);
    }
  } catch (error: any) {
    if (error?.name === 'AuthenticationError' || error?.message?.includes('credentials') || error?.status === 401) {
      console.error('Authentication Error: The provided Higgsfield API credentials (key-id:key-secret) are invalid or unauthorized.');
    } else if (error?.name === 'NotEnoughCreditsError' || error?.status === 403) {
      console.error('Insufficient Credits: Your Higgsfield account does not have sufficient credits to complete this generation.');
    } else if (error?.name === 'ValidationError' || error?.status === 422) {
      console.error('Validation Error: The request parameters failed schema validation:', error.message || error);
    } else if (error?.name === 'TimeoutError') {
      console.error('Timeout Error: The video generation request timed out during polling.');
    } else {
      console.error('API Error occurred during video generation:', error.message || error);
    }
    process.exit(1);
  }
}

main();
