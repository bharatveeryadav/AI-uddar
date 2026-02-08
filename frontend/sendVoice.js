import { io } from "https://cdn.socket.io/4.7.5/socket.io.esm.min.js";

const socket = io("http://localhost:3000", {
  transports: ["websocket"],
});

socket.on("connect", () => {
  console.log("✅ Socket.IO connected", socket.id);
});

let recorder;
let chunks = [];

// 🎤 Start recording
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

  recorder = new MediaRecorder(stream, {
    mimeType: "audio/webm;codecs=opus", // ✅ IMPORTANT
  });

  chunks = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  recorder.start();
  console.log("▶️ Recording started");
}

// ⏹ Stop recording + SEND ONCE
export async function stopRecording() {
  if (!recorder) return;

  recorder.onstop = async () => {
    const blob = new Blob(chunks, { type: "audio/webm" });

    console.log("📦 Audio blob size:", blob.size);

    // 🛡️ HARD GUARD — prevent garbage STT
    if (blob.size < 5000) {
      console.warn("❌ Audio too small, not sending");
      return;
    }

    const buffer = await blob.arrayBuffer();

    socket.emit("audio", {
      audio: Array.from(new Uint8Array(buffer)),
      idempotencyKey: crypto.randomUUID(),
    });

    console.log("📤 Audio sent to backend");
  };

  recorder.stop(); // ✅ stop AFTER handler is set
  console.log("⏹ Recording stopped");
}
