/**
 * SkillYards Call Tracker Telemetry Simulator
 *
 * Simulates an Android client logging a call recording and metadata.
 * Run with: node docs/test-telemetry.js
 */

// Use only a synthetic telecaller from an isolated local test database.
const telecallerId = process.env.TEST_TELECALLER_ID;
const secret = process.env.CALL_TRACKER_SECRET;
if (!telecallerId || !secret) {
  throw new Error("Set TEST_TELECALLER_ID and CALL_TRACKER_SECRET for local testing");
}

// Base64 encoding of a tiny valid 1-second silent MP3
const MOCK_AUDIO_BASE64 = "/+MYxAAAAANIAAAAAExBTUUzLjk5rQAAAAAAAAAA";

async function simulate() {
  const payload = {
    telecaller_id: telecallerId,
    to_number: "+919999988888",
    call_duration_seconds: 45,
    recording_ext: "mp3",
    call_start_time: new Date().toISOString(),
    recording_base64: MOCK_AUDIO_BASE64,
  };

  const url = "http://localhost:3000/api/telephony/gsm-callback";

  console.log(`Sending mock payload to ${url}...`);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-app-secret": secret,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    console.log("Response Status:", response.status);
    console.log("Response Body:", data);
  } catch (error) {
    console.error(
      "Connection failed. Make sure the API server is running on http://localhost:3000.",
    );
    console.error(error.message);
  }
}

simulate().catch(console.error);
