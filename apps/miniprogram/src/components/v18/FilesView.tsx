import { useCallback, useEffect, useRef, useState } from 'react';
import Taro from '@tarojs/taro';
import { Image, ScrollView, Text, Video, View } from '@tarojs/components';
import type { InboxImage } from '@aeye/protocol';
import { buildImageUrl, type SavedConnection } from '../../services/aeyeClient';
import type { MiniThemeSpec } from '../../services/theme';
import { VectorIcon } from '../VectorIcon';
import { BottomTabs } from './BottomTabs';

type FilesViewMode = 'grid' | 'list';
const STORAGE_VIEW_MODE_KEY = 'aeye_files_view_mode_v1';

interface FilesViewProps {
  theme: MiniThemeSpec;
  conn: SavedConnection | null;
  images: InboxImage[];
  loading: boolean;
  onRefresh: () => void;
  onDelete: (img: InboxImage) => void;
  onAttachToChat: (img: InboxImage) => void;
  onSelectTab: (idx: 0 | 1) => void;
}

function loadViewMode(): FilesViewMode {
  try {
    const raw = Taro.getStorageSync(STORAGE_VIEW_MODE_KEY);
    if (raw === 'list' || raw === 'grid') return raw;
  } catch {
    // ignore
  }
  return 'grid';
}

function saveViewMode(mode: FilesViewMode): void {
  try {
    Taro.setStorageSync(STORAGE_VIEW_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

function isVideoName(filename: string): boolean {
  return /\.(mp4|mov|webm)$/i.test(filename);
}

function formatDisplayFilename(filename: string): string {
  return filename.replace(/^(\d{2}点\d{2}分)\d{2}秒((?:_\d+)?\.[a-z0-9]+)$/i, '$1$2');
}

function detectImageMime(buf: ArrayBuffer, headerType?: string): string | null {
  const ct = (headerType || '').toLowerCase();
  if (ct.includes('application/json') || ct.includes('video/')) {
    return null;
  }
  const bytes = new Uint8Array(buf);
  if (bytes.length < 4) return null;
  // JPEG FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  // WEBP RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (ct.startsWith('image/')) {
    return ct.split(';')[0].trim();
  }
  return null;
}

export function FilesView({
  theme,
  conn,
  images,
  loading,
  onDelete,
  onAttachToChat,
  onSelectTab,
}: FilesViewProps) {
  const [viewMode, setViewMode] = useState<FilesViewMode>(() => loadViewMode());
  const [previewImg, setPreviewImg] = useState<InboxImage | null>(null);
  const [fallbackThumbs, setFallbackThumbs] = useState<Record<string, string>>({});
  const [fallbackRaws, setFallbackRaws] = useState<Record<string, string>>({});
  const [thumbFailed, setThumbFailed] = useState<Record<string, boolean>>({});
  const [rawFailed, setRawFailed] = useState<Record<string, boolean>>({});
  const [localVideos, setLocalVideos] = useState<Record<string, string>>({});
  const [videoLoadingId, setVideoLoadingId] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState<Record<string, boolean>>({});

  const fetchingThumbsRef = useRef<Set<string>>(new Set());
  const fetchingRawsRef = useRef<Set<string>>(new Set());
  const fetchingVideosRef = useRef<Set<string>>(new Set());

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
          const mime = detectImageMime(
            res.data,
            String(res.header?.['Content-Type'] || res.header?.['content-type'] || '')
          );
          if (mime) {
            const base64 = Taro.arrayBufferToBase64(res.data);
            if (base64) {
              setFallbackThumbs((prev) => ({
                ...prev,
                [img.id]: `data:${mime};base64,${base64}`,
              }));
              return;
            }
          }
        }
        setThumbFailed((prev) => ({ ...prev, [img.id]: true }));
      } catch {
        setThumbFailed((prev) => ({ ...prev, [img.id]: true }));
      }
    },
    [conn]
  );

  const handleRawError = useCallback(
    async (img: InboxImage) => {
      if (!conn || isVideoName(img.filename)) return;
      if (fetchingRawsRef.current.has(img.id)) return;
      fetchingRawsRef.current.add(img.id);
      try {
        const res = await Taro.request<ArrayBuffer>({
          url: buildImageUrl(conn, img.rawUrl),
          method: 'GET',
          responseType: 'arraybuffer',
          timeout: 12000,
          header: {
            Authorization: `Bearer ${conn.token}`,
          },
        });
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data) {
          const mime = detectImageMime(
            res.data,
            String(res.header?.['Content-Type'] || res.header?.['content-type'] || '')
          );
          if (mime) {
            const base64 = Taro.arrayBufferToBase64(res.data);
            if (base64) {
              setFallbackRaws((prev) => ({
                ...prev,
                [img.id]: `data:${mime};base64,${base64}`,
              }));
              return;
            }
          }
        }
        setRawFailed((prev) => ({ ...prev, [img.id]: true }));
      } catch {
        setRawFailed((prev) => ({ ...prev, [img.id]: true }));
      }
    },
    [conn]
  );

  useEffect(() => {
    if (!previewImg || !conn || !isVideoName(previewImg.filename)) return;
    if (process.env.TARO_ENV === 'h5') {
      setLocalVideos((prev) =>
        prev[previewImg.id]
          ? prev
          : { ...prev, [previewImg.id]: buildImageUrl(conn, previewImg.rawUrl) }
      );
      return;
    }
    if (localVideos[previewImg.id] || fetchingVideosRef.current.has(previewImg.id)) return;

    fetchingVideosRef.current.add(previewImg.id);
    setVideoLoadingId(previewImg.id);
    void Taro.downloadFile({
      url: buildImageUrl(conn, previewImg.rawUrl),
      header: {
        Authorization: `Bearer ${conn.token}`,
      },
    })
      .then((res) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.tempFilePath) {
          setLocalVideos((prev) => ({ ...prev, [previewImg.id]: res.tempFilePath }));
        } else {
          setVideoFailed((prev) => ({ ...prev, [previewImg.id]: true }));
        }
      })
      .catch(() => {
        setVideoFailed((prev) => ({ ...prev, [previewImg.id]: true }));
      })
      .finally(() => {
        fetchingVideosRef.current.delete(previewImg.id);
        setVideoLoadingId((curr) => (curr === previewImg.id ? null : curr));
      });
  }, [previewImg, conn, localVideos]);

  const handleSwitchMode = (next: FilesViewMode) => {
    setViewMode(next);
    saveViewMode(next);
  };

  const renderThumb = (img: InboxImage, className: string, iconSize: number) => {
    const isVideo = isVideoName(img.filename);
    if (!conn || thumbFailed[img.id]) {
      return (
        <View className={`${className} v18-file-thumb-fallback`}>
          <VectorIcon
            name={isVideo ? 'video' : 'photo'}
            theme={theme}
            color={theme.muted}
            size={iconSize}
          />
        </View>
      );
    }

    return (
      <Image
        className={className}
        mode='aspectFill'
        src={fallbackThumbs[img.id] || buildImageUrl(conn, img.thumbUrl)}
        onError={() => void handleThumbError(img)}
      />
    );
  };

  return (
    <>
      <View className='v18-files-toolbar'>
        <Text className='v18-files-count mono-font'>
          {loading && images.length === 0 ? '加载中…' : `共 ${images.length} 项`}
        </Text>
        <View className='v18-view-toggle'>
          <View
            className={`v18-view-toggle-btn ${viewMode === 'grid' ? 'on' : ''}`}
            onClick={() => handleSwitchMode('grid')}
          >
            <VectorIcon
              name='grid'
              theme={theme}
              color={viewMode === 'grid' ? theme.on : theme.muted}
              size={30}
            />
            <Text>宫格</Text>
          </View>
          <View
            className={`v18-view-toggle-btn ${viewMode === 'list' ? 'on' : ''}`}
            onClick={() => handleSwitchMode('list')}
          >
            <VectorIcon
              name='list'
              theme={theme}
              color={viewMode === 'list' ? theme.on : theme.muted}
              size={30}
            />
            <Text>列表</Text>
          </View>
        </View>
      </View>

      <ScrollView scrollY className='v18-files-scroll'>
        <View className='v18-files-body'>
          {images.length === 0 ? (
            <View className='v18-directory-empty'>
              <Text>{loading ? '加载中…' : '暂无文件'}</Text>
            </View>
          ) : viewMode === 'grid' ? (
            <View className='v18-files-grid'>
              {images.map((img) => {
                const isVideo = isVideoName(img.filename);
                return (
                  <View
                    key={img.id}
                    className='v18-file-grid-cell'
                    onClick={() => setPreviewImg(img)}
                  >
                    {renderThumb(img, 'v18-file-grid-img', 48)}
                    {isVideo && (
                      <View className='v18-file-video-badge'>
                        <Text>MP4</Text>
                      </View>
                    )}
                    <View
                      className='v18-file-grid-del'
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(img);
                      }}
                    >
                      <VectorIcon name='close' theme={theme} color='#ffffff' size={24} />
                    </View>
                    <View className='v18-file-grid-caption'>
                      <Text className='v18-file-grid-name mono-font'>
                        {formatDisplayFilename(img.filename)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            images.map((img) => {
              const isVideo = isVideoName(img.filename);
              return (
                <View key={img.id} className='v18-entry'>
                  <View
                    className='v18-file-open'
                    onClick={() => setPreviewImg(img)}
                  >
                    <View className='v18-file-list-thumb-wrap'>
                      {renderThumb(img, 'v18-file-list-thumb', 36)}
                      {isVideo && (
                        <View className='v18-file-list-video-dot'>
                          <Text>MP4</Text>
                        </View>
                      )}
                    </View>
                    <View className='v18-file-meta'>
                      <Text className='v18-file-name'>{formatDisplayFilename(img.filename)}</Text>
                      <Text className='v18-file-date mono-font'>{img.date}</Text>
                    </View>
                  </View>
                  <View
                    className='v18-iconbtn'
                    onClick={() => onDelete(img)}
                  >
                    <VectorIcon name='close' theme={theme} color={theme.muted} size={36} />
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <BottomTabs
        mode='workspace'
        activeIndex={1}
        theme={theme}
        onSelect={onSelectTab}
      />

      {previewImg && (
        <View className='v18-lightbox' onClick={() => setPreviewImg(null)}>
          <View className='v18-lightbox-top' onClick={(e) => e.stopPropagation()}>
            <View
              className='v18-lightbox-close'
              onClick={() => setPreviewImg(null)}
            >
              <Text>关闭</Text>
            </View>
            <Text className='v18-lightbox-title'>{formatDisplayFilename(previewImg.filename)}</Text>
          </View>
          <View
            className='v18-lightbox-stage'
            onClick={(e) => {
              if (isVideoName(previewImg.filename)) {
                e.stopPropagation();
              }
            }}
          >
            {conn && !isVideoName(previewImg.filename) && !rawFailed[previewImg.id] ? (
              <Image
                className='v18-lightbox-img'
                mode='aspectFit'
                src={
                  fallbackRaws[previewImg.id] ||
                  fallbackThumbs[previewImg.id] ||
                  buildImageUrl(conn, previewImg.rawUrl)
                }
                onError={() => void handleRawError(previewImg)}
              />
            ) : conn && isVideoName(previewImg.filename) ? (
              localVideos[previewImg.id] ? (
                <Video
                  className='v18-lightbox-video'
                  src={localVideos[previewImg.id]}
                  poster={fallbackThumbs[previewImg.id]}
                  controls
                  autoplay
                  showPlayBtn
                  showFullscreenBtn
                  objectFit='contain'
                />
              ) : (
                <Text className='v18-lightbox-placeholder'>
                  {videoLoadingId === previewImg.id
                    ? '正在加载视频…'
                    : videoFailed[previewImg.id]
                      ? '视频加载失败'
                      : '短视频文件 (MP4)'}
                </Text>
              )
            ) : (
              <Text className='v18-lightbox-placeholder'>文件预览</Text>
            )}
          </View>
          <View className='v18-lightbox-bar' onClick={(e) => e.stopPropagation()}>
            <View
              className='v18-primary-btn v18-lightbox-primary'
              onClick={() => {
                const selected = previewImg;
                setPreviewImg(null);
                onAttachToChat(selected);
              }}
            >
              <Text>添加到对话</Text>
            </View>
            <View
              className='v18-lightbox-secondary'
              onClick={() => setPreviewImg(null)}
            >
              <Text>返回</Text>
            </View>
          </View>
        </View>
      )}
    </>
  );
}
