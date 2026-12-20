/** An older voice link (`<bunki origin>/#voice-connect=<payload>`) asks nothing now (VOICE.NOPAIR, 2026-12-19; John:
 * "this should not be a requirement at all... it should just play no matter what or where"). shared-study-boot.mjs
 * takes the link out of the address before anything else runs and hands its payload here, where it is dropped: the voice
 * is the app's own (voice-client.mjs, appVoiceEndpoint), so there is nothing to turn on, pair or keep. */
export async function offerVoiceConnect() {
  return null;
}
