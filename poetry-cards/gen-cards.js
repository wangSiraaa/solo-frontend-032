// 生成 cards.js —— 专用读音资料（仅在“打开诗卡盒”时动态 import，不进初始代码体积）
// 50 张虚构诗卡 × 两版合成记录（v1/v2），含同文异调、LTR/RTL/多语混排、生僻词已核/未核读音、练声说明。
const fs = await import('node:fs');

const rnd = (() => { let s = 20261210; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
const pick = (a) => a[Math.floor(rnd() * a.length)];

/* —— 语料池（全部虚构） —— */
const ZH_LINES = [
  '「春风」又绿｜江南岸 ‖', '月光｜把旧巷「洗」得发白 ‖', '钟声｜落在「瓦」上 ‖',
  '「归雁」驮着｜半句乡音 ‖', '一盏灯｜守住「夜」的缺口 ‖', '雨打｜「芭蕉」，人立窗前 ‖',
  '潮声｜把名字「磨」亮 ‖', '「白露」为霜｜蒹葭苍苍 ‖', '远山｜衔着「落日」 ‖',
  '船歌｜摇过「九」道湾 ‖', '雪落｜无声，「梅」有信 ‖', '「萤火」提着｜童年的灯 ‖'
];
const EN_LINES = [
  '‹Wind› remembers | every name ‖', 'the river | ‹bends› around our vow ‖',
  'night trains | ‹carry› half-spoken towns ‖', 'a ‹lamp› keeps | the doorway awake ‖',
  'rain rehearses | ‹syllables› of home ‖', 'tides | ‹polish› the stones of noon ‖',
  '‹Autumn› folds | the field into gold ‖', 'snow erases | the ‹footprints› slowly ‖'
];
const AR_LINES = [
  '«خفق» الفؤادُ | على مَدَى النهرِ ‖', 'يا ليلُ | حدِّثْ عن «موعدِنا» ‖',
  'يحملُ «النهرُ» | أسماءَنا بصمتٍ ‖', 'مصباحٌ | يحرسُ «ثغرةَ» الليلِ ‖',
  '«عصافيرُ» تعودُ | مع الضبابِ ‖', 'الثلجُ | يمحو «أثرَ» الخطى ‖',
  'تتدربُ «الأمواجُ» | على الغناءِ ‖', 'قمرٌ | يطلُّ من «نافذةٍ» بعيدةِ ‖'
];
const ZH_NOTES = [
  '文末注：全篇以短顿换气，长停处留白半拍；重音字忌咬字过重。',
  '文末注：末句回轻声，与首句重音呼应；｜ 处声断气连。',
  '文末注：江南题材，语速宜缓；「」内字稍延长，不可提调。',
  '文末注：写于虚构的临溪诗会，朗读时保留两处 ‖ 的静默。'
];
const EN_NOTES = [
  'End note: breathe at every |; hold silence one beat at ‖.',
  'End note: ‹stressed› words lengthen, never sharpen; final line falls to a whisper.',
  'End note: river imagery — keep the tempo fluid, no glottal stops at |.',
  'End note: composed for an imaginary evening reading; cadence over volume.'
];
const AR_NOTES = [
  'ملاحظة النهاية: تنفَّس عند كل |، واسكت نصفَ إيقاع عند ‖.',
  'ملاحظة النهاية: الكلمة «المشددة» تُمدُّ ولا تُحدُّ، والبيت الأخير يهبط بهمسٍ.',
  'ملاحظة النهاية: إيقاع نَهريّ سيّال، بلا وقفات حادّة عند |.',
  'ملاحظة النهاية: كُتبت لأمسية شعرية متخيَّلة؛ الرَّويّ قبل الجهر.'
];
const ZH_COACH = [
  '练声：以气声领首字，｜ 处收腹偷气，「」重音落腹腔；‖ 后三秒再启声，练五遍。',
  '练声：先哼鸣找共鸣位，再带词；短顿不截气，长停数两拍；喉位保持放松。',
  '练声：重音字用腹弹而非喉部挤压；尾音归韵要轻，录音回听确认无提调。'
];
const EN_COACH = [
  'Vocal coaching: onset on breath, sip air at |, ‹stress› sits in the diaphragm; count two beats at ‖. Five reps.',
  'Vocal coaching: hum for resonance first; keep airflow through short pauses; stay relaxed in the larynx.',
  'Vocal coaching: plosive-free onset; support the ‹stressed› syllable low; check playback for pitch creep.'
];
const AR_COACH = [
  'تدريب صوتي: ابدأ بالنفس، واختلس شهيقاً عند |، والتشديد «…» من الحجاب الحاجز؛ انتظر إيقاعين بعد ‖.',
  'تدريب صوتي: دندن أولاً لضبط الرنين، وأبقِ مجرى النفس مفتوحاً عبر الوقفات القصيرة.',
  'تدريب صوتي: لا حدّة في البداية، واسند الصوت من أسفل؛ راجع التسجيل تفادياً لارتفاع النبرة.'
];
const ZH_RARE = [['蝤蛴', 'qiú qí'], ['觳觫', 'hú sù'], ['偢倸', 'qiào cǎi'], ['薁', 'yù'], ['虺隤', 'huī tuí'], ['黾勉', 'mǐn miǎn'], ['皭然', 'jiào rán'], ['夭阏', 'yāo è']];
const EN_RARE = [['sough', '/saʊf/'], ['lagniappe', '/ˈlænjæp/'], ['velleity', '/vɛˈliːɪti/'], ['epicaricacy', '/ˌɛpɪkæˈrɪkəsi/']];
const AR_RARE = [['مِعْوَل', 'miʿwal: فأس'], ['تَيْهُوع', 'tayhūʿ: تيه'], ['إزَاح', 'izāḥ: إبعاد']];
const ZH_AUTHORS = ['林晚舟', '沈知白', '周拾萤', '顾听潮', '苏檐', '陆鸣涧', '江望舒', '许栖梧'];
const EN_AUTHORS = ['M. Holloway', 'A. Fenwick', 'J. Marlowe', 'R. Castell', 'N. Vere'];
const AR_AUTHORS = ['ليلى حدّاد', 'يوسف منصور', 'سلمى رشيد', 'كريم نجار'];
const ZH_TITLES = ['临溪帖', '瓦上霜', '归雁抄', '灯缺口', '芭蕉雨', '潮信', '蒹葭白露', '落日衔山', '九道湾', '梅信', '萤火灯', '旧巷'];
const EN_TITLES = ['River Vow', 'Night Trains', 'Doorway Lamp', 'Home Syllables', 'Noon Stones', 'Folded Field', 'Slow Snow', 'Wind Names'];
const AR_TITLES = ['مدى النهر', 'موعدنا', 'أسماء صامتة', 'ثغرة الليل', 'عودة العصافير', 'أثر الخطى', 'تدرب الأمواج', 'نافذة بعيدة'];

const statesFor = (i) => {
  const a = ['released', 'released', 'readable', 'review', 'released', 'readable'];
  const b = ['readable', 'released', 'review', 'released', 'review', 'readable'];
  return [a[i % 6], b[i % 6]];
};
const take = (pool, n) => Array.from({ length: n }, () => pick(pool));
const maybeRare = (st, pool) => {
  if (rnd() < 0.42) { const [w, p] = pick(pool); return [w, p, st !== 'review']; } // 仅审核态允许“未核”
  return null;
};

const cards = [];
const add = (c) => cards.push(c);

/* —— 同文异调（8 张）：v1/v2 诗文字同，重音断句位置不同，哈希必不同 —— */
const toneCards = [
  { id: 'PC001', lg: 'zh', dr: 'ltr', ti: '春风岸', au: '林晚舟', en: ZH_NOTES[0],
    v1: ['「春风」又绿｜江南岸 ‖', '月光｜把旧巷洗得发白 ‖', '归雁｜驮着半句「乡音」 ‖'],
    v2: ['春风｜又「绿」江南岸 ‖', '「月光」把旧巷｜洗得发白 ‖', '归雁驮着｜半句「乡音」 ‖'] },
  { id: 'PC002', lg: 'zh', dr: 'ltr', ti: '瓦上钟', au: '沈知白', en: ZH_NOTES[1],
    v1: ['「钟声」落在｜瓦上 ‖', '一盏灯｜守住夜的「缺口」 ‖'],
    v2: ['钟声｜「落」在瓦上 ‖', '一盏「灯」｜守住夜的缺口 ‖'] },
  { id: 'PC003', lg: 'zh', dr: 'ltr', ti: '潮名', au: '顾听潮', en: ZH_NOTES[2],
    v1: ['潮声｜把「名字」磨亮 ‖', '「白露」为霜｜蒹葭苍苍 ‖'],
    v2: ['「潮声」把名字｜磨亮 ‖', '白露为霜｜「蒹葭」苍苍 ‖'] },
  { id: 'PC004', lg: 'zh', dr: 'ltr', ti: '萤灯', au: '周拾萤', en: ZH_NOTES[3],
    v1: ['「萤火」提着｜童年的灯 ‖', '雪落｜无声「梅」有信 ‖'],
    v2: ['萤火｜提着「童年」的灯 ‖', '「雪落」无声｜梅有信 ‖'] },
  { id: 'PC027', lg: 'en', dr: 'ltr', ti: 'Wind Names', au: 'M. Holloway', en: EN_NOTES[0],
    v1: ['‹Wind› remembers | every name ‖', 'the river | ‹bends› around our vow ‖'],
    v2: ['Wind | ‹remembers› every name ‖', 'the ‹river› bends | around our vow ‖'] },
  { id: 'PC028', lg: 'en', dr: 'ltr', ti: 'Lamp Awake', au: 'A. Fenwick', en: EN_NOTES[1],
    v1: ['a ‹lamp› keeps | the doorway awake ‖', 'rain rehearses | ‹syllables› of home ‖'],
    v2: ['a lamp | ‹keeps› the doorway awake ‖', '‹rain› rehearses | syllables of home ‖'] },
  { id: 'PC035', lg: 'ar', dr: 'rtl', ti: 'خفق الفؤاد', au: 'ليلى حدّاد', en: AR_NOTES[0],
    v1: ['«خفق» الفؤاد | على مدى النهر ‖', 'يا ليل | حدث عن «موعدنا» ‖'],
    v2: ['خفق «الفؤاد» | على مدى النهر ‖', 'يا «ليل» | حدث عن موعدنا ‖'] },
  { id: 'PC043', lg: 'mix', dr: 'mix', ti: '窗与月 / نافذة', au: '林晚ود · ليلى حدّاد', en: ZH_NOTES[1] + ' ' + AR_NOTES[1],
    v1: [['「窗」对着｜母语的月 ‖', 'ltr'], ['«نافذة» | تطل على القمر ‖', 'rtl']],
    v2: [['窗｜对着「母语」的月 ‖', 'ltr'], ['نافذة | «تطل» على القمر ‖', 'rtl']] }
];
for (const tc of toneCards) {
  const i = Number(tc.id.slice(2)) - 1;
  let [s1, s2] = statesFor(i);
  if (tc.id === 'PC001') { s1 = 'released'; s2 = 'released'; } // 撤版测试专用：两版均可取
  const coach = tc.lg === 'ar' ? AR_COACH : tc.lg === 'en' ? EN_COACH : ZH_COACH;
  const rarePool = tc.lg === 'ar' ? AR_RARE : tc.lg === 'en' ? EN_RARE : ZH_RARE;
  add({
    id: tc.id, ti: tc.ti, au: tc.au, lg: tc.lg, dr: tc.dr, flag: 'tone', en: tc.en,
    v1: { st: s1, sc: tc.v1, co: pick(coach), rw: tc.id === 'PC001' ? ['蝤蛴', 'qiú qí', true] : maybeRare(s1, rarePool) },
    v2: { st: s2, sc: tc.v2, co: pick(coach), rw: maybeRare(s2, rarePool) }
  });
}

/* —— 常规中文卡 PC005–PC026 —— */
for (let n = 5; n <= 26; n++) {
  const id = 'PC' + String(n).padStart(3, '0'), i = n - 1; const [s1, s2] = statesFor(i);
  add({ id, ti: pick(ZH_TITLES), au: pick(ZH_AUTHORS), lg: 'zh', dr: 'ltr', en: pick(ZH_NOTES),
    v1: { st: s1, sc: take(ZH_LINES, 4 + (n % 3)), co: pick(ZH_COACH), rw: maybeRare(s1, ZH_RARE) },
    v2: { st: s2, sc: take(ZH_LINES, 4 + (n % 3)), co: pick(ZH_COACH), rw: maybeRare(s2, ZH_RARE) } });
}
/* —— 英文卡 PC029–PC034 —— */
for (let n = 29; n <= 34; n++) {
  const id = 'PC' + String(n).padStart(3, '0'), i = n - 1; const [s1, s2] = statesFor(i);
  add({ id, ti: pick(EN_TITLES), au: pick(EN_AUTHORS), lg: 'en', dr: 'ltr', en: pick(EN_NOTES),
    v1: { st: s1, sc: take(EN_LINES, 4), co: pick(EN_COACH), rw: maybeRare(s1, EN_RARE) },
    v2: { st: s2, sc: take(EN_LINES, 4), co: pick(EN_COACH), rw: maybeRare(s2, EN_RARE) } });
}
/* —— 阿拉伯文 RTL 卡 PC036–PC042 —— */
for (let n = 36; n <= 42; n++) {
  const id = 'PC' + String(n).padStart(3, '0'), i = n - 1; const [s1, s2] = statesFor(i);
  add({ id, ti: pick(AR_TITLES), au: pick(AR_AUTHORS), lg: 'ar', dr: 'rtl', en: pick(AR_NOTES),
    v1: { st: s1, sc: take(AR_LINES, 4), co: pick(AR_COACH), rw: maybeRare(s1, AR_RARE) },
    v2: { st: s2, sc: take(AR_LINES, 4), co: pick(AR_COACH), rw: maybeRare(s2, AR_RARE) } });
}
/* —— 多语混排卡 PC044–PC050 —— */
const mixSpecs = [
  { lg: 'mix', dr: 'mix', lines: [['「江声」里 | the river ‹bends› ‖', 'ltr'], ['على «النهر» | صدى بعيد ‖', 'rtl']] },
  { lg: 'mix', dr: 'mix', lines: [['snow | «يمحو» أثرَ الخطى ‖', 'rtl'], ['「雪落」｜盖住一串脚印 ‖', 'ltr']] },
  { lg: 'mix', dr: 'mix', lines: [['‹lamp› | 一盏「灯」守夜 ‖', 'ltr'], ['مصباحٌ | «يحرس» الليل ‖', 'rtl']] },
  { lg: 'mix', dr: 'mix', lines: [['يا «ليل» | 夜啊，慢些走 ‖', 'rtl'], ['‹night› | hold the ‹vow› ‖', 'ltr']] }
];
for (let n = 44; n <= 50; n++) {
  const id = 'PC' + String(n).padStart(3, '0'), i = n - 1; const [s1, s2] = statesFor(i);
  const m1 = pick(mixSpecs), m2 = pick(mixSpecs);
  add({ id, ti: pick(ZH_TITLES) + ' / ' + pick(AR_TITLES), au: pick(ZH_AUTHORS) + ' · ' + pick(AR_AUTHORS),
    lg: 'mix', dr: 'mix', en: pick(ZH_NOTES) + ' ' + pick(EN_NOTES),
    v1: { st: s1, sc: [...m1.lines, ...pick(mixSpecs).lines], co: pick(ZH_COACH) + ' ' + pick(AR_COACH), rw: maybeRare(s1, [...ZH_RARE, ...AR_RARE]) },
    v2: { st: s2, sc: [...m2.lines, ...pick(mixSpecs).lines], co: pick(EN_COACH) + ' ' + pick(ZH_COACH), rw: maybeRare(s2, [...EN_RARE, ...ZH_RARE]) } });
}

cards.sort((a, b) => a.id.localeCompare(b.id));
if (cards.length !== 50) throw new Error('want 50 cards, got ' + cards.length);

const banner = '// 专用读音资料 cards.js —— 动态加载，不属初始代码体积。50 卡 × v1/v2，练声说明仅审核席可见。\n';
const out = banner + 'export const CARDS=' + JSON.stringify(cards) + ';\n';
fs.writeFileSync(new URL('./cards.js', import.meta.url), out);
const stat = {
  cards: cards.length,
  versions: cards.length * 2,
  tone: cards.filter(c => c.flag === 'tone').length,
  rtl: cards.filter(c => c.dr === 'rtl').length,
  mix: cards.filter(c => c.dr === 'mix').length,
  states: cards.flatMap(c => ['v1', 'v2'].map(v => c[v].st)).reduce((m, s) => (m[s] = (m[s] || 0) + 1, m), {}),
  rareVerified: cards.flatMap(c => ['v1', 'v2'].map(v => c[v].rw)).filter(r => r && r[2]).length,
  rareUnverified: cards.flatMap(c => ['v1', 'v2'].map(v => c[v].rw)).filter(r => r && !r[2]).length,
  bytes: Buffer.byteLength(out)
};
console.log(JSON.stringify(stat, null, 2));
