import { useState } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, Plus } from 'lucide-react';
import { cn } from '../../lib/cn';
import { createLabel, useStore } from '../../store/useStore';
import { Button } from '../ui/button';
import { Input } from '../ui/form';
import { LabelTags } from './project';

const PALETTE = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#64748b', '#0891b2'];

export const LabelPicker = ({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) => {
  const labels = useStore((s) => s.labels);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[3]);

  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = labels.find((l) => l.name === trimmed);
    const label = existing ?? createLabel(trimmed, color);
    if (label) onChange([...new Set([...selected, label.id])]);
    setName('');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <LabelTags labels={labels} ids={selected} />
      <PopoverPrimitive.Root>
        <PopoverPrimitive.Trigger asChild>
          <button type="button" className="inline-flex h-8 items-center gap-1 rounded-md border border-dashed border-input px-2 text-xs text-muted-foreground hover:text-foreground md:h-6">
            <Plus className="h-3 w-3" />
            ラベル
          </button>
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 w-64 rounded-xl border bg-card p-2 shadow-lg animate-fade-in">
            <div className="max-h-56 overflow-y-auto">
              {labels.map((l) => {
                const isSelected = selected.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onChange(isSelected ? selected.filter((id) => id !== l.id) : [...selected, l.id])}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm hover:bg-muted md:min-h-8"
                  >
                    <span className="h-3.5 w-3.5 rounded" style={{ backgroundColor: l.color }} />
                    <span className="flex-1 truncate">{l.name}</span>
                    {isSelected && <Check className="h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 space-y-2 border-t pt-2">
              <div className="flex gap-1.5">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    // 日本語の変換を確定する Enter では追加しない
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      add();
                    }
                  }}
                  placeholder="新しいラベル"
                  aria-label="新しいラベルの名前"
                />
                <Button onClick={add} disabled={!name.trim()}>
                  追加
                </Button>
              </div>
              <div className="flex gap-1.5 px-0.5">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`色 ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    className={cn('h-6 w-6 rounded', color === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  );
};
