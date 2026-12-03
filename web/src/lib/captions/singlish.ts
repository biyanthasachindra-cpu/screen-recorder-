// Singlish → Sinhala transliterator (ISO 15919-inspired, pragmatic).
// Used by the caption editor so creators can type captions without a Sinhala keyboard.
// Rule order matters: longest match wins; e/o-class vowels are pre-posed in Sinhala script.

const ZWJ = '\u200D';

// Independent (standalone) vowels
const VOWELS_STANDALONE: Record<string, string> = {
  aa: 'ආ', aee: 'ඈ', ae: 'ඇ', ii: 'ඊ', ee: 'ඒ', ai: 'ඓ', oo: 'ඕ', au: 'ඖ',
  a: 'අ', i: 'ඉ', u: 'උ', e: 'එ', o: 'ඔ', uu: 'ඌ', ri: 'ඍ',
};

// Dependent vowel signs. `pre` signs are written BEFORE the consonant.
const VOWEL_SIGNS: Record<string, { sign: string; pre?: boolean }> = {
  aa: { sign: 'ා' },
  ae: { sign: 'ැ' },
  aee: { sign: 'ෑ' },
  i: { sign: 'ි' },
  ii: { sign: 'ී' },
  u: { sign: 'ු' },
  uu: { sign: 'ූ' },
  ri: { sign: 'ෘ' },
  e: { sign: 'ෙ', pre: true },
  ee: { sign: 'ේ', pre: true },
  ai: { sign: 'ෛ', pre: true },
  o: { sign: 'ො', pre: true },
  oo: { sign: 'ෝ', pre: true },
  au: { sign: 'ෞ', pre: true },
  a: { sign: '' },
};

// Consonants (digraphs first). Base = consonant with inherent /a/.
const CONSONANTS: Record<string, string> = {
  ngh: 'ඞ්ඝ', ng: 'ංග',
  kh: 'ඛ', gh: 'ඝ', zh: 'ඣ', ch: 'ච', jh: 'ඣ', sh: 'ශ', shh: 'ෂ', Sh: 'ෂ',
  Th: 'ඨ', Dh: 'ඪ', th: 'ථ', dh: 'ධ', ph: 'ඵ', bh: 'භ', tt: 'ට', dd: 'ඩ', nn: 'ණ',
  k: 'ක', g: 'ග', c: 'ච', j: 'ජ', T: 'ට', D: 'ඩ', N: 'ණ',
  t: 'ත', d: 'ද', n: 'න', p: 'ප', b: 'බ', m: 'ම',
  y: 'ය', r: 'ර', l: 'ල', v: 'ව', w: 'ව', s: 'ස', h: 'හ', L: 'ළ', f: 'ෆ',
  R: 'ර්',
};

// Hand-built phrase/word dictionary for very common caption vocabulary
const WORD_DICTIONARY: Record<string, string> = {
  api: 'අපි', ape: 'අපේ', mage: 'මගේ', oyaa: 'ඔයා', oyage: 'ඔයාගේ', oyalata: 'ඔයාලට',
  mama: 'මම', apiyata: 'අපිට', eka: 'එක', ehema: 'එහෙම', ehe: 'එහෙ', meken: 'මේකෙන්',
  den: 'දැන්', karamu: 'කරමු', katha: 'කතා', kathaa: 'කතා', kataa: 'කතා', karanne: 'කරන්නේ', oyata: 'ඔයාට', mata: 'මට', ganna: 'ගන්න', hithala: 'හිතලා', vunama: 'වුනාම', ekai: 'එකයි', denne: 'දෙන්නේ', thamai: 'තමයි',
  kohomada: 'කොහොමද', kohoma: 'කොහොම', mokakda: 'මොකක්ද', mokak: 'මොකක්', monawada: 'මොනවාද',
  ayubowan: 'ආයුබෝවන්', subha: 'සුභ', udasanak: 'උදෑසනක්', dhewasak: 'දෙයක්', kiyala: 'කියලා',
  kiyanna: 'කියන්න', kiyanne: 'කියන්නේ', saha: 'සහ', habai: 'හැබැයි', passe: 'පස්සේ',
  issarahata: 'ඉස්සරහට', issera: 'ඉස්සර', dan: 'දැන්', dawasak: 'දවසක්', sinhala: 'සිංහල',
  english: 'ඉංග්‍රීසි', baashawa: 'භාෂාව', baasa: 'භාෂා', video: 'වීඩියෝ', channel: 'චැනල්',
  subscribe: 'සබ්ස්ක්‍රයිබ්', like: 'ලයික්', share: 'ෂෙයාර්', comment: 'කමෙන්ට්', follow: 'ෆලෝ',
  friends: 'ෆ්‍රෙන්ඩ්ස්', okkoma: 'ඔක්කොම', podi: 'පොඩි', loku: 'ලොකු', lassana: 'ලස්සන',
  istuti: 'ස්තූතියි', sthuthi: 'ස්තූතියි', nandri: 'නන්ද්රි', bohoma: 'බොහොම', bohomaistuti: 'බොහොම ස්තූතියි',
  hari: 'හරි', niyamai: 'නියමයි', hodai: 'හොඳයි', honda: 'හොඳ', nehe: 'නැහැ', ne: 'නේ',
  puluwan: 'පුළුවන්', bari: 'බැහැ', one: 'ඕන', ona: 'ඕන', epa: 'එපා', enna: 'එන්න',
  yamu: 'යමු', yanna: 'යන්න', ennam: 'එන්නම්', inne: 'ඉන්නේ', thiyen: 'තියෙන්',
  thiyannawa: 'තියෙනවා', karan: 'කරන්', karanna: 'කරන්න', hadala: 'හදලා', balamu: 'බලමු',
  balan: 'බලන්', balanna: 'බලන්න', ahala: 'අහලා', gana: 'ගැන', widihata: 'විදිහට',
  sinhalawat: 'සිංහලෙන්', englishen: 'ඉංග්‍රීසියෙන්', mix: 'මිශ්‍ර', captions: 'කැප්ෂන්',
  ai: 'ඒඅයි', technology: 'ටෙක්නොලොජි', sri: 'ශ්‍රී', lankawa: 'ලංකාව', colombo: 'කොළඹ',
  machang: 'මචං', anney: 'අනේ', ane: 'අනේ', samahifen: 'සමාවෙන්න', sama: 'සමාව',
};

const SINGLE_CHAR_VOWELS = Object.keys(VOWEL_SIGNS).sort((a, b) => b.length - a.length);
const CONS_KEYS = Object.keys(CONSONANTS).sort((a, b) => b.length - a.length);

function matchAny(word: string, i: number, keys: string[]): string | null {
  for (const k of keys) {
    if (word.startsWith(k, i)) return k;
  }
  return null;
}

function transliterateWord(raw: string): string {
  const lower = raw.toLowerCase();
  if (WORD_DICTIONARY[lower]) return WORD_DICTIONARY[lower];

  let out = '';
  let i = 0;
  const n = lower.length;
  let lastWasConsonant = false;

  while (i < n) {
    // 1) Try consonant digraph/single
    const cToken = matchAny(lower, i, CONS_KEYS);
    if (cToken) {
      const base = CONSONANTS[cToken];
      const afterIdx = i + cToken.length;
      const vToken = matchAny(lower, afterIdx, SINGLE_CHAR_VOWELS);

      // word-final bare consonant → virama
      if (!vToken) {
        const atEnd = afterIdx >= n;
        const nextIsConsonant = !atEnd && matchAny(lower, afterIdx, CONS_KEYS) !== null;
        if (atEnd) {
          if (cToken === 'n' || cToken === 'ng') { out += 'ං'; }
          else if (cToken === 'h') { out += ''; }
          else out += base + '්';
          i = afterIdx;
          lastWasConsonant = false;
          continue;
        }
        if (nextIsConsonant) {
          const nextC = matchAny(lower, afterIdx, CONS_KEYS)!;
          if (['r', 'y', 'l', 'v', 'w'].includes(nextC)) {
            out += base + '්' + ZWJ;
          } else {
            out += base + '්';
          }
          i = afterIdx;
          lastWasConsonant = false;
          continue;
        }
        // followed by a vowel we couldn't match (shouldn't happen) — emit with virama
        out += base + '්';
        i = afterIdx;
        lastWasConsonant = false;
        continue;
      }

      const v = VOWEL_SIGNS[vToken];
      if (v.pre) {
        out += v.sign + base;
      } else {
        out += base + v.sign;
      }
      i = afterIdx + vToken.length;
      lastWasConsonant = false;
      continue;
    }

    // 2) Standalone vowel
    const sToken = matchAny(lower, i, Object.keys(VOWELS_STANDALONE).sort((a, b) => b.length - a.length));
    if (sToken) {
      out += VOWELS_STANDALONE[sToken];
      i += sToken.length;
      lastWasConsonant = false;
      continue;
    }

    // 3) Anusvara for stray 'n' before consonant (e.g. "sinhala" → si + ං + ha… handled via nh/ng map)
    const ch = lower[i];
    if (ch === 'n' && i + 1 < n && (lower[i + 1] === 'h')) { out += 'ං'; i += 1; continue; }
    if (ch === 'm' && i + 1 < n && 'pbmf'.includes(lower[i + 1])) { out += 'ං'; i += 1; continue; }

    // 4) Pass through anything else (digits, punctuation)
    out += raw[i];
    i += 1;
    lastWasConsonant = false;
  }

  return out;
}

export function singlishToSinhala(input: string): string {
  if (!input.trim()) return '';
  // Convert word by word, keeping spaces/punctuation
  return input
    .split(/(\s+)/)
    .map((piece) => (/\s+/.test(piece) ? piece : transliterateWord(piece)))
    .join('');
}

export function looksLikeSinhala(text: string): boolean {
  return /[඀-෿]/.test(text);
}

export function looksLikeSinglish(text: string): boolean {
  // Heuristic: latin text with common romanized-sinhala tokens
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = tokens.filter((t) => t in WORD_DICTIONARY).length;
  return tokens.length > 0 && hits / tokens.length > 0.25;
}
