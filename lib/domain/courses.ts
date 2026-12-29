export const COURSES = ["entree", "plat", "dessert"] as const;
export type Course = (typeof COURSES)[number];
export const COURSE_LABELS: Record<Course, string> = { entree: "Entrée", plat: "Plat", dessert: "Dessert" };
export const byCourse = <T extends { course: Course }>(a: T, b: T) => COURSES.indexOf(a.course) - COURSES.indexOf(b.course);
export const people = (n: number) => `${n} personne${n > 1 ? "s" : ""}`;
