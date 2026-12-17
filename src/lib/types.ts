export type Word = {
  id: string;
  /** 日文写法（汉字或假名） */
  jp: string;
  /** 假名读音 */
  kana: string;
  /** 词性，例如 名词 / 动词1 / 问候语 */
  pos: string;
  /** 中文释义 */
  zh: string;
  /** AI 或人工写的记忆小贴士 */
  tips?: string;
  /** 所属分类 id（可以同时属于多个） */
  categories: string[];
  /** 是否来自内置词库 */
  builtin?: boolean;
  /** 用户是否编辑过内置词条（编辑过的内容不会被词库更新覆盖） */
  edited?: boolean;
  /** 已牢记的时间戳；标记后所有分类刷题都不再出这个词 */
  masteredAt?: number;
  createdAt: number;
};

export type CategoryKind = 'lesson' | 'manual' | 'date';

export type Category = {
  id: string;
  name: string;
  kind: CategoryKind;
  /** 内置课程分类：不可删除、不可改名 */
  builtin?: boolean;
  createdAt: number;
  order?: number;
};

export type WrongEntry = {
  wordId: string;
  count: number;
  lastWrongAt: number;
};

export type QuizDirection = 'jp-zh' | 'zh-jp';
export type QuizMode = 'choice' | 'blank';

export type QuizScope =
  | { kind: 'category'; categoryId: string }
  | { kind: 'tempWrong'; categoryId: string }
  | { kind: 'bigWrong' };

export type QuizConfig = {
  direction: QuizDirection;
  mode: QuizMode;
  count: number | 'all';
};

export type Question = {
  wordId: string;
  direction: QuizDirection;
  mode: QuizMode;
  /** 选择题的选项（词条 id，已打乱） */
  optionIds?: string[];
};

export type AnswerRecord = {
  /** 选择题存所选词条 id；填空题存输入原文 */
  given: string;
  correct: boolean;
  /** 展示用：所选选项文字或输入原文 */
  givenLabel: string;
  /** 答题前点了「已牢记，跳过」：不算作答、不算错，也不进错题本 */
  skipped?: boolean;
};

export type Session = {
  id: string;
  scope: QuizScope;
  config: QuizConfig;
  questions: Question[];
  index: number;
  answers: (AnswerRecord | null)[];
  finished: boolean;
  startedAt: number;
};

export type Settings = {
  sound: boolean;
  /** 界面动效开关（关掉或系统“减弱动态效果”时，动画静止） */
  motion: boolean;
};

export type AppState = {
  version: 1;
  packVersion: string;
  words: Word[];
  categories: Category[];
  /** 用户删除过的内置词条，防止更新词库时重新出现 */
  deletedPackIds: string[];
  /** 类内临时错题本：categoryId -> wordId -> 记录 */
  tempWrong: Record<string, Record<string, WrongEntry>>;
  /** 类外总错题本：wordId -> 记录 */
  bigWrong: Record<string, WrongEntry>;
  settings: Settings;
  session: Session | null;
};

export type PackWord = {
  id: string;
  jp: string;
  kana: string;
  pos: string;
  zh: string;
  tips?: string;
  categories?: string[];
};

export type PackCategory = {
  id: string;
  name: string;
  kind: CategoryKind;
  order?: number;
};

export type Pack = {
  version: string;
  categories: PackCategory[];
  words: PackWord[];
};
