import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../context';
import { Mascot } from '../components/Mascot';
import { WordAnswer } from '../components/WordAnswer';
import {
  advanceSession,
  answerCurrent,
  choiceLabel,
  displayJp,
  isBlankCorrect,
  questionPrompt,
  skipCurrentAsMastered,
  trailingCombo,
} from '../lib/quiz';
import {
  markMastered,
  restoreMasteredSnapshot,
  unmarkMastered,
  type MasteredSnapshot,
} from '../lib/state';
import { playCorrectChime } from '../lib/sound';
import { canSpeak, speakJapanese } from '../lib/speech';
import type { Word } from '../lib/types';

const PRAISE = ['正解！', '答对了！', '真不错！', '记住啦！', '好厉害！'];

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </svg>
  );
}

export function QuizPage() {
  const { state, mutate, navigate, notify } = useApp();
  const session = state.session;
  const [input, setInput] = useState('');
  const [showAllNotes, setShowAllNotes] = useState(false);

  useEffect(() => {
    setInput('');
    setShowAllNotes(false);
  }, [session?.index, session?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!session || session.finished) return;
      const q = session.questions[session.index];
      if (!q) return;
      const answered = session.answers[session.index];

      if (!answered) {
        if (q.mode === 'choice' && /^[1-4]$/.test(e.key) && q.optionIds) {
          const optId = q.optionIds[Number(e.key) - 1];
          if (optId) {
            e.preventDefault();
            choose(optId);
          }
        }
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        const target = e.target as HTMLElement | null;
        // 焦点在某个按钮上时，让按钮自己响应（避免和「已牢记」等按钮冲突）
        if (target?.closest('button')) return;
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!session || session.finished) return null;

  const sessionNow = session;
  const currentIndex = sessionNow.index;
  const total = sessionNow.questions.length;
  const q = sessionNow.questions[currentIndex];
  const word = q ? state.words.find((w) => w.id === q.wordId) : undefined;

  if (!q) return null;

  if (!word) {
    return (
      <div className="quiz-page">
        <div className="quiz-body">
          <p className="empty-state">这道题的词条已经不在词库里了。</p>
          <button
            type="button"
            className="btn-primary btn-big"
            onClick={() => {
              mutate((d) => {
                d.session = null;
              });
              navigate('home');
            }}
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  const answered = sessionNow.answers[currentIndex];
  const combo = trailingCombo(sessionNow.answers, currentIndex);
  const isLast = currentIndex === total - 1;
  const progress = ((currentIndex + (answered ? 1 : 0)) / total) * 100;
  const praise = PRAISE[currentIndex % PRAISE.length];

  const choose = (optId: string) => {
    if (answered) return;
    const correct = optId === q.wordId;
    mutate((d) => answerCurrent(d, optId));
    if (correct && state.settings.sound) playCorrectChime();
  };

  const submitBlank = (e: FormEvent) => {
    e.preventDefault();
    if (answered) return;
    const text = input.trim();
    if (!text) return;
    const correct = isBlankCorrect(text, word);
    mutate((d) => answerCurrent(d, text));
    if (correct && state.settings.sound) playCorrectChime();
  };

  const next = () => {
    mutate((d) => advanceSession(d));
  };

  const quit = () => {
    if (!window.confirm('退出本轮？这一轮还没结算的答题不会记入错题本。')) return;
    mutate((d) => {
      d.session = null;
    });
    navigate('home');
  };

  /** 答题前：标为已牢记并跳过当前题（不算错、不进错题本），可撤销 */
  const masterAndSkip = () => {
    if (answered) return;
    mutate((d) => {
      const snap = skipCurrentAsMastered(d);
      notify(
        snap ? '已标为已牢记，之后不会再出现' : '已跳过这一题',
        snap
          ? () => {
              mutate((d2) => {
                restoreMasteredSnapshot(d2, snap);
                unmarkMastered(d2, q.wordId);
              });
            }
          : undefined,
      );
    });
  };

  /** 答完后：标为已牢记（不再计入错题本、之后不再出题），可撤销 */
  const masterAfterAnswer = () => {
    if (!answered) return;
    mutate((d) => {
      const snap = markMastered(d, word.id);
      if (!snap) return;
      notify('已标为已牢记，之后不会再出现', () => {
        mutate((d2) => {
          restoreMasteredSnapshot(d2, snap);
          unmarkMastered(d2, word.id);
        });
      });
    });
  };

  const prompt = questionPrompt(word, q.direction);
  const directionLabel = q.direction === 'jp-zh' ? '日 → 中' : '中 → 日';
  const modeLabel = q.mode === 'choice' ? '选择' : '填空';
  const catMood = answered ? (answered.correct ? 'happy' : 'gentle') : 'idle';

  const options =
    q.mode === 'choice' && q.optionIds
      ? q.optionIds
          .map((id) => state.words.find((w) => w.id === id))
          .filter((w): w is NonNullable<typeof w> => Boolean(w))
      : [];

  /** 答完后：某个选项对应的那个词，用于帮助理解干扰项 */
  const optionNote = (w: Word): string => {
    if (q.direction === 'jp-zh') {
      const jp = displayJp(w);
      const kana = w.kana && w.kana !== w.jp ? `（${w.kana}）` : '';
      return `${jp}${kana}`;
    }
    return w.zh;
  };

  return (
    <div className="quiz-page">
      <header className="quiz-head">
        <button type="button" className="icon-btn" aria-label="退出本轮" onClick={quit}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="quiz-progress">
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.max(4, progress)}%` }} />
          </div>
          <span className="progress-text">
            {currentIndex + 1} / {total}
          </span>
        </div>
        <span className="quiz-tag">
          {directionLabel} · {modeLabel}
        </span>
      </header>

      <div className="quiz-body">
        <div className="question-stage" key={`${sessionNow.id}-${currentIndex}`}>
        <div className={`question-card ${answered ? (answered.correct ? 'is-correct' : 'is-soft') : ''}`}>
          <Mascot mood={catMood} size={56} className="question-mascot" />
          <div className="question-meta">
            {word.pos && <span className="pos-chip">{word.pos}</span>}
            <span className="question-kind">{modeLabel === '填空' ? '写出日语' : '选出正确的一项'}</span>
          </div>
          <div className={`prompt ${q.direction === 'jp-zh' ? 'prompt-jp' : 'prompt-zh'}`}>
            {prompt}
          </div>
          {q.direction === 'zh-jp' && <p className="prompt-hint">答案可以写汉字，也可以写假名</p>}
        </div>

        {q.mode === 'choice' && (
          <div className="options" role="group" aria-label="选项">
            {options.map((opt, i) => {
              const optId = opt.id;
              const label = choiceLabel(opt, q.direction);
              const showNote = Boolean(answered) && optId !== q.wordId && (answered!.given === optId || showAllNotes);
              let cls = 'option';
              if (answered) {
                if (optId === q.wordId) cls += ' is-correct';
                else if (answered.given === optId) cls += ' is-wrong';
                else cls += ' is-dim';
              }
              return (
                <button
                  key={optId}
                  type="button"
                  className={cls}
                  style={{ animationDelay: `${i * 35}ms` }}
                  disabled={Boolean(answered)}
                  onClick={() => choose(optId)}
                >
                  <span className="option-index">{i + 1}</span>
                  <span className="option-text">
                    <span className="option-label" lang={q.direction === 'zh-jp' ? 'ja' : undefined}>
                      {label}
                    </span>
                    {showNote && (
                      <span
                        className="option-note"
                        lang={q.direction === 'jp-zh' ? 'ja' : undefined}
                      >
                        对应：{optionNote(opt)}
                      </span>
                    )}
                  </span>
                  {answered && optId === q.wordId && <span className="option-mark">✓</span>}
                </button>
              );
            })}
          </div>
        )}

        {answered && q.mode === 'choice' && options.length > 1 && (
          <button
            type="button"
            className="link-btn notes-toggle"
            aria-expanded={showAllNotes}
            onClick={() => setShowAllNotes((v) => !v)}
          >
            {showAllNotes ? '收起其他选项对应的词' : '查看其他选项对应的词'}
          </button>
        )}

        {q.mode === 'blank' && (
          <form className="blank-form" onSubmit={submitBlank}>
            <input
              className={`blank-input ${answered ? (answered.correct ? 'correct' : 'wrong') : ''}`}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入日语（汉字或假名）"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              lang="ja"
              enterKeyHint="done"
              disabled={Boolean(answered)}
              autoFocus
            />
            {!answered && (
              <button type="submit" className="btn-primary btn-big" disabled={!input.trim()}>
                检查答案
              </button>
            )}
          </form>
        )}
        </div>

        {answered && (
          <div
            className={`feedback ${answered.correct ? 'is-ok' : 'is-soft'}`}
            role="status"
            aria-live="polite"
          >
            <div className="feedback-head">
              {answered.correct ? (
                <>
                  <span className="feedback-mark">✓</span>
                  <span className="feedback-title">{praise}</span>
                  {combo >= 2 && <span className="combo-pill">连对 {combo} 题</span>}
                </>
              ) : (
                <span className="feedback-title soft">没关系，记住这个就好</span>
              )}
            </div>
            {!answered.correct && (
              <p className="given-line">你的答案：{answered.givenLabel || '（空）'}</p>
            )}
            <WordAnswer word={word} />
            <div className="feedback-actions">
              {word.masteredAt ? (
                <span className="mastered-note">已标为已牢记，之后不会再出现</span>
              ) : (
                <button type="button" className="tool-btn skip" onClick={masterAfterAnswer}>
                  已牢记，以后不再练
                </button>
              )}
            </div>
            {answered.correct && (
              <div className="spark-layer" aria-hidden="true">
                <span className="spark s1">✦</span>
                <span className="spark s2">✦</span>
                <span className="spark s3">✦</span>
                <span className="spark s4">✦</span>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="quiz-foot">
        {!answered && (
          <>
            <div className="quiz-tools">
              {q.direction === 'jp-zh' && canSpeak() && (
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => speakJapanese(displayJp(word))}
                >
                  <SpeakerIcon />
                  听发音
                </button>
              )}
              <button type="button" className="tool-btn skip" onClick={masterAndSkip}>
                已牢记，跳过
              </button>
            </div>
            <p className="foot-hint">
              {q.mode === 'choice' ? '轻点选项作答' : '输入后点「检查答案」或按回车'}
            </p>
          </>
        )}
        {answered && (
          <button
            type="button"
            className="btn-primary btn-big btn-advance"
            data-advance
            autoFocus
            onClick={next}
          >
            {isLast ? '查看本轮结果' : '下一题'}
          </button>
        )}
      </footer>
    </div>
  );
}
