import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { API_BASE_URL } from '../config/api';

export type SpeechState = 'idle' | 'connecting' | 'listening' | 'processing' | 'paused' | 'error';

export const useSpeechRecognition = (onTranscript: (text: string, isFinal: boolean) => void, sharedStream: MediaStream | null) => {
  const { getToken } = useAuth();
  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [error, setError] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const reconnectAttemptsRef = useRef(0);
  const chunkIndexRef = useRef(0);
  const MAX_RECONNECT_ATTEMPTS = 3;

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const connectWebSocket = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    setSpeechState('connecting');
    try {
      const token = await getToken();
      const ticketResp = await fetch(`${API_BASE_URL}/api/voice/ws-ticket`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!ticketResp.ok) {
        throw new Error('Failed to authorize speech connection');
      }
      const ticketData = (await ticketResp.json()) as { ticket?: string };
      if (!ticketData?.ticket) {
        throw new Error('Speech WebSocket ticket missing');
      }

      const wsProtocol = API_BASE_URL.startsWith('https') ? 'wss:' : 'ws:';
      const wsHost = API_BASE_URL.replace(/^https?:\/\//, '');
      const ws = new WebSocket(`${wsProtocol}//${wsHost}/api/deepgram/socket`, [`ticket.${ticketData.ticket}`]);

    ws.onopen = () => {
      reconnectAttemptsRef.current = 0;
      setSpeechState('listening');
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
        chunkIndexRef.current = 0;
        mediaRecorderRef.current.start(1000);
      } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
        mediaRecorderRef.current.resume();
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'Transcript' && data.transcript) {
          onTranscriptRef.current(data.transcript, data.isFinal);
        } else if (data.type === 'Error') {
          setError(data.message || 'Deepgram authentication failure');
          setSpeechState('error');
        }
      } catch (e) {
        console.error('Failed to parse WebSocket message:', e);
      }
    };

    ws.onclose = () => {
      // If we intentionally closed it, don't reconnect
      if (!wsRef.current) return;
      
      // FIX: Force recorder to stop so it resets on the next ws.onopen
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      
      if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttemptsRef.current += 1;
        setSpeechState('connecting');
        setTimeout(() => connectWebSocket(), 1000);
      } else {
        setError('Backend unavailable');
        setSpeechState('error');
      }
    };

    ws.onerror = () => {
      setError('Network interruption');
      setSpeechState('error');
    };

    wsRef.current = ws;
    } catch {
      setError('Failed to authorize speech connection');
      setSpeechState('error');
    }
  }, [onTranscript, getToken]);

  const disconnectWebSocket = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onclose = null; // Prevent reconnect logic
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const startRecording = async () => {
    setError(null);
    if (!sharedStream) {
      setError('Microphone access is required');
      setSpeechState('error');
      return;
    }

    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      try {
        const audioTrack = sharedStream.getAudioTracks()[0];
        if (!audioTrack) {
          setError('No audio track available');
          setSpeechState('error');
          return;
        }
        
        const speechStream = new MediaStream([audioTrack]);

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm';
        const mediaRecorder = new MediaRecorder(speechStream, {
          mimeType
        });

        mediaRecorder.ondataavailable = (event) => {
          const currentIndex = chunkIndexRef.current++;

          if (event.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(event.data);
          }
        };

        mediaRecorderRef.current = mediaRecorder;
      } catch (e: any) {
        setError('MediaRecorder failure');
        setSpeechState('error');
        return;
      }
    }

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      reconnectAttemptsRef.current = 0;
      connectWebSocket();
    } else {
      setSpeechState('listening');
      if (mediaRecorderRef.current.state === 'inactive') {
        chunkIndexRef.current = 0;
        mediaRecorderRef.current.start(1000);
      } else if (mediaRecorderRef.current.state === 'paused') {
        mediaRecorderRef.current.resume();
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    // We could briefly go to 'processing' here if we were waiting for the final chunk
    // But for simplicity, we immediately transition to idle and clean up.
    setSpeechState('idle');
    disconnectWebSocket();
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setSpeechState('paused');
    }
  };

  const resumeRecording = () => {
    if (speechState === 'paused' || speechState === 'idle') {
      startRecording();
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      disconnectWebSocket();
    };
  }, [disconnectWebSocket]);

  return {
    speechState,
    error,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    connectWebSocket,
    disconnectWebSocket
  };
};
