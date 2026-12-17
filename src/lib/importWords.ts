export type ImportEntry = {
  jp: string;
  kana: string;
  pos: string;
  zh: string;
  tips?: string;
};

export type ImportResult = {
  entries: ImportEntry[];
  errors: string[];
};

/**
 * 解析批量导入文本。每行一条，列用 | 或 ｜ 或 Tab 分隔：
 *   日文写法|假名|词性|中文释义[|记忆小贴士]
 * 空行、以 # 或 // 开头的行会被忽略。
 */
export function parseImportText(text: string): ImportResult {
  const entries: ImportEntry[] = [];
  const errors: string[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) return;
    const parts = line.split(/\s*[|｜\t]\s*/).map((s) => s.trim());
    if (parts.length < 4) {
      errors.push(`第 ${idx + 1} 行：需要 4 列（日文|假名|词性|中文）`);
      return;
    }
    const [jp, kana, pos, zh, ...rest] = parts;
    if (!jp || !kana || !zh) {
      errors.push(`第 ${idx + 1} 行：日文、假名、中文不能为空`);
      return;
    }
    entries.push({
      jp,
      kana,
      pos,
      zh,
      ...(rest.length ? { tips: rest.join(' | ') } : {}),
    });
  });

  return { entries, errors };
}
