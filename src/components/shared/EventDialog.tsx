import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Lock, Trash2, TriangleAlert } from 'lucide-react';
import { CalendarEvent, EventFormData } from '../../types';
import { cn } from '../../lib/cn';
import { eachDay, formatRange, formatShort, todayKey } from '../../lib/dates';
import { newId } from '../../lib/id';
import { EVENT_COLORS } from '../../utils/calendar';
import { EVENT_TYPES, EVENT_TYPE_CATEGORIES, getEventType, eventTypeBlocks } from '../../utils/eventTypes';
import { projectDateRange, rangesOverlap } from '../../utils/availability';
import { formatEventTimeLabel } from '../../utils/calendar';
import { deleteEvent, saveEvent, useActiveMembers, useActiveProjects, useIsAdmin, useUser } from '../../store/useStore';
import { closeEvent, toastUndo, useUi } from '../../store/ui';
import { Button } from '../ui/button';
import { Field, Input, Select, Textarea } from '../ui/form';
import { Modal } from '../ui/overlay';
import { MemberPicker } from './MemberPicker';

// よく使う種別はワンタップで選べるようにする
const QUICK_TYPES = ['nenkyu', 'yasumi', 'furikyu', 'byouketsu', 'dandori', 'idou', 'kenshu'];
const MAX_DAYS = 31;

const FORM_ID = 'event-form';

export const EventDialog = () => {
  const draft = useUi((s) => s.eventDraft);
  const members = useActiveMembers();
  const projects = useActiveProjects();
  const editing = draft?.event;
  const user = useUser();
  const isAdmin = useIsAdmin();
  // 作業員が直せるのは、自分で入れた予定だけ
  const isLocked = Boolean(editing && !isAdmin && editing.createdBy !== user?.id);

  const [form, setForm] = useState<EventFormData>(() => blank());
  const [endDate, setEndDate] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!draft) return;
    const { event } = draft;
    const type = getEventType(draft.eventType);
    const date = event?.date ?? draft.date ?? todayKey();
    setForm(
      event
        ? {
            title: event.title,
            date,
            isAllDay: event.isAllDay,
            startTime: event.startTime ?? '09:00',
            endTime: event.endTime ?? '10:00',
            color: event.color,
            memo: event.memo,
            memberIds: event.memberIds,
            eventType: event.eventType ?? '',
          }
        : {
            ...blank(),
            date,
            memberIds: isAdmin ? draft.memberIds ?? [] : user?.memberId ? [user.memberId] : [],
            eventType: draft.eventType ?? '',
            title: type?.label ?? '',
            color: type?.color ?? blank().color,
          }
    );
    setEndDate(date);
    setSubmitted(false);
  }, [draft, isAdmin, user]);

  const set = (patch: Partial<EventFormData>) => setForm((f) => ({ ...f, ...patch }));

  const selectType = (code: string) => {
    const type = getEventType(code);
    // 自分で書いた件名は残し、種別から自動で入った件名だけを差し替える
    const isAutoTitle = !form.title.trim() || form.title === getEventType(form.eventType)?.label;
    set({ eventType: code, ...(type ? { color: type.color } : {}), ...(isAutoTitle ? { title: type?.label ?? '' } : {}) });
  };

  const range = { start: form.date, end: !editing && endDate > form.date ? endDate : form.date };
  const dayCount = form.date ? eachDay(range.start, range.end).length : 0;
  const blocks = eventTypeBlocks(form.eventType || undefined);

  const clashes = useMemo(() => {
    if (!blocks || !form.date) return [];
    return form.memberIds.flatMap((id) => {
      const name = members.find((m) => m.id === id)?.name;
      return projects
        .filter((p) => p.assignedMembers.includes(id) && rangesOverlap(projectDateRange(p), range))
        .map((p) => ({ key: `${id}:${p.id}`, text: `${name}さんは「${p.name}」(${formatRange(p.date, projectDateRange(p).end)}) に配置されています` }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, form.memberIds, form.date, range.end, members, projects]);

  const errors = {
    title: form.title.trim() ? '' : '件名を入力するか、種別を選んでください',
    date: form.date ? (dayCount > MAX_DAYS ? `まとめて入れられるのは${MAX_DAYS}日分までです` : '') : '日付を選んでください',
    time: !form.isAllDay && form.endTime <= form.startTime ? '終了は開始より後の時刻にしてください' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.title || errors.date || errors.time) return;
    const now = new Date().toISOString();
    const base = {
      title: form.title.trim(),
      isAllDay: form.isAllDay,
      startTime: form.isAllDay ? undefined : form.startTime,
      endTime: form.isAllDay ? undefined : form.endTime,
      color: form.color,
      memo: form.memo,
      memberIds: form.memberIds,
      eventType: form.eventType || undefined,
    };
    if (editing) {
      saveEvent({ ...editing, ...base, date: form.date });
      toastUndo('予定を変更しました', () => saveEvent(editing));
    } else {
      const created: CalendarEvent[] = eachDay(range.start, range.end).map((date) => ({
        ...base, id: newId('event'), date, createdAt: now, updatedAt: now,
      }));
      created.forEach(saveEvent);
      toastUndo(`${formatRange(range.start, range.end)} に「${base.title}」を入れました`, () =>
        created.forEach((c) => deleteEvent(c.id))
      );
    }
    closeEvent();
  };

  const remove = () => {
    if (!editing) return;
    deleteEvent(editing.id);
    toastUndo(`${formatShort(editing.date)} の「${editing.title}」を削除しました`, () => saveEvent(editing));
    closeEvent();
  };

  if (editing && isLocked) {
    return (
      <Modal open onOpenChange={(open) => !open && closeEvent()} title={editing.title} footer={<Button onClick={closeEvent}>閉じる</Button>}>
        <p className="font-medium">{formatShort(editing.date)}　{formatEventTimeLabel(editing)}</p>
        {editing.memo && <p className="mt-2 whitespace-pre-line text-sm">{editing.memo}</p>}
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Lock className="h-4 w-4" />管理者が入れた予定です。変えたいときは管理者に伝えてください。</p>
      </Modal>
    );
  }

  return (
    <Modal
      open={Boolean(draft)}
      onOpenChange={(open) => !open && closeEvent()}
      title={editing ? '予定を編集' : isAdmin ? '予定・休みを入れる' : '自分の休み・予定を入れる'}
      footer={
        <>
          {editing && (
            <Button variant="ghost" className="mr-auto text-danger hover:text-danger" onClick={remove}>
              <Trash2 />
              削除
            </Button>
          )}
          <Button onClick={closeEvent}>やめる</Button>
          <Button variant="primary" type="submit" form={FORM_ID}>
            {editing ? '変更を保存' : dayCount > 1 ? `${dayCount}日分を入れる` : '入れる'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="space-y-5">
        <div>
          <Field label="種別">
            {(props) => (
              <Select {...props} className="w-full" value={form.eventType} onChange={(e) => selectType(e.target.value)}>
                <option value="">種別なし（自由な予定）</option>
                {EVENT_TYPE_CATEGORIES.map((category) => (
                  <optgroup key={category} label={category}>
                    {EVENT_TYPES.filter((t) => t.category === category).map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            )}
          </Field>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_TYPES.map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={form.eventType === code}
                onClick={() => selectType(form.eventType === code ? '' : code)}
                className={cn(
                  'h-9 rounded-lg border px-3 text-sm md:h-7 md:px-2.5',
                  form.eventType === code ? 'border-primary bg-accent font-bold text-accent-foreground' : 'hover:bg-muted'
                )}
              >
                {getEventType(code)?.label}
              </button>
            ))}
          </div>
        </div>

        <Field label="件名" error={submitted ? errors.title : ''}>
          {(props) => (
            <Input {...props} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="例: 安全衛生ミーティング" />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={editing ? '日付' : '開始日'} error={errors.date}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={form.date}
                onChange={(e) => {
                  const date = e.target.value;
                  // 期間を指定していなければ、終了日は開始日に合わせて動かす
                  setEndDate((end) => (end > form.date && end >= date ? end : date));
                  set({ date });
                }}
              />
            )}
          </Field>
          {!editing && (
            <Field label="終了日" hint={dayCount > 1 ? `${dayCount}日分を1日ずつ入れます` : '連休はここで期間を指定'}>
              {(props) => (
                <Input {...props} type="date" min={form.date} value={endDate} onChange={(e) => setEndDate(e.target.value || form.date)} />
              )}
            </Field>
          )}
        </div>

        <div>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isAllDay}
              onChange={(e) => set({ isAllDay: e.target.checked })}
              className="h-5 w-5 accent-[rgb(var(--primary))] md:h-4 md:w-4"
            />
            終日
          </label>
          {!form.isAllDay && (
            <>
              <div className="mt-2 flex items-center gap-2">
                <Input type="time" aria-label="開始時刻" className="w-32" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
                〜
                <Input type="time" aria-label="終了時刻" className="w-32" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
              </div>
              {errors.time && <p className="mt-1 text-xs font-medium text-danger">{errors.time}</p>}
            </>
          )}
        </div>

        <div>
          {isAdmin && (
            <>
              <p className="mb-1.5 text-sm font-medium">対象の作業員</p>
              <MemberPicker members={members} selected={form.memberIds} onChange={(memberIds) => set({ memberIds })} />
            </>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            {!isAdmin
              ? 'あなたの予定として入り、管理者に見えます。ほかの作業員には見えません'
              : form.memberIds.length === 0
              ? '選ばなければ全員向けの予定になります'
              : blocks
                ? '選んだ人は、この日は案件に配置できなくなります'
                : 'この種別は、案件への配置を制限しません'}
          </p>
          {clashes.length > 0 && (
            <ul className="mt-2 space-y-1 rounded-lg bg-warn-soft p-3 text-sm text-warn">
              {clashes.map((c) => (
                <li key={c.key} className="flex gap-2">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  {c.text}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">色</p>
          <div className="flex flex-wrap gap-2">
            {[...(EVENT_COLORS.some((c) => c.value === form.color) ? [] : [{ label: '種別の色', value: form.color }]), ...EVENT_COLORS].map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.label}
                aria-pressed={form.color === c.value}
                onClick={() => set({ color: c.value })}
                className={cn('h-8 w-8 rounded-full md:h-7 md:w-7', form.color === c.value && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>

        <Field label="メモ">
          {(props) => <Textarea {...props} rows={2} value={form.memo} onChange={(e) => set({ memo: e.target.value })} />}
        </Field>
      </form>
    </Modal>
  );
};

function blank(): EventFormData {
  return {
    title: '', date: todayKey(), isAllDay: true, startTime: '09:00', endTime: '10:00',
    color: EVENT_COLORS[2].value, memo: '', memberIds: [], eventType: '',
  };
}
