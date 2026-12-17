import { useState } from 'react';
import { useApp } from '../context';
import { Confetti } from '../components/Confetti';
import { CountUpNumber } from '../components/CountUpNumber';
import { Mascot } from '../components/Mascot';
import { WordAnswer } from '../components/WordAnswer';
import { countAnswered, countCorrect, countSkipped, startSession } from '../lib/quiz';

export function ResultPage() {
  const { state, mutate, navigate } = useApp();
  const session = state.session;
  const [error, setError] = useState('');

  if (!session || !session.finished) return null;

  const total = session.questions.length;
  const correctCount = countCorrect(session.answers);
  const answeredCount = countAnswered(session.answers);
  const skippedCount = countSkipped(session.answers);
  const rate = answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0;
  const wrongItems = session.questions
    .map((q, i) => ({ q, a: session.answers[i] }))
    .filter((x) => x.a && !x.a.correct && !x.a.skipped)
    .map((x) => state.words.find((w) => w.id === x.q.wordId))
    .filter((w): w is NonNullable<typeof w> => Boolean(w));

  const isPerfect = answeredCount > 0 && correctCount === answeredCount && skippedCount === 0;
  const headline = isPerfect ? '全对，太棒了！' : '这一轮完成啦';
  const animate = state.settings.motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const catMood = isPerfect || (answeredCount > 0 && rate >= 80)
    ? 'happy'
    : answeredCount > 0 && rate < 50
      ? 'gentle'
      : 'idle';

  const goHome = () => {
    mutate((d) => {
      d.session = null;
    });
    navigate('home');
  };

  const retry = () => {
    try {
      const next = startSession(state, session.scope, session.config);
      mutate((d) => {
        d.session = next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '再来一轮失败了');
    }
  };

  return (
    <div className="result-page">
      {isPerfect && animate && <Confetti />}
      <div className="result-hero">
        <p className="eyebrow">おつかれさま</p>
        <Mascot mood={catMood} size={104} className="result-mascot" />
        <h1>{headline}</h1>
        <div className="result-score">
          <CountUpNumber className="result-num" value={correctCount} enabled={animate} />
          <span className="result-den">/ {answeredCount}</span>
        </div>
        <p className="result-rate">
          {answeredCount > 0 ? `正确率 ${rate}%` : '本轮没有作答记录'}
          {skippedCount > 0 ? ` · 已牢记跳过 ${skippedCount} 题` : ''}
          {total !== answeredCount + skippedCount ? ` · 本轮共 ${total} 题` : ''}
        </p>
        {(wrongItems.length > 0 || skippedCount > 0) && (
          <p className="result-note">
            {wrongItems.length > 0 && `答错的 ${wrongItems.length} 个词已经记进错题本，稍后可以再回顾。`}
            {wrongItems.length > 0 && skippedCount > 0 ? ' ' : ''}
            {skippedCount > 0 && `已牢记跳过的 ${skippedCount} 个词之后不会再出现。`}
          </p>
        )}
      </div>

      <div className="result-actions">
        <button type="button" className="btn-primary btn-big" onClick={retry}>
          再来一轮
        </button>
        <button type="button" className="btn-ghost btn-big" data-advance onClick={goHome}>
          返回首页
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}

      {wrongItems.length > 0 && (
        <section className="result-section">
          <h2>本轮错题</h2>
          <div className="entry-list">
            {wrongItems.map((w) => (
              <div className="entry-card" key={w.id}>
                <WordAnswer word={w} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
