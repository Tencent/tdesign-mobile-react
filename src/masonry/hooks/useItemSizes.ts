import { useCallback, useEffect, useRef, useState } from 'react';
import type { MasonryKey } from '../../_common/js/masonry/utils';

export interface ItemSize {
  width: number;
  height: number;
}

const supportResizeObserver = () => typeof ResizeObserver !== 'undefined';

/**
 * 测量瀑布流各项渲染后的实际宽高。
 *
 * 通过 getItemRef(key) 获取 ref 回调并挂到对应元素上，元素挂载时开始监听、卸载时停止监听。
 * ref 回调按 key 缓存，避免每次渲染重复 unobserve/observe。
 * 不支持 ResizeObserver 的环境下，仅在元素挂载时测量一次。
 */
export default function useItemSizes() {
  const [sizes, setSizes] = useState<Map<MasonryKey, ItemSize>>(() => new Map());
  const observerRef = useRef<ResizeObserver | null>(null);
  const elementKeyRef = useRef(new WeakMap<Element, MasonryKey>());
  const refCallbacksRef = useRef(new Map<MasonryKey, (el: HTMLElement | null) => void>());
  const elementsRef = useRef(new Map<MasonryKey, HTMLElement>());

  const updateSizes = useCallback((updates: Array<[MasonryKey, ItemSize | undefined]>) => {
    setSizes((prev) => {
      let changed = false;
      const next = new Map(prev);
      updates.forEach(([key, size]) => {
        if (size === undefined) {
          if (next.delete(key)) changed = true;
          return;
        }
        const prevSize = next.get(key);
        if (!prevSize || prevSize.width !== size.width || prevSize.height !== size.height) {
          next.set(key, size);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const getObserver = useCallback(() => {
    if (!observerRef.current && supportResizeObserver()) {
      observerRef.current = new ResizeObserver((entries) => {
        const updates: Array<[MasonryKey, ItemSize]> = [];
        entries.forEach((entry) => {
          const key = elementKeyRef.current.get(entry.target);
          if (key === undefined) return;
          const box = entry.borderBoxSize?.[0];
          updates.push([
            key,
            box
              ? { width: box.inlineSize, height: box.blockSize }
              : { width: entry.contentRect.width, height: entry.contentRect.height },
          ]);
        });
        if (updates.length) updateSizes(updates);
      });
    }
    return observerRef.current;
  }, [updateSizes]);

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
            if (observer) {
              observer.observe(el);
            } else {
              const rect = el.getBoundingClientRect();
              updateSizes([[key, { width: rect.width, height: rect.height }]]);
            }
          } else {
            refCallbacksRef.current.delete(key);
            updateSizes([[key, undefined]]);
          }
        };
        refCallbacksRef.current.set(key, callback);
      }
      return callback;
    },
    [getObserver, updateSizes],
  );

  useEffect(() => {
    // StrictMode 下 effect 会先清理再执行，需对已挂载元素重新监听
    const observer = getObserver();
    if (observer) {
      elementsRef.current.forEach((el) => observer.observe(el));
    }
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [getObserver]);

  return { sizes, getItemRef };
}
