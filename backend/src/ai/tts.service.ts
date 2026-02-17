import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';

// @Injectable()
// export class TTSService {
//   private readonly logger = new Logger(TTSService.name);

//   // ✅ CORRECT Piper Hindi voice path
//   private readonly modelPath = '/models/en_US-lessac-medium.onnx';


//   async speak(text: string): Promise<Buffer> {
//     const id = randomUUID();

//     const rawPath = join('/tmp', `${id}.raw`);
//     const wavPath = join('/tmp', `${id}.wav`);

//     try {
//       // 1️⃣ Run Piper → capture raw PCM
//       const rawAudio = await this.runPiper(text);

//       // 2️⃣ Save raw PCM
//       await writeFile(rawPath, rawAudio);

//       // 3️⃣ Convert raw PCM → WAV (browser playable)
//       await this.run('ffmpeg', [
//         '-y',
//         '-f', 's16le',
//         '-ar', '22050',
//         '-ac', '1',
//         '-i', rawPath,
//         wavPath,
//       ]);

//       // 4️⃣ Return WAV buffer
//       return await readFile(wavPath);

//     } catch (err: any) {
//       this.logger.error('TTS failed', err?.message);
//       return Buffer.alloc(0);
//     } finally {
//       // 5️⃣ Cleanup
//       await Promise.allSettled([
//         unlink(rawPath),
//         unlink(wavPath),
//       ]);
//     }
//   }

//   /**
//    * Run Piper and return raw PCM buffer
//    */
//   private runPiper(text: string): Promise<Buffer> {
//     return new Promise((resolve, reject) => {
//       const chunks: Buffer[] = [];

//       const p = spawn('piper', [
//         '--model', this.modelPath,
//         '--output_raw',
//       ]);

//       p.stdout.on('data', (d) => chunks.push(d));
//       p.stderr.on('data', (e) =>
//         this.logger.error(e.toString()),
//       );

//       p.on('close', (code) => {
//         if (code === 0) resolve(Buffer.concat(chunks));
//         else reject(new Error('Piper failed'));
//       });

//       p.stdin.write(text);
//       p.stdin.end();
//     });
//   }

//   private run(cmd: string, args: string[]): Promise<void> {
//     return new Promise((resolve, reject) => {
//       const p = spawn(cmd, args);
//       let err = '';

//       p.stderr.on('data', (d) => (err += d.toString()));

//       p.on('close', (code) => {
//         if (code === 0) resolve();
//         else reject(new Error(err));
//       });
//     });
//   }
// }

@Injectable()
export class TTSService {
  private readonly logger = new Logger(TTSService.name);

  // ✅ Hindi / Hinglish Indian voice
  private readonly modelPath = '/models/en_US-lessac-medium.onnx';

  async speak(text: string): Promise<Buffer> {
    const id = randomUUID();

    const rawPath = join('/tmp', `${id}.raw`);
    const wavPath = join('/tmp', `${id}.wav`);

    try {
      const cleanText = this.normalizeForSpeech(text);

      // 1️⃣ Run Piper → raw PCM
      const rawAudio = await this.runPiper(cleanText);

      // 2️⃣ Save raw PCM
      await writeFile(rawPath, rawAudio);

      // 3️⃣ Convert PCM → WAV (16kHz, mono)
      await this.run('ffmpeg', [
        '-y',
        '-f', 's16le',
        '-ar', '16000',   // ✅ FIXED
        '-ac', '1',
        '-i', rawPath,
        wavPath,
      ]);

      return await readFile(wavPath);

    } catch (err: any) {
      this.logger.error('TTS failed', err?.message);
      return Buffer.alloc(0);
    } finally {
      await Promise.allSettled([
        unlink(rawPath),
        unlink(wavPath),
      ]);
    }
  }

  private normalizeForSpeech(text: string) {
    return text
      .replace(/₹/g, ' rupaye ')
      .replace(/,/g, ', ')
      .replace(/\./g, '. ')
      .trim();
  }

  private runPiper(text: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      const p = spawn('piper', [
        '--model', this.modelPath,
        '--output_raw',
      ]);

      p.stdout.on('data', d => chunks.push(d));
      p.stderr.on('data', e =>
        this.logger.error(e.toString()),
      );

      p.on('close', code => {
        if (code === 0) resolve(Buffer.concat(chunks));
        else reject(new Error('Piper failed'));
      });

      p.stdin.write(text);
      p.stdin.end();
    });
  }

  private run(cmd: string, args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const p = spawn(cmd, args);
      let err = '';

      p.stderr.on('data', d => (err += d.toString()));
      p.on('close', code => {
        if (code === 0) resolve();
        else reject(new Error(err));
      });
    });
  }
}

