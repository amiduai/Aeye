import { useCallback, useState } from 'react';
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro';
import { Image, Text, View } from '@tarojs/components';
import type { InboxBatch, InboxImage } from '@aeye/protocol';
import {
  buildImageUrl,
  deleteInboxImage,
  fetchInbox,
  injectImages,
  loadSavedConnection,
  loadSelectedTarget,
  type SavedConnection,
  type SelectedTarget,
} from '../../services/aeyeClient';
import './index.scss';

export default function InboxPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [target, setTarget] = useState<SelectedTarget>(() => loadSelectedTarget());
  const [inboxDir, setInboxDir] = useState('');
  const [total, setTotal] = useState(0);
  const [batches, setBatches] = useState<InboxBatch[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const loadList = useCallback(async () => {
    const saved = loadSavedConnection();
    setConn(saved);
    setTarget(loadSelectedTarget());

    if (!saved) {
      setBatches([]);
      setTotal(0);
      return;
    }

    setLoading(true);
    try {
      const res = await fetchInbox(saved, 80);
      setInboxDir(res.inboxDir);
      setTotal(res.total);
      setBatches(res.batches);
    } catch {
      Taro.showToast({ title: '无法获取目录', icon: 'none' });
    } finally {
      setLoading(false);
    }
  }, []);

  useDidShow(() => {
    void loadList();
  });

  usePullDownRefresh(() => {
    void loadList().finally(() => {
      Taro.stopPullDownRefresh();
    });
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePreview = (batch: InboxBatch, img: InboxImage) => {
    if (!conn) return;
    void Taro.previewImage({
      urls: batch.images.map((item) => buildImageUrl(conn, item.rawUrl)),
      current: buildImageUrl(conn, img.rawUrl),
    });
  };

  const handleInject = async () => {
    if (!conn || !selectedIds.length) return;
    try {
      Taro.showLoading({ title: '注入中…' });
      const res = await injectImages(conn, {
        agentId: target.agentId,
        sessionId: target.sessionId,
        cwd: target.cwd,
        imageIds: selectedIds,
      });
      Taro.hideLoading();
      setSelectedIds([]);
      void Taro.navigateTo({
        url: `/pages/task/index?taskId=${encodeURIComponent(res.taskId)}`,
      });
    } catch (err) {
      Taro.hideLoading();
      Taro.showToast({ title: '注入失败', icon: 'none' });
    }
  };

  const handleDelete = async () => {
    if (!conn || !selectedIds.length) return;
    const confirm = await Taro.showModal({
      title: '确认删除',
      content: `从电脑外挂目录删除已勾选的 ${selectedIds.length} 张图片？`,
    });
    if (!confirm.confirm) return;

    Taro.showLoading({ title: '删除中…' });
    try {
      for (const id of selectedIds) {
        await deleteInboxImage(conn, id);
      }
      setSelectedIds([]);
      Taro.hideLoading();
      Taro.showToast({ title: '已删除', icon: 'success' });
      await loadList();
    } catch {
      Taro.hideLoading();
      Taro.showToast({ title: '删除失败', icon: 'none' });
    }
  };

  return (
    <View className='screen-container inbox-screen'>
      {/* 顶部路径卡片 */}
      <View className='card-unit inbox-top-card'>
        <View className='inbox-title-group'>
          <Text className='inbox-heading'>电脑外挂目录 ({total} 张)</Text>
          <Text className='inbox-path-sub mono-font'>{inboxDir || '尚未连接电脑'}</Text>
        </View>
        <View className='btn-unit btn-unit--sm' onClick={() => void loadList()}>
          {loading ? '刷新中' : '刷新'}
        </View>
      </View>

      {/* 照片批次列表 */}
      {!conn ? (
        <View
          className='card-unit'
          style={{
            textAlign: 'center',
            padding: '64rpx 32rpx',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '24rpx',
          }}
        >
          <Text style={{ color: 'var(--text-muted)', fontSize: '26rpx' }}>
            尚未连接电脑端 Aeye
          </Text>
          <View
            className='btn-unit btn-unit--primary'
            style={{ width: '320rpx' }}
            onClick={() => void Taro.switchTab({ url: '/pages/index/index' })}
          >
            去扫码连接
          </View>
        </View>
      ) : batches.length === 0 ? (
        <View className='card-unit' style={{ textAlign: 'center', padding: '64rpx 0' }}>
          <Text style={{ color: 'var(--text-muted)', fontSize: '26rpx' }}>
            暂无照片，在首页拍照后会自动同步至电脑外挂目录
          </Text>
        </View>
      ) : (
        batches.map((batch) => (
          <View key={batch.batchId} className='batch-section'>
            <View className='batch-title-row'>
              <Text className='batch-name-text'>{batch.date} · {batch.batchId}</Text>
              <Text className='batch-count-tag'>{batch.images.length} 张</Text>
            </View>
            <View className='photo-grid-3'>
              {batch.images.map((img) => {
                const order = selectedIds.indexOf(img.id);
                const isSelected = order >= 0;
                return (
                  <View
                    key={img.id}
                    className={`photo-cell ${isSelected ? 'photo-cell--active' : ''}`}
                    onClick={() => toggleSelect(img.id)}
                    onLongPress={() => handlePreview(batch, img)}
                  >
                    <Image
                      className='photo-img'
                      mode='aspectFill'
                      lazyLoad
                      src={buildImageUrl(conn, img.thumbUrl)}
                    />
                    <View
                      className={`select-indicator ${isSelected ? 'select-indicator--checked' : ''}`}
                    >
                      {isSelected ? order + 1 : ''}
                    </View>
                    {img.source === 'glasses' && <Text className='source-badge'>眼镜</Text>}
                  </View>
                );
              })}
            </View>
          </View>
        ))
      )}

      {/* 底部勾选悬浮栏 */}
      {selectedIds.length > 0 && (
        <View className='bottom-dock'>
          <View className='dock-action-row'>
            <View
              className='btn-unit btn-unit--sm'
              style={{
                color: 'var(--status-error)',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                borderColor: 'transparent',
              }}
              onClick={() => void handleDelete()}
            >
              删除
            </View>
            <View className='btn-unit btn-unit--sm' onClick={() => setSelectedIds([])}>
              取消
            </View>
            <View
              className='btn-unit btn-unit--primary'
              style={{ flex: 1, height: '72rpx', fontSize: '26rpx' }}
              onClick={() => void handleInject()}
            >
              发送至会话 ({selectedIds.length}张)
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
