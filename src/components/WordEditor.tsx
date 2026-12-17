import { useState, type FormEvent } from 'react';
import { useApp } from '../context';
import {
  addWordToDraft,
  deleteWordFromDraft,
  markMastered,
  sortCategories,
  unmarkMastered,
  updateWordInDraft,
} from '../lib/state';

const POS_OPTIONS = [
  '名词',
  '动词1',
  '动词2',
  '动词3',
  '形容词1',
  '形容词2',
  '副词',
  '代词',
  '连词',
  '感叹词',
  '量词',
  '问候语',
  '其他',
];

export function WordEditor({ wordId, onClose }: { wordId: string | null; onClose: () => void }) {
  const { state, mutate } = useApp();
  const existing = wordId ? state.words.find((w) => w.id === wordId) : undefined;

  const [jp, setJp] = useState(existing?.jp ?? '');
  const [kana, setKana] = useState(existing?.kana ?? '');
  const [pos, setPos] = useState(existing?.pos ?? '');
  const [zh, setZh] = useState(existing?.zh ?? '');
  const [tips, setTips] = useState(existing?.tips ?? '');
  const [cats, setCats] = useState<string[]>(existing?.categories ?? []);
  const [mastered, setMastered] = useState<boolean>(Boolean(existing?.masteredAt));
  const [newCat, setNewCat] = useState('');
  const [error, setError] = useState('');

  const catsSorted = sortCategories(state.categories);

  const toggleCat = (id: string) => {
    setCats((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const addCategoryInline = () => {
    const n = newCat.trim();
    if (!n) return;
    const dup = state.categories.find((c) => c.name === n);
    if (dup) {
      setCats((prev) => (prev.includes(dup.id) ? prev : [...prev, dup.id]));
      setNewCat('');
      return;
    }
    const newId = `cat:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    mutate((d) => {
      d.categories.push({
        id: newId,
        name: n,
        kind: 'manual',
        createdAt: Date.now(),
      });
    });
    setCats((prev) => [...prev, newId]);
    setNewCat('');
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const vJp = jp.trim();
    const vKana = kana.trim();
    const vZh = zh.trim();
    if (!vJp) return setError('请填写日文写法');
    if (!vKana) return setError('请填写假名读音（如果本身就是假名，填一样的即可）');
    if (!vZh) return setError('请填写中文释义');

    if (existing) {
      mutate((d) => {
        updateWordInDraft(d, existing.id, {
          jp: vJp,
          kana: vKana,
          pos: pos.trim(),
          zh: vZh,
          tips: tips.trim(),
          categories: cats,
        });
        if (mastered && !existing.masteredAt) markMastered(d, existing.id);
        if (!mastered && existing.masteredAt) unmarkMastered(d, existing.id);
      });
    } else {
      mutate((d) => {
        addWordToDraft(d, { jp: vJp, kana: vKana, pos: pos.trim(), zh: vZh, tips: tips.trim() }, cats);
      });
    }
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    if (!window.confirm(`删除「${existing.jp}」？这条词的错题记录也会一起删除。`)) return;
    mutate((d) => {
      deleteWordFromDraft(d, existing.id);
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={existing ? '编辑词汇' : '添加词汇'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>{existing ? '编辑词汇' : '添加词汇'}</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose}>
            ✕
          </button>
        </div>
        <form className="sheet-body" onSubmit={save}>
          {existing?.builtin && (
            <p className="hint">
              这是内置词条。可以直接修改（修改后不会被词库更新覆盖），也可以删除。
            </p>
          )}
          <div className="field">
            <label htmlFor="we-jp">日文写法</label>
            <input
              id="we-jp"
              type="text"
              value={jp}
              onChange={(e) => setJp(e.target.value)}
              placeholder="例如：食べる"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              lang="ja"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="we-kana">假名读音</label>
            <input
              id="we-kana"
              type="text"
              value={kana}
              onChange={(e) => setKana(e.target.value)}
              placeholder="例如：たべる（本身就是假名时填一样的）"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              lang="ja"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="we-pos">词性</label>
            <input
              id="we-pos"
              type="text"
              list="pos-options"
              value={pos}
              onChange={(e) => setPos(e.target.value)}
              placeholder="例如：动词2"
            />
            <datalist id="pos-options">
              {POS_OPTIONS.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="we-zh">中文释义</label>
            <input
              id="we-zh"
              type="text"
              value={zh}
              onChange={(e) => setZh(e.target.value)}
              placeholder="例如：吃"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="we-tips">记忆小贴士（可选）</label>
            <textarea
              id="we-tips"
              value={tips}
              onChange={(e) => setTips(e.target.value)}
              rows={2}
              placeholder="可以留空，之后由 AI 或自己补充"
            />
          </div>
          <div className="field">
            <label>所属分类</label>
            <div className="cat-checks">
              {catsSorted.map((c) => (
                <label key={c.id} className={`cat-check ${cats.includes(c.id) ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={cats.includes(c.id)}
                    onChange={() => toggleCat(c.id)}
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
            <div className="inline-add small">
              <input
                type="text"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder="新建分类并勾选"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCategoryInline();
                  }
                }}
              />
              <button type="button" className="btn-ghost" onClick={addCategoryInline}>
                新建
              </button>
            </div>
            {!existing && (
              <p className="hint">新录入的词会自动归入今天的日期分类，还可以在上面的分类里多选。</p>
            )}
          </div>
          {existing && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={mastered}
                onChange={(e) => setMastered(e.target.checked)}
              />
              <span>
                <strong>已牢记</strong>
                <small>所有分类刷题时跳过这个词，并清掉它的错题记录；取消勾选即可恢复学习。</small>
              </span>
            </label>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="sheet-actions">
            {existing && (
              <button type="button" className="btn-ghost danger-text" onClick={remove}>
                删除
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
