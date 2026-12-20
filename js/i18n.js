// 文言（日本語・英語・韓国語）。遊んでいる間の文字は出さない（最初の案内だけ）
export const TEXT = {
  ja: {
    sub: '知らない曲で、フロアを満員に。', start: 'はじめる', how: '遊び方', next: '次へ', go: 'スタート',
    p1t: '円盤をこする', p1: '右に回すと前へ、左に回すと逆向きに鳴る。拍に合わせて往復すると客が沸く。',
    p2t: '音量のつまみ', p2: '奥へ上げると大きく、手前へ下げると小さく。下げっぱなしだとフロアが冷める。',
    p3t: '効果音のボタン', p3: '曲の切れ目、小節の頭で押すと効く。連打すると客は引く。曲は毎回ランダム。',
    hintScratch: '円盤をこすってみよう', loading: 'レコードを準備中',
    resTitle: ['ガラガラのまま終了', 'そこそこの夜', 'いい夜だった', 'フロアが揺れた', '伝説の夜'],
    again: 'もう一回', score: 'スコア', avg: '平均の盛り上がり', peak: '最高の瞬間', maxp: '最大の客', keep: '最後まで残った客',
    scr: 'スクラッチ', fx: '効果音', ok: '決まった', of: '回中', people: '人', song: '今夜の曲',
    share: (s, n, song) => `DJ LIFE で「${song}」を回して、${n}人のフロアでスコア ${s}！`,
    credit: '作 @ktomo_dev', muteOn: '音を消す', muteOff: '音を出す',
    best: (t, kind, n) => `${t} ${kind} で ${n}人が跳んだ`, bestCalm: (t, n) => `${t} に ${n}人が手を上げた`,
    kinds: { intro: 'イントロ', groove: 'サビ前', break: 'ブレイク', build: 'ビルドアップ', drop: 'サビ', outro: 'アウトロ' },
  },
  en: {
    sub: 'A random track. Fill the floor.', start: 'START', how: 'How to play', next: 'Next', go: 'Start',
    p1t: 'Scratch the record', p1: 'Turn right to play forward, left to play it backwards. Rock it on the beat and the floor cheers.',
    p2t: 'Volume fader', p2: 'Push up for louder, pull down for quieter. Leave it down and the floor cools off.',
    p3t: 'FX button', p3: 'Hit it on the first beat of a new part. Spam it and people get annoyed. The track is random every time.',
    hintScratch: 'Rub the record', loading: 'Cueing the record',
    resTitle: ['Empty room', 'An OK night', 'A good night', 'The floor shook', 'Legendary night'],
    again: 'Play again', score: 'Score', avg: 'Average hype', peak: 'Best moment', maxp: 'Peak crowd', keep: 'Stayed till the end',
    scr: 'Scratches', fx: 'FX', ok: 'landed', of: 'of', people: '', song: "Tonight's track",
    share: (s, n, song) => `I played "${song}" in DJ LIFE to a crowd of ${n}. Score ${s}!`,
    credit: 'by @ktomo_dev', muteOn: 'Mute', muteOff: 'Sound on',
    best: (t, kind, n) => `${t} ${kind}: ${n} people jumped`, bestCalm: (t, n) => `${t}: ${n} hands in the air`,
    kinds: { intro: 'intro', groove: 'groove', break: 'break', build: 'build-up', drop: 'drop', outro: 'outro' },
  },
  ko: {
    sub: '모르는 곡으로 플로어를 가득 채워라.', start: '시작', how: '플레이 방법', next: '다음', go: '시작',
    p1t: '레코드를 문지르기', p1: '오른쪽으로 돌리면 앞으로, 왼쪽이면 거꾸로 울린다. 박자에 맞춰 왕복하면 관객이 환호한다.',
    p2t: '볼륨 페이더', p2: '위로 올리면 크게, 내리면 작게. 계속 내려두면 플로어가 식는다.',
    p3t: '효과음 버튼', p3: '곡이 바뀌는 마디 첫 박에 누르면 효과적. 연타하면 관객이 질린다. 곡은 매번 랜덤.',
    hintScratch: '레코드를 문질러 보자', loading: '레코드 준비 중',
    resTitle: ['텅 빈 채로 끝', '그럭저럭한 밤', '좋은 밤이었다', '플로어가 흔들렸다', '전설의 밤'],
    again: '한 번 더', score: '점수', avg: '평균 열기', peak: '최고의 순간', maxp: '최대 관객', keep: '끝까지 남은 관객',
    scr: '스크래치', fx: '효과음', ok: '성공', of: '회 중', people: '명', song: '오늘의 곡',
    share: (s, n, song) => `DJ LIFE에서 「${song}」을 틀고 ${n}명의 플로어에서 점수 ${s}!`,
    credit: '제작 @ktomo_dev', muteOn: '음소거', muteOff: '소리 켜기',
    best: (t, kind, n) => `${t} ${kind}에서 ${n}명이 점프`, bestCalm: (t, n) => `${t}에 ${n}명이 손을 들었다`,
    kinds: { intro: '인트로', groove: '그루브', break: '브레이크', build: '빌드업', drop: '드롭', outro: '아웃트로' },
  },
}
export function pickLang() {
  const q = new URLSearchParams(location.search).get('lang')
  if (q && TEXT[q]) return q
  try { const s = localStorage.getItem('djlife.lang'); if (s && TEXT[s]) return s } catch (e) {}
  const n = (navigator.language || 'en').toLowerCase()
  return n.startsWith('ja') ? 'ja' : n.startsWith('ko') ? 'ko' : 'en'
}
