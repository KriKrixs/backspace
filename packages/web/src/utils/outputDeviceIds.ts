/**
 * Sentinel for `voiceStore.streamOutputDeviceId`: screen-share audio
 * follows the voice output device (`outputDeviceId`) instead of having
 * its own. It is the default, so a user who already picked a voice
 * output keeps hearing streams there after the stream bus was split
 * out. `'default'` remains an explicit choice meaning the system
 * default, distinct from following the voice device.
 */
export const STREAM_OUTPUT_FOLLOW_VOICE = 'follow-voice';
