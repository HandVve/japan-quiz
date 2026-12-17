import { useState } from 'react';
import { useApp } from '../context';
import {
  createCategory,
  deleteCategory,
  renameCategory,
  sortCategories,
  wordsInCategory,
} from '../lib/state';

const KIND_LABEL: Record<string, string> = {
  lesson: '内置课程',
  date: '日期',
  manual: '自建',
};

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const { state, mutate } = useApp();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const cats = sortCategories(state.categories);

  const add = () => {
    const n = name.trim();
    if (!n) {
      setError('先写一个分类名');
      return;
    }
    if (state.categories.some((c) => c.name === n)) {
      setError('已经有同名分类了');
      return;
    }
    mutate((d) => {
      createCategory(d, n);
    });
    setName('');
    setError('');
  };

  const rename = (id: string, oldName: string) => {
    const n = window.prompt('新的分类名称', oldName)?.trim();
    if (!n || n === oldName) return;
    if (state.categories.some((c) => c.name === n && c.id !== id)) {
      window.alert('已经有同名分类了');
      return;
    }
    mutate((d) => {
      renameCategory(d, id, n);
    });
  };

  const remove = (id: string, catName: string) => {
    if (
      !window.confirm(
        `删除分类「${catName}」？\n分类里的单词不会被删除，只是不再属于这个分类。`,
      )
    ) {
      return;
    }
    mutate((d) => {
      deleteCategory(d, id);
    });
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="管理分类"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>管理分类</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <div className="inline-add">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="新建分类，例如：动词、易混词"
              onKeyDown={(e) => {
                if (e.key === 'Enter') add();
              }}
            />
            <button type="button" className="btn-primary" onClick={add}>
              新建
            </button>
          </div>
          {error && <p className="form-error">{error}</p>}
          <p className="hint">
            新录入的词会自动归入当天的日期分类；一个词可以同时属于多个分类。内置课程分类不能删除或改名。
          </p>
          <div className="cat-manage-list">
            {cats.length === 0 && <p className="empty-line">还没有分类。</p>}
            {cats.map((c) => {
              const count = wordsInCategory(state, c.id).length;
              return (
                <div className="cat-manage-row" key={c.id}>
                  <div className="cat-manage-info">
                    <span className={`cat-kind ${c.kind}`}>{KIND_LABEL[c.kind]}</span>
                    <span className="cat-manage-name">{c.name}</span>
                    <span className="cat-manage-count">{count} 词</span>
                  </div>
                  {c.builtin ? (
                    <span className="cat-lock" title="内置分类">
                      内置
                    </span>
                  ) : (
                    <div className="cat-manage-actions">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => rename(c.id, c.name)}
                      >
                        改名
                      </button>
                      <button
                        type="button"
                        className="link-btn danger"
                        onClick={() => remove(c.id, c.name)}
                      >
                        删除
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
