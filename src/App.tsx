import { useCallback, useEffect, useRef, useState } from 'react';
import packJson from './data/pack.json';
import { AppContext, type View } from './context';
import { loadState, saveState } from './lib/db';
import { emptyState, mergePack } from './lib/state';
import type { AppState, Pack } from './lib/types';
import { BottomNav } from './components/BottomNav';
import { HomePage } from './pages/HomePage';
import { QuizPage } from './pages/QuizPage';
import { ResultPage } from './pages/ResultPage';
import { SettingsPage } from './pages/SettingsPage';
import { WordsPage } from './pages/WordsPage';
import { WrongBookPage } from './pages/WrongBookPage';

const PACK = packJson as unknown as Pack;

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<View>('home');
  const [warning, setWarning] = useState('');
  const [toast, setToast] = useState<{ id: number; message: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const loadedRef = useRef(false);

  const onSaveError = useCallback((err: unknown) => {
    console.error('save state failed', err);
    setWarning('保存到本机失败，请到「设置」里导出备份。');
  }, []);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    (async () => {
      let saved: AppState | null = null;
      try {
        saved = await loadState();
      } catch (err) {
        console.warn('load state failed', err);
        setWarning('本地存储不可用，这次的数据不会保存，请及时导出备份。');
      }
      const base: AppState = saved
        ? {
            ...emptyState(),
            ...saved,
            settings: { ...emptyState().settings, ...(saved.settings ?? {}) },
          }
        : emptyState();
      const merged = mergePack(base, PACK);
      stateRef.current = merged;
      setState(merged);
      saveState(merged).catch(onSaveError);
    })();
  }, [onSaveError]);

  useEffect(() => {
    const flush = () => {
      if (stateRef.current) {
        saveState(stateRef.current).catch(() => {
          // 页面关闭时只能尽力而为
        });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  const mutate = useCallback(
    (fn: (draft: AppState) => void) => {
      const prev = stateRef.current;
      if (!prev) return;
      const draft = structuredClone(prev);
      fn(draft);
      stateRef.current = draft;
      setState(draft);
      saveState(draft).catch(onSaveError);
    },
    [onSaveError],
  );

  const replaceState = useCallback(
    (next: AppState) => {
      stateRef.current = next;
      setState(next);
      saveState(next).catch(onSaveError);
    },
    [onSaveError],
  );

  const navigate = useCallback((v: View) => setView(v), []);

  // 把“动效开关 + 系统减弱动态效果”落到 <html data-motion>，CSS 据此关闭所有动画
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      const on = Boolean(state?.settings.motion) && !mq.matches;
      document.documentElement.dataset.motion = on ? 'on' : 'off';
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [state?.settings.motion]);

  const notify = useCallback((message: string, undo?: () => void) => {
    const id = Date.now() + Math.random();
    setToast({ id, message, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((t) => (t?.id === id ? null : t));
    }, 5000);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  if (!state) {
    return (
      <div className="splash">
        <div className="splash-icon">あ</div>
        <p>加载中…</p>
      </div>
    );
  }

  const session = state.session;
  let content;
  if (session) {
    content = session.finished ? <ResultPage /> : <QuizPage />;
  } else if (view === 'words') {
    content = <WordsPage />;
  } else if (view === 'wrong') {
    content = <WrongBookPage />;
  } else if (view === 'settings') {
    content = <SettingsPage />;
  } else {
    content = <HomePage />;
  }

  return (
    <AppContext.Provider value={{ state, mutate, replaceState, notify, view, navigate }}>
      <div className="app-shell">
        {warning && (
          <div className="app-warning" role="alert">
            {warning}
          </div>
        )}
        {content}
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            <span>{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                className="toast-undo"
                onClick={() => {
                  const fn = toast.undo;
                  if (toastTimer.current) window.clearTimeout(toastTimer.current);
                  setToast(null);
                  fn?.();
                }}
              >
                撤销
              </button>
            )}
          </div>
        )}
        {!session && <BottomNav />}
      </div>
    </AppContext.Provider>
  );
}
