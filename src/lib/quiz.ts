import { markMastered, type MasteredSnapshot } from './state';
import type {
  AnswerRecord,
  AppState,
  Question,
  QuizConfig,
  QuizDirection,
  QuizScope,
  Session,
  Word,
  WrongEntry,
} from './types';

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function displayJp(w: Word): string {
  return w.jp || w.kana;
}

export function questionPrompt(w: Word, direction: QuizDirection): string {
  return direction === 'jp-zh' ? displayJp(w) : w.zh;
}

/** 选择题选项上显示的文字 */
export function choiceLabel(w: Word, direction: QuizDirection): string {
  return direction === 'jp-zh' ? w.zh : displayJp(w);
}

/**
 * 填空题接受哪些写法：汉字写法和假名写法都算对，其余严格按词库。
 * 词条本身带并列写法（如「じゃあ／では」）时，任意一个并列写法也算对。
 */
export function acceptedAnswers(w: Word): string[] {
  const raw = [w.jp, w.kana].map((s) => (s ?? '').trim()).filter(Boolean);
  const out = new Set<string>();
  for (const s of raw) {
    out.add(s);
    if (/[\/／]/.test(s)) {
      for (const part of s.split(/[\/／]/)) {
        const t = part.trim();
        if (t) out.add(t);
      }
    }
  }
  return Array.from(out);
}

/** 只做无害的规范化：全角/半角统一、去空白、忽略英文大小写；不做任何近似纠错 */
export function normalizeAnswer(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

export function isBlankCorrect(input: string, w: Word): boolean {
  const n = normalizeAnswer(input);
  if (!n) return false;
  return acceptedAnswers(w).some((a) => normalizeAnswer(a) === n);
}

/**
 * 选干扰项。优先级：
 * 本类同词性 → 本类其他 → 全库同词性 → 全库其他。
 * 同一个选项文字不重复，避免出现两个看起来一样的选项。
 */
export function buildOptionIds(
  target: Word,
  direction: QuizDirection,
  primaryPool: Word[],
  fallbackPool: Word[],
  rng: () => number = Math.random,
): string[] | null {
  const need = 3;
  const labelOf = (w: Word) => choiceLabel(w, direction);
  const targetLabel = labelOf(target);
  const seenIds = new Set([target.id]);
  const seenLabels = new Set([targetLabel]);

  const tiers = [
    primaryPool.filter((w) => w.pos === target.pos),
    primaryPool.filter((w) => w.pos !== target.pos),
    fallbackPool.filter((w) => w.pos === target.pos),
    fallbackPool.filter((w) => w.pos !== target.pos),
  ].map((tier) => shuffle(tier, rng));

  const picked: Word[] = [];
  for (const tier of tiers) {
    for (const w of tier) {
      if (picked.length >= need) break;
      if (seenIds.has(w.id)) continue;
      const label = labelOf(w);
      if (!label || seenLabels.has(label)) continue;
      seenIds.add(w.id);
      seenLabels.add(label);
      picked.push(w);
    }
    if (picked.length >= need) break;
  }

  if (picked.length === 0) return null;
  return shuffle([target, ...picked], rng).map((w) => w.id);
}

export function startSession(
  state: AppState,
  scope: QuizScope,
  config: QuizConfig,
  rng: () => number = Math.random,
): Session {
  if (config.mode === 'blank' && config.direction === 'jp-zh') {
    throw new Error('日 → 中只支持选择题，换成选择题或「中 → 日」试试。');
  }

  // 已牢记的词不参与任何出题（包括作为干扰项）
  const activeWords = state.words.filter((w) => !w.masteredAt);
  const wordMap = new Map(activeWords.map((w) => [w.id, w]));
  let scopeWords: Word[];
  let primaryPool: Word[];

  if (scope.kind === 'category') {
    const allInCategory = state.words.filter((w) => w.categories.includes(scope.categoryId));
    scopeWords = allInCategory.filter((w) => !w.masteredAt);
    if (scopeWords.length === 0) {
      throw new Error(
        allInCategory.length > 0
          ? '这个分类里的词都已经标记为已牢记了，可以在词库的「已牢记」里恢复。'
          : '这个分类里还没有单词，先去添加或导入一些吧。',
      );
    }
    primaryPool = scopeWords;
  } else if (scope.kind === 'tempWrong') {
    const ids = Object.keys(state.tempWrong[scope.categoryId] ?? {});
    scopeWords = ids.map((id) => wordMap.get(id)).filter((w): w is Word => Boolean(w));
    if (scopeWords.length === 0) throw new Error('这个分类的临时错题本还是空的。');
    primaryPool = activeWords.filter((w) => w.categories.includes(scope.categoryId));
  } else {
    scopeWords = Object.keys(state.bigWrong)
      .map((id) => wordMap.get(id))
      .filter((w): w is Word => Boolean(w));
    if (scopeWords.length === 0) throw new Error('总错题本还是空的。');
    primaryPool = activeWords;
  }

  const fallbackPool = activeWords;
  let picked = shuffle(scopeWords, rng);
  if (config.count !== 'all') {
    const n = Math.max(1, Math.floor(config.count));
    picked = picked.slice(0, n);
  }

  const questions: Question[] = picked.map((word) => {
    if (config.mode === 'choice') {
      const optionIds = buildOptionIds(word, config.direction, primaryPool, fallbackPool, rng);
      if (!optionIds) {
        throw new Error('词库里的词太少，暂时出不了选择题。换成填空，或者多准备几个词吧。');
      }
      return { wordId: word.id, direction: config.direction, mode: config.mode, optionIds };
    }
    return { wordId: word.id, direction: config.direction, mode: config.mode };
  });

  return {
    id: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    scope,
    config,
    questions,
    index: 0,
    answers: questions.map(() => null),
    finished: false,
    startedAt: Date.now(),
  };
}

export function answerCurrent(draft: AppState, given: string): void {
  const s = draft.session;
  if (!s || s.finished) return;
  const q = s.questions[s.index];
  if (!q || s.answers[s.index]) return;

  const word = draft.words.find((w) => w.id === q.wordId);
  if (!word) {
    s.answers[s.index] = { given, correct: false, givenLabel: '词条已不存在' };
    return;
  }

  if (q.mode === 'choice') {
    const givenWord = draft.words.find((w) => w.id === given);
    s.answers[s.index] = {
      given,
      correct: given === q.wordId,
      givenLabel: givenWord ? choiceLabel(givenWord, q.direction) : '',
    };
  } else {
    const text = given.trim();
    s.answers[s.index] = {
      given: text,
      correct: isBlankCorrect(text, word),
      givenLabel: text || '（空）',
    };
  }
}

/**
 * 答题前点「已牢记，跳过」：当前题记为 skipped（不算答、不算错），
 * 词条全局标记为已牢记、清掉相关错题记录，并自动进入下一题。
 * 返回被清掉的错题记录快照，可用于撤销「已牢记」。
 */
export function skipCurrentAsMastered(draft: AppState): MasteredSnapshot | null {
  const s = draft.session;
  if (!s || s.finished) return null;
  const q = s.questions[s.index];
  if (!q || s.answers[s.index]) return null;

  const snapshot = markMastered(draft, q.wordId);
  s.answers[s.index] = { given: '', correct: false, givenLabel: '已牢记，跳过', skipped: true };
  advanceSession(draft);
  return snapshot;
}

export function advanceSession(draft: AppState): void {
  const s = draft.session;
  if (!s || s.finished) return;
  if (!s.answers[s.index]) return;
  if (s.index < s.questions.length - 1) {
    s.index += 1;
    return;
  }
  finishSession(draft);
}

/** 把本轮错题记入临时错题本（按分类）和总错题本。只在收卷时调用一次。 */
export function finishSession(draft: AppState): void {
  const s = draft.session;
  if (!s || s.finished) return;
  s.finished = true;

  const now = Date.now();
  const tempCat = s.scope.kind === 'bigWrong' ? null : s.scope.categoryId;

  const bump = (map: Record<string, WrongEntry>, wordId: string) => {
    const entry = map[wordId];
    if (entry) {
      entry.count += 1;
      entry.lastWrongAt = now;
    } else {
      map[wordId] = { wordId, count: 1, lastWrongAt: now };
    }
  };

  s.questions.forEach((q, i) => {
    const a = s.answers[i];
    if (!a || a.correct || a.skipped) return;
    const word = draft.words.find((w) => w.id === q.wordId);
    // 删掉的词、或答完后又被标为已牢记的词，都不进错题本
    if (!word || word.masteredAt) return;
    bump(draft.bigWrong, q.wordId);
    if (tempCat) {
      draft.tempWrong[tempCat] ??= {};
      bump(draft.tempWrong[tempCat], q.wordId);
    }
  });
}

/** 作答且未被跳过的题数（已牢记跳过的不算） */
export function countAnswered(answers: (AnswerRecord | null)[]): number {
  return answers.filter((a) => a && !a.skipped).length;
}

export function countSkipped(answers: (AnswerRecord | null)[]): number {
  return answers.filter((a) => a?.skipped).length;
}

export function countCorrect(answers: (AnswerRecord | null)[]): number {
  return answers.filter((a) => a?.correct).length;
}

export function trailingCombo(answers: (AnswerRecord | null)[], index: number): number {
  let n = 0;
  for (let i = index; i >= 0; i--) {
    if (answers[i]?.correct) n += 1;
    else break;
  }
  return n;
}
