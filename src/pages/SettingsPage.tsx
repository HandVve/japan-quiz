import { useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../context';
import { emptyState } from '../lib/state';
import type { AppState } from '../lib/types';

export function SettingsPage() {
  const { state, mutate, replaceState } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');

  const total = state.words.length;
  const masteredTotal = state.words.filter((w) => w.masteredAt).length;
  const tipsCount = state.words.filter((w) => w.tips).length;
  const tempTotal = Object.values(state.tempWrong).reduce(
    (n, m) => n + Object.keys(m).length,
    0,
  );
  const bigTotal = Object.keys(state.bigWrong).length;

  const exportBackup = () => {
    const payload = { app: 'japan-quiz', exportedAt: new Date().toISOString(), state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `japanese-quiz-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg('备份文件已生成。请把它存到「文件」或 iCloud，换设备/清缓存后可以导入。');
  };

  const importBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { state?: AppState } | AppState;
      const raw = (parsed as { state?: AppState }).state ?? (parsed as AppState);
      if (!raw || !Array.isArray(raw.words) || !Array.isArray(raw.categories)) {
        throw new Error('不是本应用的备份文件');
      }
      if (
        !window.confirm(
          `导入备份会用备份里的内容覆盖当前所有词库、分类、错题和设置（${raw.words.length} 个词）。\n确定继续吗？`,
        )
      ) {
        return;
      }
      const next: AppState = {
        ...emptyState(),
        ...raw,
        settings: { ...emptyState().settings, ...(raw.settings ?? {}) },
        session: null,
      };
      replaceState(next);
      setMsg('备份已导入。');
    } catch (err) {
      setMsg(`导入失败：${err instanceof Error ? err.message : '文件读不了'}`);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">せってい</p>
          <h1>设置</h1>
        </div>
      </header>

      <section className="card">
        <h2 className="card-title">答题体验</h2>
        <label className="switch-row">
          <div>
            <strong>答题音效</strong>
            <p>答对时的一个轻提示音；答错不发声。</p>
          </div>
          <input
            type="checkbox"
            className="switch"
            checked={state.settings.sound}
            onChange={(e) => {
              const v = e.target.checked;
              mutate((d) => {
                d.settings.sound = v;
              });
            }}
          />
        </label>
        <label className="switch-row">
          <div>
            <strong>界面动效</strong>
            <p>换题、答题反馈、结算和暹罗猫小助手的动作；关掉或系统开启「减弱动态效果」时自动静止。</p>
          </div>
          <input
            type="checkbox"
            className="switch"
            checked={state.settings.motion}
            onChange={(e) => {
              const v = e.target.checked;
              mutate((d) => {
                d.settings.motion = v;
              });
            }}
          />
        </label>
      </section>

      <section className="card">
        <h2 className="card-title">我的数据</h2>
        <div className="kv-row">
          <span>词库</span>
          <span>{total} 个词</span>
        </div>
        <div className="kv-row">
          <span>已牢记</span>
          <span>{masteredTotal} 个词</span>
        </div>
        <div className="kv-row">
          <span>临时错题</span>
          <span>{tempTotal} 条（按分类）</span>
        </div>
        <div className="kv-row">
          <span>总错题</span>
          <span>{bigTotal} 条</span>
        </div>
        <p className="hint">
          词库、分类、错题和设置都保存在这台设备的浏览器本地，不会上传到任何服务器。换设备、清理网站数据或删除主屏幕图标会丢失数据，建议偶尔导出备份。
        </p>
        <div className="actions-row">
          <button type="button" className="btn-primary" onClick={exportBackup}>
            导出备份
          </button>
          <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>
            导入备份
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={importBackup}
          />
        </div>
        {msg && <p className="hint settings-msg">{msg}</p>}
      </section>

      <section className="card">
        <h2 className="card-title">AI 功能</h2>
        <div className="kv-row">
          <span>记忆小贴士（AI tips）</span>
          <span>
            {tipsCount} / {total} 个词已缓存
          </span>
        </div>
        <p className="hint">
          tips 随词库提前生成并缓存，不联网也能看；答题答错时会在答案解析下方显示。错题本总结暂时是占位，等总结方式定了再接。
        </p>
        <div className="ai-placeholder small">
          <div className="ai-badge">AI</div>
          <div className="ai-placeholder-text">
            <strong>错题本 AI 总结</strong>
            <p>占位中，之后再接入。</p>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">在 iPhone 上使用</h2>
        <ol className="steps">
          <li>用 Safari 打开这个网页（不要在微信里直接打开）。</li>
          <li>点底部「分享」按钮，选择「添加到主屏幕」。</li>
          <li>以后从主屏幕的图标进入，联网打开一次之后断网也能刷题。</li>
        </ol>
        <p className="hint">
          主屏幕 App 和 Safari 标签页的本地数据可能不互通，建议先安装到主屏幕，再开始录入或导入词库。
        </p>
      </section>

      <p className="app-version">日语刷题 · 0.1.0 · 本地数据版</p>
    </div>
  );
}
