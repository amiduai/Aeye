import Taro from '@tarojs/taro';

export type PracticeDimension = '层级' | '间距' | '排版' | '对比度' | '去 AI 味';

export type SpecimenKind =
  | 'cta_hierarchy'
  | 'concentric_radius'
  | 'card_breathing'
  | 'dark_contrast'
  | 'anti_ai_slop'
  | 'list_nesting'
  | 'alignment_tabular'
  | 'truncation_overflow'
  | 'input_feedback'
  | 'accent_restraint';

export interface PracticeQuestion {
  id: string;
  dimension: PracticeDimension;
  prompt: string;
  specimen: SpecimenKind;
  ruleTitle: string;
  ruleDetail: string;
}

export interface PracticeRoundItem {
  question: PracticeQuestion;
  goodSlot: 'A' | 'B';
}

export interface PracticeAnswerRecord {
  questionId: string;
  dimension: PracticeDimension;
  chosenSlot: 'A' | 'B';
  goodSlot: 'A' | 'B';
  correct: boolean;
}

export interface DimensionBreakdown {
  dimension: PracticeDimension;
  correct: number;
  total: number;
  accuracy: number;
}

export interface PracticeReport {
  score: number;
  total: number;
  accuracy: number;
  rankTitle: string;
  rankSummary: string;
  dimensions: DimensionBreakdown[];
  missedIds: string[];
}

export interface PracticeSavedStats {
  roundsCompleted: number;
  bestScore: number;
  bestTotal: number;
  lastRank: string;
}

const STORAGE_STATS_KEY = 'aeye_ui_practice_stats_v1';

export const PRACTICE_DIMENSIONS: PracticeDimension[] = [
  '层级',
  '间距',
  '排版',
  '对比度',
  '去 AI 味',
];

export const UI_PRACTICE_QUESTIONS: PracticeQuestion[] = [
  {
    id: 'q-cta-hierarchy',
    dimension: '层级',
    prompt: '哪一个确认弹窗的操作主次更清晰？',
    specimen: 'cta_hierarchy',
    ruleTitle: '单一主视觉焦点原则',
    ruleDetail:
      '同一操作区只保留 1 个高对比度实心主按钮，次要操作降级为中性浅底或线框按钮，减少误触与决策摩擦。',
  },
  {
    id: 'q-concentric-radius',
    dimension: '间距',
    prompt: '哪张卡片的嵌套圆角更符合光学比例？',
    specimen: 'concentric_radius',
    ruleTitle: '同心圆角公式：外圆角 = 内圆角 + 内边距',
    ruleDetail:
      '内嵌图片与外层卡片使用相同大圆角会让四角显得厚重鼓包；按 R_outer = R_inner + Padding 收缩内圆角才自然。',
  },
  {
    id: 'q-card-breathing',
    dimension: '间距',
    prompt: '哪张任务卡片的留白与栅格节奏更舒适？',
    specimen: 'card_breathing',
    ruleTitle: '4px/8px 栅格与边界呼吸感',
    ruleDetail:
      '内容紧贴边缘会带来压迫感；保持 24rpx 以上容器内边距与清晰的行距阶梯，信息扫描速度明显提升。',
  },
  {
    id: 'q-dark-contrast',
    dimension: '对比度',
    prompt: '哪个暗黑模式状态卡片的可读性更可靠？',
    specimen: 'dark_contrast',
    ruleTitle: '暗色界面不能一味调暗文字',
    ruleDetail:
      '低饱和灰字配深灰底看似“克制”，实则在真机日光下几乎不可读；正文需维持高亮度阶差，辅助字守住可读底线。',
  },
  {
    id: 'q-anti-ai-slop',
    dimension: '去 AI 味',
    prompt: '哪一张模块卡片更像真实产品而非 AI 模板？',
    specimen: 'anti_ai_slop',
    ruleTitle: '警惕“紫蓝霓虹 + 满屏角标”AI 味',
    ruleDetail:
      'AI 默认生成常堆砌彩色渐变描边与无意义状态徽章；真实产品靠信息结构说话，只保留 1 个必要状态标识。',
  },
  {
    id: 'q-list-nesting',
    dimension: '层级',
    prompt: '哪一组设置列表的容器结构更干净？',
    specimen: 'list_nesting',
    ruleTitle: '禁止卡片套卡片的视觉套娃',
    ruleDetail:
      '外层容器已经有边框和圆角时，内部列表行只需用极细分隔线或背景色差区隔，叠加双重描边会制造视觉噪音。',
  },
  {
    id: 'q-alignment-tabular',
    dimension: '排版',
    prompt: '哪一个数据统计条的对齐更专业？',
    specimen: 'alignment_tabular',
    ruleTitle: '数字列必须启用等宽数字（tabular-nums）',
    ruleDetail:
      '左侧图标需与文本块中轴对齐，数值区使用右对齐 + tabular-nums 等宽字体，纵向扫读时小数点与位数才不会飘移。',
  },
  {
    id: 'q-truncation-overflow',
    dimension: '排版',
    prompt: '面对超长文件名时，哪一行布局更健壮？',
    specimen: 'truncation_overflow',
    ruleTitle: '弹性截断（min-width: 0）+ 状态标签防挤压',
    ruleDetail:
      '长文本容器设置 flex: 1 与 min-width: 0 做单行省略，右侧状态标签固定 flex-shrink: 0 与 white-space: nowrap，杜绝折行踩踏。',
  },
  {
    id: 'q-input-feedback',
    dimension: '对比度',
    prompt: '哪一个表单校验错误态对用户更友好？',
    specimen: 'input_feedback',
    ruleTitle: '错误反馈必须“看得见 + 知道怎么改”',
    ruleDetail:
      '仅靠暗淡红框无法传达原因；明确的高对比报错描边配 1 句具体可执行的修正提示，才能形成交互闭环。',
  },
  {
    id: 'q-accent-restraint',
    dimension: '去 AI 味',
    prompt: '哪张详情卡对品牌强调色的使用更克制高级？',
    specimen: 'accent_restraint',
    ruleTitle: '强调色占比低于 10%，留给最关键动作',
    ruleDetail:
      '把强调色涂满边框、标题、角标和图标会瞬间失去焦点；90% 中性灰阶打底，强调色只落在一处核心状态或行动点。',
  },
];

export function createPracticeRound(
  questions: PracticeQuestion[] = UI_PRACTICE_QUESTIONS,
  randomFn: () => number = Math.random
): PracticeRoundItem[] {
  const pool = [...questions];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.map((question) => ({
    question,
    goodSlot: randomFn() >= 0.5 ? 'A' : 'B',
  }));
}

export function getRankForAccuracy(accuracy: number): {
  title: string;
  summary: string;
} {
  if (accuracy >= 90) {
    return {
      title: '像素鹰眼',
      summary: '对栅格、层级与 AI 味瑕疵极度敏感，已具备成熟视觉审查直觉。',
    };
  }
  if (accuracy >= 70) {
    return {
      title: '结构敏锐者',
      summary: '能快速识别多数布局失衡问题，在细节对比度与去冗余上可再进一步。',
    };
  }
  if (accuracy >= 50) {
    return {
      title: '视觉校准中',
      summary: '对明显错误有感知，但容易被装饰色和“看起来丰富”的模板迷惑。',
    };
  }
  return {
    title: '刚脱离 AI 味',
    summary: '建议从“单主按钮、24rpx 留白、去掉多余描边”三条基准重新刷一轮。',
  };
}

export function computePracticeReport(
  records: PracticeAnswerRecord[]
): PracticeReport {
  const total = records.length;
  const score = records.filter((r) => r.correct).length;
  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
  const rank = getRankForAccuracy(accuracy);

  const dimensions: DimensionBreakdown[] = PRACTICE_DIMENSIONS.map((dim) => {
    const dimRecords = records.filter((r) => r.dimension === dim);
    const dimTotal = dimRecords.length;
    const dimCorrect = dimRecords.filter((r) => r.correct).length;
    return {
      dimension: dim,
      correct: dimCorrect,
      total: dimTotal,
      accuracy: dimTotal > 0 ? Math.round((dimCorrect / dimTotal) * 100) : 0,
    };
  }).filter((d) => d.total > 0);

  return {
    score,
    total,
    accuracy,
    rankTitle: rank.title,
    rankSummary: rank.summary,
    dimensions,
    missedIds: records.filter((r) => !r.correct).map((r) => r.questionId),
  };
}

export function loadPracticeStats(): PracticeSavedStats | null {
  try {
    const raw = Taro.getStorageSync(STORAGE_STATS_KEY);
    if (!raw || typeof raw !== 'object') return null;
    const data = raw as Partial<PracticeSavedStats>;
    if (typeof data.bestScore !== 'number' || typeof data.bestTotal !== 'number') {
      return null;
    }
    return {
      roundsCompleted: typeof data.roundsCompleted === 'number' ? data.roundsCompleted : 1,
      bestScore: data.bestScore,
      bestTotal: data.bestTotal,
      lastRank: typeof data.lastRank === 'string' ? data.lastRank : '',
    };
  } catch {
    return null;
  }
}

export function savePracticeStats(report: PracticeReport): PracticeSavedStats {
  const prev = loadPracticeStats();
  const next: PracticeSavedStats = {
    roundsCompleted: (prev?.roundsCompleted || 0) + 1,
    bestScore: Math.max(prev?.bestScore || 0, report.score),
    bestTotal: report.total,
    lastRank: report.rankTitle,
  };
  try {
    Taro.setStorageSync(STORAGE_STATS_KEY, next);
  } catch {
    // ignore
  }
  return next;
}
