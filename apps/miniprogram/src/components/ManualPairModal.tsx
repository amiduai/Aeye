import { useEffect, useState } from 'react';
import Taro from '@tarojs/taro';
import { Text, Textarea, View } from '@tarojs/components';
import './ManualPairModal.scss';

interface ManualPairModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (uri: string) => Promise<void>;
}

export function ManualPairModal({ visible, onClose, onSubmit }: ManualPairModalProps) {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setValue('');
      setSubmitting(false);
    }
  }, [visible]);

  if (!visible) return null;

  const handlePasteClipboard = async () => {
    try {
      const res = await Taro.getClipboardData();
      if (res.data?.trim()) {
        setValue(res.data.trim());
      } else {
        Taro.showToast({ title: '剪贴板为空', icon: 'none' });
      }
    } catch {
      Taro.showToast({ title: '无法读取剪贴板', icon: 'none' });
    }
  };

  const handleConfirm = async () => {
    const trimmed = value.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className='manual-modal-overlay' onClick={() => !submitting && onClose()}>
      <View
        className='manual-modal-card'
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <View className='manual-modal-head'>
          <Text className='manual-modal-title'>手动连接电脑</Text>
          <Text className='manual-modal-sub'>粘贴电脑端 Aeye 面板中的配对码</Text>
        </View>

        <View className='manual-input-wrap'>
          <Textarea
            className='manual-textarea mono-font'
            value={value}
            onInput={(e) => setValue(e.detail.value)}
            placeholder='aeye://pair?...'
            placeholderStyle='color: #6E6E76;'
            maxlength={512}
            autoFocus
            disableDefaultPadding
          />
          <View className='manual-paste-row'>
            <Text className='manual-paste-link' onClick={() => void handlePasteClipboard()}>
              从剪贴板粘贴
            </Text>
          </View>
        </View>

        <View className='manual-modal-actions'>
          <View className='btn-unit manual-action-btn' onClick={() => !submitting && onClose()}>
            取消
          </View>
          <View
            className={`btn-unit btn-unit--primary manual-action-btn ${
              !value.trim() || submitting ? 'manual-action-btn--disabled' : ''
            }`}
            onClick={() => void handleConfirm()}
          >
            {submitting ? '连接中…' : '连接'}
          </View>
        </View>
      </View>
    </View>
  );
}
