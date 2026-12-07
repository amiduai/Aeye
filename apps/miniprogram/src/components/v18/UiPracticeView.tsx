import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from '@tarojs/components';
import type { MiniThemeSpec } from '../../services/theme';
import { VectorIcon } from '../VectorIcon';
import { UiPracticeSpecimen } from './UiPracticeSpecimens';
import {
  computePracticeReport,
  createPracticeRound,
  loadPracticeStats,
  savePracticeStats,
  type PracticeAnswerRecord,
  type PracticeRoundItem,
  type PracticeSavedStats,
} from './uiPracticeData';

interface UiPracticeViewProps {
  theme: MiniThemeSpec;
  onExit: () => void;
}

type PracticePhase = 'play' | 'summary' | 'review';

function padTwo(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function UiPracticeView({ theme, onExit }: UiPracticeViewProps) {
  const [round, setRound] = useState<PracticeRoundItem[]>(() => createPracticeRound());
  const [index, setIndex] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<'A' | 'B' | null>(null);
  const [records, setRecords] = useState<PracticeAnswerRecord[]>([]);
  const [phase, setPhase] = useState<PracticePhase>('play');
  const [reviewQuestionId, setReviewQuestionId] = useState<string | null>(null);
  const [savedStats, setSavedStats] = useState<PracticeSavedStats | null>(() =>
    loadPracticeStats()
  );

  const total = round.length;
  const activeItem = round[index];
  const score = useMemo(() => records.filter((r) => r.correct).length, [records]);
  const report = useMemo(() => computePracticeReport(records), [records]);

  const handleRestart = () => {
    setRound(createPracticeRound());
    setIndex(0);
    setSelectedSlot(null);
    setRecords([]);
    setReviewQuestionId(null);
    setPhase('play');
  };

  const handleChoose = (slot: 'A' | 'B') => {
    if (selectedSlot !== null || !activeItem) return;
    setSelectedSlot(slot);
    const correct = slot === activeItem.goodSlot;
    setRecords((prev) => [
      ...prev,
      {
        questionId: activeItem.question.id,
        dimension: activeItem.question.dimension,
        chosenSlot: slot,
        goodSlot: activeItem.goodSlot,
        correct,
      },
    ]);
  };

  const handleNext = () => {
    if (index + 1 < total) {
      setIndex((prev) => prev + 1);
      setSelectedSlot(null);
      return;
    }
    const finalReport = computePracticeReport(records);
    const updatedStats = savePracticeStats(finalReport);
    setSavedStats(updatedStats);
    setPhase('summary');
  };

  if (phase === 'review' && reviewQuestionId) {
    const item = round.find((r) => r.question.id === reviewQuestionId);
    const rec = records.find((r) => r.questionId === reviewQuestionId);
    if (item && rec) {
      return (
        <View className='v18-up-page'>
          <View className='v18-up-meta-bar'>
            <View className='v18-up-chip'>
              <Text>{item.question.dimension}</Text>
            </View>
            <Text className='v18-up-meta-right'>
              你选了 {rec.chosenSlot} · 更佳为 {item.goodSlot}
            </Text>
          </View>

          <Text className='v18-up-prompt'>{item.question.prompt}</Text>

          <ScrollView scrollY className='v18-up-scroll'>
            <View className='v18-up-pair'>
              {(['A', 'B'] as const).map((slot) => {
                const isGood = slot === item.goodSlot;
                const isChosen = slot === rec.chosenSlot;
                const variant = isGood ? 'good' : 'bad';
                const stateClass = isGood
                  ? 'is-good'
                  : isChosen
                    ? 'is-bad'
                    : 'is-dim';
                return (
                  <View key={slot} className={`v18-up-choice ${stateClass}`}>
                    <View className='v18-up-choice-head'>
                      <View className='v18-up-slot-badge'>
                        <Text>{slot}</Text>
                      </View>
                      <Text className={`v18-up-verdict ${isGood ? 'good' : 'bad'}`}>
                        {isGood ? '更佳方案' : '存在缺陷'}
                      </Text>
                    </View>
                    <UiPracticeSpecimen kind={item.question.specimen} variant={variant} />
                  </View>
                );
              })}

              <View className='v18-up-rule-box'>
                <Text className='v18-up-rule-title'>{item.question.ruleTitle}</Text>
                <Text className='v18-up-rule-detail'>{item.question.ruleDetail}</Text>
              </View>
            </View>
          </ScrollView>

          <View className='v18-up-footer'>
            <View
              className='v18-primary-btn v18-up-fullbtn'
              onClick={() => setPhase('summary')}
            >
              <Text>返回报告</Text>
            </View>
            <View className='v18-safe-bottom' />
          </View>
        </View>
      );
    }
  }

  if (phase === 'summary') {
    const missedItems = round.filter((item) =>
      report.missedIds.includes(item.question.id)
    );

    return (
      <View className='v18-up-page'>
        <ScrollView scrollY className='v18-up-scroll'>
          <View className='v18-up-summary-hero'>
            <View className='v18-up-summary-top'>
              <Text className='v18-up-rank-kicker'>本轮审美段位</Text>
              {savedStats && (
                <Text className='v18-up-best-tag mono-font'>
                  最高 {savedStats.bestScore}/{savedStats.bestTotal}
                </Text>
              )}
            </View>
            <View className='v18-up-score-row'>
              <Text className='v18-up-rank-title'>{report.rankTitle}</Text>
              <Text className='v18-up-score-num mono-font'>
                {report.score}
                <Text className='v18-up-score-den'> / {report.total}</Text>
              </Text>
            </View>
            <Text className='v18-up-rank-summary'>{report.rankSummary}</Text>
          </View>

          <View className='v18-up-section'>
            <Text className='v18-up-section-title'>五维能力分布</Text>
            <View className='v18-up-dims'>
              {report.dimensions.map((dim) => (
                <View key={dim.dimension} className='v18-up-dim-row'>
                  <Text className='v18-up-dim-name'>{dim.dimension}</Text>
                  <View className='v18-up-dim-track'>
                    <View
                      className='v18-up-dim-fill'
                      style={{ width: `${dim.accuracy}%` }}
                    />
                  </View>
                  <Text className='v18-up-dim-val mono-font'>
                    {dim.correct}/{dim.total}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View className='v18-up-section'>
            <Text className='v18-up-section-title'>
              {missedItems.length > 0
                ? `错题复盘 (${missedItems.length})`
                : '全对通关'}
            </Text>
            {missedItems.length === 0 ? (
              <View className='v18-up-perfect-card'>
                <VectorIcon name='check' theme={theme} color={theme.success} size={34} />
                <Text className='v18-up-perfect-text'>
                  本轮 10 题全部命中，可再次洗牌随机出题巩固直觉。
                </Text>
              </View>
            ) : (
              <View className='v18-up-missed-list'>
                {missedItems.map((item) => (
                  <View
                    key={item.question.id}
                    className='v18-up-missed-item'
                    onClick={() => {
                      setReviewQuestionId(item.question.id);
                      setPhase('review');
                    }}
                  >
                    <View className='v18-up-missed-body'>
                      <Text className='v18-up-missed-dim'>{item.question.dimension}</Text>
                      <Text className='v18-up-missed-title'>
                        {item.question.ruleTitle}
                      </Text>
                    </View>
                    <VectorIcon name='arrow' theme={theme} color={theme.muted} size={32} />
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <View className='v18-up-footer'>
          <View className='v18-up-footer-actions'>
            <View className='v18-up-sec-btn' onClick={onExit}>
              <Text>返回工具箱</Text>
            </View>
            <View
              className='v18-primary-btn v18-up-main-btn'
              onClick={handleRestart}
            >
              <Text>再来一轮</Text>
            </View>
          </View>
          <View className='v18-safe-bottom' />
        </View>
      </View>
    );
  }

  if (!activeItem) return null;

  const answered = selectedSlot !== null;
  const progressPct = Math.round(((index + (answered ? 1 : 0)) / total) * 100);
  const currentRecord = answered ? records[records.length - 1] : null;

  return (
    <View className='v18-up-page'>
      <View className='v18-up-progress-track'>
        <View className='v18-up-progress-fill' style={{ width: `${progressPct}%` }} />
      </View>

      <View className='v18-up-meta-bar'>
        <View className='v18-up-meta-left'>
          <Text className='v18-up-step mono-font'>
            {padTwo(index + 1)} / {padTwo(total)}
          </Text>
          <View className='v18-up-chip'>
            <Text>{activeItem.question.dimension}</Text>
          </View>
        </View>
        <Text className='v18-up-meta-right mono-font'>
          命中 {score}
        </Text>
      </View>

      <Text className='v18-up-prompt'>{activeItem.question.prompt}</Text>

      <ScrollView scrollY className='v18-up-scroll'>
        <View className='v18-up-pair'>
          {(['A', 'B'] as const).map((slot) => {
            const isGood = slot === activeItem.goodSlot;
            const isChosen = slot === selectedSlot;
            const variant = isGood ? 'good' : 'bad';

            let stateClass = '';
            if (answered) {
              if (isGood) {
                stateClass = 'is-good';
              } else if (isChosen) {
                stateClass = 'is-bad';
              } else {
                stateClass = 'is-dim';
              }
            }

            return (
              <View
                key={`${activeItem.question.id}-${slot}`}
                className={`v18-up-choice ${stateClass}`}
                onClick={() => handleChoose(slot)}
              >
                <View className='v18-up-choice-head'>
                  <View className='v18-up-slot-badge'>
                    <Text>{slot}</Text>
                  </View>
                  {answered ? (
                    <Text className={`v18-up-verdict ${isGood ? 'good' : 'bad'}`}>
                      {isGood
                        ? isChosen
                          ? '判断准确'
                          : '更佳方案'
                        : isChosen
                          ? '存在缺陷'
                          : '缺陷项'}
                    </Text>
                  ) : (
                    <Text className='v18-up-hint'>点选此方案</Text>
                  )}
                </View>
                <UiPracticeSpecimen
                  kind={activeItem.question.specimen}
                  variant={variant}
                />
              </View>
            );
          })}

          {answered && currentRecord && (
            <View
              className={`v18-up-rule-box ${currentRecord.correct ? 'ok' : 'miss'}`}
            >
              <View className='v18-up-rule-head'>
                <VectorIcon
                  name={currentRecord.correct ? 'check' : 'close'}
                  theme={theme}
                  color={currentRecord.correct ? theme.success : theme.danger}
                  size={30}
                />
                <Text className='v18-up-rule-title'>
                  {activeItem.question.ruleTitle}
                </Text>
              </View>
              <Text className='v18-up-rule-detail'>
                {activeItem.question.ruleDetail}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View className='v18-up-footer'>
        {answered ? (
          <View className='v18-primary-btn v18-up-fullbtn' onClick={handleNext}>
            <Text>{index + 1 < total ? '下一题' : '查看成绩单'}</Text>
          </View>
        ) : (
          <View className='v18-up-idle-tip'>
            <Text>对比 A / B 细节差异，点击更规范的一项</Text>
          </View>
        )}
        <View className='v18-safe-bottom' />
      </View>
    </View>
  );
}
