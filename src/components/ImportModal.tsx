import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { parseImportText } from '../lib/importWords';
import { addWordToDraft, sortCategories } from '../lib/state';

export function ImportModal({ onClose }: { onClose: () => void }) {
  const { state, mutate } = useApp();
  const [text, setText] = useState('');
  const [extraCat, setExtraCat] = useState('');
  const [error, setError] = useState('');

  const parsed = useMemo(() => parseImportText(text), [text]);
  const existingKeys = useMemo(
    () => new Set(state.words.map((w) => `${w.jp}\u0001${w.kana}`)),
    [state.words],
  );
  const duplicateCount = parsed.entries.filter((e) =>
    existingKeys.has(`${e.jp}\u0001${e.kana}`),
  ).length;
  const newCount = parsed.entries.length - duplicateCount;
  const cats = sortCategories(state.categories);

  const doImport = () => {
    if (parsed.entries.length === 0) {
      setError('没有可导入的有效词条');
      return;
    }
    const entries = parsed.entries.filter((e) => !existingKeys.has(`${e.jp}\u0001${e.kana}`));
    mutate((d) => {
      const extra = extraCat ? [extraCat] : [];
      for (const e of entries) {
        if (d.words.some((w) => w.jp === e.jp && w.kana === e.kana)) continue;
        addWordToDraft(d, e, extra);
      }
    });
    window.alert(`已导入 ${newCount} 条词条${duplicateCount ? `，跳过 ${duplicateCount} 条重复` : ''}。`);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="批量导入"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>批量导入</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <p className="hint">
            每行一条，用竖线 <code>|</code> 分隔四列：<br />
            <code>日文写法|假名|词性|中文释义</code>
            <br />
            例：<code>食べる|たべる|动词2|吃</code>
            <br />
            第 5 列可选，写记忆小贴士；空行和以 # 开头的行会忽略。导入的词会自动归入今天的日期分类。
          </p>
          <textarea
            className="import-textarea"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            rows={9}
            placeholder={'日文写法|假名|词性|中文释义\ne.g. 食べる|たべる|动词2|吃'}
            spellCheck={false}
          />
          <div className="field">
            <label htmlFor="import-extra-cat">同时归入分类（可选）</label>
            <select
              id="import-extra-cat"
              value={extraCat}
              onChange={(e) => setExtraCat(e.target.value)}
            >
              <option value="">不额外归类（只进今天的日期分类）</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {text.trim() && (
            <div className="import-summary">
              <span>有效 {parsed.entries.length} 条</span>
              {duplicateCount > 0 && <span>重复跳过 {duplicateCount} 条</span>}
              {parsed.errors.length > 0 && (
                <span className="bad">有 {parsed.errors.length} 行有问题</span>
              )}
            </div>
          )}
          {parsed.errors.length > 0 && (
            <ul className="import-errors">
              {parsed.errors.slice(0, 5).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
              {parsed.errors.length > 5 && <li>…还有 {parsed.errors.length - 5} 行</li>}
            </ul>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={parsed.entries.length === 0}
              onClick={doImport}
            >
              导入 {newCount} 条
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
