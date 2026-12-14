import React, { Children, isValidElement, useEffect, useMemo, useRef } from 'react';
import classNames from 'classnames';
import { isEqual } from 'lodash-es';
import { TdMasonryProps, MasonryItemLayout } from './type';
import { StyledProps } from '../common';
import { usePrefixClass } from '../hooks/useClass';
import useDefaultProps from '../hooks/useDefaultProps';
import useLatest from '../hooks/useLatest';
import useContainerObserver from './hooks/useContainerObserver';
import useItemHeights from './hooks/useItemHeights';
import { masonryDefaultProps } from './defaultProps';
import parseTNode from '../_util/parseTNode';
import { computeMasonryLayout, needMeasure, type MasonrySizeItem } from '../_common/js/masonry/utils';

export interface MasonryProps extends TdMasonryProps, StyledProps {}

interface NormalizedItem extends MasonrySizeItem {
  node: React.ReactNode;
}

const toPositiveNumber = (value: unknown): number | undefined => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : undefined;
};

const Masonry: React.FC<MasonryProps> = (originProps) => {
  const props = useDefaultProps<MasonryProps>(originProps, masonryDefaultProps);
  const { className, style, column, children, gap, items, renderItem, strategy, type, onLayoutChange } = props;
  const masonryClass = usePrefixClass('masonry');
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    column: resolvedColumn,
    gap: resolvedGap,
    containerWidth,
  } = useContainerObserver(
    containerRef,
    column,
    gap,
    masonryDefaultProps.column as number,
    masonryDefaultProps.gap as number,
  );

  const { heights, getItemRef } = useItemHeights();
  const normalizedItems = useMemo<NormalizedItem[]>(() => {
    if (children) {
      const list: NormalizedItem[] = [];
      Children.forEach(parseTNode(children), (child, index) => {
        if (!isValidElement(child)) return;
        const { width, height } = (child.props || {}) as { width?: unknown; height?: unknown };
        list.push({
          key: child.key ?? index,
          width: toPositiveNumber(width),
          height: toPositiveNumber(height),
          node: child,
        });
      });
      return list;
    }
    if (!items?.length || !renderItem) return [];
    return items.map((item, index) => ({
      key: item.key,
      width: toPositiveNumber(item.width),
      height: toPositiveNumber(item.height),
      node: renderItem(item, index) as React.ReactNode,
    }));
  }, [children, items, renderItem]);

  const layout = useMemo(
    () =>
      computeMasonryLayout(
        normalizedItems.map(({ key, width, height }) => ({ key, width, height, measuredHeight: heights.get(key) })),
        { type, strategy, containerWidth, column: resolvedColumn, gap: resolvedGap },
      ),
    [normalizedItems, heights, type, strategy, containerWidth, resolvedColumn, resolvedGap],
  );

  // 布局稳定（容器宽度已知且所有项高度已确定）且结果变化时才触发 onLayoutChange
  const onLayoutChangeRef = useLatest(onLayoutChange);
  const lastLayoutRef = useRef<MasonryItemLayout[] | null>(null);

  useEffect(() => {
    if (!containerWidth || layout.pending) return;
    if (isEqual(layout.items, lastLayoutRef.current)) return;
    lastLayoutRef.current = layout.items;
    onLayoutChangeRef.current?.(layout.items);
  }, [layout, containerWidth, onLayoutChangeRef]);

  const renderMasonryBody = () =>
    normalizedItems.map((item, index) => {
      const rect = layout.items[index];
      const measure = needMeasure(type, item);
      const visible = containerWidth > 0 && (!measure || heights.has(item.key));
      return (
        <div
          key={item.key}
          ref={measure ? getItemRef(item.key) : undefined}
          className={`${masonryClass}__item`}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: rect.width,
            height: measure ? undefined : rect.height,
            transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
            visibility: visible ? undefined : 'hidden',
          }}
        >
          {item.node}
        </div>
      );
    });

  return (
    <div
      ref={containerRef}
      className={classNames(masonryClass, className)}
      style={{ position: 'relative', height: layout.height, ...style }}
    >
      {renderMasonryBody()}
    </div>
  );
};

Masonry.displayName = 'Masonry';

export default Masonry;
