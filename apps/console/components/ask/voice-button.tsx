'use client';

import { Mic, MicOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { speechRecognition, type SpeechRecognitionLike } from '@/lib/speech';

const noop = () => () => {};

/** Turkish dictation via the Web Speech API; hidden where the browser lacks it. */
export function VoiceButton({ onText }: { onText: (text: string) => void }) {
  const t = useTranslations('ask');
  const supported = useSyncExternalStore(noop, () => speechRecognition() !== null, () => false);
  const [listening, setListening] = useState(false);
  const recognizer = useRef<SpeechRecognitionLike | null>(null);

  if (!supported) return null;

  const start = () => {
    const Recognition = speechRecognition();
    if (!Recognition) return;
    const r = new Recognition();
    r.lang = 'tr-TR';
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (event) => {
      const text = Array.from(event.results).map((result) => result[0]?.transcript ?? '').join(' ');
      onText(text.trim());
    };
    r.onerror = (event) => {
      if (event.error !== 'aborted' && event.error !== 'no-speech') toast.error(t('voiceError'));
    };
    r.onend = () => setListening(false);
    recognizer.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      toast.error(t('voiceError'));
    }
  };

  return (
    <Button
      type="button"
      variant={listening ? 'default' : 'ghost'}
      size="icon"
      aria-pressed={listening}
      aria-label={listening ? t('voiceStop') : t('voiceStart')}
      title={listening ? t('listening') : t('voiceStart')}
      onClick={() => (listening ? recognizer.current?.stop() : start())}
    >
      {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
    </Button>
  );
}
