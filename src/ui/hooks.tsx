import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { DateKey } from '../domain/types.ts';
import type { AppService } from '../services/appService.ts';

export const ServiceContext = createContext<AppService | null>(null);

export function useService(): AppService {
  const s = useContext(ServiceContext);
  if (!s) throw new Error('AppService missing');
  return s;
}

/** يعيد الرسم كلما تغيرت البيانات */
export function useData(): AppService {
  const svc = useService();
  useSyncExternalStore(
    (l) => svc.subscribe(l),
    () => svc.getVersion(),
  );
  return svc;
}

/** تاريخ اليوم بتوقيت القاهرة، بيتحدث لوحده عند تغير اليوم */
export function useToday(): DateKey {
  const svc = useService();
  const [today, setToday] = useState(svc.today());
  useEffect(() => {
    const id = setInterval(() => setToday(svc.today()), 15000);
    return () => clearInterval(id);
  }, [svc]);
  return today;
}
