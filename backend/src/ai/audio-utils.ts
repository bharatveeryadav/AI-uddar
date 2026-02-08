export function generateSilence(ms: number): Buffer {
  const sampleRate = 22050;
  const samples = Math.floor((ms / 1000) * sampleRate);
  return Buffer.alloc(samples * 2); // 16-bit PCM silence
}
