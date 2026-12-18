#!/usr/bin/env node
/**
 * Re-rank example words in public/data/kanji-db.json from AnchorI dictionary.
 * Never invents readings/meanings — only uses dictionary rows with Russian glosses.
 *
 * Usage:
 *   node scripts/refresh-examples.mjs
 *   DICT_ROOT=C:/Users/322he/tmp/jlpt-kanji-dictionary node scripts/refresh-examples.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DB_PATH = path.join(ROOT, 'public', 'data', 'kanji-db.json')
const DICT_ROOT =
  process.env.DICT_ROOT ||
  path.join('C:', 'Users', '322he', 'tmp', 'jlpt-kanji-dictionary')

const DICT_PARTS = [
  'dictionary_part_1.json',
  'dictionary_part_2.json',
  'dictionary_part_3.json',
  'dictionary_part_4.json',
].map((name) => path.join(DICT_ROOT, name))

/** Textbook-common compounds used only as a ranking boost when found in the dictionary. */
const TEXTBOOK_BOOST = new Set([
  '一人',
  '二人',
  '三人',
  '日本人',
  '日本',
  '本日',
  '今日',
  '明日',
  '昨日',
  '毎日',
  '一日',
  '一月',
  '一年',
  '今月',
  '今月',
  '来年',
  '去年',
  '大きい',
  '小さい',
  '多い',
  '少ない',
  '高い',
  '安い',
  '新しい',
  '古い',
  '早い',
  '遅い',
  '近い',
  '遠い',
  '強い',
  '弱い',
  '上手',
  '下手',
  '先生',
  '学生',
  '学校',
  '大学',
  '中学',
  '小学校',
  '高校',
  '会社',
  '電車',
  '地下鉄',
  '飛行機',
  '自動車',
  '自転車',
  '電話',
  '新聞',
  '映画',
  '音楽',
  '家族',
  '両親',
  '兄弟',
  '姉妹',
  '友達',
  '時間',
  '月曜日',
  '火曜日',
  '水曜日',
  '木曜日',
  '金曜日',
  '土曜日',
  '日曜日',
  '先週',
  '来週',
  '今週',
  '午前',
  '午後',
  '名前',
  '番号',
  '円',
  '千円',
  '万円',
  '入口',
  '出口',
  '上手い',
  '食べ物',
  '飲み物',
  '買い物',
  '見物',
  '着物',
  '仕事',
  '休む',
  '休み',
  '見る',
  '見える',
  '見せる',
  '行く',
  '来る',
  '帰る',
  '食べる',
  '飲む',
  '読む',
  '書く',
  '聞く',
  '話す',
  '買う',
  '売る',
  '待つ',
  '持つ',
  '使う',
  '作る',
  '分かる',
  '思う',
  '知る',
  '教える',
  '習う',
  '始める',
  '終わる',
  '立つ',
  '座る',
  '歩く',
  '走る',
  '泳ぐ',
  '遊ぶ',
  '働く',
  '生きる',
  '生まれる',
  '山',
  '川',
  '水',
  '火',
  '木',
  '金',
  '土',
  '空',
  '海',
  '雨',
  '雪',
  '風',
  '花',
  '草',
  '犬',
  '猫',
  '鳥',
  '魚',
  '肉',
  '米',
  '茶',
  '酒',
  '父',
  '母',
  '兄',
  '姉',
  '弟',
  '妹',
  '男',
  '女',
  '子',
  '子供',
  '人',
  '男の人',
  '女の人',
  '外国人',
  '中国',
  '韓国',
  '英語',
  '日本語',
  '漢字',
  '言葉',
  '意味',
  '問題',
  '質問',
  '答える',
  '元気',
  '病気',
  '病院',
  '医者',
  '薬',
  '口',
  '目',
  '耳',
  '手',
  '足',
  '頭',
  '心',
  '体',
  '力',
  '声',
  '色',
  '白い',
  '黒い',
  '赤い',
  '青い',
  '黄色い',
  '明るい',
  '暗い',
  '寒い',
  '暑い',
  '温かい',
  '冷たい',
  '便利',
  '不便',
  '大切',
  '大丈夫',
  '有名',
  '静か',
  '賑やか',
  'きれい',
  '好き',
  '嫌い',
  '同じ',
  '違う',
  '必要',
  '特別',
  '最初',
  '最後',
  '全部',
  '部分',
  '世界',
  '社会',
  '政治',
  '経済',
  '文化',
  '歴史',
  '科学',
  '技術',
  '経験',
  '予定',
  '約束',
  '準備',
  '練習',
  '試験',
  '結果',
  '理由',
  '方法',
  '場合',
  '機会',
  '場所',
  '住所',
  '地図',
  '写真',
  '手紙',
  '葉書',
  '荷物',
  '旅行',
  '観光',
  'ホテル',
  '空港',
  '駅',
  '道',
  '橋',
  '建物',
  '部屋',
  '窓',
  'ドア',
  '机',
  '椅子',
  'ベッド',
  '台所',
  '冷蔵庫',
  '電気',
  'ガス',
  '水道',
  'お金',
  '財布',
  '切符',
  '切符売り場',
  '予約',
  '注文',
  '会計',
  '店員',
  '客',
  '店',
  '本屋',
  '食堂',
  'レストラン',
  '喫茶店',
  '銀行',
  '郵便局',
  '図書館',
  '美術館',
  '公園',
  '神社',
  'お寺',
  '城',
  '島',
  '村',
  '町',
  '市',
  '県',
  '国',
  '首都',
  '東京',
  '大阪',
  '京都',
  '北海道',
  '九州',
  '四国',
  '本州',
])

function isKanjiChar(ch) {
  const cp = ch.codePointAt(0)
  return cp >= 0x2e80
}

function pickMeaningRu(glossaryRu) {
  if (!Array.isArray(glossaryRu)) return ''
  for (const raw of glossaryRu) {
    if (typeof raw !== 'string') continue
    let s = raw.replace(/^\d+\)\s*/, '').trim()
    if (!s || !/[а-яё]/i.test(s)) continue
    if (/^\(см\.\)/i.test(s)) continue
    if (/^:\s*\{/.test(s)) continue
    s = s.replace(/^\(кн\.\)\s*/i, '').trim()
    // Prefer the first clause for UI brevity, keep source accuracy.
    const short = s.split(';')[0].trim()
    if (short.length >= 2) return short
  }
  // Last resort: first Russian-looking gloss even if cross-ref-ish
  for (const raw of glossaryRu) {
    if (typeof raw !== 'string') continue
    const s = raw.replace(/^\d+\)\s*/, '').trim()
    if (/[а-яё]/i.test(s) && !/^\(см\.\)/i.test(s)) return s.split(';')[0].trim()
  }
  return ''
}

function hasExampleSentence(glossaryEn) {
  if (!Array.isArray(glossaryEn)) return false
  return glossaryEn.some((x) => typeof x === 'string' && /[\u3040-\u30ff\u4e00-\u9fff]/.test(x) && x.length > 8)
}

function normalizeReading(r) {
  return String(r || '')
    .replace(/[-.]/g, '')
    .replace(/！/g, '')
    .trim()
}

function scoreCandidate(row, targetChar, jlptSet, onReadings = [], kunReadings = []) {
  const word = row.word
  const chars = [...word]
  const len = chars.length
  const kanjiChars = chars.filter(isKanjiChar)
  const kanaChars = chars.filter((ch) => /[\u3040-\u30ff]/.test(ch))
  const kanjiCount = kanjiChars.length
  let score = 0

  if (TEXTBOOK_BOOST.has(word)) score += 200

  // Length / shape: textbook compounds and okurigana adjectives/verbs
  if (kanjiCount === 1 && kanaChars.length >= 1 && len <= 5) score += 125
  else if (kanjiCount === 2 && len <= 4) score += 110
  else if (kanjiCount === 1 && len === 1) score += 100
  else if (kanjiCount === 1 && len <= 4) score += 95
  else if (kanjiCount === 3 && len <= 5) score += 55
  else if (len <= 5) score += 25
  else score -= (len - 5) * 12

  if (kanjiCount >= 4) score -= 50

  if (word.startsWith(targetChar)) score += 28
  else if (word.includes(targetChar)) score += 8

  const allInJlpt = kanjiChars.every((ch) => jlptSet.has(ch))
  if (allInJlpt) score += 45
  else {
    const foreign = kanjiChars.filter((ch) => !jlptSet.has(ch)).length
    score -= foreign * 25
  }

  // Prefer readings that match this kanji's on/kun (from KANJIDIC-derived meta).
  const reading = normalizeReading(row.reading)
  const kunNorm = kunReadings.map(normalizeReading).filter(Boolean)
  const onNorm = onReadings.map(normalizeReading).filter(Boolean)
  if (reading && kunNorm.some((k) => reading === k || reading.startsWith(k) || k.startsWith(reading))) {
    score += 55
  } else if (reading && onNorm.some((o) => reading === o || reading.startsWith(o))) {
    score += 30
  }

  if (/^\(см\.\)/i.test(row.meaningRu) || /см\.\s*\)/i.test(row.meaningRu)) score -= 120
  if (/【/.test(row.meaningRu)) score -= 25
  // Demote place/person dictionary senses that are weak textbook examples.
  if (/\(преф|префектур|\(г\.\)|город[ае]?\)/i.test(row.meaningRu)) score -= 90
  if (/счётный суф/i.test(row.meaningRu)) score -= 40
  if (row.meaningRu.length > 48) score -= 15
  else if (row.meaningRu.length <= 24) score += 12

  if (row.hasSentence) score += 35

  const readingLen = [...(row.reading || '')].length
  if (readingLen > 0 && readingLen <= 6) score += 10
  else if (readingLen > 10) score -= 10

  return score
}

function loadCandidates(jlptSet) {
  /** @type {Map<string, Array<{word:string,reading:string,meaningRu:string,meaningEn?:string,hasSentence:boolean,score?:number}>>} */
  const byKanji = new Map()

  for (const part of DICT_PARTS) {
    if (!fs.existsSync(part)) {
      console.warn('Missing dictionary part:', part)
      continue
    }
    console.log('Loading', path.basename(part))
    const rows = JSON.parse(fs.readFileSync(part, 'utf8'))
    for (const row of rows) {
      const word = row.kanji
      if (!word || typeof word !== 'string') continue
      if (![...word].some(isKanjiChar)) continue

      const meaningRu = pickMeaningRu(row.glossary_ru)
      if (!meaningRu) continue

      const meaningEn = Array.isArray(row.glossary_en)
        ? row.glossary_en.find((g) => typeof g === 'string' && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(g))
        : undefined
      const hasSentence = hasExampleSentence(row.glossary_en)
      const reading = typeof row.reading === 'string' ? row.reading : ''

      for (const ch of word) {
        if (!isKanjiChar(ch)) continue
        if (!jlptSet.has(ch)) continue
        if (!byKanji.has(ch)) byKanji.set(ch, [])
        const list = byKanji.get(ch)
        if (list.some((e) => e.word === word && e.reading === reading)) continue
        list.push({
          word,
          reading,
          meaningRu,
          meaningEn: meaningEn || undefined,
          hasSentence,
        })
      }
    }
  }

  return byKanji
}

function uniqPreserve(arr) {
  const seen = new Set()
  const out = []
  for (const x of arr) {
    if (!x || seen.has(x)) continue
    seen.add(x)
    out.push(x)
  }
  return out
}

function main() {
  for (const part of DICT_PARTS) {
    if (!fs.existsSync(part)) {
      console.error('Dictionary not found. Set DICT_ROOT or clone AnchorI/jlpt-kanji-dictionary.')
      console.error('Missing:', part)
      process.exit(1)
    }
  }
  if (!fs.existsSync(DB_PATH)) {
    console.error('Missing DB:', DB_PATH)
    process.exit(1)
  }

  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  const jlptSet = new Set(db.kanji.map((k) => k.character))
  const byKanji = loadCandidates(jlptSet)

  let improved = 0
  let empty = 0
  const samples = []

  for (const entry of db.kanji) {
    const candidates = byKanji.get(entry.character) || []
    const ranked = candidates
      .map((c) => ({
        ...c,
        score: scoreCandidate(
          c,
          entry.character,
          jlptSet,
          entry.onReadings || [],
          entry.kunReadings || [],
        ),
      }))
      .sort((a, b) => b.score - a.score || a.word.length - b.word.length)

    const picked = []
    for (const c of ranked) {
      if (picked.length >= 3) break
      if (picked.some((p) => p.word === c.word)) continue
      // Drop clearly bad leftover cross-refs
      if (/^\(см\.\)/i.test(c.meaningRu)) continue
      picked.push({
        word: c.word,
        reading: c.reading,
        meaningRu: c.meaningRu,
        meaningEn: c.meaningEn,
        source: 'AnchorI/jlpt-kanji-dictionary (MIT)',
        verified: true,
      })
    }

    const before = JSON.stringify(entry.examples.map((e) => e.word))
    entry.examples = picked
    const after = JSON.stringify(picked.map((e) => e.word))
    if (before !== after) improved++
    if (picked.length === 0) empty++

    // Deduplicate readings while refreshing
    entry.onReadings = uniqPreserve(entry.onReadings || [])
    entry.kunReadings = uniqPreserve(entry.kunReadings || [])

    if (samples.length < 8 && (entry.character === '人' || entry.character === '一' || entry.character === '日' || entry.character === '大' || entry.character === '前' || entry.character === '学' || entry.character === '生' || entry.character === '行')) {
      samples.push({ character: entry.character, examples: picked })
    }
  }

  db.generatedAt = new Date().toISOString()
  db.examplesRefreshedAt = db.generatedAt
  fs.writeFileSync(DB_PATH, JSON.stringify(db))
  console.log('Updated', DB_PATH)
  console.log({ total: db.kanji.length, improved, empty })
  console.log('Samples:', JSON.stringify(samples, null, 2))
}

main()
