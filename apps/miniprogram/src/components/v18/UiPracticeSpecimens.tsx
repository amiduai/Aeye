import { Text, View } from '@tarojs/components';
import { rpxStyle as S } from '../../services/rpx';
import type { SpecimenConfig } from './uiPracticeData';

interface SpecimenProps {
  config: SpecimenConfig;
}

const DIALOG_BTN_CLASS: Record<string, string> = {
  ghost: 'v18-sp-btn v18-sp-btn--ghost',
  solid_dark: 'v18-sp-btn v18-sp-btn--solid-dark',
  solid_blue: 'v18-sp-btn v18-sp-btn--solid-blue',
  solid_danger: 'v18-sp-btn v18-sp-btn--solid-danger',
};

/**
 * Parameterized UI specimen renderer driven entirely by JSON config.
 * Supports 8 reusable UI archetypes so dozens of questions share zero duplicated layout code.
 */
export function UiPracticeSpecimen({ config }: SpecimenProps) {
  switch (config.kind) {
    case 'dialog_cta':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={config.padding ? S({ padding: config.padding }) : undefined}
        >
          <Text className='v18-sp-title'>{config.title}</Text>
          <Text className='v18-sp-desc'>{config.desc}</Text>
          <View
            className='v18-sp-btn-row'
            style={
              config.stacked
                ? S({ flexDirection: 'column', gap: '8rpx', marginTop: '12rpx' })
                : undefined
            }
          >
            <View className={DIALOG_BTN_CLASS[config.cancelVariant]}>
              <Text>{config.cancelText}</Text>
            </View>
            <View className={DIALOG_BTN_CLASS[config.confirmVariant]}>
              <Text>{config.confirmText}</Text>
            </View>
          </View>
        </View>
      );

    case 'nested_card':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={S({
            padding: config.outerPadding,
            borderRadius: config.outerRadius,
            boxShadow: config.boxShadow,
          })}
        >
          <View
            style={S({
              minHeight: '92rpx',
              borderRadius: config.innerRadius,
              backgroundColor: config.innerBg || '#e9eef5',
              border: config.innerBorder || '2rpx solid #d4dde8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14rpx 22rpx',
              gap: '14rpx',
            })}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={S({
                  display: 'block',
                  fontSize: '26rpx',
                  fontWeight: 650,
                  color: '#17191b',
                })}
              >
                {config.title}
              </Text>
              <Text
                style={S({
                  display: 'block',
                  fontSize: '21rpx',
                  color: '#6b7280',
                  marginTop: '4rpx',
                })}
              >
                {config.subtitle}
              </Text>
            </View>
            <View
              style={S({
                minWidth: '42rpx',
                height: '42rpx',
                padding: '0 10rpx',
                borderRadius: config.badgeRadius,
                backgroundColor: config.badgeBg || '#17191b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              })}
            >
              <Text
                style={S({
                  color: config.badgeColor || '#ffffff',
                  fontSize: '20rpx',
                  fontWeight: 700,
                })}
              >
                {config.badgeText}
              </Text>
            </View>
          </View>
        </View>
      );

    case 'status_card':
      return (
        <View
          className='v18-sp-card'
          style={S({
            backgroundColor: config.bg,
            borderColor: config.borderColor,
            borderWidth: config.borderWidth || '2rpx',
            borderRadius: config.radius || '20rpx',
            boxShadow: config.boxShadow,
          })}
        >
          <View
            style={S({
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12rpx',
            })}
          >
            <Text
              style={S({
                fontSize: '27rpx',
                fontWeight: 700,
                color: config.titleColor,
              })}
            >
              {config.title}
            </Text>
            {config.tags && config.tags.length > 0 ? (
              <View style={S({ display: 'flex', gap: '6rpx', flexShrink: 0 })}>
                {config.tags.map((tag) => (
                  <View
                    key={tag.text}
                    style={S({
                      backgroundColor: tag.bg,
                      padding: '2rpx 10rpx',
                      borderRadius: '999rpx',
                    })}
                  >
                    <Text
                      style={S({
                        fontSize: '18rpx',
                        color: tag.color,
                        fontWeight: 650,
                      })}
                    >
                      {tag.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : config.meta ? (
              <Text
                style={S({
                  fontSize: '21rpx',
                  fontWeight: 600,
                  color: config.metaColor || '#6b7280',
                  flexShrink: 0,
                })}
              >
                {config.meta}
              </Text>
            ) : null}
          </View>
          <Text
            style={S({
              display: 'block',
              marginTop: '10rpx',
              fontSize: '22rpx',
              lineHeight: '32rpx',
              color: config.descColor,
            })}
          >
            {config.desc}
          </Text>
        </View>
      );

    case 'setting_list':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={S({ padding: config.containerPadding })}
        >
          {config.rows.map((row, idx) => (
            <View
              key={row.label}
              style={S(
                config.rowCard
                  ? {
                      display: 'flex',
                      alignItems: config.alignTop ? 'flex-start' : 'center',
                      justifyContent: 'space-between',
                      padding: '14rpx 16rpx',
                      marginBottom: idx < config.rows.length - 1 ? '10rpx' : '0',
                      backgroundColor: '#f7f8fa',
                      border: '2rpx solid #d9dee7',
                      borderRadius: '14rpx',
                    }
                  : {
                      display: 'flex',
                      alignItems: config.alignTop ? 'flex-start' : 'center',
                      justifyContent: 'space-between',
                      padding: '16rpx 0',
                      borderBottom:
                        config.divider && idx < config.rows.length - 1
                          ? '2rpx solid #eceef2'
                          : 'none',
                    }
              )}
            >
              <View style={S({ flex: 1, minWidth: 0, paddingRight: '16rpx' })}>
                <Text
                  style={S({
                    display: 'block',
                    fontSize: '24rpx',
                    fontWeight: 600,
                    color: '#17191b',
                  })}
                >
                  {row.label}
                </Text>
                {row.hint && (
                  <Text
                    style={S({
                      display: 'block',
                      fontSize: '20rpx',
                      color: '#6b7280',
                      marginTop: '4rpx',
                    })}
                  >
                    {row.hint}
                  </Text>
                )}
              </View>
              <View
                style={S({
                  width: config.compactSwitch ? '36rpx' : '48rpx',
                  height: config.compactSwitch ? '20rpx' : '26rpx',
                  borderRadius: '999rpx',
                  backgroundColor: row.active ? '#17191b' : '#d5d9e0',
                  padding: '3rpx',
                  display: 'flex',
                  justifyContent: row.active ? 'flex-end' : 'flex-start',
                  alignItems: 'center',
                  flexShrink: 0,
                })}
              >
                <View
                  style={S({
                    width: config.compactSwitch ? '14rpx' : '20rpx',
                    height: config.compactSwitch ? '14rpx' : '20rpx',
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                  })}
                />
              </View>
            </View>
          ))}
        </View>
      );

    case 'metric_rows':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={S({ padding: '18rpx 22rpx' })}
        >
          {config.rows.map((row, idx) => (
            <View
              key={row.label}
              style={S({
                display: 'flex',
                alignItems: config.alignCenter ? 'center' : 'flex-start',
                justifyContent: 'space-between',
                paddingTop: idx > 0 ? '12rpx' : '0',
                marginTop: idx > 0 ? '12rpx' : '0',
                borderTop:
                  config.divider && idx > 0 ? '2rpx solid #eef0f4' : 'none',
              })}
            >
              <View
                style={S({
                  display: 'flex',
                  alignItems: config.alignCenter ? 'center' : 'flex-start',
                  gap: '12rpx',
                })}
              >
                <View
                  style={S({
                    width: '14rpx',
                    height: '14rpx',
                    borderRadius: '4rpx',
                    backgroundColor: row.dotColor,
                    marginTop: config.alignCenter ? '0' : '4rpx',
                  })}
                />
                <Text
                  style={S({
                    fontSize: '24rpx',
                    color: '#374151',
                    lineHeight: '30rpx',
                  })}
                >
                  {row.label}
                </Text>
              </View>
              <Text
                style={S({
                  fontSize: '25rpx',
                  fontWeight: 650,
                  color: '#17191b',
                  fontVariantNumeric: config.tabularNums
                    ? 'tabular-nums'
                    : 'normal',
                  letterSpacing: config.letterSpacing || '0',
                  textAlign: config.alignRight ? 'right' : 'left',
                  minWidth: config.alignRight ? '160rpx' : '128rpx',
                })}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      );

    case 'row_truncation':
      return (
        <View
          className='v18-sp-card v18-sp-card--light'
          style={S({ padding: '20rpx 22rpx', overflow: 'hidden' })}
        >
          <View
            style={S({
              display: 'flex',
              alignItems: 'center',
              gap: config.gap || '14rpx',
            })}
          >
            <View
              style={
                config.truncate ? { flex: 1, minWidth: 0 } : { flex: 1 }
              }
            >
              <Text
                style={S({
                  display: 'block',
                  fontSize: '25rpx',
                  fontWeight: 600,
                  color: '#17191b',
                  overflow: config.truncate ? 'hidden' : 'visible',
                  textOverflow: config.truncate ? 'ellipsis' : 'clip',
                  whiteSpace: 'nowrap',
                })}
              >
                {config.text}
              </Text>
            </View>
            <View
              style={S({
                flexShrink: config.badgeNoWrap ? 0 : 1,
                backgroundColor: config.badgeBg || '#e9f7ef',
                borderRadius: '8rpx',
                padding: '4rpx 12rpx',
              })}
            >
              <Text
                style={S({
                  fontSize: '20rpx',
                  fontWeight: 650,
                  color: config.badgeColor || '#16794b',
                  whiteSpace: config.badgeNoWrap ? 'nowrap' : 'normal',
                })}
              >
                {config.badge}
              </Text>
            </View>
          </View>
        </View>
      );

    case 'form_field':
      return (
        <View className='v18-sp-card v18-sp-card--light'>
          <Text
            style={S({
              display: 'block',
              fontSize: '22rpx',
              fontWeight: config.labelWeight || 500,
              color: config.labelColor || '#525866',
              marginBottom: '10rpx',
            })}
          >
            {config.label}
          </Text>
          <View
            style={S({
              height: config.fieldHeight || '66rpx',
              borderRadius: config.radius || '12rpx',
              padding: '0 18rpx',
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#ffffff',
              border: `${config.borderWidth || '2rpx'} solid ${config.borderColor}`,
            })}
          >
            <Text
              style={S({
                fontSize: '25rpx',
                color: config.valueColor || '#17191b',
              })}
            >
              {config.value}
            </Text>
          </View>
          <Text
            style={S({
              display: 'block',
              marginTop: '8rpx',
              fontSize: '21rpx',
              color: config.helperColor,
            })}
          >
            {config.helperText}
          </Text>
        </View>
      );

    case 'action_card':
      return (
        <View
          className='v18-sp-card'
          style={S({
            backgroundColor: config.bg,
            borderColor: config.borderColor,
            borderWidth: config.borderWidth || '2rpx',
            borderRadius: config.radius || '20rpx',
          })}
        >
          <View
            style={S({
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12rpx',
            })}
          >
            <Text
              style={S({
                fontSize: config.titleSize || '27rpx',
                fontWeight: 700,
                color: config.titleColor,
              })}
            >
              {config.title}
            </Text>
            {config.tag && (
              <Text
                style={S({
                  fontSize: '21rpx',
                  fontWeight: 600,
                  color: config.tagColor || '#6b7280',
                })}
              >
                {config.tag}
              </Text>
            )}
          </View>
          <Text
            style={S({
              display: 'block',
              marginTop: '8rpx',
              fontSize: config.descSize || '22rpx',
              lineHeight: '32rpx',
              color: config.descColor,
            })}
          >
            {config.desc}
          </Text>
          <View
            style={S({
              marginTop: '16rpx',
              height: '62rpx',
              width: config.ctaFull === false ? '62%' : '100%',
              marginLeft: config.ctaFull === false ? 'auto' : '0',
              marginRight: config.ctaFull === false ? 'auto' : '0',
              borderRadius: '12rpx',
              backgroundColor: config.ctaBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            })}
          >
            <Text
              style={S({
                fontSize: '24rpx',
                fontWeight: 650,
                color: config.ctaColor,
                letterSpacing: config.ctaLetterSpacing || '0',
              })}
            >
              {config.ctaText}
            </Text>
          </View>
        </View>
      );
  }
}
