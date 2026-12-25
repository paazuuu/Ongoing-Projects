import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { isDateKey, toDateKey, todayKey } from '../../lib/dates';
import { Button } from '../ui/button';

interface StepperProps {
  label: string;
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
  unit: string; // 「日」「月」など（読み上げ用）
  isToday: boolean;
}

export const Stepper = ({ label, onStep, onToday, unit, isToday }: StepperProps) => (
  <div className="flex items-center gap-1">
    <Button size="icon" variant="ghost" onClick={() => onStep(-1)} aria-label={`前の${unit}`}>
      <ChevronLeft />
    </Button>
    <span className="min-w-[7.5rem] text-center text-base font-bold tabular-nums" aria-live="polite">
      {label}
    </span>
    <Button size="icon" variant="ghost" onClick={() => onStep(1)} aria-label={`次の${unit}`}>
      <ChevronRight />
    </Button>
    <Button size="md" onClick={onToday} disabled={isToday}>
      今日
    </Button>
  </div>
);

/** 表示中の日付をURLに持たせる。「戻る」で元の月に戻れ、リンクも共有できる */
export const useDateParam = (): [string, (key: string) => void] => {
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = isDateKey(raw) ? raw : todayKey();
  const setDate = (key: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key === todayKey()) next.delete('date');
        else next.set('date', key);
        return next;
      },
      { replace: true }
    );
  return [date, setDate];
};

export const shiftMonth = (key: string, months: number): string => {
  const [y, m] = key.split('-').map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const thisMonth = todayKey().slice(0, 7);
  const next = toDateKey(target);
  // 今月に戻ったときは今日を選ぶ
  return next.startsWith(thisMonth) ? todayKey() : next;
};
