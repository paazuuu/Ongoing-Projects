import { useState } from 'react';
import { Check } from 'lucide-react';
import { Member } from '../../types';
import { cn } from '../../lib/cn';
import { SearchInput } from '../ui/form';

interface MemberPickerProps {
  members: Member[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

const SEARCH_THRESHOLD = 12; // これより多いと探しにくいので検索欄を出す

export const matchesMember = (m: Member, keyword: string): boolean => {
  const text = `${m.name} ${m.name.replace(/[\s　]/g, '')} ${m.team} ${m.qualifications.join(' ')} ${m.availableAreas.join(' ')}`.toLowerCase();
  return keyword.trim().toLowerCase().split(/\s+/).every((word) => text.includes(word));
};

export const MemberPicker = ({ members, selected, onChange }: MemberPickerProps) => {
  const [keyword, setKeyword] = useState('');
  const visible = members.filter((m) => selected.includes(m.id) || matchesMember(m, keyword));

  if (members.length === 0) return <p className="text-sm text-muted-foreground">作業員がまだ登録されていません</p>;

  return (
    <div>
      {members.length > SEARCH_THRESHOLD && (
        <SearchInput value={keyword} onChange={setKeyword} placeholder="氏名・班で絞り込む" className="mb-2" />
      )}
      <div className="scroll-thin flex max-h-44 flex-wrap gap-1.5 overflow-y-auto p-0.5">
        {visible.map((m) => {
          const isSelected = selected.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(isSelected ? selected.filter((id) => id !== m.id) : [...selected, m.id])}
              className={cn(
                'inline-flex h-10 items-center gap-1 rounded-lg border px-3 text-sm md:h-8 md:px-2.5',
                isSelected ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'
              )}
            >
              {isSelected && <Check className="h-3.5 w-3.5" />}
              {m.name}
            </button>
          );
        })}
      </div>
    </div>
  );
};
