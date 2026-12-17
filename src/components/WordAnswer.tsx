import type { Word } from '../lib/types';
import { toRomaji } from '../lib/romaji';
import { canSpeak, speakJapanese } from '../lib/speech';

/** 展示一个词条的完整答案：日文写法、假名、罗马音、中文和记忆小贴士 */
export function WordAnswer({ word, showNotes = true }: { word: Word; showNotes?: boolean }) {
  const jp = word.jp || word.kana;
  const kana = word.kana || word.jp;
  const romaji = toRomaji(kana);
  const kanaDiffers = Boolean(word.kana && word.kana !== word.jp);

  return (
    <div className="word-answer">
      <div className="wa-top">
        <div className="wa-jp">{jp}</div>
        {canSpeak() && (
          <button
            type="button"
            className="speak-btn"
            aria-label="朗读这个单词"
            onClick={() => speakJapanese(jp)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
              <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
            </svg>
          </button>
        )}
      </div>
      <div className="wa-sub">
        {kanaDiffers && <span className="wa-kana">{word.kana}</span>}
        {romaji && <span className="wa-romaji">{romaji}</span>}
        {word.pos && <span className="wa-pos">{word.pos}</span>}
      </div>
      <div className="wa-zh">{word.zh}</div>
      {showNotes && word.tips && (
        <div className="wa-tips">
          <span className="wa-tips-label">记忆小贴士</span>
          <p>{word.tips}</p>
        </div>
      )}
    </div>
  );
}
