"use client";
import { COURSES, COURSE_LABELS, type Course } from "@/lib/domain/courses";

export function CoursePicker({ value, onChange }: { value: Course; onChange: (c: Course) => void }) {
  return (
    <div className="choix-ligne" role="group" aria-label="Type de recette">
      {COURSES.map((c) => <button key={c} type="button" className="choix" aria-pressed={c === value} onClick={() => onChange(c)}>{COURSE_LABELS[c]}</button>)}
    </div>
  );
}
