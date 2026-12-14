import { useCallback, useEffect, useRef, useState } from 'react';
import type { MasonryKey } from '../../_common/js/masonry/utils';

/**
 * 使用单个 ResizeObserver 测量瀑布流各项的实际高度。
 *
 * 通过 getItemRef(key) 获取 ref 回调并挂到对应元素上，元素挂载时开始监听、卸载时停止监听。
 * ref 回调按 key 缓存，避免每次渲染重复 unobserve/observe。
 */
export default function useItemHeights() {
  const [heights, setHeights] = useState<Map<MasonryKey, number>>(() => new Map());
  const observerRef = useRef<ResizeObserver | null>(null);
  const elementKeyRef = useRef(new WeakMap<Element, MasonryKey>());
  const refCallbacksRef = useRef(new Map<MasonryKey, (el: HTMLElement | null) => void>());
  const elementsRef = useRef(new Map<MasonryKey, HTMLElement>());

  const updateHeights = useCallback((updates: Array<[MasonryKey, number | undefined]>) => {
    setHeights((prev) => {
      let changed = false;
      const next = new Map(prev);
      updates.forEach(([key, height]) => {
        if (height === undefined) {
          if (next.delete(key)) changed = true;
        } else if (next.get(key) !== height) {
          next.set(key, height);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const getObserver = useCallback(() => {
    if (!observerRef.current && typeof ResizeObserver !== 'undefined') {
      observerRef.current = new ResizeObserver((entries) => {
        const updates: Array<[MasonryKey, number]> = [];
        entries.forEach((entry) => {
          const key = elementKeyRef.current.get(entry.target);
          if (key === undefined) return;
          const height = entry.borderBoxSize?.[0] ? entry.borderBoxSize[0].blockSize : entry.contentRect.height;
          updates.push([key, height]);
        });
        if (updates.length) updateHeights(updates);
      });
    }
    return observerRef.current;
  }, [updateHeights]);

  const getItemRef = useCallback(
    (key: MasonryKey) => {
      let callback = refCallbacksRef.current.get(key);
      if (!callback) {
        callback = (el: HTMLElement | null) => {
          const observer = getObserver();
          const prevEl = elementsRef.current.get(key);
          if (prevEl && prevEl !== el) {
            observer?.unobserve(prevEl);
            elementKeyRef.current.delete(prevEl);
            elementsRef.current.delete(key);
          }
          if (el) {
            elementsRef.current.set(key, el);
            elementKeyRef.current.set(el, key);
            observer?.observe(el);
          } else {
            refCallbacksRef.current.delete(key);
            updateHeights([[key, undefined]]);
          }
        };
        refCallbacksRef.current.set(key, callback);
      }
      return callback;
    },
    [getObserver, updateHeights],
  );

  useEffect(() => {
    const observer = getObserver();
    elementsRef.current.forEach((el) => observer?.observe(el));
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [getObserver]);

  return { heights, getItemRef };
}
