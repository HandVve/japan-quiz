export function canSpeak(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function speakJapanese(text: string): void {
  if (!canSpeak() || !text) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const ja = voices.find((v) => (v.lang || '').toLowerCase().startsWith('ja'));
    if (ja) u.voice = ja;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {
    // 发音只是辅助，失败不影响答题
  }
}
