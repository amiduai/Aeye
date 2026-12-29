import { Fragment, useMemo, type ReactNode } from 'react';
import Taro from '@tarojs/taro';
import { ScrollView, Text, View } from '@tarojs/components';
import { rpx } from '../../services/rpx';
import { parseMarkdownBlocks, type BlockNode, type InlineNode } from './markdownParser';

interface MarkdownTextProps {
  text: string;
}

function copyToClipboard(data: string, toastTitle: string): void {
  if (!data) return;
  void Taro.setClipboardData({
    data,
    success: () => {
      void Taro.showToast({ title: toastTitle, icon: 'none' });
    },
  });
}

function renderInlineNodes(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{node.text}</Fragment>;
      case 'bold':
        return (
          <Text key={key} className='v18-md-bold' selectable>
            {renderInlineNodes(node.children, key)}
          </Text>
        );
      case 'italic':
        return (
          <Text key={key} className='v18-md-italic' selectable>
            {renderInlineNodes(node.children, key)}
          </Text>
        );
      case 'strike':
        return (
          <Text key={key} className='v18-md-strike' selectable>
            {renderInlineNodes(node.children, key)}
          </Text>
        );
      case 'code':
        return (
          <Text key={key} className='v18-md-code mono-font' selectable>
            {` ${node.text} `}
          </Text>
        );
      case 'link':
        return (
          <Text
            key={key}
            className='v18-md-link'
            selectable
            onClick={(e) => {
              e.stopPropagation();
              copyToClipboard(node.url, '已复制链接');
            }}
          >
            {renderInlineNodes(node.label, key)}
          </Text>
        );
    }
  });
}

function renderBlock(block: BlockNode, idx: number, keyPrefix: string): ReactNode {
  const key = `${keyPrefix}-b-${idx}`;
  switch (block.type) {
    case 'heading':
      return (
        <View key={key} className={`v18-md-h-wrap v18-md-h${block.level}-wrap`}>
          <Text className={`v18-md-h v18-md-h${block.level}`} selectable>
            {renderInlineNodes(block.children, key)}
          </Text>
        </View>
      );

    case 'paragraph':
      return (
        <View key={key} className='v18-md-p-wrap'>
          <Text className='v18-md-p' selectable>
            {renderInlineNodes(block.children, key)}
          </Text>
        </View>
      );

    case 'hr':
      return <View key={key} className='v18-md-hr' />;

    case 'codeblock':
      return (
        <View key={key} className='v18-md-codeblock'>
          <View className='v18-md-codehead'>
            <Text className='v18-md-codelang mono-font'>{block.lang || 'code'}</Text>
            <View
              className='v18-md-codecopy'
              onClick={(e) => {
                e.stopPropagation();
                copyToClipboard(block.code, '已复制代码');
              }}
            >
              <Text>复制</Text>
            </View>
          </View>
          <ScrollView scrollX className='v18-md-codescroll'>
            <Text className='v18-md-codebody mono-font' selectable>
              {block.code}
            </Text>
          </ScrollView>
        </View>
      );

    case 'blockquote':
      return (
        <View key={key} className='v18-md-quote'>
          {block.blocks.map((inner, subIdx) => renderBlock(inner, subIdx, key))}
        </View>
      );

    case 'list':
      return (
        <View key={key} className='v18-md-list'>
          {block.items.map((item, itemIdx) => (
            <View
              key={`${key}-li-${itemIdx}`}
              className='v18-md-li'
              style={item.depth > 0 ? { paddingLeft: rpx(item.depth * 28) } : undefined}
            >
              <Text
                className={`v18-md-li-mark ${item.ordered ? 'v18-md-li-mark--ordered mono-font' : ''}`}
              >
                {item.marker}
              </Text>
              <View className='v18-md-li-body'>
                <Text className='v18-md-p' selectable>
                  {renderInlineNodes(item.children, `${key}-li-${itemIdx}`)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      );

    case 'table':
      return (
        <ScrollView key={key} scrollX className='v18-md-table-wrap'>
          <View className='v18-md-table'>
            <View className='v18-md-tr v18-md-tr--head'>
              {block.headers.map((cell, cIdx) => (
                <View
                  key={`${key}-th-${cIdx}`}
                  className='v18-md-th'
                  style={{ textAlign: block.alignments[cIdx] }}
                >
                  <Text className='v18-md-th-text' selectable>
                    {renderInlineNodes(cell, `${key}-th-${cIdx}`)}
                  </Text>
                </View>
              ))}
            </View>
            {block.rows.map((row, rIdx) => (
              <View key={`${key}-tr-${rIdx}`} className='v18-md-tr'>
                {row.map((cell, cIdx) => (
                  <View
                    key={`${key}-td-${rIdx}-${cIdx}`}
                    className='v18-md-td'
                    style={{ textAlign: block.alignments[cIdx] }}
                  >
                    <Text className='v18-md-td-text' selectable>
                      {renderInlineNodes(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
  }
}

export function MarkdownText({ text }: MarkdownTextProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);

  if (!blocks.length) {
    return (
      <Text className='v18-reply-text' selectable>
        {text}
      </Text>
    );
  }

  return (
    <View className='v18-md'>
      {blocks.map((block, idx) => renderBlock(block, idx, 'md'))}
    </View>
  );
}
