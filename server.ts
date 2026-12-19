import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
]);

// Dedicated module-scope clients following @google/genai guidelines:
// audioAi uses v1beta for gemini-3.5-transcribe; shared ai handles structured JSON alignment.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface TranscribeSegment {
  startTime: number;
  endTime: number;
  text: string;
}

function sanitizeSegments(raw: unknown, durationSec: number): TranscribeSegment[] {
  if (!Array.isArray(raw)) return [];
  const safeMax = Math.max(0.5, durationSec);
  const out: TranscribeSegment[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.replace(/\s+/g, ' ').trim() : '';
    const startRaw = Number(obj.startTime);
    const endRaw = Number(obj.endTime);
    if (!text || !Number.isFinite(startRaw) || !Number.isFinite(endRaw)) continue;

    const startTime = Number(Math.max(0, Math.min(safeMax - 0.1, startRaw)).toFixed(2));
    const endTime = Number(
      Math.max(startTime + 0.15, Math.min(safeMax, endRaw)).toFixed(2),
    );
    out.push({ startTime, endTime, text });
  }

  return out.sort((a, b) => a.startTime - b.startTime);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20mb' }));

  app.post('/api/transcribe', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Serviço de transcrição indisponível: configure GEMINI_API_KEY em Settings > Secrets.',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/wav';
      const durationSec = Number(body?.durationSec);

      if (!audioBase64 || audioBase64.length > 18 * 1024 * 1024) {
        res.status(400).json({ error: 'Áudio ausente ou acima do limite permitido (máx. 18 MB).' });
        return;
      }
      if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Formato de áudio não suportado para transcrição.' });
        return;
      }
      if (!Number.isFinite(durationSec) || durationSec < 0.2 || durationSec > 600) {
        res.status(400).json({ error: 'Duração de áudio inválida (entre 0.2s e 600s).' });
        return;
      }

      // 1) Verbatim Portuguese transcription with gemini-3.5-transcribe (preserves fillers & takes)
      let verbatim = '';
      try {
        const transcribeRes = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: 'Transcreva fielmente a fala em português do Brasil, preservando vícios de linguagem como "ééé", "ahn", "né?", "tipo", pausas e frases repetidas exatamente como foram ditas.',
            },
          ],
          store: false,
        });
        verbatim = (transcribeRes.output_text ?? '').trim();
      } catch (transcribeErr) {
        // If audio is empty/silent or transcribe rejects, surface error cleanly unless alignment can proceed
        console.warn('gemini-3.5-transcribe aviso:', transcribeErr);
      }

      // 2) Timestamped caption segmentation using gemini-4-hydrogen + strict JSON schema
      const alignPrompt = [
        `O áudio em anexo tem duração total de ${durationSec.toFixed(2)} segundos.`,
        verbatim
          ? `Transcrição fiel de referência:\n"""\n${verbatim}\n"""`
          : 'Transcreva a fala em português do Brasil diretamente do áudio.',
        'Divida a fala em legendas curtas (4 a 9 palavras por segmento) com timestamps precisos em segundos (startTime e endTime entre 0 e a duração total).',
        'IMPORTANTE: preserve fielmente vícios de linguagem (ééé, ahn, né?, tipo) e tomadas repetidas no texto para o editor decidir o que cortar ou corrigir.',
        'Se não houver fala audível no áudio, retorne um array vazio [].',
      ].join('\n');

      const alignedRes = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: alignPrompt,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              segments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    startTime: { type: 'number', description: 'Início do trecho em segundos.' },
                    endTime: { type: 'number', description: 'Fim do trecho em segundos.' },
                    text: { type: 'string', description: 'Texto da legenda em português.' },
                  },
                  required: ['startTime', 'endTime', 'text'],
                },
              },
            },
            required: ['segments'],
          },
        },
        store: false,
      });

      const jsonText = (alignedRes.output_text ?? '').trim() || '{"segments":[]}';
      const parsed = JSON.parse(jsonText) as { segments?: unknown };
      const segments = sanitizeSegments(parsed.segments, durationSec);

      res.json({
        transcript: verbatim || segments.map((s) => s.text).join(' '),
        segments,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado ao transcrever o áudio.';
      const status =
        msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
          ? 429
          : msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
            ? 403
            : 502;
      res.status(status).json({
        error:
          status === 403
            ? 'Chave da API inválida ou sem permissão. Verifique Settings > Secrets.'
            : status === 429
              ? 'Limite temporário de transcrições atingido. Tente novamente em instantes.'
              : `Não foi possível transcrever o áudio agora: ${msg}`,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CorteStudio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CorteStudio server:', err);
  process.exit(1);
});
