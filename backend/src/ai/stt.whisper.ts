import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { writeFile, readFile, unlink } from 'fs/promises';
import { randomUUID } from 'crypto';
import { join } from 'path';

@Injectable()
export class WhisperSTT {
  private readonly logger = new Logger(WhisperSTT.name);

  async transcribe(audio: Buffer): Promise<string> {
    const id = randomUUID();

    const inputPath = join('/tmp', `${id}.webm`);
    const wavPath = join('/tmp', `${id}.wav`);
    const txtPath = join('/tmp', `${id}.txt`);

    try {
      // 1️⃣ Save raw audio from browser
      await writeFile(inputPath, audio);

      // 2️⃣ Force-convert to WAV (audio-only, whisper-safe)
      await this.run('ffmpeg', [
        '-y',
        '-f', 'webm',
        '-i', inputPath,
        '-vn',               // no video
        '-ac', '1',          // mono
        '-ar', '16000',      // 16kHz
        '-sample_fmt', 's16',
        wavPath,
      ]);

      // 3️⃣ Run Whisper (file output, not stdout)
      await this.run('whisper', [
        wavPath,
        '--language', 'hi',
        '--model', 'tiny',
        '--output_format', 'txt',
        '--output_dir', '/tmp',
        '--fp16', 'False',
      ]);

      // 4️⃣ Read transcript
      const text = await readFile(txtPath, 'utf-8');
      return text.trim();

    } catch (err: any) {
      this.logger.error('Whisper failed', err?.message);
      return '';
    } finally {
      // 5️⃣ Cleanup (best-effort)
      await Promise.allSettled([
        unlink(inputPath),
        unlink(wavPath),
        unlink(txtPath),
      ]);
    }
  }

  private run(cmd: string, args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const p = spawn(cmd, args);

      let stderr = '';

      p.stderr.on('data', d => stderr += d.toString());

      p.on('close', code => {
        if (code === 0) resolve();
        else reject(new Error(stderr));
      });
    });
  }
}
