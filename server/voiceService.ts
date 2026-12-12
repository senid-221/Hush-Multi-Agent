import { detectTextLanguage } from './documentService.ts';

export type MascotAgentState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'teaching'
  | 'success'
  | 'error';

export interface VoiceSynthesisProfile {
  language: 'en' | 'rw' | 'fr';
  bcp47: string;
  rate: number;
  pitch: number;
  recommendedState: MascotAgentState;
}

export function resolveVoiceProfile(text: string): VoiceSynthesisProfile {
  const lang = detectTextLanguage(text);
  const bcp47 =
    lang === 'fr' ? 'fr-FR' : lang === 'rw' ? 'rw-RW' : 'en-US';
  return {
    language: lang,
    bcp47,
    rate: 1.0,
    pitch: 1.0,
    recommendedState: 'speaking',
  };
}
