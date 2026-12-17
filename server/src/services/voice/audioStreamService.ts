import { DeepgramSocketService } from './deepgramSocketService';
import { EventEmitter } from 'events';

export class AudioStreamService extends EventEmitter {
  private deepgramService: DeepgramSocketService;

  constructor(deepgramService: DeepgramSocketService) {
    super();
    this.deepgramService = deepgramService;
  }

  /**
   * Process incoming audio chunk from the client and forward it to Deepgram.
   * @param chunk Buffer or base64 string
   */
  public processIncomingAudio(chunk: Buffer | string) {
    try {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk, 'base64') : chunk;

      if (buffer.length > 0) {
        this.deepgramService.sendAudio(buffer);
      }
    } catch (error) {
      console.error('Error processing audio chunk:', error);
      this.emit('error', error);
    }
  }
}
