export type MicPermissionState =
  | 'IDLE'
  | 'REQUESTING_PERMISSION'
  | 'PERMISSION_GRANTED'
  | 'PERMISSION_DENIED'
  | 'PERMISSION_BLOCKED'
  | 'MICROPHONE_NOT_FOUND'
  | 'MICROPHONE_IN_USE'
  | 'MICROPHONE_UNAVAILABLE'
  | 'SECURE_CONTEXT_REQUIRED'
  | 'AUDIO_INITIALIZATION_FAILED'
  | 'READY'
  | 'RECORDING'
  | 'CONNECTION_ERROR';

export interface VoiceErrorDetails {
  state: MicPermissionState;
  title: string;
  message: string;
  guidance: string[];
  showBrowserInstructions: boolean;
}

export const BROWSER_MIC_INSTRUCTIONS: readonly { browser: string; steps: string }[] = [
  {
    browser: 'Chrome',
    steps: 'Click the site information icon beside the address bar, open Site settings, change Microphone to Allow, and reload if necessary.',
  },
  {
    browser: 'Edge',
    steps: 'Open Site permissions and enable Microphone.',
  },
  {
    browser: 'Safari',
    steps: 'Open Safari Settings, Websites, Microphone, and allow the current website.',
  },
];

export function isVoiceSecureContext(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.isSecureContext === true) return true;
  const hostname = window.location?.hostname || '';
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return true;
  }
  return window.isSecureContext !== false;
}

export async function queryMicrophonePermission(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions || typeof navigator.permissions.query !== 'function') {
      return 'unsupported';
    }
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function classifyGetUserMediaError(
  error: unknown,
  queriedPermissionState: 'granted' | 'denied' | 'prompt' | 'unsupported' = 'unsupported'
): VoiceErrorDetails {
  const errName = (error as { name?: string })?.name || '';
  const errMsg = ((error as { message?: string })?.message || '').toLowerCase();

  if (
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    errMsg.includes('permission denied') ||
    errMsg.includes('permission dismissed')
  ) {
    const isPermanentlyBlocked =
      queriedPermissionState === 'denied' ||
      errMsg.includes('policy') ||
      errMsg.includes('system') ||
      errMsg.includes('blocked');

    if (isPermanentlyBlocked) {
      return {
        state: 'PERMISSION_BLOCKED',
        title: 'Microphone Permission Blocked',
        message:
          'Microphone access is currently blocked by your browser settings or device policy. You will need to enable it manually before trying again.',
        guidance: [
          'Update your browser microphone setting for this site manually using the instructions below.',
          'Click Try Again after allowing microphone access, or Continue with Text to keep your current interview progress.',
        ],
        showBrowserInstructions: true,
      };
    }

    return {
      state: 'PERMISSION_DENIED',
      title: 'Microphone Permission Denied',
      message: 'Microphone access is currently blocked.',
      guidance: [
        'Allow microphone access in your browser using the instructions below, then click Try Again.',
        'Or choose Continue with Text to answer in writing without losing your session.',
      ],
      showBrowserInstructions: true,
    };
  }

  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return {
      state: 'MICROPHONE_NOT_FOUND',
      title: 'No Microphone Found',
      message: 'We could not detect a working microphone connected to your device.',
      guidance: [
        'Connect a microphone or headset and verify it is selected in your system audio settings.',
        'Click Try Again once a microphone is connected, or Continue with Text.',
      ],
      showBrowserInstructions: false,
    };
  }

  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return {
      state: 'MICROPHONE_IN_USE',
      title: 'Microphone In Use or Unavailable',
      message: 'Your microphone is currently being used by another application or could not be read.',
      guidance: [
        'Close other video conferencing or recording apps (such as Zoom, Meet, or Teams) that may be using your microphone.',
        'Click Try Again, or switch to Continue with Text.',
      ],
      showBrowserInstructions: false,
    };
  }

  if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
    return {
      state: 'MICROPHONE_UNAVAILABLE',
      title: 'Microphone Configuration Unsupported',
      message: 'Your microphone does not satisfy the requested audio constraints.',
      guidance: [
        'Check your system default input device or try a different microphone.',
        'You can also Continue with Text without losing your interview progress.',
      ],
      showBrowserInstructions: false,
    };
  }

  if (errName === 'SecurityError') {
    return {
      state: 'SECURE_CONTEXT_REQUIRED',
      title: 'Security Restriction',
      message: 'Browser security restrictions prevent microphone access on this page.',
      guidance: [
        'Ensure the site is loaded over HTTPS (or localhost for local development).',
        'Check that browser or iframe permissions allow microphone access.',
      ],
      showBrowserInstructions: false,
    };
  }

  if (errName === 'InvalidStateError') {
    return {
      state: 'MICROPHONE_UNAVAILABLE',
      title: 'Microphone Unavailable',
      message: 'The browser media device is in an invalid state to start recording.',
      guidance: [
        'Ensure this tab is active and focused, then click Try Again.',
        'Or click Continue with Text to complete the interview by typing.',
      ],
      showBrowserInstructions: false,
    };
  }

  if (errName === 'AbortError') {
    return {
      state: 'MICROPHONE_UNAVAILABLE',
      title: 'Microphone Initialization Interrupted',
      message: 'Microphone initialization was interrupted before it could complete.',
      guidance: [
        'Click Try Again to re-initialize your microphone, or Continue with Text.',
      ],
      showBrowserInstructions: false,
    };
  }

  return {
    state: 'MICROPHONE_UNAVAILABLE',
    title: 'Microphone Unavailable',
    message: 'We could not access your microphone right now.',
    guidance: [
      'Verify your microphone is connected and enabled, then click Try Again.',
      'Or click Continue with Text to proceed without losing progress.',
    ],
    showBrowserInstructions: false,
  };
}

export function getVoiceErrorDetailsForState(state: MicPermissionState): VoiceErrorDetails | null {
  switch (state) {
    case 'SECURE_CONTEXT_REQUIRED':
      return {
        state,
        title: 'HTTPS Required for Microphone',
        message: 'Voice interviews require a secure HTTPS connection (or localhost during development).',
        guidance: [
          'Open PrepPilot AI using an https:// URL to enable microphone access.',
          'You can Continue with Text right now without losing your session.',
        ],
        showBrowserInstructions: false,
      };
    case 'AUDIO_INITIALIZATION_FAILED':
      return {
        state,
        title: 'Audio Initialization Failed',
        message: 'Your browser granted microphone access, but audio processing could not be initialized.',
        guidance: [
          'Check that your audio output/input devices are active and click Try Again.',
          'Or click Continue with Text to complete your interview.',
        ],
        showBrowserInstructions: false,
      };
    case 'CONNECTION_ERROR':
      return {
        state,
        title: 'Voice Service Connection Error',
        message: 'We could not connect to the voice transcription service. Your microphone permission is not the issue.',
        guidance: [
          'Check your internet connection and click Try Again.',
          'Or click Continue with Text to keep your current question and progress.',
        ],
        showBrowserInstructions: false,
      };
    default:
      return null;
  }
}

