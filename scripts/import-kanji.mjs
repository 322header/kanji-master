#!/usr/bin/env node
/**
 * Import JLPT N5/N4 kanji with KanjiVG strokes into public/data/kanji-db.json
 *
 * Sources (see DATA_SOURCES.md):
 * - KanjiVG stroke paths (CC BY-SA 3.0)
 * - davidluzgouveia/kanji-data for readings & English meanings (MIT)
 * - AnchorI/jlpt-kanji-dictionary for JLPT membership + RU word glosses (MIT)
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { EN_TO_RU, RU_BY_CHAR } from './ru-meanings.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SRC_ROOT = process.env.KANJI_SRC_ROOT || path.join('C:', 'Users', '322he', 'tmp')
const KANJIVG = process.env.KANJIVG || path.join(SRC_ROOT, 'kanjivg', 'kanji')
const KANJI_META = process.env.KANJI_META || path.join(SRC_ROOT, 'kanji-data', 'kanji.json')
const JLPT_LIST =
  process.env.JLPT_LIST || path.join(SRC_ROOT, 'jlpt-kanji-dictionary', 'jlpt-kanji.json')
const DICT_PARTS = [
  path.join(SRC_ROOT, 'jlpt-kanji-dictionary', 'dictionary_part_1.json'),
  path.join(SRC_ROOT, 'jlpt-kanji-dictionary', 'dictionary_part_2.json'),
  path.join(SRC_ROOT, 'jlpt-kanji-dictionary', 'dictionary_part_3.json'),
  path.join(SRC_ROOT, 'jlpt-kanji-dictionary', 'dictionary_part_4.json'),
]

const SEED_CHARS = [
  '一', // horizontal
  '二',
  '三',
  '十', // cross
  '口', // enclosure
  '日', // horizontals + vertical
  '月',
  '木', // diagonals
  '山',
  '川', // verticals
  '人', // diagonals
  '大',
  '小', // dots
  '中',
  '火',
  '水', // complex
  '土',
  '天',
  '女', // bends
  '子',
]

const RU_MEANINGS = RU_BY_CHAR

function translateMeaning(en) {
  const cleaned = en
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/radical.*/g, '')
    .trim()
  if (!cleaned) return null
  if (EN_TO_RU[cleaned]) return EN_TO_RU[cleaned]
  for (const [k, v] of Object.entries(EN_TO_RU)) {
    if (cleaned === k || cleaned.startsWith(`${k} `) || cleaned.startsWith(`${k},`)) {
      return v
    }
  }
  const first = cleaned.split(/[\s/,;]+/)[0]
  if (EN_TO_RU[first]) return EN_TO_RU[first]
  return null
}

function codepointHex(ch) {
  return ch.codePointAt(0).toString(16).padStart(5, '0')
}

// --- SVG path sampling (mirrors src/features/validation/svgPath.ts) ---
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t
  const mt2 = mt * mt
  const t2 = t * t
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  }
}

function tokenizePath(d) {
  // SVG allows omitted separators before +/-, e.g. "0.8-0.05" → 0.8, -0.05
  const tokens = d.match(
    /[MmZzLlHhVvCcSsQqTtAa]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g,
  )
  return tokens || []
}

function sampleSvgPath(d, samplesPerCurve = 20) {
  const tokens = tokenizePath(d)
  const points = []
  let i = 0
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let lastCubic = null

  const readNum = () => Number(tokens[i++])
  const push = (p) => {
    const last = points[points.length - 1]
    if (!last || dist(last, p) > 0.01) points.push(p)
  }

  while (i < tokens.length) {
    const cmd = tokens[i++]
    const relative = cmd === cmd.toLowerCase()
    const c = cmd.toUpperCase()

    if (c === 'M') {
      let first = true
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        const x = readNum()
        const y = readNum()
        if (relative) {
          cx += x
          cy += y
        } else {
          cx = x
          cy = y
        }
        if (first) {
          startX = cx
          startY = cy
          first = false
        }
        push({ x: cx, y: cy })
        lastCubic = null
      }
    } else if (c === 'C') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        let x1 = readNum(), y1 = readNum(), x2 = readNum(), y2 = readNum(), x = readNum(), y = readNum()
        if (relative) {
          x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy
        }
        const p0 = { x: cx, y: cy }
        const p1 = { x: x1, y: y1 }
        const p2 = { x: x2, y: y2 }
        const p3 = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) push(cubicPoint(p0, p1, p2, p3, s / samplesPerCurve))
        lastCubic = p2
        cx = x
        cy = y
      }
    } else if (c === 'S') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        let x2 = readNum(), y2 = readNum(), x = readNum(), y = readNum()
        if (relative) {
          x2 += cx; y2 += cy; x += cx; y += cy
        }
        const x1 = lastCubic ? 2 * cx - lastCubic.x : cx
        const y1 = lastCubic ? 2 * cy - lastCubic.y : cy
        const p0 = { x: cx, y: cy }
        const p1 = { x: x1, y: y1 }
        const p2 = { x: x2, y: y2 }
        const p3 = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) push(cubicPoint(p0, p1, p2, p3, s / samplesPerCurve))
        lastCubic = p2
        cx = x
        cy = y
      }
    } else if (c === 'L') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        const x = readNum(), y = readNum()
        cx = relative ? cx + x : x
        cy = relative ? cy + y : y
        push({ x: cx, y: cy })
        lastCubic = null
      }
    } else if (c === 'H') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        const x = readNum()
        cx = relative ? cx + x : x
        push({ x: cx, y: cy })
        lastCubic = null
      }
    } else if (c === 'V') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        const y = readNum()
        cy = relative ? cy + y : y
        push({ x: cx, y: cy })
        lastCubic = null
      }
    } else if (c === 'Z') {
      cx = startX
      cy = startY
      push({ x: cx, y: cy })
      lastCubic = null
    } else {
      // skip unsupported with best-effort consume of numbers
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) i++
    }
  }
  return points
}

function pathLength(points) {
  let t = 0
  for (let i = 1; i < points.length; i++) t += dist(points[i - 1], points[i])
  return t
}

function resample(points, count) {
  if (points.length === 0) return []
  if (points.length === 1 || count <= 1) return Array.from({ length: count }, () => ({ ...points[0] }))
  const total = pathLength(points)
  if (total === 0) return Array.from({ length: count }, () => ({ ...points[0] }))
  const result = [{ ...points[0] }]
  const step = total / (count - 1)
  let pos = 0
  let i = 0
  let a = { ...points[0] }
  while (result.length < count - 1) {
    if (i >= points.length - 1) break
    const b = points[i + 1]
    const seg = dist(a, b)
    if (seg < 1e-9) {
      i++
      a = { ...points[i] }
      continue
    }
    const target = result.length * step
    const need = target - pos
    if (need <= seg) {
      const t = need / seg
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      result.push(p)
      a = p
      pos = target
    } else {
      pos += seg
      i++
      a = { ...b }
    }
  }
  result.push({ ...points[points.length - 1] })
  while (result.length < count) result.push({ ...points[points.length - 1] })
  return result
}

function classifyStroke(kvgType, start, end) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x)
  const deg = (angle * 180) / Math.PI
  if (kvgType?.startsWith('㇐')) return 'horizontal'
  if (kvgType?.startsWith('㇑')) return 'vertical'
  if (kvgType?.startsWith('㇒')) return 'leftDiagonal'
  if (kvgType?.startsWith('㇏')) return 'rightDiagonal'
  if (kvgType?.startsWith('㇔')) return 'dot'
  if (kvgType?.startsWith('㇀')) return 'rising'
  if (kvgType && /[㇕㇖㇗㇘㇙㇚㇛㇜㇝㇞㇟]/.test(kvgType)) return 'bend'
  if (kvgType && /钩|hook|㇚|㇟/.test(kvgType)) return 'hook'
  // fallback by angle
  if (Math.abs(deg) < 25 || Math.abs(deg) > 155) return 'horizontal'
  if (Math.abs(Math.abs(deg) - 90) < 25) return 'vertical'
  if (deg > 0 && deg < 90) return 'rightDiagonal'
  if (deg > 90) return 'leftDiagonal'
  return 'unknown'
}

function parseKanjiVg(character) {
  const file = path.join(KANJIVG, `${codepointHex(character)}.svg`)
  if (!fs.existsSync(file)) return null
  const svg = fs.readFileSync(file, 'utf8')
  // Slice between StrokePaths and StrokeNumbers — nested </g> must not truncate.
  const start = svg.indexOf('kvg:StrokePaths')
  const end = svg.indexOf('kvg:StrokeNumbers')
  const block = start >= 0 && end > start ? svg.slice(start, end) : svg
  const pathRe = /<path\b([\s\S]*?)\/>/g
  const strokes = []
  let m
  let index = 0
  while ((m = pathRe.exec(block)) !== null) {
    const attrs = m[1]
    const dMatch = attrs.match(/\bd="([^"]+)"/)
    if (!dMatch) continue
    const d = dMatch[1]
    const typeMatch = attrs.match(/kvg:type="([^"]+)"/)
    const kvgType = typeMatch?.[1]
    const raw = sampleSvgPath(d, 24)
    if (raw.length < 2) continue
    const samples = resample(raw, 48)
    const startPoint = { ...samples[0] }
    const endPoint = { ...samples[samples.length - 1] }
    const length = pathLength(samples)
    const directionAngle = Math.atan2(endPoint.y - startPoint.y, endPoint.x - startPoint.x)
    strokes.push({
      index,
      path: d,
      startPoint,
      endPoint,
      samples,
      length,
      directionAngle,
      type: classifyStroke(kvgType, startPoint, endPoint),
      kvgType,
    })
    index++
  }
  return strokes
}

function cleanReading(r) {
  return r.replace(/[-.]/g, '').replace(/!/g, '')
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
    const short = s.split(';')[0].trim()
    if (short.length >= 2) return short
  }
  return ''
}

function loadExamplesIndex(jlptChars) {
  const jlptSet = new Set(jlptChars)
  /** @type {Map<string, Array<{word:string,reading:string,meaningRu:string,meaningEn?:string,hasSentence:boolean}>>} */
  const byKanji = new Map()
  for (const part of DICT_PARTS) {
    if (!fs.existsSync(part)) continue
    console.log('Loading examples from', path.basename(part))
    const rows = JSON.parse(fs.readFileSync(part, 'utf8'))
    for (const row of rows) {
      const word = row.kanji
      if (!word || typeof word !== 'string') continue
      if (![...word].some((ch) => ch.codePointAt(0) > 0x2e80)) continue
      const meaningRu = pickMeaningRu(row.glossary_ru)
      if (!meaningRu) continue
      const meaningEn = Array.isArray(row.glossary_en)
        ? row.glossary_en.find(
            (g) => typeof g === 'string' && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(g),
          )
        : undefined
      const hasSentence =
        Array.isArray(row.glossary_en) &&
        row.glossary_en.some(
          (x) =>
            typeof x === 'string' &&
            /[\u3040-\u30ff\u4e00-\u9fff]/.test(x) &&
            x.length > 8,
        )
      const reading = row.reading || ''
      for (const ch of word) {
        if (ch.codePointAt(0) < 0x2e80) continue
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

  // Ranking aligned with scripts/refresh-examples.mjs (textbook boost + JLPT-only compounds)
  for (const [k, list] of byKanji) {
    list.sort((a, b) => {
      const score = (c) => {
        const chars = [...c.word]
        const kanjiChars = chars.filter((ch) => ch.codePointAt(0) > 0x2e80)
        let s = 0
        if (kanjiChars.length === 2 && chars.length <= 4) s += 110
        else if (kanjiChars.length === 1 && chars.length <= 4) s += 95
        else if (kanjiChars.length === 3 && chars.length <= 5) s += 55
        else if (chars.length <= 5) s += 25
        else s -= (chars.length - 5) * 12
        if (c.word.startsWith(k)) s += 28
        if (kanjiChars.every((ch) => jlptSet.has(ch))) s += 45
        else s -= kanjiChars.filter((ch) => !jlptSet.has(ch)).length * 25
        if (c.hasSentence) s += 35
        if (c.meaningRu.length <= 24) s += 12
        return s
      }
      return score(b) - score(a)
    })
    byKanji.set(
      k,
      list.slice(0, 3).map((e) => ({
        word: e.word,
        reading: e.reading,
        meaningRu: e.meaningRu,
        meaningEn: e.meaningEn,
        source: 'AnchorI/jlpt-kanji-dictionary (MIT)',
        verified: true,
      })),
    )
  }
  return byKanji
}

function buildEntry(character, jlptLevel, studyOrder, meta, examples) {
  const strokes = parseKanjiVg(character)
  if (!strokes || strokes.length === 0) {
    return {
      skipped: true,
      reason: 'no-kanjivg',
      character,
    }
  }

  const meaningsEn = (meta?.meanings || []).filter(
    (m) => m && !/radical/i.test(m) && !/^one radical/i.test(m),
  )
  let meaningsRu = RU_MEANINGS[character]
  if (!meaningsRu) {
    meaningsRu = meaningsEn.map(translateMeaning).filter(Boolean)
  }
  if (!meaningsRu || meaningsRu.length === 0) {
    meaningsRu = meaningsEn.length ? [`(${meaningsEn[0]})`] : ['(нет перевода)']
  }

  const onReadings = [...new Set((meta?.readings_on || []).map(cleanReading).filter(Boolean))]
  const kunReadings = [...new Set((meta?.readings_kun || []).map(cleanReading).filter(Boolean))]

  const hasRu = Boolean(RU_MEANINGS[character]) || meaningsRu.every((m) => !m.startsWith('('))

  return {
    skipped: false,
    entry: {
      id: codepointHex(character),
      character,
      jlptLevel,
      meaningsRu,
      meaningsEn,
      onReadings,
      kunReadings,
      strokeCount: strokes.length,
      frequency: meta?.freq ?? undefined,
      examples: examples || [],
      strokes,
      source: {
        strokes: 'KanjiVG (CC BY-SA 3.0)',
        metadata: 'davidluzgouveia/kanji-data (MIT, KANJIDIC-derived)',
        examples: examples?.length
          ? 'AnchorI/jlpt-kanji-dictionary (MIT)'
          : undefined,
      },
      validationStatus: hasRu ? 'verified' : 'strokes-only',
      studyOrder,
    },
  }
}

function main() {
  const args = process.argv.slice(2)
  const seedOnly = args.includes('--seed')
  const full = args.includes('--full') || !seedOnly

  for (const p of [KANJIVG, KANJI_META, JLPT_LIST]) {
    if (!fs.existsSync(p)) {
      console.error('Missing source:', p)
      process.exit(1)
    }
  }

  const metaAll = JSON.parse(fs.readFileSync(KANJI_META, 'utf8'))
  const jlptRows = JSON.parse(fs.readFileSync(JLPT_LIST, 'utf8'))

  const n5 = []
  const n4 = []
  for (const row of jlptRows) {
    if (row.jlpt === 'N5') n5.push(row.kanji)
    if (row.jlpt === 'N4') n4.push(row.kanji)
  }

  // Stable unique order
  const uniq = (arr) => [...new Set(arr)]
  const n5List = uniq(n5)
  const n4List = uniq(n4)

  console.log(`JLPT lists: N5=${n5List.length}, N4=${n4List.length}`)

  let targets
  if (seedOnly) {
    targets = [
      ...SEED_CHARS.map((c, i) => ({ character: c, jlptLevel: 'N5', studyOrder: i })),
    ]
  } else {
    targets = [
      ...n5List.map((c, i) => ({ character: c, jlptLevel: 'N5', studyOrder: i })),
      ...n4List.map((c, i) => ({ character: c, jlptLevel: 'N4', studyOrder: 1000 + i })),
    ]
  }

  console.log(seedOnly ? `Seed mode: ${targets.length} kanji` : `Full mode: ${targets.length} kanji`)
  const examplesIndex =
    full || seedOnly ? loadExamplesIndex(targets.map((t) => t.character)) : new Map()

  const entries = []
  const skipped = []
  for (const t of targets) {
    const meta = metaAll[t.character]
    const examples = examplesIndex.get(t.character) || []
    const result = buildEntry(t.character, t.jlptLevel, t.studyOrder, meta, examples)
    if (result.skipped) {
      skipped.push(result)
      console.warn('Skip', t.character, result.reason)
    } else {
      entries.push(result.entry)
    }
  }

  const outDir = path.join(ROOT, 'public', 'data')
  fs.mkdirSync(outDir, { recursive: true })
  const db = {
    version: 1,
    generatedAt: new Date().toISOString(),
    viewBox: 109,
    mode: seedOnly ? 'seed' : 'full',
    counts: {
      total: entries.length,
      N5: entries.filter((e) => e.jlptLevel === 'N5').length,
      N4: entries.filter((e) => e.jlptLevel === 'N4').length,
      skipped: skipped.length,
    },
    kanji: entries,
    skipped,
  }

  const outFile = path.join(outDir, 'kanji-db.json')
  fs.writeFileSync(outFile, JSON.stringify(db))
  console.log('Wrote', outFile)
  console.log(db.counts)

  // Also write a compact index without heavy samples for quick catalog loads? Keep one file for simplicity.
}

main()
