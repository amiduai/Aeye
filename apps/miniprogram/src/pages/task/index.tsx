import { useCallback, useEffect, useState } from 'react';
import Taro, { useLoad } from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import type { ServerEvent, TaskRecord } from '@aeye/protocol';
import {
  fetchTaskDetail,
  loadSavedConnection,
  wsManager,
} from '../../services/aeyeClient';
import './index.scss';

export default function TaskPage() {
  const [taskId, setTaskId] = useState('');
  const [task, setTask] = useState<TaskRecord | null>(null);

  const loadDetail = useCallback(async (id: string) => {
    const conn = loadSavedConnection();
    if (!conn || !id) return;
    try {
      const rec = await fetchTaskDetail(conn, id);
      if (rec) setTask(rec);
    } catch {
      // ignore transient network errors during polling
    }
  }, []);

  useLoad((options) => {
    const id = options.taskId ? decodeURIComponent(options.taskId) : '';
    setTaskId(id);
    if (id) {
      void loadDetail(id);
    }
  });

  useEffect(() => {
    if (!taskId) return;

    const unsub = wsManager.subscribe((evt: ServerEvent) => {
      if (evt.type === 'task.delta' && evt.taskId === taskId) {
        setTask((prev) =>
          prev
            ? { ...prev, output: prev.output + evt.text, updatedAt: evt.timestamp }
            : prev
        );
      } else if (evt.type === 'task.completed' && evt.taskId === taskId) {
        setTask((prev) =>
          prev
            ? {
                ...prev,
                status: 'completed',
                sessionId: evt.sessionId,
                output: evt.finalText || prev.output,
                updatedAt: evt.timestamp,
              }
            : prev
        );
      } else if (evt.type === 'task.error' && evt.taskId === taskId) {
        setTask((prev) =>
          prev
            ? {
                ...prev,
                status: 'error',
                error: evt.message,
                updatedAt: evt.timestamp,
              }
            : prev
        );
      }
    });

    // Polling fallback in case WS reconnected mid-turn
    const timer = setInterval(() => {
      void loadDetail(taskId);
    }, 3000);

    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [taskId, loadDetail]);

  const handleCopy = () => {
    const text = task?.output || task?.error || '';
    if (!text) return;
    void Taro.setClipboardData({ data: text });
  };

  return (
    <View className='page-wrap'>
      <View className='card meta-card'>
        <View className='meta-row'>
          <Text className='muted'>目标 Agent</Text>
          <Text className='mono'>{task?.agentId ?? '—'}</Text>
        </View>
        <View className='meta-row'>
          <Text className='muted'>会话 ID</Text>
          <Text className='mono'>{task?.sessionId ?? '—'}</Text>
        </View>
        <View className='meta-row'>
          <Text className='muted'>状态</Text>
          <Text
            style={{
              color:
                task?.status === 'completed'
                  ? '#4ade80'
                  : task?.status === 'error'
                    ? '#f87171'
                    : '#f59e0b',
            }}
          >
            {task?.status === 'completed'
              ? '已完成'
              : task?.status === 'error'
                ? '执行失败'
                : 'Agent 思考/执行中…'}
          </Text>
        </View>
      </View>

      <View className='card'>
        <View className='section-head'>
          <Text className='section-title'>回复内容</Text>
          <View className='btn btn--sm' onClick={handleCopy}>
            复制全文
          </View>
        </View>
        <View className='output-box'>
          <Text selectable>
            {task?.status === 'error'
              ? task.error || '执行失败'
              : task?.output || '正在等待电脑端 Agent 返回结果…'}
          </Text>
        </View>
      </View>
    </View>
  );
}
