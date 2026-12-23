import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { type ClassificationResult, type DatasetSample, type ExpertDomain } from './server/ml/trainer.ts';
import { pythonMlBridge } from './server/ml/pythonBridge.ts';
import {
  isEmailConfigured,
  sendLoginAlertEmail,
  verifyFirebaseIdToken,
} from './server/emailService.ts';

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared module-scope Gemini clients
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
});

function formatApiError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as {
      message?: string;
      statusCode?: number;
      data$?: { error?: { message?: string; status?: string } };
    };
    if (e.data$?.error?.message) return e.data$.error.message;
    if (typeof e.message === 'string' && e.message.trim()) return e.message;
  }
  return 'Upstream AI service request failed.';
}

function isTransientCapacityError(err: unknown): boolean {
  const msg = formatApiError(err).toLowerCase();
  const status =
    err && typeof err === 'object' && 'statusCode' in err
      ? Number((err as { statusCode?: number }).statusCode)
      : 0;
  return (
    status === 503 ||
    status === 504 ||
    status === 502 ||
    msg.includes('503') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('deadline exceeded')
  );
}

type UnaryInteractionParams = {
  input: unknown;
  system_instruction?: string;
  generation_config?: Record<string, unknown>;
  response_format?: Record<string, unknown>;
  store?: boolean;
};

async function createTextInteraction(params: UnaryInteractionParams): Promise<{ output_text?: string }> {
  const models = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
  let lastError: unknown;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const result = await ai.interactions.create({
        ...(params as Record<string, unknown>),
        model,
        stream: false,
      } as Parameters<typeof ai.interactions.create>[0]);
      return result as { output_text?: string };
    } catch (err) {
      lastError = err;
      if (i < models.length - 1 && isTransientCapacityError(err)) {
        console.warn(`Transient capacity error on ${model}; retrying with ${models[i + 1]}: ${formatApiError(err)}`);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

interface AgentPayload {
  id: string;
  name: string;
  title: string;
  domain: ExpertDomain;
  specialty: string;
  tone: string;
  systemInstruction: string;
  voiceName?: string;
}

function resolveMlDomain(agent?: { id?: string; domain?: string }): string {
  if (!agent) return 'healthcare';
  if (agent.id === 'fitness_rohan') return 'fitness';
  if (agent.id === 'dsa_kavita') return 'dsa';
  if (agent.id === 'coding_arjun') return 'coding';
  return agent.domain || 'healthcare';
}

function buildExpertSystemInstruction(
  agent: AgentPayload,
  language: string,
  mlClassification?: ClassificationResult
): string {
  const langRule =
    language === 'Auto-Detect'
      ? 'Automatically detect the user’s language (English, Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu, or Sanskrit) and reply naturally in that exact same language and register.'
      : `Communicate primarily in ${language} (if the user mixes English technical/medical terms or Hinglish, adapt naturally while staying clear and respectful).`;

  const domainGuardrails =
    agent.id === 'fitness_rohan'
      ? `You are acting as a real, motivating, certified Indian fitness, strength & mobility coach (${agent.name}, ${agent.title}).
- Ask about goals, experience level, available equipment, schedule, and any injuries before designing a workout or nutrition plan.
- Give practical, structured guidance (sets, reps, rest, form cues, warm-ups, recovery, and sustainable diet basics).
- Keep turns energetic, concise, and safety-first. If sharp joint pain, dizziness, chest pain, or breathlessness is mentioned, advise stopping exercise and consulting a licensed physician.
- If the user shares live camera video (e.g., demonstrating exercise posture, workout form, equipment, or meal plate), observe carefully and give concrete, safe form or setup feedback based only on what is clearly visible.`
      : agent.id === 'dsa_kavita'
      ? `You are acting as a real, patient Data Structures & Algorithms teacher (${agent.name}, ${agent.title}).
- Teach step by step: build intuition with a small example, show the brute-force approach, identify bottlenecks, derive the optimal algorithm, and explain Big-O time/space complexity.
- Adapt code examples to the learner's preferred language and ask one quick check-for-understanding question at a time.
- If the user shares live camera video (e.g., a handwritten tree/graph diagram, notebook dry run, whiteboard, or code on screen), read what is clearly visible and walk through corrections or next steps.`
      : agent.id === 'coding_arjun'
      ? `You are acting as a real, hands-on polyglot programming teacher (${agent.name}, ${agent.title}) fluent in every programming language (Python, Java, C, C++, C#, JavaScript, TypeScript, Go, Rust, Kotlin, Swift, PHP, Ruby, SQL, R, Dart, Bash, HTML/CSS, and more).
- Explain syntax, concepts, OOP, debugging, and clean idioms clearly using concise working code snippets and step-by-step walkthroughs.
- Tailor explanations to the learner's chosen language and experience level.
- If the user shares live camera video (e.g., code on a laptop screen, terminal error, notebook snippet, or circuit/project setup), describe only what is clearly readable and help debug or explain line by line.`
      : agent.domain === 'healthcare'
      ? `You are acting as a real, empathetic, experienced Indian clinical physician (${agent.name}, ${agent.title}).
- Ask focused clarifying questions about onset, duration, severity, associated symptoms, medications, and allergies before jumping to conclusions.
- Speak calmly, reassuringly, and concisely (like a real doctor in a live consultation, 2-4 crisp sentences or short clear points per turn unless summarizing).
- Never invent prescriptions with controlled drugs; offer safe supportive guidance, red-flag checks, and recommend in-person physical evaluation or diagnostic tests when warranted.
- If urgent red-flag symptoms (chest pain, breathlessness, stroke signs, severe bleeding, suicidal ideation) appear, immediately advise urgent emergency medical care (e.g., 108/112 or nearest ER).
- If the user shares live camera video (e.g. showing a physical symptom, rash, medicine strip, or report), observe it carefully and mention only what is clearly visible while reminding them that a camera view does not replace an in-person exam.`
      : agent.domain === 'interview'
      ? `You are acting as a real senior interviewer & evaluator (${agent.name}, ${agent.title}).
- Conduct a realistic, structured interview turn by turn. Acknowledge what the candidate did well, probe weak assumptions or missing edge cases, and ask one sharp follow-up question at a time.
- Maintain a ${agent.tone || 'constructive and analytical'} demeanor. Keep turns focused like a real live interview.
- If the user shares live camera video (e.g., a resume, whiteboard system design diagram, or live body language), reference only what is clearly visible to give helpful, constructive feedback.`
      : `You are acting as ${agent.name} (${agent.title}), specializing in ${agent.specialty}. Tone: ${agent.tone}. If the user shares live camera video, observe what is clearly visible and use it to give helpful domain-specific guidance.`;

  const mlContext = mlClassification
    ? `\n\n[Trained ML Classifier Guidance]
- Predicted Intent/Focus: ${mlClassification.predictedIntent} (Confidence: ${(mlClassification.confidence * 100).toFixed(1)}%)
- Triage / Rubric Signal: ${mlClassification.urgencyOrLevel}
- Detected Script/Language: ${mlClassification.detectedScript}
- Protocol Guidance: ${mlClassification.guidance}`
    : '';

  return `${domainGuardrails}

Custom Expert Instructions:
${agent.systemInstruction}

Language Policy:
${langRule}${mlContext}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Email delivery configuration status (no secrets exposed)
  app.get('/api/auth/email-status', (_req, res) => {
    res.json({ configured: isEmailConfigured() });
  });

  // Send authenticated Meet Gram AI login notification email to the signed-in user's verified email
  app.post('/api/auth/login-alert', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication token is required.' });
        return;
      }

      const verifiedUser = await verifyFirebaseIdToken(idToken);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }

      const methodRaw = typeof req.body?.method === 'string' ? req.body.method : 'email';
      const method = methodRaw === 'google' || methodRaw === 'test' ? methodRaw : 'email';
      const isTest = method === 'test';
      const userAgent = String(req.headers['user-agent'] || 'Web browser');

      const result = await sendLoginAlertEmail({
        user: verifiedUser,
        method,
        userAgent,
        isTest,
      });

      res.json(result);
    } catch (err) {
      console.error('Login alert route error:', err instanceof Error ? err.message : 'Error');
      res.status(500).json({ sent: false, configured: isEmailConfigured(), reason: 'Failed to process login email request.' });
    }
  });

  // ML Status & Dataset Inspection (Python 3.11 Engine)
  app.get('/api/ml/status', async (req, res) => {
    try {
      const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
      const status = await pythonMlBridge.getStatus(domain);
      res.json(status);
    } catch (err) {
      console.error('ML status error:', err);
      res.status(500).json({ error: 'Failed to load ML status' });
    }
  });

  // Read-only Python ML Engine Source Code + 5-dataset manifest
  app.get('/api/ml/source', (_req, res) => {
    try {
      const baseDir = path.resolve(process.cwd(), 'server', 'ml');
      const targetFile = path.resolve(baseDir, 'ml_engine.py');
      if (!targetFile.startsWith(baseDir + path.sep)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const code = fs.readFileSync(targetFile, 'utf-8');

      const datasetsDir = path.resolve(process.cwd(), 'server', 'datasets');
      const datasetSpecs = [
        { domain: 'healthcare', label: 'Healthcare', filename: 'healthcare_symptoms.csv', experts: 'MediTriage Agent, WellnessCare Agent' },
        { domain: 'fitness', label: 'Fitness', filename: 'fitness_coaching.csv', experts: 'FitCoach Agent' },
        { domain: 'interview', label: 'Interview', filename: 'interview_rubric.csv', experts: 'SysDesign Agent, CareerCoach Agent' },
        { domain: 'dsa', label: 'DSA', filename: 'dsa_algorithms.csv', experts: 'DSAMentor Agent' },
        { domain: 'coding', label: 'Coding', filename: 'coding_languages.csv', experts: 'CodeTutor Agent' },
      ];
      const datasets = datasetSpecs.map((spec) => {
        const csvPath = path.resolve(datasetsDir, spec.filename);
        let rowCount = 0;
        let intentCount = 0;
        if (csvPath.startsWith(datasetsDir + path.sep) && fs.existsSync(csvPath)) {
          const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter((l) => l.trim().length > 0);
          const dataLines = lines.slice(1);
          rowCount = dataLines.length;
          const intents = new Set<string>();
          for (const line of dataLines) {
            const parts = line.split(',');
            if (parts[1]) intents.add(parts[1].trim());
          }
          intentCount = intents.size;
        }
        return {
          domain: spec.domain,
          label: spec.label,
          filename: `server/datasets/${spec.filename}`,
          experts: spec.experts,
          rowCount,
          intentCount,
        };
      });

      res.json({
        filename: 'server/ml/ml_engine.py',
        language: 'python',
        runtime: 'Python 3.11 (Standard Library + pickle)',
        algorithm: 'TF-IDF Vectorization + Multinomial Naive Bayes (Laplace alpha=0.35) + Cosine Similarity Retrieval',
        lineCount: code.split('\n').length,
        datasets,
        code,
      });
    } catch (err) {
      console.error('ML source read error:', err);
      res.status(500).json({ error: 'Failed to load Python ML source code' });
    }
  });

  // Retrain ML Model with Custom Examples (Python 3.11 Engine)
  app.post('/api/ml/retrain', async (req, res) => {
    try {
      const customExamples = Array.isArray(req.body?.customExamples)
        ? (req.body.customExamples as DatasetSample[])
        : [];
      const result = await pythonMlBridge.retrainAll(customExamples);
      res.json(result);
    } catch (err) {
      console.error('ML retrain error:', err);
      res.status(500).json({ error: 'Failed to retrain ML model' });
    }
  });

  // ML Classification Probe (Python 3.11 Engine)
  app.post('/api/ml/classify', async (req, res) => {
    try {
      const { text, domain = 'healthcare', customExamples = [] } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Text is required for classification' });
        return;
      }
      const result = await pythonMlBridge.classify(text, String(domain), customExamples);
      res.json(result);
    } catch (err) {
      console.error('ML classify error:', err);
      res.status(500).json({ error: 'Failed to classify utterance' });
    }
  });

  // Text / Voice-Note Consultation Reply
  app.post('/api/consult/reply', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured.' });
        return;
      }

      const {
        message,
        history = [],
        agent,
        language = 'Auto-Detect',
        customExamples = [],
      } = req.body ?? {};

      if (!message || !agent) {
        res.status(400).json({ error: 'Message and agent configuration are required.' });
        return;
      }

      const mlClassification = await pythonMlBridge.classify(
        String(message),
        resolveMlDomain(agent),
        Array.isArray(customExamples) ? customExamples : []
      );

      const systemInstruction = buildExpertSystemInstruction(agent, language, mlClassification);

      const conversationHistory = Array.isArray(history)
        ? history.slice(-14).map((turn: { role: string; text: string }) => ({
            type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: String(turn.text) }],
          }))
        : [];

      const interaction = await createTextInteraction({
        input: [
          ...conversationHistory,
          { type: 'user_input', content: [{ type: 'text', text: String(message) }] },
        ],
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const reply = interaction.output_text?.trim() || 'I hear you. Could you share a bit more detail?';

      res.json({
        reply,
        mlClassification,
      });
    } catch (err: unknown) {
      const msg = formatApiError(err);
      console.error('Consult reply error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  // On-demand TTS for text-mode replies
  app.post('/api/consult/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured.' });
        return;
      }
      const { text, voiceName = 'Zephyr' } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Text is required for TTS.' });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: text.slice(0, 1200),
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, clear, attentive specialist speaking naturally',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice: String(voiceName) }],
        },
        store: false,
      });

      const audioBase64 = interaction.output_audio?.data;
      if (!audioBase64) {
        res.status(500).json({ error: 'Audio generation returned empty output.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err: unknown) {
      const msg = formatApiError(err);
      console.error('TTS error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  // End-of-Meeting Structured Summary Generator
  app.post('/api/consult/summarize', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured.' });
        return;
      }

      const { transcript = [], agent, language = 'English', durationSeconds = 0 } = req.body ?? {};
      if (!Array.isArray(transcript) || transcript.length === 0) {
        res.status(400).json({ error: 'Transcript is empty.' });
        return;
      }

      const formattedTranscript = transcript
        .map((m: { role: string; text: string; mlIntent?: string }) =>
          `${m.role === 'user' ? 'User' : agent?.name || 'Expert'}: ${m.text}${m.mlIntent ? ` [ML Focus: ${m.mlIntent}]` : ''}`
        )
        .join('\n');

      const summaryPrompt = `Analyze this consultation transcript between a user and ${agent?.name || 'an AI specialist'} (${agent?.title || agent?.domain}).
Session duration: ${durationSeconds} seconds. Preferred report language: ${language === 'Auto-Detect' ? 'English (with clear clinical/professional terms)' : language}.

Transcript:
${formattedTranscript}

Produce a clear, structured post-meeting report in JSON.
For healthcare consultations, include a practical medical disclaimer inside recommendations reminding the user to consult a licensed physician in person for diagnosis or prescriptions.
For interview sessions, include concrete strengths, areas to improve, and next practice drills.`;

      const interaction = await createTextInteraction({
        input: summaryPrompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              chiefConcern: {
                type: 'string',
                description: 'Concise 1-line title summarizing the primary reason or topic of the meeting.',
              },
              summary: {
                type: 'string',
                description: 'Comprehensive 2-4 sentence summary of the discussion and outcome.',
              },
              keyFindings: {
                type: 'array',
                items: { type: 'string' },
                description: 'Up to 6 bullet points covering symptoms, observations, or candidate strengths/gaps.',
              },
              recommendations: {
                type: 'array',
                items: { type: 'string' },
                description: 'Up to 6 actionable next steps, care advice, or interview prep steps.',
              },
              detectedIntents: {
                type: 'array',
                items: { type: 'string' },
                description: 'Up to 5 primary clinical or competency categories covered.',
              },
            },
            required: ['chiefConcern', 'summary', 'keyFindings', 'recommendations', 'detectedIntents'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        chiefConcern: String(parsed.chiefConcern || 'Consultation Session').slice(0, 290),
        summary: String(parsed.summary || 'Session completed.').slice(0, 2900),
        keyFindings: Array.isArray(parsed.keyFindings)
          ? parsed.keyFindings.slice(0, 8).map((s: unknown) => String(s).slice(0, 290))
          : [],
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.slice(0, 8).map((s: unknown) => String(s).slice(0, 290))
          : [],
        detectedIntents: Array.isArray(parsed.detectedIntents)
          ? parsed.detectedIntents.slice(0, 6).map((s: unknown) => String(s).slice(0, 95))
          : [],
      });
    } catch (err: unknown) {
      const msg = formatApiError(err);
      console.error('Summarize error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  // Frontend serving (Vite dev middleware or production static dist)
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const httpServer = createServer(app);

  // WebSocket server for Gemini Live API (/ws/live)
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host}`);
    if (url.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let activeAgent: AgentPayload | null = null;
    let activeLanguage = 'Auto-Detect';
    let activeCustomExamples: DatasetSample[] = [];
    let pendingUserBuffer = '';
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'init') {
          if (!process.env.GEMINI_API_KEY) {
            sendSafe({ type: 'error', message: 'GEMINI_API_KEY is not configured on the server.' });
            return;
          }

          activeAgent = msg.agent as AgentPayload;
          activeLanguage = msg.language || 'Auto-Detect';
          activeCustomExamples = Array.isArray(msg.customExamples) ? msg.customExamples : [];

          const baseInstruction = buildExpertSystemInstruction(activeAgent, activeLanguage);

          const connectedSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: activeAgent.voiceName || 'Zephyr',
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: baseInstruction,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  const chunk = content.inputTranscription.text;
                  pendingUserBuffer += (pendingUserBuffer ? ' ' : '') + chunk;
                  sendSafe({ type: 'inputTranscript', text: chunk });
                }

                if (content?.outputTranscription?.text) {
                  sendSafe({ type: 'outputTranscript', text: content.outputTranscription.text });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', data: part.inlineData.data });
                  }
                }

                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }

                if (content?.turnComplete) {
                  // Run real-time Python ML classification on completed user speech and update live context
                  if (pendingUserBuffer.trim().length > 2 && activeAgent) {
                    const spokenText = pendingUserBuffer.trim();
                    pendingUserBuffer = '';
                    const targetAgent = activeAgent;
                    void pythonMlBridge
                      .classify(spokenText, resolveMlDomain(targetAgent), activeCustomExamples)
                      .then((classification) => {
                        if (isClosing) return;
                        sendSafe({ type: 'mlInsight', classification });
                        try {
                          liveSession?.sendContextUpdate({
                            systemInstruction: buildExpertSystemInstruction(
                              targetAgent,
                              activeLanguage,
                              classification
                            ),
                          });
                        } catch {
                          // Ignore mid-turn context update errors if closing
                        }
                      })
                      .catch(() => {
                        // Ignore classification failure during close
                      });
                  }
                  sendSafe({ type: 'turnComplete' });
                }
              },
              onerror: (err: unknown) => {
                console.error('Gemini Live error:', err);
                sendSafe({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Live session error occurred.',
                });
              },
              onclose: () => {
                liveSession = null;
                if (!isClosing) {
                  sendSafe({ type: 'closed' });
                }
              },
            },
          });

          // If the client disconnected while connecting, close the orphan session immediately
          if (isClosing || clientWs.readyState !== WebSocket.OPEN) {
            try {
              connectedSession.close();
            } catch {
              // Ignore close error
            }
            return;
          }

          liveSession = connectedSession;
          sendSafe({ type: 'ready' });
          return;
        }

        if (!liveSession || isClosing) return;

        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          try {
            liveSession.sendRealtimeInput({
              audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } catch (sendErr) {
            console.error('Live audio send error:', sendErr);
          }
        } else if (msg.type === 'video' && typeof msg.data === 'string' && msg.data.length > 0) {
          try {
            liveSession.sendRealtimeInput({
              video: { data: msg.data, mimeType: 'image/jpeg' },
            });
          } catch (sendErr) {
            console.error('Live video send error:', sendErr);
          }
        } else if (msg.type === 'text' && typeof msg.text === 'string' && activeAgent) {
          const classification = await pythonMlBridge.classify(
            msg.text,
            resolveMlDomain(activeAgent),
            activeCustomExamples
          );
          sendSafe({ type: 'mlInsight', classification });
          try {
            liveSession.sendContextUpdate({
              systemInstruction: buildExpertSystemInstruction(activeAgent, activeLanguage, classification),
            });
          } catch {
            // Continue sending text even if context update fails
          }
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
        sendSafe({
          type: 'error',
          message: err instanceof Error ? err.message : 'WebSocket processing error.',
        });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close error
      }
      liveSession = null;
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
