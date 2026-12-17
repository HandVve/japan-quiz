import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context';
import { CategoryManager } from '../components/CategoryManager';
import { ImportModal } from '../components/ImportModal';
import { WordEditor } from '../components/WordEditor';
import { toRomaji } from '../lib/romaji';
import { sortCategories } from '../lib/state';

const PAGE_SIZE = 60;

export function WordsPage() {
  const { state } = useApp();
  const cats = useMemo(() => sortCategories(state.categories), [state.categories]);
  const catName = useMemo(() => new Map(cats.map((c) => [c.id, c.name])), [cats]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of state.words) {
      for (const c of w.categories) m.set(c, (m.get(c) ?? 0) + 1);
    }
    return m;
  }, [state.words]);

  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState('all');
  const [mastery, setMastery] = useState<'active' | 'mastered'>('active');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [editor, setEditor] = useState<{ open: boolean; wordId: string | null }>({
    open: false,
    wordId: null,
  });
  const [showImport, setShowImport] = useState(false);
  const [showCats, setShowCats] = useState(false);

  const matched = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    // 用户新加的词（createdAt > 0）排在最前、最新的最上面；内置词 createdAt=0，保持原顺序
    return state.words
      .filter((w) => {
        if (filter !== 'all' && !w.categories.includes(filter)) return false;
        if (!kw) return true;
        return `${w.jp} ${w.kana} ${w.zh} ${w.pos}`.toLowerCase().includes(kw);
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [state.words, keyword, filter]);

  const activeCount = matched.filter((w) => !w.masteredAt).length;
  const masteredCount = matched.length - activeCount;

  const filtered = useMemo(
    () =>
      matched.filter((w) =>
        mastery === 'mastered' ? Boolean(w.masteredAt) : !w.masteredAt,
      ),
    [matched, mastery],
  );

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [keyword, filter, mastery]);

  useEffect(() => {
    setMastery('active');
  }, [filter]);

  const shown = filtered.slice(0, limit);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">たんごちょう</p>
          <h1>词库</h1>
        </div>
        <button
          type="button"
          className="btn-primary small"
          onClick={() => setEditor({ open: true, wordId: null })}
        >
          ＋ 添加
        </button>
      </header>

      <div className="toolbar">
        <input
          type="search"
          className="search-input"
          placeholder="搜索日文、假名、中文…"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <div className="toolbar-actions">
          <button type="button" className="btn-ghost small" onClick={() => setShowImport(true)}>
            批量导入
          </button>
          <button type="button" className="btn-ghost small" onClick={() => setShowCats(true)}>
            管理分类
          </button>
        </div>
      </div>

      <div className="cat-scroll filter-scroll" role="tablist" aria-label="按分类筛选">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={`cat-chip small ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          <span className="cat-chip-name">全部</span>
          <span className="cat-chip-count">{state.words.length}</span>
        </button>
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={filter === c.id}
            className={`cat-chip small ${filter === c.id ? 'active' : ''}`}
            onClick={() => setFilter(c.id)}
          >
            <span className="cat-chip-name">{c.name}</span>
            <span className="cat-chip-count">{counts.get(c.id) ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="status-tabs" role="tablist" aria-label="学习状态">
        <button
          type="button"
          role="tab"
          aria-selected={mastery === 'active'}
          className={mastery === 'active' ? 'on' : ''}
          onClick={() => setMastery('active')}
        >
          学习中 <span>{activeCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mastery === 'mastered'}
          className={mastery === 'mastered' ? 'on' : ''}
          onClick={() => setMastery('mastered')}
        >
          已牢记 <span>{masteredCount}</span>
        </button>
      </div>

      <p className="list-meta">
        共 {filtered.length} 个词
        {filtered.length > shown.length ? `，当前显示 ${shown.length} 个` : ''}
      </p>

      {shown.length === 0 ? (
        <div className="card empty-card">
          <p className="empty-title">
            {state.words.length === 0
              ? '词库还是空的'
              : mastery === 'mastered'
                ? '这里还没有已牢记的词'
                : '没有找到匹配的词'}
          </p>
          <p className="empty-desc">
            {state.words.length === 0
              ? '可以点右上角「添加」手动录入，或者用「批量导入」粘贴一段词表。'
              : mastery === 'mastered'
                ? '刷题时点「已牢记，跳过」，或在错题本里点「已牢记」，词就会出现在这里，可以随时查看或恢复学习。'
                : '换个关键词或分类试试；已牢记的词在上面「已牢记」页签里。'}
          </p>
        </div>
      ) : (
        <div className="word-list">
          {shown.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`word-card ${w.masteredAt ? 'is-mastered' : ''}`}
              onClick={() => setEditor({ open: true, wordId: w.id })}
            >
              <div className="wc-main">
                <div className="wc-jp" lang="ja">
                  {w.jp}
                </div>
                <div className="wc-sub">
                  {w.kana && w.kana !== w.jp && <span lang="ja">{w.kana}</span>}
                  {w.kana && <span className="wc-romaji">{toRomaji(w.kana || w.jp)}</span>}
                </div>
              </div>
              <div className="wc-zh">{w.zh}</div>
              <div className="wc-meta">
                {w.pos && <span className="pos-chip small">{w.pos}</span>}
                {w.categories.slice(0, 2).map((id) => {
                  const name = catName.get(id);
                  return name ? (
                    <span className="cat-tag" key={id}>
                      {name}
                    </span>
                  ) : null;
                })}
                {w.categories.length > 2 && (
                  <span className="cat-tag more">+{w.categories.length - 2}</span>
                )}
                {w.masteredAt && <span className="mastered-badge">已牢记</span>}
                {w.tips && <span className="tips-dot">贴士</span>}
              </div>
            </button>
          ))}
        </div>
      )}

      {filtered.length > shown.length && (
        <button
          type="button"
          className="btn-ghost load-more"
          onClick={() => setLimit((n) => n + PAGE_SIZE)}
        >
          显示更多
        </button>
      )}

      {editor.open && (
        <WordEditor
          wordId={editor.wordId}
          onClose={() => setEditor({ open: false, wordId: null })}
        />
      )}
      {showImport && <ImportModal onClose={() => setShowImport(false)} />}
      {showCats && <CategoryManager onClose={() => setShowCats(false)} />}
    </div>
  );
}
