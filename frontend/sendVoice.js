let audioContext;
let workletNode;
let input;
let stream;

let pcmChunks = [];
let recording = false;
let startTime = 0;

export async function startRecording() {
  stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });

  audioContext = new AudioContext({ sampleRate: 16000 });

  // IMPORTANT for autoplay policies
  await audioContext.resume();

  await audioContext.audioWorklet.addModule("/recorder-worklet.js");

  input = audioContext.createMediaStreamSource(stream);
  workletNode = new AudioWorkletNode(audioContext, "recorder-processor");

  input.connect(workletNode);

  pcmChunks = [];
  recording = true;
  startTime = Date.now();

  workletNode.port.onmessage = (event) => {
    if (!recording) return;

    const floatData = event.data;

    // Silence gate
    let sum = 0;
    for (let i = 0; i < floatData.length; i++) {
      sum += floatData[i] * floatData[i];
    }
    const rms = Math.sqrt(sum / floatData.length);
    if (rms < 0.008) return;

    pcmChunks.push(new Float32Array(floatData));
  };

  console.log("🎙️ Recording started");
}

export async function stopRecording() {
  recording = false;

  const duration = Date.now() - startTime;
  if (duration < 1200) {
    cleanup();
    return null;
  }

  const pcm = mergePCM(pcmChunks);

  if (pcm.length < 16000) {
    cleanup();
    return null;
  }

  const wavBlob = encodeWAV(pcm, 16000);
  const buffer = await wavBlob.arrayBuffer();

  cleanup();
  return buffer;
}

function cleanup() {
  workletNode?.disconnect();
  input?.disconnect();
  stream?.getTracks().forEach((t) => t.stop());
  audioContext?.close();
}

function mergePCM(chunks) {
  let length = 0;
  chunks.forEach((c) => (length += c.length));

  const result = new Float32Array(length);
  let offset = 0;

  chunks.forEach((c) => {
    result.set(c, offset);
    offset += c.length;
  });

  return result;
}

function encodeWAV(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, samples.length * 2, true);

  floatTo16BitPCM(view, 44, samples);

  return new Blob([view], { type: "audio/wav" });
}

function floatTo16BitPCM(view, offset, input) {
  for (let i = 0; i < input.length; i++, offset += 2) {
    const s = Math.max(-0.98, Math.min(0.98, input[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
