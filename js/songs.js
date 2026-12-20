// 曲の台帳。曲を足す時はここに1つ足すだけ（ファイル・BPM・最初の拍・展開）。
// BPM と最初の拍は tools/analyze.mjs で実際の音から測った（拍の上と半拍ずらした所の立ち上がりの比 onOff も書いておく）。
// sections の bar は小節の番号（0 から）。e は曲そのものの盛り上がり（0〜1）。kind: intro / groove / break / build / drop / outro
// 小節ごとの音量（tools/analyze.mjs の出力）を見て、音量や低音が落ちる所を break、戻る所を drop・groove にした
// like: この曲に客のタイプがどれくらい乗るか（crowd.js の TYPES の genre と掛ける）
// style: 踊り方の傾き。jump=跳ぶ量 / sway=左右に揺れる量 / bounce=上下 / half=2拍で1回揺れる（ゆったり）
export const SONGS = [
  {
    id: 'edm', file: 'snd/song_edm.mp3', title: 'Espelhar', artist: 'Fupi', genre: 'EDM',
    bpm: 139.54, first: 0.068, len: 164, onOff: 2.05, loopPlays: 1,
    sections: [
      { bar: 0, e: 0.18, kind: 'intro' }, { bar: 4, e: 0.62, kind: 'groove' }, { bar: 21, e: 0.7, kind: 'groove' },
      { bar: 33, e: 0.38, kind: 'break' }, { bar: 42, e: 0.78, kind: 'groove' }, { bar: 59, e: 0.32, kind: 'break' },
      { bar: 63, e: 0.45, kind: 'build' }, { bar: 67, e: 0.55, kind: 'build' }, { bar: 69, e: 1.0, kind: 'drop' },
      { bar: 93, e: 0.42, kind: 'outro' }, { bar: 96, e: 0.15, kind: 'outro' },
    ],
    scratchAt: 118.75, scratchLen: 0.86, fx: 'siren', style: { jump: 1, sway: 0.5, bounce: 1, half: false },
    color: [0.2, 0.75, 1.0], color2: [1.0, 0.2, 0.7],
  },
  {
    id: 'house', file: 'snd/song_house.mp3', title: 'Funky House', artist: 'Of Far Different Nature', genre: 'HOUSE',
    bpm: 127.64, first: 0.025, len: 68.72 * 2, onOff: 10.14, loopPlays: 2, loopLen: 68.72,
    sections: [
      { bar: 0, e: 0.6, kind: 'groove' }, { bar: 8, e: 0.75, kind: 'groove' }, { bar: 20, e: 0.8, kind: 'groove' },
      { bar: 36.5, e: 0.7, kind: 'groove' }, { bar: 44.5, e: 0.88, kind: 'drop' }, { bar: 68, e: 0.6, kind: 'outro' },
    ],
    scratchAt: 30.0, scratchLen: 0.94, fx: 'siren', style: { jump: 0.55, sway: 0.7, bounce: 1, half: false },
    color: [1.0, 0.55, 0.1], color2: [0.6, 0.2, 1.0],
  },
  {
    id: 'disco', file: 'snd/song_disco.mp3', title: 'Funky Disco Beats', artist: 'Fupi', genre: 'DISCO',
    bpm: 109.76, first: 0.003, len: 133.09, onOff: 3.32, loopPlays: 1,
    sections: [
      { bar: 0, e: 0.45, kind: 'intro' }, { bar: 8, e: 0.58, kind: 'groove' }, { bar: 15, e: 0.35, kind: 'break' },
      { bar: 16, e: 0.66, kind: 'groove' }, { bar: 20, e: 0.36, kind: 'break' }, { bar: 21, e: 0.62, kind: 'groove' },
      { bar: 32, e: 0.78, kind: 'drop' }, { bar: 50, e: 0.66, kind: 'groove' }, { bar: 58, e: 0.4, kind: 'outro' },
    ],
    scratchAt: 75.0, scratchLen: 1.09, fx: 'crash', style: { jump: 0.2, sway: 1, bounce: 0.7, half: true },
    color: [1.0, 0.3, 0.55], color2: [1.0, 0.85, 0.3],
  },
  {
    id: 'hiphop', file: 'snd/song_hiphop.mp3', title: 'Funky Hip Hop Lofi Jam', artist: 'omfgdude', genre: 'HIP HOP',
    bpm: 84.78, first: 0.667, len: 150, onOff: 2.03, loopPlays: 1,
    sections: [
      { bar: 0, e: 0.3, kind: 'intro' }, { bar: 1, e: 0.55, kind: 'groove' }, { bar: 12, e: 0.62, kind: 'groove' },
      { bar: 24, e: 0.7, kind: 'drop' }, { bar: 30, e: 0.45, kind: 'break' }, { bar: 31, e: 0.68, kind: 'groove' },
      { bar: 40, e: 0.75, kind: 'drop' }, { bar: 50, e: 0.4, kind: 'outro' },
    ],
    scratchAt: 20.5, scratchLen: 1.42, fx: 'crash', style: { jump: 0, sway: 1, bounce: 1.2, half: true },
    color: [0.3, 1.0, 0.55], color2: [0.25, 0.35, 1.0],
  },
]
for (const s of SONGS) {
  s.beatLen = 60 / s.bpm; s.barLen = 4 * s.beatLen
  const off = s.first
  s.sections.forEach((x, i) => { x.t = off + x.bar * s.barLen; x.i = i })
}

// 曲の中の今の情報（拍の位置・小節・区間）。house は同じファイルを2回流すので、2回目は拍を数え直す
export function songInfo(s, t) {
  let lt = t, base = 0
  if (s.loopLen && t >= s.loopLen) { lt = t - s.loopLen; base = s.loopLen }
  const beatF = Math.max(0, (lt - s.first) / s.beatLen)
  const beat = Math.floor(beatF), phase = beatF - beat
  const barF = beatF / 4 + (base ? (s.loopLen - s.first) / s.barLen : 0)
  let sec = s.sections[0]
  for (const x of s.sections) if (t >= x.t - 0.02) sec = x
  const next = s.sections[sec.i + 1]
  // 曲の盛り上がり: 区間の値を、区間の変わり目で 1 拍かけてつなぐ。build は次へ向けて少しずつ上げる
  let e = sec.e
  const prev = s.sections[sec.i - 1]
  if (prev && t - sec.t < s.beatLen) e = prev.e + (sec.e - prev.e) * ((t - sec.t) / s.beatLen)
  if (sec.kind === 'build' && next) e = sec.e + (next.e - sec.e) * 0.6 * Math.min(1, (t - sec.t) / (next.t - sec.t))
  return { t, beatF, beat, phase, beatInBar: beat % 4, barF, sec, next, e, sinceSec: t - sec.t }
}

// 前回と同じ曲を続けて選ばない（ランダム。最後に流した曲は端末に覚える）
export function pickSong(rnd = Math.random) {
  let last = null; try { last = localStorage.getItem('djlife.last') } catch (e) {}
  const pool = SONGS.filter(s => s.id !== last)
  const s = pool[Math.floor(rnd() * pool.length)]
  try { localStorage.setItem('djlife.last', s.id) } catch (e) {}
  return s
}
