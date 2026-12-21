import { describe, expect, it } from 'vitest';
import packJson from '../src/data/pack.json';
import { parseImportText } from '../src/lib/importWords';
import {
  acceptedAnswers,
  advanceSession,
  answerCurrent,
  buildOptionIds,
  choiceLabel,
  countAnswered,
  countCorrect,
  countSkipped,
  finishSession,
  isBlankCorrect,
  normalizeAnswer,
  skipCurrentAsMastered,
  startSession,
} from '../src/lib/quiz';
import { toRomaji } from '../src/lib/romaji';
import {
  addWordToDraft,
  deleteCategory,
  deleteWordFromDraft,
  emptyState,
  markMastered,
  mergePack,
  removeBigWrongEntry,
  removeTempWrongEntry,
  restoreMasteredSnapshot,
  unmarkMastered,
} from '../src/lib/state';
import type { AppState, Pack, QuizDirection, Session, Word } from '../src/lib/types';

function makeWord(
  id: string,
  jp: string,
  kana: string,
  pos: string,
  zh: string,
  categories = ['cat'],
): Word {
  return { id, jp, kana, pos, zh, categories, createdAt: 0 };
}

function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function stateWith(words: Word[]): AppState {
  return {
    ...emptyState(),
    packVersion: 'test',
    words: structuredClone(words),
    categories: [{ id: 'cat', name: '测试分类', kind: 'manual', createdAt: 1 }],
  };
}

const sampleWords = [
  makeWord('w1', '猫', 'ねこ', '名词', '猫'),
  makeWord('w2', '犬', 'いぬ', '名词', '狗'),
  makeWord('w3', '本', 'ほん', '名词', '书'),
  makeWord('w4', '水', 'みず', '名词', '水'),
  makeWord('w5', '学校', 'がっこう', '名词', '学校'),
  makeWord('w6', '食べる', 'たべる', '动词2', '吃'),
  makeWord('w7', '飲む', 'のむ', '动词1', '喝'),
  makeWord('w8', '行く', 'いく', '动词1', '去'),
];

describe('假名转罗马音', () => {
  it('基本假名与长音', () => {
    expect(toRomaji('がくせい')).toBe('gakusei');
    expect(toRomaji('ありがとう')).toBe('arigatou');
    expect(toRomaji('おばあさん')).toBe('obaasan');
    expect(toRomaji('コーヒー')).toBe('koohii');
  });

  it('促音、拗音、拨音', () => {
    expect(toRomaji('がっこう')).toBe('gakkou');
    expect(toRomaji('きょう')).toBe('kyou');
    expect(toRomaji('しんぶん')).toBe('shinbun');
    expect(toRomaji('しんよう')).toBe("shin'you");
    expect(toRomaji('まっちゃ')).toBe('matcha');
    expect(toRomaji('いってらっしゃい')).toBe('itterasshai');
  });

  it('こんにちは / こんばんは 的特殊读音', () => {
    expect(toRomaji('こんにちは')).toBe('konnichiwa');
    expect(toRomaji('こんばんは')).toBe('konbanwa');
  });
});

describe('填空题判定', () => {
  const w = makeWord('w', '食べる', 'たべる', '动词2', '吃');

  it('汉字和假名都算对', () => {
    expect(isBlankCorrect('食べる', w)).toBe(true);
    expect(isBlankCorrect('たべる', w)).toBe(true);
  });

  it('只做无害规范化，不做近似纠错', () => {
    expect(isBlankCorrect('  た べ る ', w)).toBe(true);
    expect(isBlankCorrect('ﾀﾍﾞﾙ', w)).toBe(false); // 半角片假名也不算对
    expect(isBlankCorrect('taberu', w)).toBe(false); // 罗马音不算对
    expect(isBlankCorrect('たべ', w)).toBe(false);
    expect(isBlankCorrect('', w)).toBe(false);
  });

  it('规范化函数', () => {
    expect(normalizeAnswer(' ＡＢＣ ')).toBe('abc');
  });

  it('并列写法的词条接受其中任意一个', () => {
    const w = makeWord('w', 'じゃあ／では', 'じゃあ／では', '连词', '那么');
    expect(acceptedAnswers(w)).toEqual(expect.arrayContaining(['じゃあ／では', 'じゃあ', 'では']));
    expect(isBlankCorrect('じゃあ', w)).toBe(true);
    expect(isBlankCorrect('では', w)).toBe(true);
    expect(isBlankCorrect('じゃあでは', w)).toBe(false);
  });
});

describe('选择题干扰项', () => {
  it('优先本类同词性', () => {
    const state = stateWith([
      ...sampleWords,
      makeWord('x1', '高い', 'たかい', '形容词1', '高'),
      makeWord('x2', '安い', 'やすい', '形容词1', '便宜'),
    ]);
    const target = state.words[0];
    const pool = state.words.filter((w) => w.categories.includes('cat'));
    const ids = buildOptionIds(target, 'jp-zh', pool, state.words, seeded(7));
    expect(ids).not.toBeNull();
    expect(ids!.length).toBe(4);
    expect(ids).toContain(target.id);
    const posSet = new Set(ids!.map((id) => state.words.find((w) => w.id === id)!.pos));
    expect(posSet).toEqual(new Set(['名词']));
  });

  it('选项文字不重复，且不包含正确答案的重复项', () => {
    const words = [
      makeWord('t', '猫', 'ねこ', '名词', '猫'),
      makeWord('a', '子猫', 'こねこ', '名词', '猫'), // 同义，不能当干扰项
      makeWord('b', '犬', 'いぬ', '名词', '狗'),
      makeWord('c', '本', 'ほん', '名词', '书'),
      makeWord('d', '水', 'みず', '名词', '水'),
    ];
    const ids = buildOptionIds(words[0], 'jp-zh', words, words, seeded(3))!;
    const labels = ids.map((id) => {
      const w = words.find((x) => x.id === id)!;
      return choiceLabel(w, 'jp-zh');
    });
    expect(new Set(labels).size).toBe(labels.length);
    expect(ids).not.toContain('a');
    expect(ids.length).toBe(4);
  });

  it('本类不够时从全库补足', () => {
    const target = makeWord('t', '猫', 'ねこ', '名词', '猫', ['small']);
    const other = makeWord('o', '犬', 'いぬ', '名词', '狗', ['cat']);
    const pool = [target];
    const ids = buildOptionIds(target, 'zh-jp', pool, [target, other], seeded(2))!;
    expect(ids.length).toBe(2);
    expect(ids).toContain('o');
  });

  it('词库只有一个词时出不了选择题', () => {
    const only = makeWord('t', '猫', 'ねこ', '名词', '猫');
    expect(buildOptionIds(only, 'jp-zh', [only], [only], seeded())).toBeNull();
  });
});

describe('整轮刷题', () => {
  it('生成指定题数、选项正确、日→中不能填空', () => {
    const state = stateWith(sampleWords);
    const session = startSession(
      state,
      { kind: 'category', categoryId: 'cat' },
      { direction: 'jp-zh', mode: 'choice', count: 5 },
      seeded(11),
    );
    expect(session.questions.length).toBe(5);
    for (const q of session.questions) {
      expect(q.optionIds).toHaveLength(4);
      expect(q.optionIds).toContain(q.wordId);
      expect(new Set(q.optionIds).size).toBe(4);
    }
    expect(session.answers).toEqual([null, null, null, null, null]);
    expect(() =>
      startSession(
        state,
        { kind: 'category', categoryId: 'cat' },
        { direction: 'jp-zh', mode: 'blank', count: 5 },
      ),
    ).toThrow(/只支持选择题/);
  });

  it('题数多于分类词数时取全部', () => {
    const state = stateWith(sampleWords.slice(0, 3));
    const session = startSession(
      state,
      { kind: 'category', categoryId: 'cat' },
      { direction: 'zh-jp', mode: 'blank', count: 10 },
    );
    expect(session.questions.length).toBe(3);
  });

  it('空分类会给出提示', () => {
    const state = stateWith([]);
    expect(() =>
      startSession(
        state,
        { kind: 'category', categoryId: 'cat' },
        { direction: 'zh-jp', mode: 'choice', count: 5 },
      ),
    ).toThrow(/还没有单词/);
  });

  it('答错的题在收卷时进入类内临时错题本和总错题本，答对不计入', () => {
    const state = stateWith([sampleWords[5], sampleWords[6]]); // 食べる(动词)、飲む(动词)
    const draft = structuredClone(state);
    draft.session = startSession(
      draft,
      { kind: 'category', categoryId: 'cat' },
      { direction: 'zh-jp', mode: 'blank', count: 2 },
      seeded(5),
    );
    const s = draft.session!;
    // 第 0 题故意写错，第 1 题按答案写对
    const first = s.questions[0];
    const second = s.questions[1];
    answerCurrent(draft, 'ぜんぜんちがう');
    advanceSession(draft);
    const word2 = draft.words.find((w) => w.id === second.wordId)!;
    answerCurrent(draft, word2.jp);
    advanceSession(draft);

    expect(draft.session!.finished).toBe(true);
    expect(Object.keys(draft.bigWrong)).toEqual([first.wordId]);
    expect(draft.bigWrong[first.wordId].count).toBe(1);
    expect(draft.tempWrong.cat[first.wordId].count).toBe(1);
    expect(draft.tempWrong.cat[second.wordId]).toBeUndefined();
    expect(draft.bigWrong[second.wordId]).toBeUndefined();
  });

  it('错题错误次数跨轮累计', () => {
    const state = stateWith([sampleWords[0], sampleWords[1]]);
    const runRound = (wrongId: string) => {
      const draft = structuredClone(state);
      draft.session = {
        id: 's',
        scope: { kind: 'category', categoryId: 'cat' },
        config: { direction: 'zh-jp', mode: 'blank', count: 2 },
        questions: [
          { wordId: sampleWords[0].id, direction: 'zh-jp', mode: 'blank' },
          { wordId: sampleWords[1].id, direction: 'zh-jp', mode: 'blank' },
        ],
        index: 0,
        answers: [null, null],
        finished: false,
        startedAt: 0,
      };
      answerCurrent(draft, wrongId === sampleWords[0].id ? 'wrong' : '猫');
      advanceSession(draft);
      answerCurrent(draft, wrongId === sampleWords[1].id ? 'wrong' : '犬');
      advanceSession(draft);
      return draft;
    };
    const after1 = runRound('w1');
    expect(after1.tempWrong.cat.w1.count).toBe(1);
    const second = structuredClone(after1);
    second.session = {
      id: 's2',
      scope: { kind: 'category', categoryId: 'cat' },
      config: { direction: 'zh-jp', mode: 'blank', count: 2 },
      questions: [{ wordId: 'w1', direction: 'zh-jp', mode: 'blank' }],
      index: 0,
      answers: [null],
      finished: false,
      startedAt: 0,
    };
    answerCurrent(second, 'wrong');
    advanceSession(second);
    expect(second.bigWrong.w1.count).toBe(2);
    expect(second.tempWrong.cat.w1.count).toBe(2);

    // 从总错题本刷：只累计总错题本
    const big = structuredClone(second);
    big.session = {
      id: 's3',
      scope: { kind: 'bigWrong' },
      config: { direction: 'zh-jp', mode: 'blank', count: 1 },
      questions: [{ wordId: 'w1', direction: 'zh-jp', mode: 'blank' }],
      index: 0,
      answers: [null],
      finished: false,
      startedAt: 0,
    };
    answerCurrent(big, 'wrong');
    advanceSession(big);
    expect(big.bigWrong.w1.count).toBe(3);
    expect(big.tempWrong.cat.w1.count).toBe(2);
  });

  it('总错题本可以直接出题', () => {
    const state = stateWith(sampleWords);
    state.bigWrong = {
      w1: { wordId: 'w1', count: 2, lastWrongAt: 5 },
      w2: { wordId: 'w2', count: 1, lastWrongAt: 5 },
    };
    const session = startSession(
      state,
      { kind: 'bigWrong' },
      { direction: 'jp-zh', mode: 'choice', count: 'all' },
    );
    expect(session.questions.map((q) => q.wordId).sort()).toEqual(['w1', 'w2']);
    expect(session.questions[0].optionIds!.length).toBe(4);
  });

  it('临时错题本刷题使用该分类的词做干扰项', () => {
    const state = stateWith(sampleWords);
    state.tempWrong.cat = { w1: { wordId: 'w1', count: 1, lastWrongAt: 1 } };
    const session = startSession(
      state,
      { kind: 'tempWrong', categoryId: 'cat' },
      { direction: 'jp-zh', mode: 'choice', count: 'all' },
    );
    expect(session.questions.length).toBe(1);
    expect(session.questions[0].optionIds!.length).toBe(4);
    expect(session.questions[0].optionIds).toContain('w1');
  });

  it('重复调用收卷不会重复累计', () => {
    const draft = stateWith(sampleWords);
    const session: Session = {
      id: 's',
      scope: { kind: 'bigWrong' },
      config: { direction: 'zh-jp', mode: 'blank', count: 1 },
      questions: [{ wordId: 'w1', direction: 'zh-jp', mode: 'blank' }],
      index: 0,
      answers: [{ given: 'wrong', correct: false, givenLabel: 'wrong' }],
      finished: false,
      startedAt: 0,
    };
    draft.session = session;
    finishSession(draft);
    finishSession(draft);
    expect(draft.bigWrong.w1.count).toBe(1);
  });
});

describe('词库与分类', () => {
  it('教材词库包含 9 章 391 条生词', () => {
    const pack = packJson as unknown as Pack;
    expect(pack.words).toHaveLength(391);
    expect(pack.categories.map((c) => c.name)).toEqual([
      '第1章',
      '第2章',
      '第3章',
      '第4章',
      '第5章',
      '第6章',
      '第7章',
      '第8章',
      '第9章',
    ]);
    const counts = pack.categories.map(
      (c) => pack.words.filter((w) => (w.categories ?? []).includes(c.id)).length,
    );
    expect(counts).toEqual([26, 48, 40, 45, 48, 28, 41, 48, 67]);
    expect(pack.words.some((w) => w.pos === '专有名词' || w.pos === '表达')).toBe(false);
    expect(pack.words.every((w) => w.jp && w.kana && w.zh && w.pos)).toBe(true);
    expect(pack.words.every((w) => w.tips && w.tips.length > 5)).toBe(true);
    expect(new Set(pack.words.map((w) => w.id)).size).toBe(391);
    // 第 7 章动词按图片保留ます形
    const drink = pack.words.find((w) => w.kana === 'のみます');
    expect(drink).toMatchObject({ jp: '飲みます', pos: '动词1' });
  });

  it('合并内置词库：只加一次，删除的内置词不再出现', () => {
    const pack = packJson as unknown as Pack;
    const totalWords = pack.words.length;
    const totalCats = pack.categories.length;
    let state = mergePack(emptyState(), pack);
    expect(state.words).toHaveLength(totalWords);
    expect(state.categories).toHaveLength(totalCats);
    const same = mergePack(state, pack);
    expect(same).toBe(state);
    state = mergePack(state, { ...pack, version: 'v2' });
    expect(state.words).toHaveLength(totalWords);

    const target = state.words[0].id;
    deleteWordFromDraft(state, target);
    expect(state.words).toHaveLength(totalWords - 1);
    const refreshed = mergePack(state, { ...pack, version: 'v3' });
    expect(refreshed.words).toHaveLength(totalWords - 1);
    expect(refreshed.words.some((w) => w.id === target)).toBe(false);
  });

  it('词库更新时清掉不再存在的外置内置词/课程分类，保留用户数据', () => {
    const oldPack: Pack = {
      version: 'old',
      categories: [{ id: 'lesson:demo', name: '示例', kind: 'lesson', order: 0 }],
      words: [
        { id: 'demo-1', jp: 'おはよう', kana: 'おはよう', pos: '问候语', zh: '早上好', categories: ['lesson:demo'] },
        { id: 'demo-2', jp: 'こんにちは', kana: 'こんにちは', pos: '问候语', zh: '你好', categories: ['lesson:demo'] },
      ],
    };
    const newPack: Pack = {
      version: 'new',
      categories: [{ id: 'chapter:1', name: '第1章', kind: 'lesson', order: 1 }],
      words: [
        { id: 'ch1-001', jp: '学生', kana: 'がくせい', pos: '名词', zh: '学生', categories: ['chapter:1'] },
      ],
    };
    const state = mergePack(emptyState(), oldPack);
    addWordToDraft(state, { jp: '猫', kana: 'ねこ', pos: '名词', zh: '猫' });
    state.categories.push({ id: 'cat:x', name: '我的分类', kind: 'manual', createdAt: 1 });
    state.words[0].categories.push('cat:x');
    state.tempWrong['lesson:demo'] = { 'demo-1': { wordId: 'demo-1', count: 2, lastWrongAt: 1 } };
    state.bigWrong['demo-1'] = { wordId: 'demo-1', count: 2, lastWrongAt: 1 };
    state.session = {
      id: 's',
      scope: { kind: 'category', categoryId: 'lesson:demo' },
      config: { direction: 'zh-jp', mode: 'blank', count: 5 },
      questions: [{ wordId: 'demo-1', direction: 'zh-jp', mode: 'blank' }],
      index: 0,
      answers: [null],
      finished: false,
      startedAt: 0,
    };

    const next = mergePack(state, newPack);
    expect(next.words.some((w) => w.id === 'demo-1')).toBe(false);
    expect(next.words.some((w) => w.id === 'demo-2')).toBe(false);
    expect(next.categories.some((c) => c.id === 'lesson:demo')).toBe(false);
    expect(next.tempWrong['lesson:demo']).toBeUndefined();
    expect(next.bigWrong['demo-1']).toBeUndefined();
    expect(next.session).toBeNull();
    // 用户自己的词、分类和日期分类都保留
    expect(next.words.some((w) => w.jp === '猫')).toBe(true);
    expect(next.categories.some((c) => c.id === 'cat:x')).toBe(true);
    expect(next.categories.some((c) => c.id === 'chapter:1')).toBe(true);
    expect(next.words.some((w) => w.id === 'ch1-001')).toBe(true);
    expect(next.words.find((w) => w.jp === '学生')!.categories).toEqual(['chapter:1']);
  });

  it('新增用户词自动进入日期分类，并能额外归类', () => {
    const state = emptyState();
    addWordToDraft(state, { jp: '猫', kana: 'ねこ', pos: '名词', zh: '猫' }, [], new Date(2026, 11, 18));
    expect(state.words).toHaveLength(1);
    const dateCat = state.categories.find((c) => c.id === 'date:2026-12-18');
    expect(dateCat).toBeTruthy();
    expect(state.words[0].categories).toEqual(['date:2026-12-18']);

    state.categories.push({ id: 'cat:x', name: '动物', kind: 'manual', createdAt: 1 });
    addWordToDraft(state, { jp: '犬', kana: 'いぬ', pos: '名词', zh: '狗' }, ['cat:x'], new Date(2026, 11, 18));
    expect(state.words[1].categories).toContain('cat:x');
    expect(state.words[1].categories).toContain('date:2026-12-18');
  });

  it('删除词条会清理错题记录', () => {
    const state = stateWith([sampleWords[0], sampleWords[1]]);
    state.tempWrong.cat = { w1: { wordId: 'w1', count: 1, lastWrongAt: 1 } };
    state.bigWrong = { w1: { wordId: 'w1', count: 1, lastWrongAt: 1 } };
    deleteWordFromDraft(state, 'w1');
    expect(state.words.map((w) => w.id)).toEqual(['w2']);
    expect(state.tempWrong.cat).toBeUndefined();
    expect(state.bigWrong.w1).toBeUndefined();
  });

  it('删除分类不删单词；内置分类不可删除', () => {
    const state = stateWith([sampleWords[0]]);
    state.tempWrong.cat = { w1: { wordId: 'w1', count: 1, lastWrongAt: 1 } };
    state.categories.push({ id: 'lesson:1', name: '第1课', kind: 'lesson', builtin: true, createdAt: 0 });
    expect(deleteCategory(state, 'lesson:1')).toBe(false);
    expect(deleteCategory(state, 'cat')).toBe(true);
    expect(state.words).toHaveLength(1);
    expect(state.words[0].categories).toEqual([]);
    expect(state.tempWrong.cat).toBeUndefined();
  });
});

describe('批量导入文本解析', () => {
  it('支持竖线/Tab/全角竖线，跳过注释和空行', () => {
    const text = [
      '# 第1课',
      '食べる|たべる|动词2|吃',
      '飲む｜のむ｜动词1｜喝',
      '本\tほん\t名词\t书',
      '',
      '// 结束',
    ].join('\n');
    const r = parseImportText(text);
    expect(r.errors).toEqual([]);
    expect(r.entries).toEqual([
      { jp: '食べる', kana: 'たべる', pos: '动词2', zh: '吃' },
      { jp: '飲む', kana: 'のむ', pos: '动词1', zh: '喝' },
      { jp: '本', kana: 'ほん', pos: '名词', zh: '书' },
    ]);
  });

  it('支持第 5 列 tips，并报告错误行', () => {
    const r = parseImportText('猫|ねこ|名词|猫|联想记忆\n坏行\n犬|いぬ||狗');
    expect(r.entries).toHaveLength(2);
    expect(r.entries[0].tips).toBe('联想记忆');
    expect(r.entries[1].pos).toBe('');
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain('第 2 行');
  });
});

describe('已牢记与错题单条清理', () => {
  function manualSession(
    ids: string[],
    scope: Session['scope'] = { kind: 'category', categoryId: 'cat' },
  ): Session {
    return {
      id: 'manual',
      scope,
      config: { direction: 'zh-jp', mode: 'blank', count: 'all' },
      questions: ids.map((wordId) => ({ wordId, direction: 'zh-jp' as const, mode: 'blank' as const })),
      index: 0,
      answers: ids.map(() => null),
      finished: false,
      startedAt: 0,
    };
  }

  it('标记已牢记：清错题、刷题不再出现（含干扰项），撤销可恢复', () => {
    const draft = stateWith(sampleWords);
    draft.tempWrong.cat = { w1: { wordId: 'w1', count: 2, lastWrongAt: 5 } };
    draft.bigWrong = {
      w1: { wordId: 'w1', count: 2, lastWrongAt: 5 },
      w2: { wordId: 'w2', count: 1, lastWrongAt: 4 },
    };

    const snap = markMastered(draft, 'w1', 123);
    expect(snap).not.toBeNull();
    expect(draft.words.find((w) => w.id === 'w1')!.masteredAt).toBe(123);
    expect(draft.tempWrong.cat).toBeUndefined();
    expect(draft.bigWrong.w1).toBeUndefined();
    expect(draft.bigWrong.w2).toBeDefined();
    expect(markMastered(draft, 'w1')).toBeNull(); // 不会重复标记

    // 选择题：w1 既不出现在题目里，也不出现在干扰项里
    const session = startSession(
      draft,
      { kind: 'category', categoryId: 'cat' },
      { direction: 'jp-zh', mode: 'choice', count: 'all' },
      seeded(9),
    );
    expect(session.questions.some((q) => q.wordId === 'w1')).toBe(false);
    for (const q of session.questions) {
      expect(q.optionIds).not.toContain('w1');
    }

    // 撤销
    unmarkMastered(draft, 'w1');
    restoreMasteredSnapshot(draft, snap!);
    expect(draft.words.find((w) => w.id === 'w1')!.masteredAt).toBeUndefined();
    expect(draft.tempWrong.cat.w1.count).toBe(2);
    expect(draft.bigWrong.w1.count).toBe(2);
  });

  it('分类里全部已牢记时给出恢复提示', () => {
    const draft = stateWith(sampleWords.slice(0, 2));
    markMastered(draft, 'w1');
    markMastered(draft, 'w2');
    expect(() =>
      startSession(
        draft,
        { kind: 'category', categoryId: 'cat' },
        { direction: 'zh-jp', mode: 'blank', count: 5 },
      ),
    ).toThrow(/已牢记/);
  });

  it('答题前「已牢记，跳过」：不算作答不算错，并自动下一题', () => {
    const draft = stateWith(sampleWords.slice(0, 2));
    draft.tempWrong.cat = { w1: { wordId: 'w1', count: 3, lastWrongAt: 1 } };
    draft.bigWrong.w1 = { wordId: 'w1', count: 3, lastWrongAt: 1 };
    draft.session = manualSession(['w1', 'w2']);

    const snap = skipCurrentAsMastered(draft);
    expect(snap).not.toBeNull();
    expect(draft.session!.index).toBe(1);
    expect(draft.session!.answers[0]).toEqual({
      given: '',
      correct: false,
      givenLabel: '已牢记，跳过',
      skipped: true,
    });
    expect(draft.words.find((w) => w.id === 'w1')!.masteredAt).toBeTruthy();
    expect(draft.tempWrong.cat).toBeUndefined();
    expect(draft.bigWrong.w1).toBeUndefined();

    // 第二题答错后收卷：只记第二题
    answerCurrent(draft, 'ちがう');
    advanceSession(draft);
    expect(draft.session!.finished).toBe(true);
    expect(Object.keys(draft.bigWrong)).toEqual(['w2']);
    expect(draft.tempWrong.cat.w2.count).toBe(1);
    expect(countCorrect(draft.session!.answers)).toBe(0);
    expect(countAnswered(draft.session!.answers)).toBe(1);
    expect(countSkipped(draft.session!.answers)).toBe(1);

    // 撤销快照可恢复 w1 的错题记录
    unmarkMastered(draft, 'w1');
    restoreMasteredSnapshot(draft, snap!);
    expect(draft.bigWrong.w1.count).toBe(3);
    expect(draft.tempWrong.cat.w1.count).toBe(3);
  });

  it('答错后再点已牢记：收卷时不进错题本', () => {
    const draft = stateWith([sampleWords[0]]);
    draft.session = manualSession(['w1']);
    answerCurrent(draft, 'wrong');
    markMastered(draft, 'w1');
    finishSession(draft);
    expect(draft.bigWrong).toEqual({});
    expect(draft.tempWrong).toEqual({});
    expect(draft.words[0].masteredAt).toBeTruthy();
  });

  it('已牢记的词不会出现在错题本练习里', () => {
    const draft = stateWith(sampleWords.slice(0, 4));
    draft.tempWrong.cat = {
      w1: { wordId: 'w1', count: 1, lastWrongAt: 1 },
      w2: { wordId: 'w2', count: 1, lastWrongAt: 1 },
    };
    draft.bigWrong = {
      w1: { wordId: 'w1', count: 1, lastWrongAt: 1 },
      w2: { wordId: 'w2', count: 1, lastWrongAt: 1 },
    };
    draft.words[0].masteredAt = 99; // 防御性：即使错题记录残留也过滤
    const s = startSession(
      draft,
      { kind: 'tempWrong', categoryId: 'cat' },
      { direction: 'jp-zh', mode: 'choice', count: 'all' },
      seeded(1),
    );
    expect(s.questions.map((q) => q.wordId)).toEqual(['w2']);
    for (const q of s.questions) {
      expect(q.optionIds).not.toContain('w1');
    }
    const s2 = startSession(
      draft,
      { kind: 'bigWrong' },
      { direction: 'zh-jp', mode: 'blank', count: 'all' },
      seeded(1),
    );
    expect(s2.questions.map((q) => q.wordId)).toEqual(['w2']);
  });

  it('单条移出：临时本与总本互不影响，也不改已牢记状态', () => {
    const draft = stateWith([sampleWords[0]]);
    draft.tempWrong.cat = { w1: { wordId: 'w1', count: 2, lastWrongAt: 10 } };
    draft.bigWrong.w1 = { wordId: 'w1', count: 4, lastWrongAt: 11 };

    const removedTemp = removeTempWrongEntry(draft, 'cat', 'w1');
    expect(removedTemp?.count).toBe(2);
    expect(draft.tempWrong.cat).toBeUndefined();
    expect(draft.bigWrong.w1.count).toBe(4);
    expect(draft.words[0].masteredAt).toBeUndefined();

    const removedBig = removeBigWrongEntry(draft, 'w1');
    expect(removedBig?.count).toBe(4);
    expect(draft.bigWrong.w1).toBeUndefined();
    expect(draft.words[0].masteredAt).toBeUndefined();
    expect(removeBigWrongEntry(draft, 'w1')).toBeNull();
  });
});
