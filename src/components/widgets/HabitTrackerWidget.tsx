/**
 * ============================================================
 * [Figma Mapping] Dashboard / Habit Tracker Widget
 * ============================================================
 *
 * EN: Daily habit checklist. Add, rename, color and delete habits, and tick
 *     them off per day. Shows a streak (flame) per habit.
 * KO: 매일 체크하는 습관 목록. 습관 추가·이름 변경·색·삭제, 날짜별 체크, 습관별 연속 기록(불꽃) 표시.
 *
 * Renderer / 렌더 위치: WidgetRenderer (WidgetId: habit-tracker)
 * Storage / 저장: useLocalStorage → "glassday.habits.tracker.v1"
 * Style / 스타일: .habit-tracker-widget (widget CSS = inner content only;
 *   size & spacing come from src/styles/widget-frame/ / 크기·여백은 widget-frame/ 담당)
 * Figma 구조: Header + Add Habit Row + Habit Row (Check / Name / Streak / Edit)
 * Variants: Desktop / Mobile add row, Row Default / Editing / Checked
 * ============================================================
 */
import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { Check, Flame, ListChecks, Pencil, Plus, Trash2, X } from "lucide-react";
import { GlassCard } from "../glass/GlassCard";
import { useLocalStorage } from "../../hooks/useLocalStorage";

type Habit = {
  id: string;
  name: string;
  completedDates: string[];
  color?: string;
};

const STORAGE_KEY = "glassday.habits.tracker.v1";
const EMPTY_HABITS: Habit[] = [];
const HABIT_ACCENTS = ["#8b7df2", "#e6668d", "#43aa91", "#ef9a4d", "#4c94d8", "#32aeb0"];

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getWeekDates = (date: Date) => {
  const monday = new Date(date);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return day;
  });
};

const getStreak = (completedDates: string[], today: string) => {
  const completed = new Set(completedDates);
  const cursor = new Date(`${today}T12:00:00`);

  if (!completed.has(today)) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (completed.has(getDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
};

const createHabitId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `habit-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const normalizeHabits = (value: Habit[]) => {
  if (!Array.isArray(value)) return EMPTY_HABITS;

  return value.filter(
    (habit): habit is Habit =>
      Boolean(habit) &&
      typeof habit.id === "string" &&
      typeof habit.name === "string" &&
      Array.isArray(habit.completedDates) &&
      habit.completedDates.every((date) => typeof date === "string")
  );
};

export const HabitTrackerWidget = () => {
  const [showForm, setShowForm] = useState(false);
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(HABIT_ACCENTS[0]);
  const [name, setName] = useState("");
  const { value, setValue } = useLocalStorage<Habit[]>(STORAGE_KEY, EMPTY_HABITS);
  const habits = useMemo(() => normalizeHabits(value), [value]);
  const today = getDateKey(new Date());
  const weekDates = useMemo(
    () => getWeekDates(new Date(`${today}T12:00:00`)),
    [today],
  );
  const heatmapDates = useMemo(
    () => {
      const baseDate = new Date(`${today}T12:00:00`);
      return Array.from({ length: 28 }, (_, index) => {
        const day = new Date(baseDate);
        day.setDate(day.getDate() - (27 - index));
        return day;
      });
    },
    [today],
  );
  const completedCount = habits.filter((habit) =>
    habit.completedDates.includes(today)
  ).length;
  const progress = habits.length
    ? Math.round((completedCount / habits.length) * 100)
    : 0;

  const addHabit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    setValue((current) => [
      ...normalizeHabits(current),
      {
        id: createHabitId(),
        name: trimmedName,
        completedDates: [],
        color: HABIT_ACCENTS[normalizeHabits(value).length % HABIT_ACCENTS.length],
      },
    ]);
    setName("");
    setShowForm(false);
  };

  const toggleHabitDate = (habitId: string, date: string) => {
    setValue((current) =>
      normalizeHabits(current).map((habit) => {
        if (habit.id !== habitId) return habit;
        const completed = new Set(habit.completedDates);
        if (completed.has(date)) completed.delete(date);
        else completed.add(date);
        return { ...habit, completedDates: [...completed].sort() };
      })
    );
  };

  const startEditingHabit = (habit: Habit) => {
    setEditingHabitId(habit.id);
    setEditName(habit.name);
    const index = habits.findIndex((item) => item.id === habit.id);
    setEditColor(habit.color ?? HABIT_ACCENTS[Math.max(index, 0) % HABIT_ACCENTS.length]);
  };

  const updateEditingHabit = (changes: Partial<Pick<Habit, "name" | "color">>) => {
    if (!editingHabitId) return;
    setValue((current) => normalizeHabits(current).map((habit) =>
      habit.id === editingHabitId ? { ...habit, ...changes } : habit
    ));
  };

  const closeEditingHabit = () => {
    const trimmedName = editName.trim();
    if (trimmedName) updateEditingHabit({ name: trimmedName, color: editColor });
    setEditingHabitId(null);
    setEditName("");
    setEditColor(HABIT_ACCENTS[0]);
  };


  const removeHabit = (habitId: string) => {
    setValue((current) =>
      normalizeHabits(current).filter((habit) => habit.id !== habitId)
    );
  };

  return (
    <GlassCard
      title="Habit Tracker"
      subtitle={habits.length ? `Today ${completedCount}/${habits.length} done` : "Today's habits"}
      icon={<ListChecks className="h-4 w-4" />}
      className="habit-tracker-widget"
      actions={(
        <button
          type="button"
          className="habit-tracker__add-toggle widget-header-add-action"
          aria-label={showForm ? "Close add habit" : "Add habit"}
          aria-expanded={showForm}
          onClick={() => setShowForm((open) => !open)}
        >
          {showForm ? <Check size={17} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
        </button>
      )}
    >
      <div className="habit-tracker__content">
        <div className="habit-tracker__progress">
          <div className="habit-tracker__progress-copy">
            <span>Today's progress</span>
            <strong>{progress}%</strong>
          </div>
          <div
            className="habit-tracker__progress-track"
            role="progressbar"
            aria-label="Today's habit progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>

        {showForm && (
          <form className="habit-tracker__form" onSubmit={addHabit}>
            <label className="sr-only" htmlFor="habit-tracker-new-name">
              New habit name
            </label>
            <input
              id="habit-tracker-new-name"
              maxLength={24}
              placeholder="e.g. Walk for 10 minutes"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" disabled={!name.trim()}>
              Add
            </button>
          </form>
        )}

        {habits.length ? (
          <ul className="habit-tracker__list">
            {habits.map((habit) => {
              const isComplete = habit.completedDates.includes(today);
              const streak = getStreak(habit.completedDates, today);

              return (
                <li className="habit-tracker__item" key={habit.id}>
                  <button
                    type="button"
                    className={`habit-tracker__check${isComplete ? " is-complete" : ""}`}
                    aria-label={`${habit.name} ${isComplete ? "mark not done" : "mark done"}`}
                    aria-pressed={isComplete}
                    onClick={() => toggleHabitDate(habit.id, today)}
                  >
                    {isComplete && <Check size={15} aria-hidden="true" />}
                  </button>
                  <span className={`habit-tracker__name${isComplete ? " is-complete" : ""}`}>
                    {habit.name}
                  </span>
                  <span className="habit-tracker__streak" aria-label={`${streak}-day streak`}>
                    <Flame size={14} aria-hidden="true" />
                    {streak}
                  </span>
                  <button
                    type="button"
                    className="habit-tracker__remove gd-hit-target"
                    aria-label={`Delete ${habit.name}`}
                    onClick={() => removeHabit(habit.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="habit-tracker__empty">
            <span>Build up small habits, one day at a time.</span>
            <button type="button" onClick={() => setShowForm(true)}>
              <Plus size={15} aria-hidden="true" /> Add your first habit
            </button>
          </div>
        )}
      </div>

      <div className="habit-tracker__mobile" role="region" aria-label="Weekly habit log">
        <div className="habit-tracker__mobile-summary">
          <div>
            <span>Done today</span>
            <strong>{completedCount}<small> / {habits.length}</small></strong>
          </div>
          <strong className="habit-tracker__mobile-percent">{progress}%</strong>
          <div className="habit-tracker__mobile-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>

        {showForm && (
          <form className="habit-tracker__form habit-tracker__mobile-form" onSubmit={addHabit}>
            <label className="sr-only" htmlFor="habit-tracker-mobile-new-name">
              New habit name
            </label>
            <input
              id="habit-tracker-mobile-new-name"
              maxLength={24}
              placeholder="New habit name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" disabled={!name.trim()}>Add</button>
          </form>
        )}

        {habits.length ? (
          <>
            <div className="habit-tracker__week-heading">
              <span>This week</span>
              <span>{weekDates[0].getMonth() + 1}.{weekDates[0].getDate()} – {weekDates[6].getMonth() + 1}.{weekDates[6].getDate()}</span>
            </div>
            <div className="habit-tracker__week-labels" aria-hidden="true">
              {weekDates.map((day) => (
                <span key={getDateKey(day)}>
                  {new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(day)}
                </span>
              ))}
            </div>
            <ul className="habit-tracker__mobile-list">
              {habits.map((habit, index) => {
                const accent = habit.color ?? HABIT_ACCENTS[index % HABIT_ACCENTS.length];
                const streak = getStreak(habit.completedDates, today);
                const monthCount = heatmapDates.filter((day) =>
                  habit.completedDates.includes(getDateKey(day))
                ).length;
                const expanded = expandedHabitId === habit.id;
                const editing = editingHabitId === habit.id;

                return (
                  <li
                    className="habit-tracker__mobile-card"
                    key={habit.id}
                    style={{ "--habit-accent": accent } as CSSProperties}
                  >
                    <div className="habit-tracker__mobile-card-head">
                      <span className="habit-tracker__mobile-mark" aria-hidden="true">
                        <Check size={15} />
                      </span>
                      <strong className="habit-tracker__mobile-name">{habit.name}</strong>
                      <span className="habit-tracker__mobile-streak">
                        <Flame size={13} aria-hidden="true" /> {streak}d
                      </span>
                      <button
                        type="button"
                        className="habit-tracker__edit-toggle"
                        aria-label={`Edit ${habit.name}`}
                        onClick={() => startEditingHabit(habit)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="habit-tracker__history-toggle"
                        aria-expanded={expanded}
                        aria-label={`${habit.name} ${expanded ? "hide 28-day history" : "show 28-day history"}`}
                        onClick={() => setExpandedHabitId(expanded ? null : habit.id)}
                      >
                        {expanded ? "Week" : "History"}
                      </button>
                    </div>
                    {editing && (
                      <div className="habit-tracker__edit-form">
                        <label className="sr-only" htmlFor={`habit-tracker-edit-${habit.id}`}>
                          Rename {habit.name}
                        </label>
                        <input
                          id={`habit-tracker-edit-${habit.id}`}
                          maxLength={24}
                          value={editName}
                          onChange={(event) => {
                            const nextName = event.target.value;
                            setEditName(nextName);
                            if (nextName.trim()) updateEditingHabit({ name: nextName.trim() });
                          }}
                        />
                        <div className="habit-tracker__edit-color-row">
                          <span className="habit-tracker__edit-color-label">Color</span>
                          <div className="habit-tracker__edit-colors" role="group" aria-label="Habit color presets">
                            {HABIT_ACCENTS.map((color, colorIndex) => (
                              <button
                                key={color}
                                type="button"
                                className={editColor === color ? "is-selected" : ""}
                                style={{ "--habit-swatch": color } as CSSProperties}
                                aria-label={`Color preset ${colorIndex + 1}`}
                                aria-pressed={editColor === color}
                                onClick={() => {
                                  setEditColor(color);
                                  updateEditingHabit({ color });
                                }}
                              />
                            ))}
                            <label className="habit-tracker__custom-color">
                              <input
                                type="color"
                                value={editColor}
                                aria-label="Pick a custom color"
                                onChange={(event) => {
                                  setEditColor(event.target.value);
                                  updateEditingHabit({ color: event.target.value });
                                }}
                              />
                              <span>Custom</span>
                            </label>
                          </div>
                          <button
                            type="button"
                            className="habit-tracker__edit-close gd-hit-target"
                            aria-label="Close editing"
                            onClick={closeEditingHabit}
                          >
                            <X size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="habit-tracker__week-days">
                      {weekDates.map((day) => {
                        const date = getDateKey(day);
                        const complete = habit.completedDates.includes(date);
                        const future = date > today;
                        const label = new Intl.DateTimeFormat("en-US", {
                          month: "long", day: "numeric", weekday: "long",
                        }).format(day);
                        return (
                          <button
                            key={date}
                            type="button"
                            className={`habit-tracker__day${complete ? " is-complete" : ""}${date === today ? " is-today" : ""}`}
                            style={{ "--habit-accent": accent } as CSSProperties}
                            aria-label={`${habit.name}, ${label}, ${complete ? "done" : "not done"}`}
                            aria-pressed={complete}
                            disabled={future}
                            onClick={() => toggleHabitDate(habit.id, date)}
                          >
                            <span>{complete ? <Check size={14} aria-hidden="true" /> : day.getDate()}</span>
                          </button>
                        );
                      })}
                    </div>
                    {expanded && (
                      <div className="habit-tracker__heatmap-wrap">
                        <div className="habit-tracker__heatmap-caption">
                          <span>Last 28 days</span>
                          <span>{monthCount}/28 done</span>
                        </div>
                        <div className="habit-tracker__heatmap">
                          {heatmapDates.map((day) => {
                            const date = getDateKey(day);
                            const complete = habit.completedDates.includes(date);
                            const label = new Intl.DateTimeFormat("en-US", {
                              month: "long", day: "numeric",
                            }).format(day);
                            return (
                              <button
                                key={date}
                                type="button"
                                className={`habit-tracker__heatmap-cell${complete ? " is-complete" : ""}${date === today ? " is-today" : ""}`}
                                style={{ "--habit-accent": accent } as CSSProperties}
                                aria-label={`${habit.name}, ${label}, ${complete ? "done" : "not done"}`}
                                aria-pressed={complete}
                                onClick={() => toggleHabitDate(habit.id, date)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="habit-tracker__mobile-empty">
            <span>Track small habits one at a time.</span>
            <button type="button" onClick={() => setShowForm(true)}>
              <Plus size={16} aria-hidden="true" /> Add habit
            </button>
          </div>
        )}
      </div>
    </GlassCard>
  );
};
