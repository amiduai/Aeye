import { useCallback, useEffect, useState } from 'react';
import Taro, { useLoad } from '@tarojs/taro';
import { ScrollView, Text, View } from '@tarojs/components';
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
      // ignore transient network errors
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
    <View className='screen-container task-screen'>
      <ScrollView scrollY className='task-scroll'>
        <View className='task-body'>
          <View className='card-unit meta-card'>
            <View className='meta-row'>
              <Text className='meta-label'>目标 Agent</Text>
              <Text className='meta-value mono-font'>{task?.agentId ?? '—'}</Text>
            </View>
            <View className='meta-row'>
              <Text className='meta-label'>会话 ID</Text>
              <Text className='meta-value mono-font'>{task?.sessionId ?? '—'}</Text>
            </View>
            <View className='meta-row'>
              <Text className='meta-label'>状态</Text>
              <Text
                className='meta-status'
                style={{
                  color:
                    task?.status === 'completed'
                      ? 'var(--accent-bright)'
                      : task?.status === 'error'
                        ? 'var(--danger)'
                        : 'var(--status-warn)',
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

          <View className='card-unit output-card'>
            <View className='section-head'>
              <Text className='section-title'>回复内容</Text>
              <View className='btn-unit btn-unit--sm btn-unit--accent-soft' onClick={handleCopy}>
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
      </ScrollView>
    </View>
  );
}
