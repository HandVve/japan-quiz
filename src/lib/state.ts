import type { AppState, Category, Pack, Word, WrongEntry } from './types';

export function emptyState(): AppState {
  return {
    version: 1,
    packVersion: '',
    words: [],
    categories: [],
    deletedPackIds: [],
    tempWrong: {},
    bigWrong: {},
    settings: { sound: true, motion: true },
    session: null,
  };
}

/** 把内置词库合并进本地状态。删除过的内置词不会重新出现。 */
export function mergePack(state: AppState, pack: Pack): AppState {
  if (state.packVersion === pack.version) return state;
  const next = structuredClone(state);
  next.packVersion = pack.version;

  // 新版本词库不再包含的内置词/内置课程分类，从本地清掉。
  // 用户自己添加的词、自己建的分类、以及日期分类都保留。
  const packWordIds = new Set(pack.words.map((w) => w.id));
  const packCategoryIds = new Set(pack.categories.map((c) => c.id));
  const removedPackWords = new Set(
    next.words.filter((w) => w.builtin && !packWordIds.has(w.id)).map((w) => w.id),
  );
  const removedPackCategories = new Set(
    next.categories.filter((c) => c.builtin && !packCategoryIds.has(c.id)).map((c) => c.id),
  );

  if (removedPackWords.size > 0) {
    next.words = next.words.filter((w) => !removedPackWords.has(w.id));
    for (const catId of Object.keys(next.tempWrong)) {
      for (const id of removedPackWords) delete next.tempWrong[catId][id];
      if (Object.keys(next.tempWrong[catId]).length === 0) delete next.tempWrong[catId];
    }
    for (const id of removedPackWords) delete next.bigWrong[id];
  }
  if (removedPackCategories.size > 0) {
    next.categories = next.categories.filter((c) => !removedPackCategories.has(c.id));
    for (const w of next.words) {
      w.categories = w.categories.filter((c) => !removedPackCategories.has(c));
    }
    for (const id of removedPackCategories) delete next.tempWrong[id];
  }
  if (next.session) {
    const scope = next.session.scope;
    const scopeGone =
      scope.kind !== 'bigWrong' && removedPackCategories.has(scope.categoryId);
    const questionGone = next.session.questions.some((q) => removedPackWords.has(q.wordId));
    if (scopeGone || questionGone) next.session = null;
  }

  for (const pc of pack.categories) {
    if (!next.categories.some((c) => c.id === pc.id)) {
      next.categories.push({
        id: pc.id,
        name: pc.name,
        kind: pc.kind,
        builtin: true,
        createdAt: 0,
        order: pc.order,
      });
    }
  }

  const deleted = new Set(next.deletedPackIds);
  const index = new Map(next.words.map((w, i) => [w.id, i]));

  for (const pw of pack.words) {
    if (deleted.has(pw.id)) continue;
    const packCats = pw.categories ?? [];
    const at = index.get(pw.id);
    if (at === undefined) {
      next.words.push({
        id: pw.id,
        jp: pw.jp,
        kana: pw.kana,
        pos: pw.pos,
        zh: pw.zh,
        tips: pw.tips,
        categories: [...packCats],
        builtin: true,
        createdAt: 0,
      });
      index.set(pw.id, next.words.length - 1);
    } else {
      const ex = next.words[at];
      const categories = Array.from(new Set([...ex.categories, ...packCats]));
      if (ex.edited) {
        next.words[at] = { ...ex, categories, tips: ex.tips ?? pw.tips };
      } else {
        next.words[at] = {
          ...ex,
          jp: pw.jp,
          kana: pw.kana,
          pos: pw.pos,
          zh: pw.zh,
          tips: pw.tips ?? ex.tips,
          categories,
          builtin: true,
        };
      }
    }
  }

  return next;
}

export function sortCategories(cats: Category[]): Category[] {
  const rank: Record<Category['kind'], number> = { lesson: 0, date: 1, manual: 2 };
  return [...cats].sort((a, b) => {
    if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
    if (a.kind === 'lesson') return (a.order ?? 999) - (b.order ?? 999);
    return b.createdAt - a.createdAt;
  });
}

/** 给“今天新加的词”准备日期分类，返回分类 id */
export function ensureDateCategory(draft: AppState, date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const id = `date:${y}-${m}-${d}`;
  if (!draft.categories.some((c) => c.id === id)) {
    const sameYear = y === new Date().getFullYear();
    draft.categories.push({
      id,
      name: sameYear ? `${Number(m)}月${Number(d)}日` : `${y}年${Number(m)}月${Number(d)}日`,
      kind: 'date',
      createdAt: date.getTime(),
    });
  }
  return id;
}

export type WordInput = {
  jp: string;
  kana: string;
  pos: string;
  zh: string;
  tips?: string;
};

/** 新增用户词条：自动归入当天日期分类，并加上 extraCategoryIds */
export function addWordToDraft(
  draft: AppState,
  input: WordInput,
  extraCategoryIds: string[] = [],
  date = new Date(),
): Word {
  const dateId = ensureDateCategory(draft, date);
  const known = new Set(draft.categories.map((c) => c.id));
  const categories = Array.from(new Set([dateId, ...extraCategoryIds.filter((c) => known.has(c))]));
  const word: Word = {
    id: `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    jp: input.jp.trim(),
    kana: input.kana.trim(),
    pos: input.pos.trim(),
    zh: input.zh.trim(),
    tips: input.tips?.trim() || undefined,
    categories,
    createdAt: Date.now(),
  };
  draft.words.push(word);
  return word;
}

export function updateWordInDraft(
  draft: AppState,
  id: string,
  patch: Partial<Pick<Word, 'jp' | 'kana' | 'pos' | 'zh' | 'tips' | 'categories'>>,
): void {
  const w = draft.words.find((x) => x.id === id);
  if (!w) return;
  Object.assign(w, patch);
  if (patch.categories) w.categories = Array.from(new Set(patch.categories));
  if (patch.tips !== undefined && !patch.tips.trim()) delete w.tips;
  if (w.builtin) w.edited = true;
}

export function deleteWordFromDraft(draft: AppState, id: string): void {
  const word = draft.words.find((w) => w.id === id);
  if (!word) return;
  draft.words = draft.words.filter((w) => w.id !== id);
  if (word.builtin && !draft.deletedPackIds.includes(id)) draft.deletedPackIds.push(id);
  for (const catId of Object.keys(draft.tempWrong)) {
    delete draft.tempWrong[catId][id];
    if (Object.keys(draft.tempWrong[catId]).length === 0) delete draft.tempWrong[catId];
  }
  delete draft.bigWrong[id];
  if (draft.session?.questions.some((q) => q.wordId === id)) draft.session = null;
}

export function createCategory(draft: AppState, name: string): Category {
  const cat: Category = {
    id: `cat:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    kind: 'manual',
    createdAt: Date.now(),
  };
  draft.categories.push(cat);
  return cat;
}

export function renameCategory(draft: AppState, id: string, name: string): boolean {
  const cat = draft.categories.find((c) => c.id === id);
  if (!cat || cat.builtin) return false;
  cat.name = name.trim();
  return true;
}

export function deleteCategory(draft: AppState, id: string): boolean {
  const cat = draft.categories.find((c) => c.id === id);
  if (!cat || cat.builtin) return false;
  draft.categories = draft.categories.filter((c) => c.id !== id);
  for (const w of draft.words) {
    w.categories = w.categories.filter((c) => c !== id);
  }
  delete draft.tempWrong[id];
  if (draft.session && draft.session.scope.kind !== 'bigWrong' && draft.session.scope.categoryId === id) {
    draft.session = null;
  }
  return true;
}

export function wordsInCategory(state: AppState, categoryId: string): Word[] {
  return state.words.filter((w) => w.categories.includes(categoryId));
}

/* ---------- 已牢记 & 错题单条移出 ---------- */

/** 标记已牢记时被清掉的错题记录，用于撤销时恢复 */
export type MasteredSnapshot = {
  wordId: string;
  temp: { categoryId: string; entry: WrongEntry }[];
  big?: WrongEntry;
};

/**
 * 标记「已牢记」：全局生效。
 * 副作用：从所有分类的临时错题本和总错题本里删掉这个词。
 * 返回被删掉的错题记录快照，可用于撤销；已牢记过的词返回 null。
 */
export function markMastered(draft: AppState, wordId: string, now = Date.now()): MasteredSnapshot | null {
  const word = draft.words.find((w) => w.id === wordId);
  if (!word || word.masteredAt) return null;

  const temp: MasteredSnapshot['temp'] = [];
  for (const [categoryId, map] of Object.entries(draft.tempWrong)) {
    const entry = map[wordId];
    if (!entry) continue;
    temp.push({ categoryId, entry });
    delete map[wordId];
    if (Object.keys(map).length === 0) delete draft.tempWrong[categoryId];
  }
  const big = draft.bigWrong[wordId];
  if (big) delete draft.bigWrong[wordId];

  word.masteredAt = now;
  return { wordId, temp, big };
}

export function unmarkMastered(draft: AppState, wordId: string): void {
  const word = draft.words.find((w) => w.id === wordId);
  if (word) delete word.masteredAt;
}

/** 撤销「已牢记」时，把之前清掉的错题记录放回去（不覆盖后来产生的新记录） */
export function restoreMasteredSnapshot(draft: AppState, snap: MasteredSnapshot): void {
  const word = draft.words.find((w) => w.id === snap.wordId);
  if (!word) return;
  for (const { categoryId, entry } of snap.temp) {
    if (!draft.categories.some((c) => c.id === categoryId)) continue;
    draft.tempWrong[categoryId] ??= {};
    if (!draft.tempWrong[categoryId][entry.wordId]) {
      draft.tempWrong[categoryId][entry.wordId] = entry;
    }
  }
  if (snap.big && !draft.bigWrong[snap.big.wordId]) {
    draft.bigWrong[snap.big.wordId] = snap.big;
  }
}

/** 只从某个分类的临时错题本移出一条记录（不影响单词、总错题本和其他分类） */
export function removeTempWrongEntry(
  draft: AppState,
  categoryId: string,
  wordId: string,
): WrongEntry | null {
  const map = draft.tempWrong[categoryId];
  const entry = map?.[wordId];
  if (!entry) return null;
  delete map[wordId];
  if (Object.keys(map).length === 0) delete draft.tempWrong[categoryId];
  return entry;
}

/** 只从总错题本移出一条记录（不影响各分类的临时错题本） */
export function removeBigWrongEntry(draft: AppState, wordId: string): WrongEntry | null {
  const entry = draft.bigWrong[wordId];
  if (!entry) return null;
  delete draft.bigWrong[wordId];
  return entry;
}
