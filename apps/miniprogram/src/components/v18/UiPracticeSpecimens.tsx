import { Text, View } from '@tarojs/components';
import type { SpecimenKind } from './uiPracticeData';

interface SpecimenProps {
  kind: SpecimenKind;
  variant: 'good' | 'bad';
}

/**
 * Renders an authentic mini UI specimen for A/B aesthetic comparison.
 * Uses fixed specimen surface palettes so intentional flaws (contrast, AI slop,
 * concentric radius, truncation) remain true regardless of the active app theme.
 */
export function UiPracticeSpecimen({ kind, variant }: SpecimenProps) {
  const good = variant === 'good';

  switch (kind) {
    case 'cta_hierarchy':
      return (
        <View className='v18-sp-card v18-sp-card--light'>
          <Text className='v18-sp-title'>断开桌面端连接</Text>
          <Text className='v18-sp-desc'>
            断开后当前会话队列仍会保留，稍后可重新扫码恢复同步。
          </Text>
          <View className='v18-sp-btn-row'>
            <View
              className={
                good ? 'v18-sp-btn v18-sp-btn--ghost' : 'v18-sp-btn v18-sp-btn--solid-blue'
              }
            >
              <Text>取消</Text>
            </View>
            <View className='v18-sp-btn v18-sp-btn--solid-dark'>
              <Text>确认断开</Text>
            </View>
          </View>
        </View>
      );

    case 'concentric_radius':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={{
            padding: '24rpx',
            borderRadius: '36rpx',
          }}
        >
          <View
            style={{
              height: '92rpx',
              borderRadius: good ? '16rpx' : '36rpx',
              backgroundColor: '#e9eef5',
              border: '2rpx solid #d4dde8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 22rpx',
            }}
          >
            <View>
              <Text style={{ display: 'block', fontSize: '26rpx', fontWeight: 650, color: '#17191b' }}>
                桌面截图工作区
              </Text>
              <Text style={{ display: 'block', fontSize: '21rpx', color: '#6b7280', marginTop: '4rpx' }}>
                3 张图片已正立归档
              </Text>
            </View>
            <View
              style={{
                width: '40rpx',
                height: '40rpx',
                borderRadius: good ? '10rpx' : '20rpx',
                backgroundColor: '#17191b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: '20rpx', fontWeight: 700 }}>3</Text>
            </View>
          </View>
        </View>
      );

    case 'card_breathing':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={{
            padding: good ? '26rpx 24rpx' : '8rpx 10rpx',
            borderRadius: '20rpx',
          }}
        >
          <View
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: good ? '12rpx' : '2rpx',
            }}
          >
            <Text style={{ fontSize: '27rpx', fontWeight: 700, color: '#17191b' }}>
              构建检查报告
            </Text>
            <Text style={{ fontSize: '21rpx', color: '#16794b', fontWeight: 600 }}>
              已通过
            </Text>
          </View>
          <Text
            style={{
              display: 'block',
              fontSize: '23rpx',
              lineHeight: good ? '34rpx' : '26rpx',
              color: '#525866',
            }}
          >
            类型校验与核心单测全部通过，未发现跨端协议字段冲突。
          </Text>
        </View>
      );

    case 'dark_contrast':
      return (
        <View
          className='v18-sp-card'
          style={{
            backgroundColor: good ? '#111519' : '#1b2026',
            borderColor: good ? '#2b333d' : '#252b33',
          }}
        >
          <View style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text
              style={{
                fontSize: '27rpx',
                fontWeight: 650,
                color: good ? '#f2f5f7' : '#59636e',
              }}
            >
              Antigravity CLI 节点
            </Text>
            <Text
              style={{
                fontSize: '22rpx',
                fontWeight: 600,
                color: good ? '#7ee2a8' : '#3d584b',
              }}
            >
              在线 19ms
            </Text>
          </View>
          <Text
            style={{
              display: 'block',
              marginTop: '10rpx',
              fontSize: '22rpx',
              color: good ? '#9ca8b4' : '#3a424b',
            }}
          >
            局域网信道稳定，支持 1080p 连续传图
          </Text>
        </View>
      );

    case 'anti_ai_slop':
      return (
        <View
          className='v18-sp-card'
          style={
            good
              ? {
                  backgroundColor: '#ffffff',
                  borderColor: '#e4e7ec',
                  borderRadius: '20rpx',
                }
              : {
                  backgroundColor: '#f9f7ff',
                  borderWidth: '3rpx',
                  borderColor: '#7c3aed',
                  borderRadius: '24rpx',
                  boxShadow: '0 8rpx 20rpx rgba(124, 58, 237, 0.22)',
                }
          }
        >
          <View style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12rpx' }}>
            <Text
              style={{
                fontSize: '27rpx',
                fontWeight: 700,
                color: good ? '#17191b' : '#5b21b6',
              }}
            >
              智能图像归档引擎
            </Text>
            {good ? (
              <Text style={{ fontSize: '21rpx', color: '#6b7280', fontWeight: 500 }}>
                已启用
              </Text>
            ) : (
              <View style={{ display: 'flex', gap: '6rpx' }}>
                <View style={{ backgroundColor: '#ede9fe', padding: '2rpx 10rpx', borderRadius: '999rpx' }}>
                  <Text style={{ fontSize: '18rpx', color: '#6d28d9', fontWeight: 650 }}>AI 驱动</Text>
                </View>
                <View style={{ backgroundColor: '#dbeafe', padding: '2rpx 10rpx', borderRadius: '999rpx' }}>
                  <Text style={{ fontSize: '18rpx', color: '#1d4ed8', fontWeight: 650 }}>极速</Text>
                </View>
                <View style={{ backgroundColor: '#dcfce7', padding: '2rpx 10rpx', borderRadius: '999rpx' }}>
                  <Text style={{ fontSize: '18rpx', color: '#15803d', fontWeight: 650 }}>推荐</Text>
                </View>
              </View>
            )}
          </View>
          <Text style={{ display: 'block', marginTop: '10rpx', fontSize: '22rpx', color: '#62666d' }}>
            自动识别方向并按日期归档至本地收件箱
          </Text>
        </View>
      );

    case 'list_nesting':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={{ padding: good ? '6rpx 22rpx' : '14rpx' }}
        >
          {['自动保存原图', '接收完成震动提示'].map((label, idx) => (
            <View
              key={label}
              style={
                good
                  ? {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '16rpx 0',
                      borderBottom: idx === 0 ? '2rpx solid #eceef2' : 'none',
                    }
                  : {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '14rpx 16rpx',
                      marginBottom: idx === 0 ? '10rpx' : '0',
                      backgroundColor: '#f7f8fa',
                      border: '2rpx solid #d9dee7',
                      borderRadius: '14rpx',
                    }
              }
            >
              <Text style={{ fontSize: '24rpx', fontWeight: 550, color: '#17191b' }}>
                {label}
              </Text>
              <View
                style={{
                  width: '48rpx',
                  height: '26rpx',
                  borderRadius: '999rpx',
                  backgroundColor: idx === 0 ? '#17191b' : '#d5d9e0',
                  padding: '3rpx',
                  display: 'flex',
                  justifyContent: idx === 0 ? 'flex-end' : 'flex-start',
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: '20rpx',
                    height: '20rpx',
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      );

    case 'alignment_tabular':
      return (
        <View className='v18-sp-card v18-sp-card--light' style={{ padding: '18rpx 22rpx' }}>
          {[
            { label: '今日传图', num: '112.40 MB' },
            { label: '本月累计', num: '888.88 MB' },
          ].map((row, idx) => (
            <View
              key={row.label}
              style={{
                display: 'flex',
                alignItems: good ? 'center' : 'flex-start',
                justifyContent: 'space-between',
                paddingTop: idx === 1 ? '12rpx' : '0',
                marginTop: idx === 1 ? '12rpx' : '0',
                borderTop: idx === 1 ? '2rpx solid #eef0f4' : 'none',
              }}
            >
              <View style={{ display: 'flex', alignItems: good ? 'center' : 'flex-start', gap: '12rpx' }}>
                <View
                  style={{
                    width: '14rpx',
                    height: '14rpx',
                    borderRadius: '4rpx',
                    backgroundColor: idx === 0 ? '#17191b' : '#8b93a1',
                    marginTop: good ? '0' : '4rpx',
                  }}
                />
                <Text style={{ fontSize: '24rpx', color: '#374151', lineHeight: '30rpx' }}>
                  {row.label}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: '25rpx',
                  fontWeight: 650,
                  color: '#17191b',
                  fontVariantNumeric: good ? 'tabular-nums' : 'normal',
                  letterSpacing: good ? '0' : '2rpx',
                  textAlign: good ? 'right' : 'left',
                  minWidth: good ? '160rpx' : '128rpx',
                }}
              >
                {row.num}
              </Text>
            </View>
          ))}
        </View>
      );

    case 'truncation_overflow':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={{ padding: '20rpx 22rpx', overflow: 'hidden' }}
        >
          <View style={{ display: 'flex', alignItems: 'center', gap: '14rpx' }}>
            <View style={good ? { flex: 1, minWidth: 0 } : { flex: 1 }}>
              <Text
                style={{
                  display: 'block',
                  fontSize: '25rpx',
                  fontWeight: 600,
                  color: '#17191b',
                  overflow: good ? 'hidden' : 'visible',
                  textOverflow: good ? 'ellipsis' : 'clip',
                  whiteSpace: 'nowrap',
                }}
              >
                IMG_20261208_workspace_design_review_final_v3.png
              </Text>
            </View>
            <View
              style={{
                flexShrink: good ? 0 : 1,
                backgroundColor: '#e9f7ef',
                borderRadius: '8rpx',
                padding: '4rpx 12rpx',
              }}
            >
              <Text
                style={{
                  fontSize: '20rpx',
                  fontWeight: 650,
                  color: '#16794b',
                  whiteSpace: good ? 'nowrap' : 'normal',
                }}
              >
                已注入
              </Text>
            </View>
          </View>
        </View>
      );

    case 'input_feedback':
      return (
        <View className='v18-sp-card v18-sp-card--light'>
          <Text style={{ display: 'block', fontSize: '22rpx', color: '#525866', marginBottom: '10rpx' }}>
            服务端口
          </Text>
          <View
            style={{
              height: '66rpx',
              borderRadius: '12rpx',
              padding: '0 18rpx',
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#ffffff',
              border: good ? '2rpx solid #c93440' : '2rpx solid #e7b4b8',
            }}
          >
            <Text style={{ fontSize: '25rpx', color: '#17191b' }}>80</Text>
          </View>
          {good ? (
            <Text style={{ display: 'block', marginTop: '8rpx', fontSize: '21rpx', color: '#c93440' }}>
              请填写 1024–65535 之间的可用端口
            </Text>
          ) : (
            <Text style={{ display: 'block', marginTop: '8rpx', fontSize: '21rpx', color: '#9ca3af' }}>
              输入异常
            </Text>
          )}
        </View>
      );

    case 'accent_restraint':
      return (
        <View
          className='v18-sp-card'
          style={{
            backgroundColor: '#ffffff',
            borderColor: good ? '#e5e7eb' : '#2563eb',
          }}
        >
          <View style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text
              style={{
                fontSize: '27rpx',
                fontWeight: 700,
                color: good ? '#17191b' : '#2563eb',
              }}
            >
              导出设计规范
            </Text>
            <Text
              style={{
                fontSize: '21rpx',
                fontWeight: 600,
                color: good ? '#6b7280' : '#2563eb',
              }}
            >
              DESIGN.md
            </Text>
          </View>
          <Text
            style={{
              display: 'block',
              marginTop: '8rpx',
              fontSize: '22rpx',
              color: good ? '#62666d' : '#3b82f6',
            }}
          >
            包含色彩、圆角梯度与字体阶梯定义
          </Text>
          <View
            style={{
              marginTop: '16rpx',
              height: '62rpx',
              borderRadius: '12rpx',
              backgroundColor: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: '24rpx', fontWeight: 650, color: '#ffffff' }}>
              立即复制配置
            </Text>
          </View>
        </View>
      );
  }
}
