import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { WordAnswer } from '../components/WordAnswer';
import { startSession } from '../lib/quiz';
import {
  markMastered,
  removeBigWrongEntry,
  removeTempWrongEntry,
  restoreMasteredSnapshot,
  sortCategories,
  unmarkMastered,
} from '../lib/state';
import type { QuizDirection, QuizMode, QuizScope, WrongEntry } from '../lib/types';

function sortEntries(entries: WrongEntry[]): WrongEntry[] {
  return [...entries].sort((a, b) => b.count - a.count || b.lastWrongAt - a.lastWrongAt);
}

function formatDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function AiSummaryPlaceholder({ title }: { title: string }) {
  return (
    <div className="ai-placeholder">
      <div className="ai-badge">AI</div>
      <div className="ai-placeholder-text">
        <strong>{title}</strong>
        <p>这里将显示 AI 对错题的归纳与复习建议（占位，等总结方式定了再接）。</p>
      </div>
    </div>
  );
}

export function WrongBookPage() {
  const { state, mutate, navigate, notify } = useApp();
  const [tab, setTab] = useState<'temp' | 'big'>('temp');
  const [direction, setDirection] = useState<QuizDirection>('jp-zh');
  const [mode, setMode] = useState<QuizMode>('choice');
  const [selectedCat, setSelectedCat] = useState('');
  const [error, setError] = useState('');

  const cats = sortCategories(state.categories);
  const tempCats = cats.filter((c) => Object.keys(state.tempWrong[c.id] ?? {}).length > 0);
  const effectiveCat = tempCats.some((c) => c.id === selectedCat)
    ? selectedCat
    : (tempCats[0]?.id ?? '');
  const selectedCatInfo = cats.find((c) => c.id === effectiveCat);

  const tempEntries = useMemo(
    () => sortEntries(Object.values(state.tempWrong[effectiveCat] ?? {})),
    [state.tempWrong, effectiveCat],
  );
  const bigEntries = useMemo(
    () => sortEntries(Object.values(state.bigWrong)),
    [state.bigWrong],
  );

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

  const practice = (scope: QuizScope) => {
    try {
      const session = startSession(state, scope, { direction, mode, count: 'all' });
      mutate((d) => {
        d.session = session;
      });
      navigate('home');
    } catch (e) {
      setError(e instanceof Error ? e.message : '出题失败了，再试一次');
    }
  };

  const clearTemp = () => {
    if (!effectiveCat) return;
    if (
      !window.confirm(
        `清空「${selectedCatInfo?.name ?? ''}」的临时错题本？\n总错题本不会受影响。`,
      )
    ) {
      return;
    }
    mutate((d) => {
      delete d.tempWrong[effectiveCat];
    });
    setError('');
  };

  const clearBig = () => {
    if (!window.confirm('清空总错题本？\n所有分类的临时错题本不会受影响。')) return;
    mutate((d) => {
      d.bigWrong = {};
    });
    setError('');
  };

  /** 标为已牢记：全局生效，从所有错题本移除；5 秒内可撤销 */
  const masterWord = (wordId: string) => {
    mutate((d) => {
      const snap = markMastered(d, wordId);
      if (!snap) return;
      notify('已标为已牢记，相关错题记录已清除', () => {
        mutate((d2) => {
          restoreMasteredSnapshot(d2, snap);
          unmarkMastered(d2, wordId);
        });
      });
    });
  };

  /** 只从当前分类的临时错题本移出一条，5 秒内可撤销 */
  const removeTempOne = (wordId: string) => {
    mutate((d) => {
      const entry = removeTempWrongEntry(d, effectiveCat, wordId);
      if (!entry) return;
      notify('已从临时错题本移出这一条', () => {
        mutate((d2) => {
          d2.tempWrong[effectiveCat] ??= {};
          if (!d2.tempWrong[effectiveCat][wordId]) d2.tempWrong[effectiveCat][wordId] = entry;
        });
      });
    });
  };

  /** 只从总错题本移出一条，5 秒内可撤销 */
  const removeBigOne = (wordId: string) => {
    mutate((d) => {
      const entry = removeBigWrongEntry(d, wordId);
      if (!entry) return;
      notify('已从总错题本移出这一条', () => {
        mutate((d2) => {
          if (!d2.bigWrong[wordId]) d2.bigWrong[wordId] = entry;
        });
      });
    });
  };

  const renderEntries = (entries: WrongEntry[], onRemove: (wordId: string) => void) => {
    const rows: { entry: WrongEntry; word: NonNullable<ReturnType<typeof state.words.find>> }[] = [];
    for (const entry of entries) {
      const word = state.words.find((w) => w.id === entry.wordId);
      if (word) rows.push({ entry, word });
    }

    if (rows.length === 0) {
      return <p className="empty-state">这里暂时没有错题。</p>;
    }
    return (
      <div className="entry-list">
        {rows.map(({ entry, word }) => (
          <div className="entry-card" key={entry.wordId}>
            <div className="entry-head">
              <span className="wrong-count">错 {entry.count} 次</span>
              <span className="entry-date">最近 {formatDay(entry.lastWrongAt)}</span>
              <div className="entry-actions">
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => onRemove(entry.wordId)}
                >
                  移出
                </button>
                <button
                  type="button"
                  className="mini-btn ok"
                  onClick={() => masterWord(entry.wordId)}
                >
                  已牢记
                </button>
              </div>
            </div>
            <WordAnswer word={word} />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">ふくしゅう</p>
          <h1>错题本</h1>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="错题本类型">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'temp'}
          className={tab === 'temp' ? 'on' : ''}
          onClick={() => {
            setTab('temp');
            setError('');
          }}
        >
          临时错题本
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'big'}
          className={tab === 'big' ? 'on' : ''}
          onClick={() => {
            setTab('big');
            setError('');
          }}
        >
          总错题本
        </button>
      </div>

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
        {error && <p className="form-error">{error}</p>}
      </section>

      {tab === 'temp' ? (
        tempCats.length === 0 ? (
          <div className="card empty-card">
            <p className="empty-title">还没有临时错题</p>
            <p className="empty-desc">
              完成一轮刷题后，答错的题会按分类归入临时错题本。答对不会自动移出，需要的话可以在这里清空。
            </p>
            <button type="button" className="btn-primary" onClick={() => navigate('home')}>
              去刷题
            </button>
          </div>
        ) : (
          <>
            <section className="card">
              <div className="card-head">
                <span className="section-label">按分类查看</span>
                <span className="hint-inline">临时错题本属于分类内部</span>
              </div>
              <div className="cat-scroll" role="tablist" aria-label="临时错题分类">
                {tempCats.map((c) => {
                  const n = Object.keys(state.tempWrong[c.id] ?? {}).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={c.id === effectiveCat}
                      className={`cat-chip ${c.id === effectiveCat ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedCat(c.id);
                        setError('');
                      }}
                    >
                      <span className="cat-chip-name">{c.name}</span>
                      <span className="cat-chip-count">{n} 题</span>
                    </button>
                  );
                })}
              </div>
              <div className="actions-row">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={tempEntries.length === 0}
                  onClick={() => practice({ kind: 'tempWrong', categoryId: effectiveCat })}
                >
                  刷这一类错题
                </button>
                <button type="button" className="btn-ghost danger-text" onClick={clearTemp}>
                  清空
                </button>
              </div>
              <p className="hint">
                「移出」只删这一条；「已牢记」会把这个词标为掌握，从所有错题本移除，之后刷题不再出现；「清空」只清这个分类的临时错题本，总错题本不受影响。
              </p>
            </section>

            <AiSummaryPlaceholder title="临时错题本总结" />
            {renderEntries(tempEntries, removeTempOne)}
          </>
        )
      ) : (
        <>
          <section className="card">
            <div className="card-head">
              <span className="section-label">全部错题</span>
              <span className="hint-inline">{bigEntries.length} 题</span>
            </div>
            <div className="actions-row">
              <button
                type="button"
                className="btn-primary"
                disabled={bigEntries.length === 0}
                onClick={() => practice({ kind: 'bigWrong' })}
              >
                刷总错题本
              </button>
              <button
                type="button"
                className="btn-ghost danger-text"
                disabled={bigEntries.length === 0}
                onClick={clearBig}
              >
                清空
              </button>
            </div>
            <p className="hint">
              总错题本在分类之外，自动汇总所有分类里答错的词，错误次数累计。「移出」只删这一条；「已牢记」会从所有错题本移除并停止出题；清空不会影响各分类的临时错题本。
            </p>
          </section>

          <AiSummaryPlaceholder title="总错题本总结" />
          {bigEntries.length === 0 ? (
            <div className="card empty-card">
              <p className="empty-title">总错题本还是空的</p>
              <p className="empty-desc">答错的词会自动汇总到这里。</p>
            </div>
          ) : (
            renderEntries(bigEntries, removeBigOne)
          )}
        </>
      )}
    </div>
  );
}
