#!/usr/bin/env node
/**
 * 给词库批量生成 AI 记忆小贴士（tips），写回 src/data/pack.json。
 *
 * 用法（在 japan 目录下）：
 *   node scripts/gen_tips.mjs                # 只补还没有 tips 的词
 *   node scripts/gen_tips.mjs --limit 20     # 本次最多生成 20 条（先试水）
 *   node scripts/gen_tips.mjs --refresh      # 已有的 tips 也重新生成
 *   node scripts/gen_tips.mjs --dry-run      # 只统计和打印，不请求 API
 *
 * API Key 读取顺序：
 *   1. 环境变量 DEEPSEEK_API_KEY
 *   2. 文件 japan/.secrets/deepseek_key.txt（第一行，整行就是 key）
 * 这个文件已经在 .gitignore 里，不会进 Git，也不会被打包进前端。
 *
 * 说明：默认关闭“思考模式”（DeepSeek 默认是开启的），否则输出 token 会多很多。
 * 空闲时段价格是高峰时段的一半，建议在晚上/周末跑。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK_PATH = path.join(ROOT, 'src', 'data', 'pack.json');
const KEY_PATH = path.join(ROOT, '.secrets', 'deepseek_key.txt');

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const getArg = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

const MODEL = getArg('--model') || 'deepseek-flash';
const LIMIT = Number(getArg('--limit') || '0') || Infinity;
const REFRESH = hasFlag('--refresh');
const DRY_RUN = hasFlag('--dry-run');
const CONCURRENCY = Math.min(8, Math.max(1, Number(getArg('--concurrency') || '3')));
const API_URL = 'https://api.deepseek.com/chat/completions';
const MAX_OUTPUT = 260;

const SYSTEM_PROMPT = `你是一位耐心的日语入门老师，为一个学日语的中国学生写单词「记忆小贴士」。
只输出一条小贴士，不要标题、不要列表、不要 Markdown，不超过 90 个汉字。
可以灵活使用：联想、谐音、拆词/字源、容易混淆的词对比、一个简短例句（附中文翻译）等。
要求具体、自然、真的能帮助记忆；不要复述题目格式；不要编造读音或语法；不确定时宁可用更稳妥的提示。
如果这个词组是寒暄/固定表达，优先说明它的使用场合。`;

function readKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim();
  if (fs.existsSync(KEY_PATH)) {
    const text = fs.readFileSync(KEY_PATH, 'utf8').replace(/^\uFEFF/, '').trim();
    if (text) return text.split(/\r?\n/)[0].trim();
  }
  return '';
}

function writePack(pack) {
  const tmp = `${PACK_PATH}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(pack, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, PACK_PATH);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateTip(word, apiKey) {
  const userPrompt = [
    `日文：${word.jp}`,
    `假名：${word.kana}`,
    `词性：${word.pos || '（未标）'}`,
    `中文释义：${word.zh}`,
    '请写一条记忆小贴士。',
  ].join('\n');

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      thinking: { type: 'disabled' },
      temperature: 0.7,
      max_tokens: MAX_OUTPUT,
      stream: false,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`HTTP ${res.status} ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text = (data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('返回了空内容');
  const cleaned = text.replace(/^[「『"“]/, '').replace(/[」』"”]$/, '').replace(/\s+/g, ' ').trim();
  return { tip: cleaned.slice(0, 180), usage: data.usage || {} };
}

function isPeakNow(d = new Date()) {
  const day = d.getDay();
  if (day === 0 || day === 6) return false;
  const minutes = d.getHours() * 60 + d.getMinutes();
  return (
    (minutes >= 9 * 60 && minutes < 12 * 60) ||
    (minutes >= 14 * 60 && minutes < 18 * 60)
  );
}

function estimateCost(usage) {
  // deepseek-flash 官方价格（元 / 百万 tokens），高峰是空闲的 2 倍
  const peak = isPeakNow();
  const inMiss = Number(usage.prompt_cache_miss_tokens ?? usage.prompt_tokens ?? 0);
  const inHit = Number(usage.prompt_cache_hit_tokens ?? 0);
  const out = Number(usage.completion_tokens ?? 0);
  const mult = peak ? 2 : 1;
  return {
    peak,
    cost:
      (inMiss * 1 * mult + inHit * 0.02 * mult + out * 4 * mult) / 1_000_000,
  };
}

async function main() {
  if (!fs.existsSync(PACK_PATH)) {
    console.error(`找不到词库文件：${PACK_PATH}`);
    process.exit(1);
  }
  const pack = JSON.parse(fs.readFileSync(PACK_PATH, 'utf8'));
  const words = pack.words || [];
  const todo = words.filter((w) => REFRESH || !w.tips || !String(w.tips).trim()).slice(0, LIMIT);

  console.log(`词库：${words.length} 条；待生成 tips：${todo.length} 条；模型：${MODEL}`);
  console.log(`并发：${CONCURRENCY}；${REFRESH ? '会覆盖已有的 tips' : '只补空缺'}；思考模式：关闭`);
  if (DRY_RUN) {
    console.log('dry-run，不发送请求。前几条待处理：');
    for (const w of todo.slice(0, 10)) console.log(`  - ${w.jp}（${w.kana}）${w.zh}`);
    return;
  }
  if (todo.length === 0) {
    console.log('没有需要生成的词条。');
    return;
  }

  const apiKey = readKey();
  if (!apiKey) {
    console.error('缺少 API Key：请设置环境变量 DEEPSEEK_API_KEY，或写入 .secrets/deepseek_key.txt');
    process.exit(1);
  }

  let cursor = 0;
  let ok = 0;
  let failed = 0;
  let spent = 0;
  let inTokens = 0;
  let outTokens = 0;
  const failures = [];

  const worker = async () => {
    while (cursor < todo.length) {
      const word = todo[cursor++];
      let lastError = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const { tip, usage } = await generateTip(word, apiKey);
          word.tips = tip;
          ok += 1;
          inTokens += Number(usage.prompt_tokens || 0);
          outTokens += Number(usage.completion_tokens || 0);
          const est = estimateCost(usage);
          spent += est.cost;
          writePack(pack);
          console.log(
            `[${ok + failed}/${todo.length}] ${word.jp} → ${tip.slice(0, 42)}${tip.length > 42 ? '…' : ''}（约 ¥${est.cost.toFixed(5)}）`,
          );
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (err?.status === 401 || err?.status === 403) {
            console.error('API Key 无效或没有权限，停止。');
            process.exit(1);
          }
          if (err?.status === 429 || (err?.status >= 500 && err?.status < 600)) {
            await sleep(1200 * attempt * attempt);
            continue;
          }
          break;
        }
      }
      if (lastError) {
        failed += 1;
        failures.push({ word: word.jp, error: String(lastError.message || lastError) });
        console.warn(`[失败] ${word.jp}：${lastError.message || lastError}`);
      }
      // 轻微错峰，避免不必要的突发并发
      await sleep(120);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  console.log('----------------------------------------');
  console.log(`完成：成功 ${ok}，失败 ${failed}；输入 ${inTokens} tokens，输出 ${outTokens} tokens`);
  console.log(`本次估算费用约 ¥${spent.toFixed(4)}（按请求时刻所在时段价格估算）`);
  console.log(`词库现在有 ${words.filter((w) => w.tips).length} / ${words.length} 条带 tips`);
  if (failures.length) {
    console.log('失败列表：');
    for (const f of failures) console.log(`  - ${f.word}: ${f.error}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
