FROM node:18-slim

# -----------------------------
# System dependencies
# -----------------------------
RUN apt-get update && apt-get install -y \
    ffmpeg \
    sox \
    git \
    libgl1 \
    python3 \
    python3-venv \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# -----------------------------
# Python virtual environment
# -----------------------------
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# -----------------------------
# Python AI dependencies
# -----------------------------
RUN pip install --upgrade pip \
 && pip install \
    openai-whisper \
    piper-tts \
    pathvalidate \
    torch \
    numpy

# -----------------------------
# Download Piper English voice (OFFICIAL & WORKING)
# -----------------------------
RUN mkdir -p /models \
 && python -m piper.download_voices \
    en_US-lessac-medium \
    --download-dir /models

# -----------------------------
# Sanity checks (fail build early)
# -----------------------------
RUN whisper --help >/dev/null
RUN piper --help >/dev/null
RUN test -f /models/en_US-lessac-medium.onnx

# -----------------------------
# Node.js app
# -----------------------------
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 3000
CMD ["npm","run","start"]
