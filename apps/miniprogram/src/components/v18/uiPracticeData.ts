import Taro from '@tarojs/taro';

export type PracticeDimension = '层级' | '间距' | '排版' | '对比度' | '去 AI 味';
export type PracticePackId = 'pixel' | 'anti_ai' | 'mobile';
export type PracticeModeId = 'daily' | PracticePackId | 'all';

export interface DialogCtaConfig {
  kind: 'dialog_cta';
  title: string;
  desc: string;
  cancelText: string;
  confirmText: string;
  cancelVariant: 'ghost' | 'solid_blue' | 'solid_dark';
  confirmVariant: 'solid_dark' | 'solid_danger' | 'ghost';
  padding?: string;
  stacked?: boolean;
}

export interface NestedCardConfig {
  kind: 'nested_card';
  outerRadius: string;
  outerPadding: string;
  innerRadius: string;
  innerBg?: string;
  innerBorder?: string;
  title: string;
  subtitle: string;
  badgeText: string;
  badgeRadius: string;
  badgeBg?: string;
  badgeColor?: string;
  boxShadow?: string;
}

export interface StatusCardTag {
  text: string;
  bg: string;
  color: string;
}

export interface StatusCardConfig {
  kind: 'status_card';
  bg: string;
  borderColor: string;
  borderWidth?: string;
  radius?: string;
  boxShadow?: string;
  title: string;
  titleColor: string;
  meta?: string;
  metaColor?: string;
  desc: string;
  descColor: string;
  tags?: StatusCardTag[];
}

export interface SettingRowItem {
  label: string;
  hint?: string;
  active?: boolean;
}

export interface SettingListConfig {
  kind: 'setting_list';
  containerPadding: string;
  rowCard: boolean;
  divider: boolean;
  alignTop?: boolean;
  compactSwitch?: boolean;
  rows: SettingRowItem[];
}

export interface MetricRowItem {
  label: string;
  value: string;
  dotColor: string;
}

export interface MetricRowsConfig {
  kind: 'metric_rows';
  tabularNums: boolean;
  alignRight: boolean;
  alignCenter: boolean;
  letterSpacing?: string;
  divider: boolean;
  rows: MetricRowItem[];
}

export interface RowTruncationConfig {
  kind: 'row_truncation';
  text: string;
  badge: string;
  truncate: boolean;
  badgeNoWrap: boolean;
  badgeBg?: string;
  badgeColor?: string;
  gap?: string;
}

export interface FormFieldConfig {
  kind: 'form_field';
  label: string;
  labelWeight?: number;
  labelColor?: string;
  value: string;
  valueColor?: string;
  borderColor: string;
  borderWidth?: string;
  fieldHeight?: string;
  radius?: string;
  helperText: string;
  helperColor: string;
}

export interface ActionCardConfig {
  kind: 'action_card';
  bg: string;
  borderColor: string;
  borderWidth?: string;
  radius?: string;
  title: string;
  titleColor: string;
  titleSize?: string;
  tag?: string;
  tagColor?: string;
  desc: string;
  descColor: string;
  descSize?: string;
  ctaText: string;
  ctaBg: string;
  ctaColor: string;
  ctaFull?: boolean;
  ctaLetterSpacing?: string;
}

export type SpecimenConfig =
  | DialogCtaConfig
  | NestedCardConfig
  | StatusCardConfig
  | SettingListConfig
  | MetricRowsConfig
  | RowTruncationConfig
  | FormFieldConfig
  | ActionCardConfig;

export interface PracticeQuestion {
  id: string;
  pack: PracticePackId;
  dimension: PracticeDimension;
  prompt: string;
  specimen: {
    good: SpecimenConfig;
    bad: SpecimenConfig;
  };
  ruleTitle: string;
  ruleDetail: string;
}

export interface PracticePackMeta {
  id: PracticePackId;
  title: string;
  subtitle: string;
  count: number;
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
  bestAccuracy: number;
  lastRank: string;
  dailyDateKey?: string;
  dailyScore?: number;
  dailyTotal?: number;
}

const STORAGE_STATS_KEY = 'aeye_ui_practice_stats_v2';

export const PRACTICE_DIMENSIONS: PracticeDimension[] = [
  '层级',
  '间距',
  '排版',
  '对比度',
  '去 AI 味',
];

export const PRACTICE_PACKS: PracticePackMeta[] = [
  {
    id: 'pixel',
    title: '基础像素眼',
    subtitle: '圆角 / 栅格 / 对齐 / 截断 / 字阶',
    count: 10,
  },
  {
    id: 'anti_ai',
    title: '去 AI 味专场',
    subtitle: '霓虹边框 / 胶囊堆砌 / 套娃 / 伪高级灰',
    count: 10,
  },
  {
    id: 'mobile',
    title: '移动端实战',
    subtitle: '弹窗层级 / 表单纠错 / 热区 / 暗黑可读',
    count: 10,
  },
];

export const UI_PRACTICE_QUESTIONS: PracticeQuestion[] = [
  // ==================== 1. 基础像素眼 (pixel · 10题) ====================
  {
    id: 'px-concentric-radius',
    pack: 'pixel',
    dimension: '间距',
    prompt: '哪张卡片的嵌套圆角更符合光学比例？',
    specimen: {
      good: {
        kind: 'nested_card',
        outerRadius: '36rpx',
        outerPadding: '24rpx',
        innerRadius: '16rpx',
        title: '桌面截图工作区',
        subtitle: '3 张图片已正立归档',
        badgeText: '3',
        badgeRadius: '10rpx',
      },
      bad: {
        kind: 'nested_card',
        outerRadius: '36rpx',
        outerPadding: '24rpx',
        innerRadius: '36rpx',
        title: '桌面截图工作区',
        subtitle: '3 张图片已正立归档',
        badgeText: '3',
        badgeRadius: '20rpx',
      },
    },
    ruleTitle: '同心圆角公式：外圆角 = 内圆角 + 内边距',
    ruleDetail:
      '内嵌区块与外框用相同大圆角会让拐角显得厚重鼓包；按 R_outer = R_inner + Padding 收缩内圆角才均匀自然。',
  },
  {
    id: 'px-card-breathing',
    pack: 'pixel',
    dimension: '间距',
    prompt: '哪张状态卡片的留白与栅格节奏更舒适？',
    specimen: {
      good: {
        kind: 'nested_card',
        outerRadius: '20rpx',
        outerPadding: '26rpx',
        innerRadius: '12rpx',
        innerBg: '#f6f8fa',
        innerBorder: '2rpx solid #e5e8ee',
        title: '构建检查报告',
        subtitle: '类型校验与核心单测全部通过',
        badgeText: 'OK',
        badgeRadius: '8rpx',
        badgeBg: '#16794b',
      },
      bad: {
        kind: 'nested_card',
        outerRadius: '20rpx',
        outerPadding: '8rpx',
        innerRadius: '18rpx',
        innerBg: '#f6f8fa',
        innerBorder: '2rpx solid #e5e8ee',
        title: '构建检查报告',
        subtitle: '类型校验与核心单测全部通过',
        badgeText: 'OK',
        badgeRadius: '8rpx',
        badgeBg: '#16794b',
      },
    },
    ruleTitle: '4px/8px 栅格与边界呼吸感',
    ruleDetail:
      '内容紧贴容器边缘会带来强烈压迫感；保持 24rpx 左右的内边距，信息扫读速度与质感都会明显提升。',
  },
  {
    id: 'px-alignment-tabular',
    pack: 'pixel',
    dimension: '排版',
    prompt: '哪一个数据统计条的数字与轴线对齐更专业？',
    specimen: {
      good: {
        kind: 'metric_rows',
        tabularNums: true,
        alignRight: true,
        alignCenter: true,
        divider: true,
        rows: [
          { label: '今日传图', value: '112.40 MB', dotColor: '#17191b' },
          { label: '本月累计', value: '888.88 MB', dotColor: '#8b93a1' },
        ],
      },
      bad: {
        kind: 'metric_rows',
        tabularNums: false,
        alignRight: false,
        alignCenter: false,
        letterSpacing: '2rpx',
        divider: true,
        rows: [
          { label: '今日传图', value: '112.40 MB', dotColor: '#17191b' },
          { label: '本月累计', value: '888.88 MB', dotColor: '#8b93a1' },
        ],
      },
    },
    ruleTitle: '数据列必须启用等宽数字（tabular-nums）',
    ruleDetail:
      '左侧标识与文本中轴对齐，右侧数值右对齐并开启 tabular-nums，纵向对比时小数点与数位才不会左右飘移。',
  },
  {
    id: 'px-truncation-filename',
    pack: 'pixel',
    dimension: '排版',
    prompt: '面对超长文件名时，哪一行布局更健壮？',
    specimen: {
      good: {
        kind: 'row_truncation',
        text: 'IMG_20261208_workspace_design_review_final_v3.png',
        badge: '已注入',
        truncate: true,
        badgeNoWrap: true,
      },
      bad: {
        kind: 'row_truncation',
        text: 'IMG_20261208_workspace_design_review_final_v3.png',
        badge: '已注入',
        truncate: false,
        badgeNoWrap: false,
      },
    },
    ruleTitle: '弹性截断（min-width: 0）+ 标签防挤压',
    ruleDetail:
      '长文本容器设置 flex: 1 与 min-width: 0 做单行省略，右侧状态标签固定 flex-shrink: 0 与 nowrap，防止文字把标签挤成竖排。',
  },
  {
    id: 'px-type-scale',
    pack: 'pixel',
    dimension: '排版',
    prompt: '哪一张说明卡片的标题与正文字阶对比更合理？',
    specimen: {
      good: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '自动归档策略',
        titleColor: '#17191b',
        titleSize: '30rpx',
        tag: '已开启',
        tagColor: '#16794b',
        desc: '拍摄后的原图会按日期目录自动旋转正立并写入本地收件箱。',
        descColor: '#5c6370',
        descSize: '23rpx',
        ctaText: '调整目录',
        ctaBg: '#f3f4f6',
        ctaColor: '#17191b',
      },
      bad: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '自动归档策略',
        titleColor: '#374151',
        titleSize: '25rpx',
        tag: '已开启',
        tagColor: '#16794b',
        desc: '拍摄后的原图会按日期目录自动旋转正立并写入本地收件箱。',
        descColor: '#374151',
        descSize: '24rpx',
        ctaText: '调整目录',
        ctaBg: '#f3f4f6',
        ctaColor: '#17191b',
      },
    },
    ruleTitle: '字阶与灰度同时拉出信息主次',
    ruleDetail:
      '标题 25rpx 配正文 24rpx 且同色会让整张卡糊成一团；主标题需拉开 6rpx 左右字号差并用更深字色定锚。',
  },
  {
    id: 'px-metric-baseline',
    pack: 'pixel',
    dimension: '排版',
    prompt: '哪组版本延迟指标更容易一眼扫出异常值？',
    specimen: {
      good: {
        kind: 'metric_rows',
        tabularNums: true,
        alignRight: true,
        alignCenter: true,
        divider: true,
        rows: [
          { label: '本地 HTTP 通道', value: '12 ms', dotColor: '#16794b' },
          { label: 'WebSocket 推流', value: '18 ms', dotColor: '#16794b' },
          { label: '远程云端转发', value: '428 ms', dotColor: '#c93440' },
        ],
      },
      bad: {
        kind: 'metric_rows',
        tabularNums: false,
        alignRight: false,
        alignCenter: false,
        divider: false,
        rows: [
          { label: '本地 HTTP 通道', value: '12ms', dotColor: '#16794b' },
          { label: 'WebSocket 推流', value: '18ms', dotColor: '#16794b' },
          { label: '远程云端转发', value: '428ms', dotColor: '#c93440' },
        ],
      },
    },
    ruleTitle: '数字与单位留出 1 个半角空格且右侧对齐',
    ruleDetail:
      '数字粘连单位（12ms）加上左对齐会导致位数长短不一参差不齐；标准空格 + 右对齐让 12 vs 428 一秒可读。',
  },
  {
    id: 'px-shadow-discipline',
    pack: 'pixel',
    dimension: '间距',
    prompt: '哪一张浮层卡片的阴影与边界处理更干净？',
    specimen: {
      good: {
        kind: 'nested_card',
        outerRadius: '24rpx',
        outerPadding: '24rpx',
        innerRadius: '14rpx',
        innerBg: '#f7f8fa',
        innerBorder: '2rpx solid #eceef2',
        title: 'MacBook Pro 已配对',
        subtitle: '局域网直连 · 192.168.1.10',
        badgeText: '19ms',
        badgeRadius: '8rpx',
        badgeBg: '#16794b',
        boxShadow: '0 6rpx 18rpx rgba(17, 24, 39, 0.06)',
      },
      bad: {
        kind: 'nested_card',
        outerRadius: '24rpx',
        outerPadding: '24rpx',
        innerRadius: '14rpx',
        innerBg: '#f7f8fa',
        innerBorder: '2rpx solid #d0d5dd',
        title: 'MacBook Pro 已配对',
        subtitle: '局域网直连 · 192.168.1.10',
        badgeText: '19ms',
        badgeRadius: '8rpx',
        badgeBg: '#16794b',
        boxShadow: '0 14rpx 28rpx rgba(0, 0, 0, 0.28)',
      },
    },
    ruleTitle: '高质感阴影必须大扩散、低透明度',
    ruleDetail:
      '高透明度黑阴影（0.25+）会让白色卡片边缘显得脏灰廉价；现代移动端仅用 1px 浅边框配 0.05–0.08 轻阴影即可。',
  },
  {
    id: 'px-truncation-device',
    pack: 'pixel',
    dimension: '排版',
    prompt: '设备名过长时，哪种状态行处理更稳妥？',
    specimen: {
      good: {
        kind: 'row_truncation',
        text: 'studio-workstation-macbook-pro-16-m4-max.local',
        badge: '已在线',
        truncate: true,
        badgeNoWrap: true,
        badgeBg: '#eef2ff',
        badgeColor: '#3730a3',
      },
      bad: {
        kind: 'row_truncation',
        text: 'studio-workstation-macbook-pro-16-m4-max.local',
        badge: '已在线',
        truncate: false,
        badgeNoWrap: false,
        badgeBg: '#eef2ff',
        badgeColor: '#3730a3',
      },
    },
    ruleTitle: '动态内容永远要考虑极端长度',
    ruleDetail:
      '真实设备的 Hostname 经常超过 35 个字符；不设截断会让固定宽度的徽章被压折行，破坏整条列表节奏。',
  },
  {
    id: 'px-sharp-vs-round',
    pack: 'pixel',
    dimension: '间距',
    prompt: '哪张卡片的圆角语言更统一协调？',
    specimen: {
      good: {
        kind: 'nested_card',
        outerRadius: '24rpx',
        outerPadding: '22rpx',
        innerRadius: '14rpx',
        innerBg: '#f5f6f8',
        innerBorder: '2rpx solid #e5e7eb',
        title: '本周练习记录',
        subtitle: '已完成 4 次练眼挑战',
        badgeText: '4',
        badgeRadius: '10rpx',
        badgeBg: '#17191b',
      },
      bad: {
        kind: 'nested_card',
        outerRadius: '36rpx',
        outerPadding: '22rpx',
        innerRadius: '0rpx',
        innerBg: '#f5f6f8',
        innerBorder: '2rpx solid #e5e7eb',
        title: '本周练习记录',
        subtitle: '已完成 4 次练眼挑战',
        badgeText: '4',
        badgeRadius: '0rpx',
        badgeBg: '#17191b',
      },
    },
    ruleTitle: '圆角几何语言必须内外一致',
    ruleDetail:
      '圆润大圆角外框里生硬塞入直角（0rpx）内卡会产生强烈视觉冲突；圆角与直角体系不能无序混搭。',
  },
  {
    id: 'px-cta-letterspace',
    pack: 'pixel',
    dimension: '排版',
    prompt: '哪一个行动卡片的按钮排版更克制易读？',
    specimen: {
      good: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '生成结构检查单',
        titleColor: '#17191b',
        tag: 'JSON',
        tagColor: '#6b7280',
        desc: '导出本次评审发现的 5 项对齐与对比度修正建议。',
        descColor: '#5c6370',
        ctaText: '复制修复建议',
        ctaBg: '#17191b',
        ctaColor: '#ffffff',
        ctaFull: true,
        ctaLetterSpacing: '0',
      },
      bad: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '生成结构检查单',
        titleColor: '#17191b',
        tag: 'JSON',
        tagColor: '#6b7280',
        desc: '导出本次评审发现的 5 项对齐与对比度修正建议。',
        descColor: '#5c6370',
        ctaText: '复 制 修 复 建 议',
        ctaBg: '#17191b',
        ctaColor: '#ffffff',
        ctaFull: false,
        ctaLetterSpacing: '6rpx',
      },
    },
    ruleTitle: '中文按钮忌讳强行拉大字距',
    ruleDetail:
      '中文按钮文字加空格或过度拉宽 letter-spacing 会打散词组整体性；全宽或规整内边距+自然字距更干脆。',
  },

  // ==================== 2. 去 AI 味专场 (anti_ai · 10题) ====================
  {
    id: 'ai-slop-badges',
    pack: 'anti_ai',
    dimension: '去 AI 味',
    prompt: '哪一张模块卡片更像真实产品而非 AI 模板？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#e4e7ec',
        radius: '20rpx',
        title: '智能图像归档引擎',
        titleColor: '#17191b',
        meta: '已启用',
        metaColor: '#6b7280',
        desc: '自动识别方向并按日期归档至本地收件箱',
        descColor: '#62666d',
      },
      bad: {
        kind: 'status_card',
        bg: '#f9f7ff',
        borderColor: '#7c3aed',
        borderWidth: '3rpx',
        radius: '24rpx',
        boxShadow: '0 8rpx 20rpx rgba(124, 58, 237, 0.22)',
        title: '智能图像归档引擎',
        titleColor: '#5b21b6',
        desc: '自动识别方向并按日期归档至本地收件箱',
        descColor: '#62666d',
        tags: [
          { text: 'AI 驱动', bg: '#ede9fe', color: '#6d28d9' },
          { text: '极速', bg: '#dbeafe', color: '#1d4ed8' },
          { text: '推荐', bg: '#dcfce7', color: '#15803d' },
        ],
      },
    },
    ruleTitle: '警惕“紫蓝霓虹 + 满屏胶囊”AI 味',
    ruleDetail:
      'AI 默认生成最爱紫蓝边框+发光阴影+一堆彩色胶囊标签；真实产品靠信息主次说话，1 个朴素状态字就够了。',
  },
  {
    id: 'ai-accent-flood',
    pack: 'anti_ai',
    dimension: '去 AI 味',
    prompt: '哪张详情卡对品牌强调色的使用更克制高级？',
    specimen: {
      good: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '导出设计规范',
        titleColor: '#17191b',
        tag: 'DESIGN.md',
        tagColor: '#6b7280',
        desc: '包含色彩、圆角梯度与字体阶梯定义',
        descColor: '#62666d',
        ctaText: '立即复制配置',
        ctaBg: '#2563eb',
        ctaColor: '#ffffff',
      },
      bad: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#2563eb',
        title: '导出设计规范',
        titleColor: '#2563eb',
        tag: 'DESIGN.md',
        tagColor: '#2563eb',
        desc: '包含色彩、圆角梯度与字体阶梯定义',
        descColor: '#3b82f6',
        ctaText: '立即复制配置',
        ctaBg: '#2563eb',
        ctaColor: '#ffffff',
      },
    },
    ruleTitle: '强调色占比低于 10%，留给唯一行动点',
    ruleDetail:
      '把主色涂满边框、标题、角标、正文和按钮会让视觉焦点彻底消失；90% 中性灰阶打底，高亮只给主按钮。',
  },
  {
    id: 'ai-card-nesting',
    pack: 'anti_ai',
    dimension: '层级',
    prompt: '哪一组设置列表的容器结构更干净？',
    specimen: {
      good: {
        kind: 'setting_list',
        containerPadding: '6rpx 22rpx',
        rowCard: false,
        divider: true,
        rows: [
          { label: '自动保存原图', active: true },
          { label: '接收完成震动提示', active: false },
        ],
      },
      bad: {
        kind: 'setting_list',
        containerPadding: '14rpx',
        rowCard: true,
        divider: false,
        rows: [
          { label: '自动保存原图', active: true },
          { label: '接收完成震动提示', active: false },
        ],
      },
    },
    ruleTitle: '禁止“卡片套卡片”的视觉套娃',
    ruleDetail:
      '外层容器已有圆角和底色时，内部每一行只需用极细分隔线隔开；再套一层带描边的小卡片纯属冗余噪音。',
  },
  {
    id: 'ai-fake-minimal-grey',
    pack: 'anti_ai',
    dimension: '对比度',
    prompt: '哪一张白底公告卡的信息可读性更扎实？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '版本更新说明',
        titleColor: '#111827',
        meta: 'v1.4',
        metaColor: '#4b5563',
        desc: '新增本地局域网断线自动重连与历史队列持久化。',
        descColor: '#4b5563',
      },
      bad: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#f3f4f6',
        title: '版本更新说明',
        titleColor: '#9ca3af',
        meta: 'v1.4',
        metaColor: '#d1d5db',
        desc: '新增本地局域网断线自动重连与历史队列持久化。',
        descColor: '#d1d5db',
      },
    },
    ruleTitle: '别把“极简”误解成“把字调淡”',
    ruleDetail:
      '浅灰字配纯白底是常见的伪高级灰陷阱，真机强光下几乎看不清；正文必须维持充足对比度，靠留白而非淡色显高级。',
  },
  {
    id: 'ai-neon-dark-glow',
    pack: 'anti_ai',
    dimension: '去 AI 味',
    prompt: '在暗黑工作台里，哪张服务状态卡更耐看？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#13171b',
        borderColor: '#2a323b',
        radius: '18rpx',
        title: 'Codex 运行队列',
        titleColor: '#eef2f6',
        meta: '空闲',
        metaColor: '#7ee2a8',
        desc: '当前等待手机端传入新截图或语音指令',
        descColor: '#96a2ae',
      },
      bad: {
        kind: 'status_card',
        bg: '#151226',
        borderColor: '#8b5cf6',
        borderWidth: '3rpx',
        radius: '18rpx',
        boxShadow: '0 0 24rpx rgba(56, 189, 248, 0.32)',
        title: 'Codex 运行队列',
        titleColor: '#c4b5fd',
        desc: '当前等待手机端传入新截图或语音指令',
        descColor: '#93c5fd',
        tags: [
          { text: 'ONLINE', bg: '#312e81', color: '#a5b4fc' },
          { text: 'TURBO', bg: '#0e7490', color: '#67e8f9' },
        ],
      },
    },
    ruleTitle: '暗黑模式最忌讳赛博霓虹泛光',
    ruleDetail:
      '紫底蓝字加霓虹发光描边是典型的 AI 科幻套皮；工具类暗色界面用中性炭黑灰阶 + 1 处克制状态色才久看不累。',
  },
  {
    id: 'ai-prefix-clutter',
    pack: 'anti_ai',
    dimension: '去 AI 味',
    prompt: '哪一个引导弹窗的文案与标题更利落专业？',
    specimen: {
      good: {
        kind: 'dialog_cta',
        title: '切换为局域网直连',
        desc: '照片将直接发送至同一 Wi-Fi 下的桌面端，不经过云端中转。',
        cancelText: '暂不切换',
        confirmText: '立即切换',
        cancelVariant: 'ghost',
        confirmVariant: 'solid_dark',
      },
      bad: {
        kind: 'dialog_cta',
        title: '【重磅升级】全新局域网极速直连模式来袭！',
        desc: '即刻开启零延迟跨屏智能传图新体验，安全高效省心！',
        cancelText: '以后再说',
        confirmText: '立即体验',
        cancelVariant: 'solid_blue',
        confirmVariant: 'solid_dark',
      },
    },
    ruleTitle: '工具类文案去掉营销感叹号与方括号标签',
    ruleDetail:
      '【重磅】【全新】和感叹号堆砌充满廉价广告感；用平静客观的动词说明白变化和收益，产品信任感立刻上升。',
  },
  {
    id: 'ai-semantic-color-misuse',
    pack: 'anti_ai',
    dimension: '对比度',
    prompt: '哪张“同步完成”提示卡的颜色语义更准确？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#d1fae5',
        title: '12 张图片同步完成',
        titleColor: '#111827',
        meta: '成功',
        metaColor: '#16794b',
        desc: '已自动完成方向校正与重复文件去重',
        descColor: '#4b5563',
      },
      bad: {
        kind: 'status_card',
        bg: '#fef2f2',
        borderColor: '#ef4444',
        title: '12 张图片同步完成',
        titleColor: '#b91c1c',
        meta: '已完成',
        metaColor: '#dc2626',
        desc: '已自动完成方向校正与重复文件去重',
        descColor: '#ef4444',
      },
    },
    ruleTitle: '语义色必须严格绑定业务含义',
    ruleDetail:
      '成功态使用警戒红会立刻让用户误以为“传输出错了”；红色只留给危险删除与异常报错，绿色/中性色表达完成。',
  },
  {
    id: 'ai-pastel-rainbow-tags',
    pack: 'anti_ai',
    dimension: '去 AI 味',
    prompt: '哪一张规范摘要卡的标签克制得更像高级软件？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: 'Workspace 会话规范',
        titleColor: '#17191b',
        meta: '3 项规则',
        metaColor: '#6b7280',
        desc: '保持单列垂直流，移除多余装饰角标与渐变分隔条。',
        descColor: '#525866',
      },
      bad: {
        kind: 'status_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: 'Workspace 会话规范',
        titleColor: '#17191b',
        desc: '保持单列垂直流，移除多余装饰角标与渐变分隔条。',
        descColor: '#525866',
        tags: [
          { text: '结构优先', bg: '#fef3c7', color: '#b45309' },
          { text: 'V2.0', bg: '#fce7f3', color: '#be185d' },
          { text: 'HOT', bg: '#fee2e2', color: '#b91c1c' },
        ],
      },
    },
    ruleTitle: '没有筛选或紧急区分意义，就不要贴彩色胶囊',
    ruleDetail:
      '每张卡片右上角挂三颗糖果色标签是 AI 模板最经典的冗余习惯，纯文字 meta 信息反而更轻盈。',
  },
  {
    id: 'ai-card-in-card-metrics',
    pack: 'anti_ai',
    dimension: '层级',
    prompt: '哪组摘要面板减少了一层多余的视觉框线？',
    specimen: {
      good: {
        kind: 'setting_list',
        containerPadding: '8rpx 22rpx',
        rowCard: false,
        divider: true,
        rows: [
          { label: '图片自动旋转', hint: '按 EXIF 校正方向', active: true },
          { label: 'MD5 自动去重', hint: '跳过重复原图', active: true },
        ],
      },
      bad: {
        kind: 'setting_list',
        containerPadding: '16rpx',
        rowCard: true,
        divider: false,
        rows: [
          { label: '图片自动旋转', hint: '按 EXIF 校正方向', active: true },
          { label: 'MD5 自动去重', hint: '跳过重复原图', active: true },
        ],
      },
    },
    ruleTitle: '用负空间与细线分组，替代一层层描边盒子',
    ruleDetail:
      '当卡片套卡片再加上副标题时，屏幕里会瞬间出现十几条横竖框线，大幅增加用户眼动负担。',
  },
  {
    id: 'ai-washed-out-cta',
    pack: 'anti_ai',
    dimension: '对比度',
    prompt: '哪张下载卡的按钮对比度与视觉抓手更明确？',
    specimen: {
      good: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: 'macOS 桌面端安装包',
        titleColor: '#17191b',
        tag: 'ARM64',
        tagColor: '#6b7280',
        desc: '包含内置局域网服务与多 Agent CLI 自动探测。',
        descColor: '#5c6370',
        ctaText: '下载 .dmg 安装包',
        ctaBg: '#17191b',
        ctaColor: '#ffffff',
      },
      bad: {
        kind: 'action_card',
        bg: '#f8fafc',
        borderColor: '#e2e8f0',
        title: 'macOS 桌面端安装包',
        titleColor: '#64748b',
        tag: 'ARM64',
        tagColor: '#94a3b8',
        desc: '包含内置局域网服务与多 Agent CLI 自动探测。',
        descColor: '#94a3b8',
        ctaText: '下载 .dmg 安装包',
        ctaBg: '#e2e8f0',
        ctaColor: '#94a3b8',
      },
    },
    ruleTitle: '可点击主按钮不能做成“看起来像禁用态”',
    ruleDetail:
      '浅灰按钮配浅灰文字（#e2e8f0 + #94a3b8）会让用户误以为功能不可用；主按钮需要高对比实底明确传达可点击性。',
  },

  // ==================== 3. 移动端实战 (mobile · 10题) ====================
  {
    id: 'mb-cta-hierarchy',
    pack: 'mobile',
    dimension: '层级',
    prompt: '哪一个确认弹窗的操作主次更清晰？',
    specimen: {
      good: {
        kind: 'dialog_cta',
        title: '断开桌面端连接',
        desc: '断开后当前会话队列仍会保留，稍后可重新扫码恢复同步。',
        cancelText: '取消',
        confirmText: '确认断开',
        cancelVariant: 'ghost',
        confirmVariant: 'solid_dark',
      },
      bad: {
        kind: 'dialog_cta',
        title: '断开桌面端连接',
        desc: '断开后当前会话队列仍会保留，稍后可重新扫码恢复同步。',
        cancelText: '取消',
        confirmText: '确认断开',
        cancelVariant: 'solid_blue',
        confirmVariant: 'solid_dark',
      },
    },
    ruleTitle: '同一弹窗只保留 1 个高对比度主按钮',
    ruleDetail:
      '“取消”和“确认”都做成实心强色会争夺注意力并提高误触率；次要操作降级为中性浅灰或线框按钮。',
  },
  {
    id: 'mb-dark-contrast',
    pack: 'mobile',
    dimension: '对比度',
    prompt: '哪个暗黑模式状态卡片的可读性更可靠？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#111519',
        borderColor: '#2b333d',
        title: 'Antigravity CLI 节点',
        titleColor: '#f2f5f7',
        meta: '在线 19ms',
        metaColor: '#7ee2a8',
        desc: '局域网信道稳定，支持 1080p 连续传图',
        descColor: '#9ca8b4',
      },
      bad: {
        kind: 'status_card',
        bg: '#1b2026',
        borderColor: '#252b33',
        title: 'Antigravity CLI 节点',
        titleColor: '#59636e',
        meta: '在线 19ms',
        metaColor: '#3d584b',
        desc: '局域网信道稳定，支持 1080p 连续传图',
        descColor: '#3a424b',
      },
    },
    ruleTitle: '暗黑模式不能靠把所有文字调暗实现',
    ruleDetail:
      '低饱和灰字配深灰底在电脑大屏勉强能看，到了手机户外亮度下几乎隐身；标题与辅助字都需守住对比度下限。',
  },
  {
    id: 'mb-input-feedback',
    pack: 'mobile',
    dimension: '对比度',
    prompt: '哪一个表单校验错误态对用户更友好？',
    specimen: {
      good: {
        kind: 'form_field',
        label: '服务端口',
        value: '80',
        borderColor: '#c93440',
        helperText: '请填写 1024–65535 之间的可用端口',
        helperColor: '#c93440',
      },
      bad: {
        kind: 'form_field',
        label: '服务端口',
        value: '80',
        borderColor: '#e7b4b8',
        helperText: '输入异常',
        helperColor: '#9ca3af',
      },
    },
    ruleTitle: '错误反馈必须“看得见 + 知道怎么改”',
    ruleDetail:
      '淡红边框配一句模糊的“输入异常”毫无帮助；高对比报错边框加上具体范围提示，用户一眼就能修正。',
  },
  {
    id: 'mb-danger-action',
    pack: 'mobile',
    dimension: '层级',
    prompt: '涉及清空本地缓存的高危确认框，哪种按钮配色更合理？',
    specimen: {
      good: {
        kind: 'dialog_cta',
        title: '清空历史记录',
        desc: '将移除本机缓存的 24 条会话记录，桌面端原文件不受影响。',
        cancelText: '保留记录',
        confirmText: '确认清空',
        cancelVariant: 'ghost',
        confirmVariant: 'solid_danger',
      },
      bad: {
        kind: 'dialog_cta',
        title: '清空历史记录',
        desc: '将移除本机缓存的 24 条会话记录，桌面端原文件不受影响。',
        cancelText: '保留记录',
        confirmText: '确认清空',
        cancelVariant: 'solid_dark',
        confirmVariant: 'ghost',
      },
    },
    ruleTitle: '不可逆删除动作要用危险红突出警示',
    ruleDetail:
      '把“保留记录”做成黑色实心主按钮、把“确认清空”弱化成浅灰底会颠倒动作语义，高危确认应明确红色提示。',
  },
  {
    id: 'mb-dialog-padding',
    pack: 'mobile',
    dimension: '间距',
    prompt: '哪一个手机弹窗的内边距与按钮间距更稳？',
    specimen: {
      good: {
        kind: 'dialog_cta',
        title: '授权本地网络权限',
        desc: '请在系统设置中允许访问局域网设备，以完成桌面端自动发现。',
        cancelText: '稍后设置',
        confirmText: '前往设置',
        cancelVariant: 'ghost',
        confirmVariant: 'solid_dark',
        padding: '26rpx',
      },
      bad: {
        kind: 'dialog_cta',
        title: '授权本地网络权限',
        desc: '请在系统设置中允许访问局域网设备，以完成桌面端自动发现。',
        cancelText: '稍后设置',
        confirmText: '前往设置',
        cancelVariant: 'ghost',
        confirmVariant: 'solid_dark',
        padding: '10rpx',
        stacked: true,
      },
    },
    ruleTitle: '移动端按钮高度与外围呼吸区不可妥协',
    ruleDetail:
      '弹窗内边距压缩到 10rpx 加上按钮堆叠挤压，会直接导致大拇指误触；横向双键配 24rpx+ 内边距更稳定。',
  },
  {
    id: 'mb-form-hierarchy',
    pack: 'mobile',
    dimension: '层级',
    prompt: '哪一个表单输入框的“标签 vs 输入值”层级更自然？',
    specimen: {
      good: {
        kind: 'form_field',
        label: '设备备注名',
        labelWeight: 500,
        labelColor: '#525866',
        value: 'Studio-MacBook-Pro',
        valueColor: '#17191b',
        borderColor: '#d1d5db',
        fieldHeight: '72rpx',
        helperText: '仅用于本地多设备切换识别',
        helperColor: '#6b7280',
      },
      bad: {
        kind: 'form_field',
        label: '设备备注名',
        labelWeight: 800,
        labelColor: '#111827',
        value: 'Studio-MacBook-Pro',
        valueColor: '#9ca3af',
        borderColor: '#d1d5db',
        fieldHeight: '50rpx',
        helperText: '仅用于本地多设备切换识别',
        helperColor: '#6b7280',
      },
    },
    ruleTitle: '输入值必须比字段标签更清晰，且热区 >= 72rpx',
    ruleDetail:
      '标签加粗全黑、输入内容却是浅灰会让用户误以为那是占位符；同时 50rpx 高的输入框在手机上极难精准点中。',
  },
  {
    id: 'mb-list-alignment',
    pack: 'mobile',
    dimension: '排版',
    prompt: '哪组设置行的开关与文字对齐更舒服？',
    specimen: {
      good: {
        kind: 'setting_list',
        containerPadding: '8rpx 22rpx',
        rowCard: false,
        divider: true,
        alignTop: false,
        compactSwitch: false,
        rows: [
          { label: '拍照后自动注入会话', hint: '省去二次确认', active: true },
          { label: '弱网自动压缩预览图', hint: '加快传图速度', active: false },
        ],
      },
      bad: {
        kind: 'setting_list',
        containerPadding: '8rpx 22rpx',
        rowCard: false,
        divider: true,
        alignTop: true,
        compactSwitch: true,
        rows: [
          { label: '拍照后自动注入会话', hint: '省去二次确认', active: true },
          { label: '弱网自动压缩预览图', hint: '加快传图速度', active: false },
        ],
      },
    },
    ruleTitle: '双行设置项右侧控件应垂直居中对齐',
    ruleDetail:
      '右侧开关顶格贴上边且缩得过小，会导致整行重心歪斜、拇指点击反馈弱；垂直居中+标准开关尺寸最顺手。',
  },
  {
    id: 'mb-dark-form-contrast',
    pack: 'mobile',
    dimension: '对比度',
    prompt: '哪一个配置输入框的边界清晰度更符合移动端习惯？',
    specimen: {
      good: {
        kind: 'form_field',
        label: '局域网 IP 地址',
        value: '192.168.1.10',
        borderColor: '#cbd5e1',
        borderWidth: '2rpx',
        fieldHeight: '72rpx',
        radius: '14rpx',
        helperText: '支持手动输入或扫描桌面二维码自动填入',
        helperColor: '#64748b',
      },
      bad: {
        kind: 'form_field',
        label: '局域网 IP 地址',
        value: '192.168.1.10',
        borderColor: '#f1f5f9',
        borderWidth: '2rpx',
        fieldHeight: '72rpx',
        radius: '4rpx',
        helperText: '支持手动输入或扫描桌面二维码自动填入',
        helperColor: '#cbd5e1',
      },
    },
    ruleTitle: '白底输入框边框不能浅到“看不见边界”',
    ruleDetail:
      '极浅边框（#f1f5f9）在手机高亮度屏幕上会完全融进背景里，用户找不到点击区域；需维持明显的中性灰框线。',
  },
  {
    id: 'mb-dark-alert-readability',
    pack: 'mobile',
    dimension: '对比度',
    prompt: '在深色背景下，哪张断线告警卡更容易第一时间读懂？',
    specimen: {
      good: {
        kind: 'status_card',
        bg: '#141619',
        borderColor: '#7f1d1d',
        title: '桌面端服务已离线',
        titleColor: '#f8fafc',
        meta: '超时',
        metaColor: '#fca5a5',
        desc: '请确认电脑端软件仍在运行，且手机与电脑处于同一 Wi-Fi。',
        descColor: '#cbd5e1',
      },
      bad: {
        kind: 'status_card',
        bg: '#2b1215',
        borderColor: '#ef4444',
        title: '桌面端服务已离线',
        titleColor: '#ef4444',
        meta: '超时',
        metaColor: '#dc2626',
        desc: '请确认电脑端软件仍在运行，且手机与电脑处于同一 Wi-Fi。',
        descColor: '#991b1b',
      },
    },
    ruleTitle: '深色告警卡的正文依然要用浅灰/纯白保证可读',
    ruleDetail:
      '红底配暗红字在手机上几乎糊成一团；深色模式告警应由暗红边框 + 亮红角标传达警告，正文仍保持高对比浅色。',
  },
  {
    id: 'mb-empty-state-action',
    pack: 'mobile',
    dimension: '层级',
    prompt: '当目录暂无文件时，哪张空状态卡片的操作指引更到位？',
    specimen: {
      good: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '当前工作区暂无截图',
        titleColor: '#17191b',
        tag: '0 项',
        tagColor: '#6b7280',
        desc: '点击下方按钮直接拍摄或从相册批量导入待分析页面。',
        descColor: '#5c6370',
        ctaText: '立即拍摄导入',
        ctaBg: '#17191b',
        ctaColor: '#ffffff',
      },
      bad: {
        kind: 'action_card',
        bg: '#ffffff',
        borderColor: '#e5e7eb',
        title: '暂无数据',
        titleColor: '#9ca3af',
        desc: '这里空空如也。',
        descColor: '#9ca3af',
        ctaText: '刷新重试',
        ctaBg: '#f3f4f6',
        ctaColor: '#6b7280',
      },
    },
    ruleTitle: '空状态页不是报错页，要给直接的下一步动作',
    ruleDetail:
      '“暂无数据 + 刷新重试”在首次使用时只会把用户卡死；用友好说明加 1 个清晰的导入/创建主按钮完成闭环。',
  },
];

export function getDailyDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const mm = m < 10 ? `0${m}` : String(m);
  const dd = d < 10 ? `0${d}` : String(d);
  return `${y}-${mm}-${dd}`;
}

export function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPracticeRound(
  mode: PracticeModeId = 'daily',
  dateKey: string = getDailyDateKey(),
  randomFn?: () => number
): PracticeRoundItem[] {
  const source =
    mode === 'daily' || mode === 'all'
      ? UI_PRACTICE_QUESTIONS
      : UI_PRACTICE_QUESTIONS.filter((q) => q.pack === mode);

  const rng =
    randomFn ||
    (mode === 'daily' ? createSeededRandom(`ui-practice-${dateKey}`) : Math.random);

  const pool = [...source];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const picked = mode === 'daily' ? pool.slice(0, 5) : pool;
  return picked.map((question) => ({
    question,
    goodSlot: rng() >= 0.5 ? 'A' : 'B',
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
    if (typeof data.bestAccuracy !== 'number') {
      return null;
    }
    return {
      roundsCompleted:
        typeof data.roundsCompleted === 'number' ? data.roundsCompleted : 1,
      bestAccuracy: data.bestAccuracy,
      lastRank: typeof data.lastRank === 'string' ? data.lastRank : '',
      dailyDateKey:
        typeof data.dailyDateKey === 'string' ? data.dailyDateKey : undefined,
      dailyScore:
        typeof data.dailyScore === 'number' ? data.dailyScore : undefined,
      dailyTotal:
        typeof data.dailyTotal === 'number' ? data.dailyTotal : undefined,
    };
  } catch {
    return null;
  }
}

export function savePracticeStats(
  report: PracticeReport,
  mode: PracticeModeId,
  dateKey: string = getDailyDateKey()
): PracticeSavedStats {
  const prev = loadPracticeStats();
  const isDaily = mode === 'daily';
  const next: PracticeSavedStats = {
    roundsCompleted: (prev?.roundsCompleted || 0) + 1,
    bestAccuracy: Math.max(prev?.bestAccuracy || 0, report.accuracy),
    lastRank: report.rankTitle,
    dailyDateKey: isDaily ? dateKey : prev?.dailyDateKey,
    dailyScore: isDaily ? report.score : prev?.dailyScore,
    dailyTotal: isDaily ? report.total : prev?.dailyTotal,
  };
  try {
    Taro.setStorageSync(STORAGE_STATS_KEY, next);
  } catch {
    // ignore
  }
  return next;
}
