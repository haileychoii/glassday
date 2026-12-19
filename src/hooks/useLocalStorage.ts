/**
 * ============================================================
 * [Data Hook] Glassday localStorage State Bridge
 * ============================================================
 *
 * 역할:
 * - Widget과 Context가 JSON serializable state를 localStorage에 저장하고,
 *   React state와 같은 API로 읽고 수정하게 한다.
 * - 같은 탭의 GLASSDAY_STORAGE_EVENT와 다른 탭의 native storage event를 모두 듣는다.
 *
 * 연결:
 * - Event/prefix policy: src/lib/glassdayStorage.ts
 * - Consumers: DashboardDataContext, useDashboardTabs 및 저장형 Widget 다수
 * - CloudSyncContext가 remote snapshot을 적용하면 bulk event를 통해 값이 갱신된다.
 *
 * 주의:
 * - object fallback은 누락 필드를 얕게 보완하지만 완전한 schema validator는 아니다.
 * - key 변경은 기존 사용자 데이터와 cloud snapshot 호환을 끊으므로 migration 없이
 *   임의로 변경하지 않는다.
 * ============================================================
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  GLASSDAY_STORAGE_EVENT,
  emitGlassdayStorageFull,
  type GlassdayStorageChangeDetail,
} from "../lib/glassdayStorage";

type UseLocalStorageReturn<T> = {
  value: T;
  setValue: Dispatch<SetStateAction<T>>;
  resetValue: () => void;
  removeValue: () => void;
};

const isBrowser = () => typeof window !== "undefined";

const isPlainObject = (value: unknown) => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const sanitizeValue = <T,>(value: unknown, fallback: T): T => {
  if (value === undefined || value === null) {
    return fallback;
  }

  if (Array.isArray(fallback)) {
    return Array.isArray(value) ? (value as T) : fallback;
  }

  if (isPlainObject(fallback)) {
    return isPlainObject(value) ? ({ ...fallback, ...value } as T) : fallback;
  }

  return value as T;
};

/**
 * @param key 실제 localStorage key. Widget별 persistence contract로 사용된다.
 * @param initialValue 저장값이 없거나 손상되었을 때 사용할 기본값이다.
 * @returns value와 React setState 호환 setter, reset/remove action을 제공한다.
 */
export const useLocalStorage = <T,>(
  key: string,
  initialValue: T
): UseLocalStorageReturn<T> => {
  const readValue = useCallback((): T => {
    if (!isBrowser()) {
      return initialValue;
    }

    try {
      const item = window.localStorage.getItem(key);

      if (item === null) {
        return initialValue;
      }

      const parsed = JSON.parse(item);
      return sanitizeValue<T>(parsed, initialValue);
    } catch (error) {
      console.warn(`useLocalStorage read error: ${key}`, error);
      return initialValue;
    }
  }, [key, initialValue]);

  const [storedValue, setStoredValue] = useState<T>(() => readValue());

  /* latestValueRef: setValue가 "직전 값"을 읽는 곳.
     React state(storedValue)는 다음 렌더가 되어야 바뀌므로, 같은 이벤트 안에서
     setValue를 여러 번 호출해도 순서대로 누적되도록 ref에 최신값을 즉시 기록한다.
     storage event로 값이 바뀔 때(아래 effect)와 setValue 때 함께 갱신된다. */
  const latestValueRef = useRef<T>(storedValue);

  useEffect(() => {
    if (!isBrowser()) return;

    /* Same-document sync: native storage event는 현재 탭에 발생하지 않기 때문에
       glassdayStorage의 custom event를 함께 구독한다. */
    const handleStorageChange = (event: Event) => {
      const customEvent = event as CustomEvent<GlassdayStorageChangeDetail>;
      const changedKey = customEvent.detail?.key;

      if (
        customEvent.detail?.type === "bulk" ||
        changedKey === undefined ||
        changedKey === key
      ) {
        const nextValue = readValue();
        latestValueRef.current = nextValue;
        setStoredValue(nextValue);
      }
    };

    /* Cross-tab sync: 같은 origin의 다른 브라우저 탭에서 바뀐 값을 반영한다. */
    const handleNativeStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === key) {
        const nextValue = readValue();
        latestValueRef.current = nextValue;
        setStoredValue(nextValue);
      }
    };

    window.addEventListener(GLASSDAY_STORAGE_EVENT, handleStorageChange);
    window.addEventListener("storage", handleNativeStorage);

    return () => {
      window.removeEventListener(GLASSDAY_STORAGE_EVENT, handleStorageChange);
      window.removeEventListener("storage", handleNativeStorage);
    };
  }, [key, readValue]);

  /* setValue: React setState와 같은 사용법(값 또는 prev => next 함수).

     왜 setStoredValue(prev => ...) 안에서 localStorage를 쓰지 않는가:
     - React의 state updater 함수는 "순수 함수"여야 하고, 개발 모드 StrictMode
       (src/main.tsx)에서는 일부러 두 번 실행된다.
     - localStorage.setItem은 src/lib/glassdayStorage.ts의 patchLocalStorageEvents가
       감싸 두어서, 쓰는 즉시 GLASSDAY_STORAGE_EVENT를 동기적으로 발생시키고
       위 handleStorageChange가 다시 setStoredValue를 호출한다.
     - 이 두 가지가 겹쳐서 Today Focus "+" 버튼 한 번에 할 일이 2개씩 생기는 등
       "prev => [...prev, item]" 형태의 업데이트가 중복 적용되었다.
     그래서 다음 값을 먼저 계산(latestValueRef 기준) → 저장 → state 반영 순서로
     updater 밖에서 한 번만 처리한다. */
  const setValue: Dispatch<SetStateAction<T>> = useCallback(
    (value) => {
      const nextValue =
        value instanceof Function ? value(latestValueRef.current) : value;
      const safeNextValue = sanitizeValue<T>(nextValue, initialValue);

      latestValueRef.current = safeNextValue;

      if (isBrowser()) {
        try {
          window.localStorage.setItem(key, JSON.stringify(safeNextValue));
        } catch (error) {
          console.warn(`useLocalStorage write error: ${key}`, error);
          /* EN: The value is only kept in memory now and will be lost on reload, so tell
                 the user (see StorageFullNotice) instead of failing silently.
             KO: 이 값은 메모리에만 남아 새로고침하면 사라지므로, 조용히 실패하지 말고
                 사용자에게 알린다(StorageFullNotice). */
          emitGlassdayStorageFull(key);
        }
      }

      setStoredValue(safeNextValue);
    },
    [key, initialValue]
  );

  const resetValue = useCallback(() => {
    if (isBrowser()) {
      try {
        window.localStorage.setItem(key, JSON.stringify(initialValue));
      } catch (error) {
        console.warn(`useLocalStorage reset error: ${key}`, error);
      }
    }

    latestValueRef.current = initialValue;
    setStoredValue(initialValue);
  }, [key, initialValue]);

  const removeValue = useCallback(() => {
    if (isBrowser()) {
      try {
        window.localStorage.removeItem(key);
      } catch (error) {
        console.warn(`useLocalStorage remove error: ${key}`, error);
      }
    }

    latestValueRef.current = initialValue;
    setStoredValue(initialValue);
  }, [key, initialValue]);

  return {
    value: storedValue,
    setValue,
    resetValue,
    removeValue,
  };
};
