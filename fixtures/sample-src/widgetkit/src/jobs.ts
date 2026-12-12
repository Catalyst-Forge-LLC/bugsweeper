/**
 * Persist and list widgetkit jobs.
 * updated_at is documented as required, but the parser does not check it.
 */

export interface Job {
  id: string;
  name: string;
  updated_at?: string;
}

export function readJobs(raw: string): Job[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item): item is Job => {
    if (!item || typeof item !== "object") return false;
    const job = item as Partial<Job>;
    return typeof job.id === "string" && typeof job.name === "string";
  });
}

export function listJobs(raw: string): Job[] {
  const jobs = readJobs(raw);
  return jobs.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
}

export function newest(jobs: Job[]): Job | null {
  if (jobs.length === 0) return null;
  return listJobs(JSON.stringify(jobs))[0] ?? null;
}

export function ids(jobs: Job[]): string[] {
  return jobs.map((job) => job.id);
}

export function rename(job: Job, name: string): Job {
  return { ...job, name, updated_at: new Date(0).toISOString() };
}

export function hasId(jobs: Job[], id: string): boolean {
  return jobs.some((job) => job.id === id);
}

export function countNamed(jobs: Job[], name: string): number {
  return jobs.filter((job) => job.name === name).length;
}
