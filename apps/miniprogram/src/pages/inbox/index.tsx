import { useCallback, useMemo, useRef, useState } from 'react';
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro';
import { Image, ScrollView, Text, View } from '@tarojs/components';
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
import { AppIcon } from '../../components/AppIcon';
import { BrandHeader } from '../../components/BrandHeader';
import './index.scss';

export default function InboxPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [target, setTarget] = useState<SelectedTarget>(() => loadSelectedTarget());
  const [inboxDir, setInboxDir] = useState('');
  const [total, setTotal] = useState(0);
  const [batches, setBatches] = useState<InboxBatch[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [fallbackThumbs, setFallbackThumbs] = useState<Record<string, string>>({});
  const fetchingThumbsRef = useRef<Set<string>>(new Set());

  const handleThumbError = useCallback(
    async (img: InboxImage) => {
      if (!conn) return;
      if (fetchingThumbsRef.current.has(img.id)) return;
      fetchingThumbsRef.current.add(img.id);
      try {
        const res = await Taro.request<ArrayBuffer>({
          url: buildImageUrl(conn, img.thumbUrl),
          method: 'GET',
          responseType: 'arraybuffer',
          timeout: 8000,
          header: {
            Authorization: `Bearer ${conn.token}`,
          },
        });
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data) {
          const base64 = Taro.arrayBufferToBase64(res.data);
          if (base64) {
            setFallbackThumbs((prev) => ({
              ...prev,
              [img.id]: `data:image/jpeg;base64,${base64}`,
            }));
          }
        }
      } catch {
        // ignore fallback fetch failure
      }
    },
    [conn]
  );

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

  const dailyGroups = useMemo(() => {
    const map = new Map<string, { date: string; images: InboxImage[] }>();
    for (const batch of batches) {
      let group = map.get(batch.date);
      if (!group) {
        group = { date: batch.date, images: [] };
        map.set(batch.date, group);
      }
      group.images.push(...batch.images);
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      images: g.images.sort((a, b) => b.createdAt - a.createdAt),
    }));
  }, [batches]);

  const allImages = useMemo(
    () => dailyGroups.flatMap((g) => g.images),
    [dailyGroups]
  );

  const handlePreview = (img: InboxImage) => {
    if (!conn) return;
    void Taro.previewImage({
      urls: allImages.map((item) => buildImageUrl(conn, item.rawUrl)),
      current: buildImageUrl(conn, img.rawUrl),
    });
  };

  const handleInject = async () => {
    if (!conn || !selectedIds.length) return;
    try {
      Taro.showLoading({ title: '发送中…' });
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
    } catch {
      Taro.hideLoading();
      Taro.showToast({ title: '发送失败', icon: 'none' });
    }
  };

  const handleDelete = async () => {
    if (!conn || !selectedIds.length) return;
    const confirm = await Taro.showModal({
      title: '确认删除',
      content: `从电脑外挂目录删除已勾选的 ${selectedIds.length} 项？`,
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
      <BrandHeader
        title='外挂目录'
        rightSlot={
          <View className='inbox-refresh-btn' onClick={() => void loadList()}>
            <AppIcon name='refresh-light' size={36} className={loading ? 'spin-icon' : ''} />
          </View>
        }
      />

      <ScrollView scrollY className='inbox-scroll'>
        <View className='inbox-body'>
          {/* Directory Summary Card */}
          <View className='inbox-path-card'>
            <AppIcon name='folder-muted' size={36} />
            <View className='inbox-path-meta'>
              <View className='inbox-path-head'>
                <Text className='inbox-path-title'>电脑外挂目录</Text>
                <Text className='inbox-count-pill mono-font'>{total} 张</Text>
              </View>
              <Text className='inbox-path-sub mono-font'>{inboxDir || '尚未连接电脑'}</Text>
            </View>
            {conn && <AppIcon name='check-green' size={30} />}
          </View>

          {!conn ? (
            <View className='inbox-empty-card'>
              <Text className='inbox-empty-text'>尚未连接电脑端 Aeye</Text>
              <View
                className='btn-unit btn-unit--primary inbox-empty-cta'
                onClick={() => void Taro.switchTab({ url: '/pages/index/index' })}
              >
                去扫码连接
              </View>
            </View>
          ) : batches.length === 0 ? (
            <View className='inbox-empty-card'>
              <Text className='inbox-empty-text'>
                暂无素材，在拍摄页拍照或录像后会自动同步至外挂目录
              </Text>
            </View>
          ) : (
            dailyGroups.map((group) => (
              <View key={group.date} className='batch-section'>
                <View className='batch-title-row'>
                  <Text className='batch-name-text mono-font'>{group.date}</Text>
                  <Text className='batch-count-tag'>{group.images.length} 项</Text>
                </View>
                <View className='photo-grid-3'>
                  {group.images.map((img) => {
                    const order = selectedIds.indexOf(img.id);
                    const isSelected = order >= 0;
                    return (
                      <View
                        key={img.id}
                        className={`photo-cell ${isSelected ? 'photo-cell--active' : ''}`}
                        onClick={() => toggleSelect(img.id)}
                        onLongPress={() => handlePreview(img)}
                      >
                        <Image
                          className='photo-img'
                          mode='aspectFill'
                          src={fallbackThumbs[img.id] || buildImageUrl(conn, img.thumbUrl)}
                          onError={() => void handleThumbError(img)}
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
        </View>
      </ScrollView>

      {selectedIds.length > 0 && (
        <View className='bottom-dock'>
          <View className='dock-action-row'>
            <View
              className='btn-unit btn-unit--sm btn-unit--danger'
              onClick={() => void handleDelete()}
            >
              删除
            </View>
            <View className='btn-unit btn-unit--sm' onClick={() => setSelectedIds([])}>
              取消
            </View>
            <View
              className='btn-unit btn-unit--primary dock-send-btn'
              onClick={() => void handleInject()}
            >
              发送至 {target.agentId} ({selectedIds.length})
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
