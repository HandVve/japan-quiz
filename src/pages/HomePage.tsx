import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { CategoryManager } from '../components/CategoryManager';
import { InstallTip } from '../components/InstallTip';
import { Mascot } from '../components/Mascot';
import { startSession } from '../lib/quiz';
import { sortCategories } from '../lib/state';
import type { QuizConfig, QuizDirection, QuizMode } from '../lib/types';

export function HomePage() {
  const { state, mutate } = useApp();
  const cats = sortCategories(state.categories);

  // 刷题只算学习中（未标已牢记）的词
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of state.words) {
      if (w.masteredAt) continue;
      for (const c of w.categories) m.set(c, (m.get(c) ?? 0) + 1);
    }
    return m;
  }, [state.words]);

  const masteredCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of state.words) {
      if (!w.masteredAt) continue;
      for (const c of w.categories) m.set(c, (m.get(c) ?? 0) + 1);
    }
    return m;
  }, [state.words]);

  const firstWithWords = cats.find((c) => (counts.get(c.id) ?? 0) > 0);
  const [selected, setSelected] = useState<string>(firstWithWords?.id ?? cats[0]?.id ?? '');
  const effectiveSelected = cats.some((c) => c.id === selected)
    ? selected
    : (firstWithWords?.id ?? cats[0]?.id ?? '');

  const [direction, setDirection] = useState<QuizDirection>('jp-zh');
  const [mode, setMode] = useState<QuizMode>('choice');
  const [count, setCount] = useState<number | 'all'>(10);
  const [error, setError] = useState('');
  const [showCats, setShowCats] = useState(false);

  const selectedCat = cats.find((c) => c.id === effectiveSelected);
  const poolSize = effectiveSelected ? (counts.get(effectiveSelected) ?? 0) : 0;
  const masteredInSelected = effectiveSelected ? (masteredCounts.get(effectiveSelected) ?? 0) : 0;
  const totalWords = state.words.length;
  const activeTotal = state.words.filter((w) => !w.masteredAt).length;
  const wrongCount = Object.keys(state.bigWrong).length;
  const roundCount = count === 'all' ? poolSize : Math.min(count, poolSize);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
  const bubbleText =
    activeTotal > 0
      ? `还有 ${activeTotal} 个词在学习中`
      : totalWords > 0
        ? '全部词都已牢记，可以加新词啦'
        : '先去词库加些词吧';

  const pickDirection = (d: QuizDirection) => {
    setDirection(d);
    if (d === 'jp-zh' && mode === 'blank') setMode('choice');
    setError('');
  };

  const pickMode = (m: QuizMode) => {
    if (m === 'blank' && direction === 'jp-zh') return;
    setMode(m);
    setError('');
  };

  const start = () => {
    if (!effectiveSelected) {
      setError('还没有可用的分类，先去词库添加单词吧。');
      return;
    }
    if (poolSize === 0) {
      setError('这个分类里还没有单词，换一个分类或者先添加词汇。');
      return;
    }
    const config: QuizConfig = { direction, mode, count };
    try {
      const session = startSession(state, { kind: 'category', categoryId: effectiveSelected }, config);
      mutate((d) => {
        d.session = session;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '出题失败了，再试一次');
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">にほんご ・ 毎日少しずつ</p>
          <h1>日语刷题</h1>
        </div>
        <div className="head-stats">
          <span>
            <b>{totalWords}</b> 词
          </span>
          <span>
            <b>{wrongCount}</b> 总错题
          </span>
        </div>
      </header>

      <div className="home-hero">
        <Mascot mood="idle" size={88} className="home-mascot" />
        <div className="home-bubble">
          <strong>{greeting}，今天也一起加油</strong>
          <p>{bubbleText}</p>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <span className="section-label">选择题库分类</span>
          <button type="button" className="link-btn" onClick={() => setShowCats(true)}>
            管理分类
          </button>
        </div>
        {cats.length === 0 ? (
          <p className="empty-line">还没有分类，去「词库」里添加单词时会自动创建日期分类。</p>
        ) : (
          <div className="cat-scroll" role="tablist" aria-label="刷题分类">
            {cats.map((c) => {
              const n = counts.get(c.id) ?? 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={c.id === effectiveSelected}
                  className={`cat-chip ${c.id === effectiveSelected ? 'active' : ''}`}
                  onClick={() => {
                    setSelected(c.id);
                    setError('');
                  }}
                >
                  <span className="cat-chip-name">{c.name}</span>
                  <span className="cat-chip-count">{n} 词</span>
                </button>
              );
            })}
          </div>
        )}
        {selectedCat && (
          <p className="hint">
            {poolSize > 0
              ? `已选「${selectedCat.name}」，${poolSize} 个词可刷${
                  masteredInSelected > 0 ? `（另有 ${masteredInSelected} 个已牢记）` : ''
                }`
              : masteredInSelected > 0
                ? '这个分类里的词都标为已牢记了，可以在词库的「已牢记」里恢复。'
                : '这个分类暂时是空的，可以换一个，或者去词库加词'}
          </p>
        )}
      </section>

      <section className="card setup-card">
        <div className="setup-row">
          <span className="setup-label">方向</span>
          <div className="segmented">
            <button
              type="button"
              className={direction === 'jp-zh' ? 'on' : ''}
              onClick={() => pickDirection('jp-zh')}
            >
              日 → 中
            </button>
            <button
              type="button"
              className={direction === 'zh-jp' ? 'on' : ''}
              onClick={() => pickDirection('zh-jp')}
            >
              中 → 日
            </button>
          </div>
        </div>

        <div className="setup-row">
          <span className="setup-label">形式</span>
          <div className="segmented">
            <button
              type="button"
              className={mode === 'choice' ? 'on' : ''}
              onClick={() => pickMode('choice')}
            >
              选择
            </button>
            <button
              type="button"
              className={mode === 'blank' ? 'on' : ''}
              disabled={direction === 'jp-zh'}
              onClick={() => pickMode('blank')}
            >
              填空
            </button>
          </div>
        </div>

        <div className="setup-row">
          <span className="setup-label">题数</span>
          <div className="segmented">
            {([5, 10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                className={count === n ? 'on' : ''}
                onClick={() => setCount(n)}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              className={count === 'all' ? 'on' : ''}
              onClick={() => setCount('all')}
            >
              全部
            </button>
          </div>
        </div>

        <p className="hint setup-hint">
          {direction === 'jp-zh'
            ? '日 → 中只做选择题。答错会直接显示正确答案和记忆小贴士。'
            : '中 → 日可以选选择或填空；填空时写汉字或假名都算对，按你录入的词库严格比对。'}
        </p>
        {error && <p className="form-error">{error}</p>}

        <button
          type="button"
          className="btn-primary btn-big start-btn"
          disabled={poolSize === 0}
          onClick={start}
        >
          {poolSize > 0
            ? `开始刷题 · ${roundCount} 题`
            : masteredInSelected > 0
              ? '这个词都标为已牢记了'
              : '词汇不足，先去添加'}
        </button>
      </section>

      <InstallTip />
      {showCats && <CategoryManager onClose={() => setShowCats(false)} />}
    </div>
  );
}
