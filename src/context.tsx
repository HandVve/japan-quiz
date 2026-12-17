import { createContext, useContext } from 'react';
import type { AppState } from './lib/types';

export type View = 'home' | 'words' | 'wrong' | 'settings';

export type AppCtxValue = {
  state: AppState;
  /** 提供一份草稿，随便改；React 状态和本地保存会自动处理 */
  mutate: (fn: (draft: AppState) => void) => void;
  replaceState: (next: AppState) => void;
  /** 底部轻提示；传 undo 时显示「撤销」按钮 */
  notify: (message: string, undo?: () => void) => void;
  view: View;
  navigate: (v: View) => void;
};

export const AppContext = createContext<AppCtxValue | null>(null);

export function useApp(): AppCtxValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppContext missing');
  return ctx;
}
