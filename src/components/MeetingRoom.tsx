import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  AlertTriangle,
  Sparkles,
  Loader2,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type ConsultationRecord,
  type ExpertAgent,
  type MLClassification,
  type TrainingExample,
  type TranscriptMessage,
} from '../types';
import { saveConsultationWithTranscript } from '../firebase';
import { ExpertAvatar } from './ExpertAvatar';
import { MeetGramLogo } from './MeetGramLogo';
import { downloadConsultationReportPdf } from '../lib/reportPdf';

interface MeetingRoomProps {
  agent: ExpertAgent;
  userId: string;
  initialLanguage: string;
  customExamples: TrainingExample[];
  onClose: () => void;
  onSavedConsultation: (record: ConsultationRecord) => void;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function downsampleTo16kHz(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = i * ratio;
    const idx = Math.floor(start);
    const nextIdx = Math.min(idx + 1, input.length - 1);
    const frac = start - idx;
    result[i] = input[idx] * (1 - frac) + input[nextIdx] * frac;
  }
  return result;
}

function createAudioContext(targetRate: number): AudioContext {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  try {
    return new AudioCtx({ sampleRate: targetRate });
  } catch {
    return new AudioCtx();
  }
}

function describeMediaError(err: unknown, kind: 'camera' | 'microphone'): string {
  const name = err instanceof DOMException ? err.name : '';
  const rawMsg = err instanceof Error ? err.message : '';
  const lower = rawMsg.toLowerCase();

  if (lower.includes('timeout starting video source') || name === 'AbortError') {
    return 'Camera timed out while starting. Close any other app or browser tab using the webcam (Zoom, Meet, Camera app), toggle your laptop camera shutter/switch if present, then click Retry Camera.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return `${kind === 'camera' ? 'Camera' : 'Microphone'} permission denied. Click the lock/camera icon in your browser address bar to allow access, then retry.`;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return `No ${kind} device was found on this device.`;
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `Your ${kind} is busy or locked by another app or browser tab. Close other video apps and retry.`;
  }
  if (name === 'OverconstrainedError') {
    return `Selected ${kind} settings are not supported by this device.`;
  }
  return rawMsg || `Unable to access ${kind}.`;
}

async function waitMs(ms: number): Promise<void> {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function requestAudioOnlyStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone requires HTTPS or localhost in a supported browser.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch {
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  }
}

async function requestVideoOnlyStream(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera requires HTTPS or localhost in a supported browser.');
  }

  // Use simple constraints first so Windows/Linux webcam drivers don't stall on mode negotiation
  const attempts: MediaStreamConstraints[] = [];
  if (deviceId) {
    attempts.push({ video: { deviceId: { exact: deviceId } }, audio: false });
  }
  attempts.push({ video: true, audio: false });

  // If multiple cameras exist, automatically fall back to alternate devices on timeout/busy errors
  if (!deviceId && navigator.mediaDevices?.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
      for (const cam of cams.slice(1, 3)) {
        attempts.push({ video: { deviceId: { exact: cam.deviceId } }, audio: false });
      }
    } catch {
      // Ignore enumerateDevices failure
    }
  }

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    if (i > 0) {
      // Give hardware webcam drivers time to release before trying next constraint/device
      await waitMs(500);
    }
    try {
      return await navigator.mediaDevices.getUserMedia(attempts[i]);
    } catch (err) {
      lastErr = err;
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'NotFoundError') {
        throw err;
      }
    }
  }
  throw lastErr;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MeetingRoom: React.FC<MeetingRoomProps> = ({
  agent,
  userId,
  initialLanguage,
  customExamples,
  onClose,
  onSavedConsultation,
}) => {
  const [language, setLanguage] = useState<string>(
    agent.defaultLanguage !== 'Auto-Detect' ? agent.defaultLanguage : initialLanguage || 'Auto-Detect'
  );
  const [messages, setMessages] = useState<TranscriptMessage[]>(() => [
    {
      id: 'welcome-0',
      role: 'expert',
      text:
        agent.domain === 'healthcare'
          ? `Namaste! I am ${agent.name}. You can speak or type in Hindi, English, Hinglish, or your preferred Indian language. Please tell me what symptoms or health concern brings you in today.`
          : agent.domain === 'interview'
          ? `Hello, I am ${agent.name}. We will run a focused ${agent.specialty} session today. You can speak or type in English, Hindi, or Hinglish. Tell me briefly about your target role or ask to start the first question.`
          : `Hello! I am ${agent.name} (${agent.title}). Speak or type in Hindi, English, or any Indian language to begin our session.`,
      mlIntent: 'Session Greeting',
      sequence: 0,
    },
  ]);

  const [inputText, setInputText] = useState('');
  const [isSendingText, setIsSendingText] = useState(false);
  const [mlInsight, setMlInsight] = useState<MLClassification | null>(null);
  const [detectedIntents, setDetectedIntents] = useState<string[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Live Voice & Video State
  const [voiceState, setVoiceState] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<'off' | 'starting' | 'active' | 'error'>('off');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isExpertSpeaking, setIsExpertSpeaking] = useState(false);
  const [outputAnalyser, setOutputAnalyser] = useState<AnalyserNode | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);

  // End-of-Meeting Summary State
  const [isEnding, setIsEnding] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [completedRecord, setCompletedRecord] = useState<ConsultationRecord | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionIdRef = useRef(0);
  const isMutedRef = useRef(false);
  const isCameraOffRef = useRef(false);
  const isVideoCallRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const cameraLockRef = useRef(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveUserTurnIdxRef = useRef<string | null>(null);
  const liveExpertTurnIdxRef = useRef<string | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isCameraOffRef.current = isCameraOff;
  }, [isCameraOff]);

  useEffect(() => {
    isVideoCallRef.current = isVideoCall;
  }, [isVideoCall]);

  useEffect(() => {
    if (completedRecord) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [completedRecord]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const stopAllLivePlayback = () => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsExpertSpeaking(false);
  };

  const stopVideoFrameLoop = () => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
  };

  const captureAndSendVideoFrame = () => {
    const ws = wsRef.current;
    const videoEl = localVideoRef.current;
    if (
      !ws ||
      ws.readyState !== WebSocket.OPEN ||
      isCameraOffRef.current ||
      !isVideoCallRef.current ||
      !videoEl
    ) {
      return false;
    }
    if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      return false;
    }

    let canvas = videoCanvasRef.current;
    if (!canvas) {
      canvas = document.createElement('canvas');
      videoCanvasRef.current = canvas;
    }
    canvas.width = 480;
    canvas.height = Math.round((videoEl.videoHeight / videoEl.videoWidth) * 480) || 270;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return false;

    // Draw un-mirrored frame so text, prescriptions, code, and diagrams stay readable for the expert
    ctx2d.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const base64Jpeg = dataUrl.split(',')[1];
    if (!base64Jpeg) return false;

    try {
      ws.send(JSON.stringify({ type: 'video', data: base64Jpeg }));
      return true;
    } catch {
      return false;
    }
  };

  const startVideoFrameLoop = () => {
    stopVideoFrameLoop();
    // Send an immediate frame if video is already decoded, then continue at 1 FPS
    captureAndSendVideoFrame();
    videoIntervalRef.current = window.setInterval(() => {
      if (captureAndSendVideoFrame()) {
        setCameraStatus('active');
      }
    }, 1000);
  };

  const refreshVideoDevices = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(cams);
      if (cams.length > 0 && !cams.some((c) => c.deviceId === selectedCameraId)) {
        const activeTrackId = videoStreamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
        setSelectedCameraId(activeTrackId || cams[0].deviceId);
      }
    } catch {
      // Ignore enumerateDevices errors on restricted browsers
    }
  };

  const stopCameraTracks = () => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.onloadedmetadata = null;
      localVideoRef.current.onloadeddata = null;
      localVideoRef.current.oncanplay = null;
      localVideoRef.current.onplaying = null;
      localVideoRef.current.srcObject = null;
    }
  };

  const attachStreamToVideo = (stream: MediaStream | null) => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;

    const videoTrack = stream?.getVideoTracks().find((t) => t.readyState === 'live');
    if (!videoTrack) {
      videoEl.srcObject = null;
      return;
    }

    // Force DOM-level muted & playsInline attributes (React prop alone can block autoplay in Chromium/iFrames)
    videoEl.muted = true;
    videoEl.defaultMuted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;
    videoEl.setAttribute('muted', '');
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('autoplay', '');

    // Always bind a clean VIDEO-ONLY MediaStream so audio tracks never interfere with decoding
    const currentStream = videoEl.srcObject as MediaStream | null;
    const currentTrackId = currentStream?.getVideoTracks()[0]?.id;
    if (currentTrackId !== videoTrack.id) {
      videoEl.srcObject = new MediaStream([videoTrack]);
    }

    const markReadyAndPlay = () => {
      if (isCameraOffRef.current) return;
      if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        setCameraStatus('active');
        setCameraError(null);
        captureAndSendVideoFrame();
      }
    };

    const tryPlay = () => {
      void videoEl
        .play()
        .then(() => {
          markReadyAndPlay();
        })
        .catch((err) => {
          // Ignore AbortError caused by rapid srcObject/play updates
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'AbortError') return;
          if (videoEl.videoWidth > 0) {
            setCameraStatus('active');
          } else {
            setCameraStatus('error');
            setCameraError('Browser paused camera playback. Click Retry Camera to start.');
          }
        });
    };

    videoEl.onloadedmetadata = tryPlay;
    videoEl.onloadeddata = markReadyAndPlay;
    videoEl.oncanplay = markReadyAndPlay;
    videoEl.onplaying = markReadyAndPlay;

    if (videoEl.readyState >= 1) {
      tryPlay();
    } else {
      tryPlay();
    }
  };

  const acquireCamera = async (deviceId?: string): Promise<boolean> => {
    // Prevent concurrent getUserMedia calls on the same webcam (causes Timeout starting video source)
    if (cameraLockRef.current) return false;
    cameraLockRef.current = true;

    setCameraStatus('starting');
    setCameraError(null);
    const hadActiveTrack = Boolean(videoStreamRef.current?.getVideoTracks().length);
    stopCameraTracks();
    if (hadActiveTrack) {
      await waitMs(400);
    }

    try {
      const vStream = await requestVideoOnlyStream(deviceId ?? (selectedCameraId || undefined));
      const track = vStream.getVideoTracks()[0];
      if (!track) {
        throw new Error('Camera returned no video track.');
      }
      track.onended = () => {
        if (!isCameraOffRef.current) {
          setCameraStatus('error');
          setCameraError('Camera disconnected. Click Retry Camera.');
        }
      };
      videoStreamRef.current = vStream;
      setIsVideoCall(true);
      isVideoCallRef.current = true;
      setIsCameraOff(false);
      isCameraOffRef.current = false;
      attachStreamToVideo(vStream);
      void refreshVideoDevices();
      return true;
    } catch (err) {
      const msg = describeMediaError(err, 'camera');
      setCameraStatus('error');
      setCameraError(msg);
      return false;
    } finally {
      cameraLockRef.current = false;
    }
  };

  const stopLiveVoice = (nextState: 'idle' | 'error' = 'idle') => {
    sessionIdRef.current += 1;
    stopAllLivePlayback();
    stopVideoFrameLoop();
    stopCameraTracks();
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (outputAnalyserRef.current) {
      outputAnalyserRef.current.disconnect();
      outputAnalyserRef.current = null;
    }
    setOutputAnalyser(null);
    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // ignore close errors
      }
    }
    liveUserTurnIdxRef.current = null;
    liveExpertTurnIdxRef.current = null;
    setMicLevel(0);
    setIsMuted(false);
    isMutedRef.current = false;
    setIsVideoCall(false);
    isVideoCallRef.current = false;
    setIsCameraOff(false);
    isCameraOffRef.current = false;
    setCameraStatus('off');
    setCameraError(null);
    setVoiceState(nextState);
  };

  useEffect(() => {
    void refreshVideoDevices();
    return () => {
      stopLiveVoice();
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    if (isVideoCall && !isCameraOff && videoStreamRef.current) {
      attachStreamToVideo(videoStreamRef.current);
    }
  }, [isVideoCall, voiceState, isCameraOff]);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      mediaStreamRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      if (next) setMicLevel(0);
      return next;
    });
  };

  const handleSwitchCamera = async (deviceId: string) => {
    setSelectedCameraId(deviceId);
    const ok = await acquireCamera(deviceId);
    if (ok && voiceState === 'live') {
      startVideoFrameLoop();
    }
  };

  const handleToggleCamera = async () => {
    setVoiceError(null);
    setCameraError(null);

    const existingVideoTracks =
      videoStreamRef.current?.getVideoTracks().filter((t) => t.readyState === 'live') || [];

    // If no live camera track exists (or previously errored), acquire a fresh video track now
    if (existingVideoTracks.length === 0 || cameraStatus === 'error') {
      const ok = await acquireCamera();
      if (ok && voiceState === 'live') {
        startVideoFrameLoop();
      }
      return;
    }

    const nextOff = !isCameraOffRef.current;
    setIsCameraOff(nextOff);
    isCameraOffRef.current = nextOff;
    existingVideoTracks.forEach((track) => {
      track.enabled = !nextOff;
    });

    if (nextOff) {
      stopVideoFrameLoop();
      setCameraStatus('off');
    } else {
      setCameraStatus('starting');
      attachStreamToVideo(videoStreamRef.current);
      if (voiceState === 'live') {
        startVideoFrameLoop();
      }
    }
  };

  const handleTestCamera = async () => {
    setVoiceError(null);
    if (isVideoCall && videoStreamRef.current && voiceState === 'idle') {
      stopVideoFrameLoop();
      stopCameraTracks();
      setIsVideoCall(false);
      isVideoCallRef.current = false;
      setCameraStatus('off');
      setCameraError(null);
      return;
    }
    await acquireCamera();
  };

  const schedulePcmOutput = (base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const float32 = base64Pcm16ToFloat32(base64Pcm);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputAnalyserRef.current || ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.01, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    setIsExpertSpeaking(true);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsExpertSpeaking(false);
      }
    };
  };

  const startLiveSession = async (withVideo: boolean) => {
    const existingPreviewStream = videoStreamRef.current;
    videoStreamRef.current = null; // keep preview stream alive if reusing
    stopLiveVoice();
    const mySessionId = ++sessionIdRef.current;

    setVoiceError(null);
    setCameraError(null);
    setVoiceState('connecting');
    setIsVideoCall(withVideo);
    isVideoCallRef.current = withVideo;
    setIsCameraOff(false);
    isCameraOffRef.current = false;
    setCameraStatus(withVideo ? 'starting' : 'off');

    try {
      // Acquire microphone and camera INDEPENDENTLY so one failing never blocks the other
      let audioStream: MediaStream;
      try {
        audioStream = await requestAudioOnlyStream();
      } catch (audioErr) {
        if (existingPreviewStream) {
          existingPreviewStream.getTracks().forEach((t) => t.stop());
        }
        throw new Error(describeMediaError(audioErr, 'microphone'));
      }

      if (sessionIdRef.current !== mySessionId) {
        audioStream.getTracks().forEach((t) => t.stop());
        existingPreviewStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = audioStream;

      let actualVideoEnabled = false;
      if (withVideo) {
        const canReusePreview =
          existingPreviewStream &&
          existingPreviewStream.getVideoTracks().some((t) => t.readyState === 'live');
        if (canReusePreview && existingPreviewStream) {
          videoStreamRef.current = existingPreviewStream;
          actualVideoEnabled = true;
          attachStreamToVideo(existingPreviewStream);
        } else {
          existingPreviewStream?.getTracks().forEach((t) => t.stop());
          const camOk = await acquireCamera();
          if (sessionIdRef.current !== mySessionId) {
            audioStream.getTracks().forEach((t) => t.stop());
            stopCameraTracks();
            return;
          }
          actualVideoEnabled = camOk;
          if (!camOk) {
            // Keep video tile visible with Retry Camera button while voice runs normally
            setIsVideoCall(true);
            isVideoCallRef.current = true;
          }
        }
      } else if (existingPreviewStream) {
        existingPreviewStream.getTracks().forEach((t) => t.stop());
      }

      const inputCtx = createAudioContext(16000);
      const outputCtx = createAudioContext(24000);
      await Promise.all([
        inputCtx.state === 'suspended' ? inputCtx.resume().catch(() => {}) : Promise.resolve(),
        outputCtx.state === 'suspended' ? outputCtx.resume().catch(() => {}) : Promise.resolve(),
      ]);

      if (sessionIdRef.current !== mySessionId) {
        audioStream.getTracks().forEach((t) => t.stop());
        stopCameraTracks();
        void inputCtx.close().catch(() => {});
        void outputCtx.close().catch(() => {});
        return;
      }

      const outputAnalyserNode = outputCtx.createAnalyser();
      outputAnalyserNode.fftSize = 256;
      outputAnalyserNode.smoothingTimeConstant = 0.45;
      outputAnalyserNode.connect(outputCtx.destination);
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      outputAnalyserRef.current = outputAnalyserNode;
      setOutputAnalyser(outputAnalyserNode);
      nextStartTimeRef.current = 0;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (sessionIdRef.current !== mySessionId) {
          ws.close();
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'init',
            agent,
            language,
            customExamples,
          })
        );
      };

      ws.onmessage = (event) => {
        if (sessionIdRef.current !== mySessionId) return;
        const msg = JSON.parse(event.data);

        if (msg.type === 'ready') {
          setVoiceState('live');
          if (inputCtx.state === 'suspended') {
            void inputCtx.resume().catch(() => {});
          }
          if (outputCtx.state === 'suspended') {
            void outputCtx.resume().catch(() => {});
          }

          const source = inputCtx.createMediaStreamSource(audioStream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (sessionIdRef.current !== mySessionId) return;
            if (isMutedRef.current || ws.readyState !== WebSocket.OPEN) {
              setMicLevel(0);
              return;
            }
            const rawChannel = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < rawChannel.length; i++) {
              sum += rawChannel[i] * rawChannel[i];
            }
            const rms = Math.sqrt(sum / rawChannel.length);
            setMicLevel(Math.min(1, rms * 6));
            const pcm16k = downsampleTo16kHz(rawChannel, inputCtx.sampleRate);
            const base64 = float32ToPcm16Base64(pcm16k);
            ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);

          if (actualVideoEnabled && videoStreamRef.current) {
            attachStreamToVideo(videoStreamRef.current);
            startVideoFrameLoop();
          }
        } else if (msg.type === 'audio' && msg.data) {
          schedulePcmOutput(msg.data);
        } else if (msg.type === 'interrupted') {
          stopAllLivePlayback();
          liveExpertTurnIdxRef.current = null;
        } else if (msg.type === 'inputTranscript' && msg.text) {
          liveExpertTurnIdxRef.current = null;
          setMessages((prev) => {
            const activeId = liveUserTurnIdxRef.current;
            if (activeId) {
              return prev.map((m) =>
                m.id === activeId ? { ...m, text: `${m.text} ${msg.text}`.trim() } : m
              );
            }
            const newId = `live_u_${Date.now()}`;
            liveUserTurnIdxRef.current = newId;
            return [
              ...prev,
              {
                id: newId,
                role: 'user',
                text: msg.text,
                mlIntent: '',
                sequence: prev.length,
              },
            ];
          });
        } else if (msg.type === 'outputTranscript' && msg.text) {
          liveUserTurnIdxRef.current = null;
          setMessages((prev) => {
            const activeId = liveExpertTurnIdxRef.current;
            if (activeId) {
              return prev.map((m) =>
                m.id === activeId ? { ...m, text: `${m.text}${msg.text}` } : m
              );
            }
            const newId = `live_e_${Date.now()}`;
            liveExpertTurnIdxRef.current = newId;
            return [
              ...prev,
              {
                id: newId,
                role: 'expert',
                text: msg.text,
                mlIntent: '',
                sequence: prev.length,
              },
            ];
          });
        } else if (msg.type === 'turnComplete') {
          liveUserTurnIdxRef.current = null;
          liveExpertTurnIdxRef.current = null;
        } else if (msg.type === 'mlInsight' && msg.classification) {
          const c = msg.classification as MLClassification;
          setMlInsight(c);
          setDetectedIntents((prev) =>
            prev.includes(c.predictedIntent) ? prev : [...prev, c.predictedIntent]
          );
          setMessages((prev) => {
            const lastUserIdx = [...prev].reverse().findIndex((m) => m.role === 'user');
            if (lastUserIdx === -1) return prev;
            const targetIdx = prev.length - 1 - lastUserIdx;
            return prev.map((m, idx) =>
              idx === targetIdx
                ? { ...m, mlIntent: c.predictedIntent, urgencyOrLevel: c.urgencyOrLevel }
                : m
            );
          });
        } else if (msg.type === 'closed') {
          setVoiceError('Live session closed. Click Start Video Call or Voice Only to reconnect.');
          stopLiveVoice('idle');
        } else if (msg.type === 'error') {
          setVoiceError(msg.message || 'Live voice session encountered an error.');
          stopLiveVoice('error');
        }
      };

      ws.onerror = () => {
        if (sessionIdRef.current !== mySessionId) return;
        setVoiceError('WebSocket connection failed. You can continue using text mode below.');
        stopLiveVoice('error');
      };

      ws.onclose = () => {
        if (sessionIdRef.current !== mySessionId) return;
        setVoiceError('Connection to live voice server ended. Click Start Video Call or Voice Only to reconnect.');
        stopLiveVoice('idle');
      };
    } catch (err) {
      if (sessionIdRef.current !== mySessionId) return;
      setVoiceError(
        err instanceof Error
          ? `${err.message} You can still converse using the text input below.`
          : 'Microphone permission unavailable. You can still converse using text.'
      );
      stopLiveVoice('error');
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isSendingText) return;

    setInputText('');

    // If Live Voice session is active, send text directly into the Live session
    if (voiceState === 'live' && wsRef.current?.readyState === WebSocket.OPEN) {
      setMessages((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}`,
          role: 'user',
          text: trimmed,
          mlIntent: '',
          sequence: prev.length,
        },
      ]);
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      return;
    }

    // Standard text mode via /api/consult/reply
    const userMsg: TranscriptMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      mlIntent: '',
      sequence: messages.length,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsSendingText(true);

    try {
      const res = await fetch('/api/consult/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.filter((m) => m.id !== 'welcome-0').map((m) => ({
            role: m.role,
            text: m.text,
          })),
          agent,
          language,
          customExamples,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get expert response');
      }

      const ml = data.mlClassification as MLClassification | undefined;
      if (ml) {
        setMlInsight(ml);
        setDetectedIntents((prev) =>
          prev.includes(ml.predictedIntent) ? prev : [...prev, ml.predictedIntent]
        );
      }

      setMessages((prev) =>
        prev
          .map((m) =>
            m.id === userMsg.id && ml
              ? { ...m, mlIntent: ml.predictedIntent, urgencyOrLevel: ml.urgencyOrLevel }
              : m
          )
          .concat({
            id: `e_${Date.now()}`,
            role: 'expert',
            text: data.reply,
            mlIntent: ml?.predictedIntent || '',
            sequence: prev.length,
          })
      );
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'expert',
          text:
            err instanceof Error
              ? `Unable to reach specialist service: ${err.message}`
              : 'Unable to reach specialist service.',
          mlIntent: 'System Notice',
          sequence: prev.length,
        },
      ]);
    } finally {
      setIsSendingText(false);
    }
  };

  const handlePlayTts = async (msgId: string, text: string) => {
    if (playingMsgId === msgId) {
      ttsAudioRef.current?.pause();
      setPlayingMsgId(null);
      return;
    }
    setPlayingMsgId(msgId);
    try {
      const res = await fetch('/api/consult/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName: agent.voiceName }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        setPlayingMsgId(null);
        return;
      }
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      ttsAudioRef.current = audio;
      audio.onended = () => setPlayingMsgId(null);
      audio.onerror = () => setPlayingMsgId(null);
      await audio.play();
    } catch {
      setPlayingMsgId(null);
    }
  };

  const handleEndMeeting = async () => {
    stopLiveVoice();
    setIsEnding(true);
    setSummaryError(null);

    const substantiveMessages = messages.filter((m) => m.id !== 'welcome-0');
    const transcriptToSave = substantiveMessages.length > 0 ? substantiveMessages : messages;

    try {
      const res = await fetch('/api/consult/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transcriptToSave,
          agent,
          language,
          durationSeconds: elapsedSeconds,
        }),
      });
      const summaryData = await res.json();
      if (!res.ok) {
        throw new Error(summaryData.error || 'Could not generate consultation summary');
      }

      const mergedIntents = Array.from(
        new Set([...(summaryData.detectedIntents || []), ...detectedIntents])
      ).slice(0, 8);

      const saved = await saveConsultationWithTranscript(
        userId,
        {
          agentId: agent.id,
          agentName: agent.name,
          agentTitle: agent.title,
          domain: agent.domain,
          language,
          durationSeconds: elapsedSeconds,
          chiefConcern: summaryData.chiefConcern || `${agent.specialty} Session`,
          summary: summaryData.summary || 'Session completed.',
          keyFindings: summaryData.keyFindings || [],
          recommendations: summaryData.recommendations || [],
          detectedIntents: mergedIntents,
        },
        transcriptToSave
      );

      setCompletedRecord(saved);
      onSavedConsultation(saved);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Failed to save summary.');
    } finally {
      setIsEnding(false);
    }
  };

  const handleDownloadSummaryPdf = async () => {
    if (!completedRecord || downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfError(null);
    try {
      const substantiveMessages = messages.filter((m) => m.id !== 'welcome-0');
      const transcriptForPdf = substantiveMessages.length > 0 ? substantiveMessages : messages;
      await downloadConsultationReportPdf(completedRecord, transcriptForPdf);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (completedRecord) {
    return (
      <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400 flex-wrap">
                <MeetGramLogo size={20} />
                <span className="font-semibold text-slate-900 dark:text-slate-100">Meet Gram AI</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Consultation Saved to Profile</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatDuration(completedRecord.durationSeconds)}</span>
                <span aria-hidden="true">·</span>
                <span>{completedRecord.language}</span>
              </div>
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{completedRecord.chiefConcern}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {completedRecord.agentName} · {completedRecord.agentTitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleDownloadSummaryPdf()}
                disabled={downloadingPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 dark:bg-teal-600 text-white rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {downloadingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{downloadingPdf ? 'Generating PDF...' : 'Download Report (PDF)'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Return to Experts
              </button>
            </div>
          </div>

          {pdfError && (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {pdfError}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Executive Summary</h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{completedRecord.summary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {agent.domain === 'interview' ? 'Candidate Evaluation & Observations' : 'Key Clinical Findings'}
              </h4>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4">
                {completedRecord.keyFindings.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {agent.domain === 'interview' ? 'Practice Plan & Next Steps' : 'Care Plan & Next Steps'}
              </h4>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4">
                {completedRecord.recommendations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {completedRecord.detectedIntents.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">ML Classified Topics: </span>
              <span>{completedRecord.detectedIntents.join(' · ')}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4.5rem)] max-w-7xl mx-auto px-4 sm:px-6 py-4 gap-4">
      {/* Meeting Top Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopLiveVoice();
              onClose();
            }}
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            title="Leave without saving"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <img
            src={agent.avatarUrl}
            alt={agent.name}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">{agent.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {agent.title} · <span className="tabular-nums font-mono">{formatDuration(elapsedSeconds)}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={voiceState === 'live'}
              className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/25 disabled:opacity-60"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </label>

          {voiceState === 'idle' || voiceState === 'error' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void startLiveSession(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                Start Video Call
              </button>
              <button
                type="button"
                onClick={() => void handleTestCamera()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isVideoCall && cameraStatus !== 'error' ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />}
                {isVideoCall && cameraStatus !== 'error' ? 'Stop Preview' : 'Test Camera'}
              </button>
              <button
                type="button"
                onClick={() => void startLiveSession(false)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                Voice Only
              </button>
            </div>
          ) : voiceState === 'connecting' ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {isVideoCall ? 'Starting Video Call...' : 'Connecting Audio...'}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isMuted
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />}
                {isMuted ? 'Muted' : 'Mic Live'}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleCamera()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isVideoCall || isCameraOff || cameraStatus === 'error'
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {!isVideoCall || isCameraOff || cameraStatus === 'error' ? (
                  <VideoOff className="w-3.5 h-3.5" />
                ) : (
                  <Video className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                )}
                {!isVideoCall
                  ? 'Turn Cam On'
                  : cameraStatus === 'error'
                  ? 'Retry Cam'
                  : isCameraOff
                  ? 'Cam Off'
                  : 'Cam On'}
              </button>

              <button
                type="button"
                onClick={() => stopLiveVoice('idle')}
                className="px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pause Call
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleEndMeeting}
            disabled={isEnding}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isEnding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PhoneOff className="w-3.5 h-3.5" />}
            {isEnding ? 'Saving Summary...' : 'End & Save Summary'}
          </button>
        </div>
      </div>

      {voiceError && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 rounded-lg px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{voiceError}</span>
        </div>
      )}

      {summaryError && (
        <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-4 py-2.5 text-xs text-red-900 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{summaryError}</span>
        </div>
      )}

      {/* Main Split Viewport */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Video Call Stage + Transcript */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-0 overflow-hidden">
          {(isVideoCall || cameraStatus === 'error') && (
            <div className="bg-slate-900 p-3.5 border-b border-slate-800 space-y-2.5 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Expert Stage Tile (Interactive Lip-Synced Avatar) */}
                <div
                  className={`relative aspect-video rounded-lg overflow-hidden bg-slate-900 border transition-colors ${
                    isExpertSpeaking ? 'border-teal-400 ring-2 ring-teal-500/30' : 'border-slate-700'
                  }`}
                >
                  <ExpertAvatar
                    agent={agent}
                    analyserNode={outputAnalyser}
                    isSpeaking={isExpertSpeaking}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 flex items-center justify-between text-xs text-white pointer-events-none">
                    <span className="font-medium truncate">{agent.name}</span>
                    <span className="text-[11px] text-teal-300 shrink-0">
                      {isExpertSpeaking
                        ? 'Speaking'
                        : voiceState === 'live'
                        ? 'Listening'
                        : 'Ready'}
                    </span>
                  </div>
                </div>

                {/* Local User Camera Tile — video stays mounted (opacity-0 when paused) so browser keeps decoding */}
                <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-700 flex items-center justify-center">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] transition-opacity ${
                      isCameraOff || cameraStatus === 'error' ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  />
                  {(isCameraOff || cameraStatus === 'error') && (
                    <div className="relative z-10 text-center space-y-2 text-slate-300 px-4">
                      <VideoOff className="w-6 h-6 mx-auto text-slate-400" />
                      <p className="text-xs leading-snug">
                        {cameraStatus === 'error'
                          ? cameraError || 'Camera unavailable'
                          : 'Camera Paused'}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleToggleCamera()}
                        className="px-3 py-1.5 text-[11px] font-medium bg-teal-700 hover:bg-teal-600 text-white rounded-md cursor-pointer"
                      >
                        {cameraStatus === 'error' ? 'Retry Camera' : 'Resume Camera'}
                      </button>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 flex items-center justify-between text-xs text-white pointer-events-none z-10">
                    <span className="font-medium">You ({language})</span>
                    <span className="text-[11px] text-slate-300">
                      {isMuted
                        ? 'Mic Muted'
                        : isCameraOff
                        ? 'Cam Off'
                        : cameraStatus === 'active'
                        ? voiceState === 'live'
                          ? 'Cam Live · 1 FPS'
                          : 'Preview Live'
                        : cameraStatus === 'error'
                        ? 'Cam Error'
                        : 'Starting Cam...'}
                    </span>
                  </div>
                </div>
              </div>

              {videoDevices.length > 1 && (
                <div className="flex items-center justify-end gap-2 text-[11px] text-slate-300">
                  <label htmlFor="camera-device-select">Camera:</label>
                  <select
                    id="camera-device-select"
                    value={selectedCameraId}
                    onChange={(e) => void handleSwitchCamera(e.target.value)}
                    className="bg-slate-800 border border-slate-700 text-slate-100 rounded-md px-2 py-1 text-[11px] max-w-[260px] focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    {videoDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {voiceState === 'live' && (
            <div className="px-5 py-2.5 bg-teal-50/70 dark:bg-teal-950/40 border-b border-teal-100 dark:border-teal-900/70 flex items-center justify-between text-xs text-teal-900 dark:text-teal-200">
              <span className="font-medium">
                {isVideoCall && !isCameraOff && cameraStatus === 'active'
                  ? agent.id === 'fitness_rohan'
                    ? 'Live Video Active · Speak or show exercise posture/form to the camera'
                    : agent.id === 'dsa_kavita'
                    ? 'Live Video Active · Speak or show notebook diagrams/whiteboard to the camera'
                    : agent.id === 'coding_arjun'
                    ? 'Live Video Active · Speak or show code/error screens to the camera'
                    : 'Live Video Active · Speak or show reports, notes, or visuals to the camera'
                  : 'Live Voice Active · Speak naturally in Hindi, English, or any Indian language'}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-teal-700 dark:text-teal-400">Input level</span>
                <div className="w-20 h-1.5 bg-teal-100 dark:bg-teal-900/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 dark:bg-teal-400 transition-transform duration-75 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.08, micLevel)})` }}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {isUser ? 'You' : agent.name}
                    </span>
                    {msg.mlIntent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.mlIntent}</span>
                      </>
                    )}
                    {msg.urgencyOrLevel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            msg.urgencyOrLevel === 'Urgent'
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : msg.urgencyOrLevel === 'Priority'
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {msg.urgencyOrLevel}
                        </span>
                      </>
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-slate-900 dark:bg-teal-700 text-white'
                        : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {!isUser && msg.id !== 'welcome-0' && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handlePlayTts(msg.id, msg.text)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          {playingMsgId === msg.id ? 'Stop Audio' : 'Listen'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isSendingText && (
              <div className="flex items-start">
                <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                  <span>{agent.name} is reviewing your input...</span>
                </div>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          <form
            onSubmit={handleSendText}
            className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                agent.domain === 'healthcare'
                  ? 'Describe symptoms in Hindi, English, Hinglish, or Tamil (e.g. "Mujhe do din se bukhar aur sar dard hai")...'
                  : 'Type your response or ask a question in English, Hindi, or Hinglish...'
              }
              className="flex-1 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSendingText}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>

        {/* Right: Real-Time Trained ML Classifier Panel */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">ML Clinical / Rubric Engine</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Real-time TF-IDF + Naive Bayes inference</p>
            </div>
            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>

          {!mlInsight ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg p-4 space-y-2">
              <p className="font-medium text-slate-700 dark:text-slate-200">Awaiting first user utterance</p>
              <p>
                Every message or spoken turn is classified against the trained{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">{agent.domain}</span> dataset in Node.js
                to guide {agent.name}’s clinical or interview follow-ups.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Predicted Focus</span>
                  <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                    {(mlInsight.confidence * 100).toFixed(1)}% conf
                  </span>
                </div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {mlInsight.predictedIntent}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Signal:</span>
                  <span
                    className={`font-semibold ${
                      mlInsight.urgencyOrLevel === 'Urgent'
                        ? 'text-red-700 dark:text-red-400'
                        : mlInsight.urgencyOrLevel === 'Priority' || mlInsight.urgencyOrLevel === 'Probe Deeper'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {mlInsight.urgencyOrLevel}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{mlInsight.detectedScript}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  Protocol Injected to Expert
                </h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg p-3">
                  {mlInsight.guidance}
                </p>
              </div>

              {mlInsight.alternatives.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Class Probability Distribution</h4>
                  <div className="space-y-1.5">
                    {mlInsight.alternatives.map((alt) => (
                      <div key={alt.intent} className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="truncate pr-2">{alt.intent}</span>
                          <span className="font-mono tabular-nums">
                            {(alt.probability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 dark:bg-teal-500 rounded-full"
                            style={{ width: `${Math.max(2, alt.probability * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {mlInsight.topMatches.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Nearest Dataset Cases</h4>
                  <div className="space-y-2">
                    {mlInsight.topMatches.map((match, idx) => (
                      <div
                        key={idx}
                        className="text-[11px] bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg p-2.5 space-y-1"
                      >
                        <div className="flex justify-between text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{match.intentLabel}</span>
                          <span className="font-mono tabular-nums">
                            {(match.similarity * 100).toFixed(0)}% sim
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 line-clamp-2">“{match.text}”</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {agent.domain === 'healthcare' && (
            <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Clinical Decision Support Disclaimer: This AI physician provides structured triage and educational health guidance, not a formal diagnosis or prescription. For emergencies, call 108 / 112 immediately.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
