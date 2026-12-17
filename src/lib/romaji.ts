/**
 * 假名 → 罗马音（平成式 Hepburn 的简化版，方便初学者拼读）。
 * 规则：っ 双写后一个辅音；ん 在元音/やゆよ前加撇号；ー 延长前一个元音。
 * 特殊处理：こんにちは / こんばんは 的结尾「は」读作 wa。
 */

const HIRA: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo',
  ゔ: 'vu', ゕ: 'ka', ゖ: 'ke',
};

const DIGRAPH: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
};

const KANA_CHARS = /^[\u3041-\u309f\u30a0-\u30ffー]$/;

function toHiragana(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x30a1 && code <= 0x30f6) return String.fromCharCode(code - 0x60);
  return ch;
}

function lastVowel(s: string): string {
  for (let i = s.length - 1; i >= 0; i--) {
    if ('aeiou'.includes(s[i])) return s[i];
  }
  return '';
}

function syllableAt(chars: string[], i: number): { r: string; len: number } | null {
  const c = chars[i];
  const pair = c + (chars[i + 1] ?? '');
  if (DIGRAPH[pair]) return { r: DIGRAPH[pair], len: 2 };
  if (HIRA[c]) return { r: HIRA[c], len: 1 };
  if (/[A-Za-z0-9]/.test(c)) return { r: c.toLowerCase(), len: 1 };
  return null;
}

export function toRomaji(kana: string): string {
  if (!kana) return '';
  const normalized = kana.normalize('NFKC').trim();
  if (normalized === 'こんにちは') return 'konnichiwa';
  if (normalized === 'こんばんは') return 'konbanwa';

  const chars = Array.from(normalized)
    .filter((c) => !/\s/.test(c))
    .map((c) => (c === 'ー' ? 'ー' : toHiragana(c)));

  let out = '';
  let geminate = false;

  for (let i = 0; i < chars.length; ) {
    const c = chars[i];
    if (c === 'っ') {
      geminate = true;
      i++;
      continue;
    }
    if (c === 'ー' || c === '〜' || c === '～') {
      if (!geminate) out += lastVowel(out);
      i++;
      continue;
    }

    const syl = syllableAt(chars, i);
    if (!syl) {
      geminate = false;
      i++;
      continue;
    }

    let r = syl.r;
    if (geminate) {
      if (r.startsWith('ch')) r = `t${r}`;
      else if (r[0] && !'aeiou'.includes(r[0])) r = r[0] + r;
      geminate = false;
    }

    if (c === 'ん') {
      const next = chars[i + syl.len];
      if (next && 'あいうえおやゆよ'.includes(next)) r += "'";
    }

    out += r;
    i += syl.len;
  }

  return out;
}

export function containsKana(s: string): boolean {
  return Array.from(s).some((c) => KANA_CHARS.test(c));
}
