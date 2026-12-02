import { PLACEHOLDER_ZONES } from '../engine';
import { ruleValuesChanged } from './rulesMap';
import { MAX_LOGO_BYTES } from './types';
import type {
  AnalyticsEvent, Municipality, NewProject, Office, ProjectPatch, ProjectRecord, ProjectSummary,
  ReportRecord, Repo, Session, ZoneRuleRecord,
} from './types';

/** Minimal storage interface so tests can pass an in-memory store. */
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

interface DB {
  office: Office;
  rules: ZoneRuleRecord[];
  projects: ProjectRecord[];
  reports: ReportRecord[];
  events: { name: string; props: Record<string, unknown>; at: string }[];
}

const KEY = 'bunyan-local-db-v1';
const TEAMS_NEED_ACCOUNTS = 'فريق المكتب متاح عند ربط المنصة بالخادم (الحسابات).';
export const LOCAL_USER_ID = 'local-user';

const MUNICIPALITIES: Municipality[] = [
  { id: 'bethlehem', name: 'بيت لحم', active: true },
  { id: 'ramallah', name: 'رام الله والبيرة', active: false },
  { id: 'hebron', name: 'الخليل', active: false },
  { id: 'nablus', name: 'نابلس', active: false },
];

function freshDb(now: string): DB {
  return {
    office: { id: 'local-office', name: 'مكتبي', logo: null, engineerName: '', engineerLicense: '', phone: '', financeDefaults: null },
    rules: PLACEHOLDER_ZONES.map(z => ({ ...z, municipalityId: 'bethlehem', version: 1, updatedAt: now })),
    projects: [],
    reports: [],
    events: [],
  };
}

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/**
 * Browser-only repository: one implicit office, the user is owner + admin.
 * Used when Supabase is not configured (development, demos, offline pilot).
 */
export function createLocalRepo(store: KV | null = safeLocalStorage(), now: () => string = () => new Date().toISOString()): Repo {
  // Re-read storage on every call (no long-lived cache) so several open tabs
  // don't overwrite each other's changes with stale copies.
  let mem: DB | null = null;

  const load = (): DB => {
    try {
      const raw = store?.getItem(KEY);
      if (raw) { mem = JSON.parse(raw) as DB; return mem; }
    } catch { /* corrupt or unavailable → start fresh */ }
    if (!mem || store) mem = freshDb(now());
    return mem;
  };
  const save = () => {
    try { store?.setItem(KEY, JSON.stringify(mem)); }
    catch { throw new Error('تعذّر الحفظ في المتصفح (قد تكون المساحة ممتلئة).'); }
  };
  const session = (): Session => ({
    member: { id: LOCAL_USER_ID, email: '', fullName: '', role: 'owner', isAdmin: true },
    office: clone(load().office),
  });
  const summary = (p: ProjectRecord): ProjectSummary =>
    ({ id: p.id, name: p.name, basin: p.basin, parcel: p.parcel, zoneCode: p.zoneCode, updatedAt: p.updatedAt, createdAt: p.createdAt });

  return {
    mode: 'local',
    supportsTeams: false,
    async getSession() { return session(); },
    onAuthChange() { return () => {}; },
    async signIn() {},
    async signOut() {},

    async updateOffice(patch) {
      const db = load();
      db.office = { ...db.office, ...patch };
      save();
      return clone(db.office);
    },
    async uploadLogo(file) {
      if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) throw new Error('الشعار يجب أن يكون صورة PNG أو JPG أو SVG أو WebP.');
      if (file.size > MAX_LOGO_BYTES) throw new Error('حجم الشعار كبير. الحد الأقصى 300 كيلوبايت.');
      return await new Promise<string>((res, rej) => {
        const rd = new FileReader();
        rd.onload = () => res(String(rd.result));
        rd.onerror = () => rej(new Error('تعذّرت قراءة الملف.'));
        rd.readAsDataURL(file);
      });
    },
    async logoUrl(office) { return office.logo; },

    async listMembers() { return [session().member]; },
    async listInvitations() { return []; },
    async invite() { throw new Error(TEAMS_NEED_ACCOUNTS); },
    async revokeInvitation() { throw new Error(TEAMS_NEED_ACCOUNTS); },
    async removeMember() { throw new Error(TEAMS_NEED_ACCOUNTS); },
    async acceptInvitation() { throw new Error(TEAMS_NEED_ACCOUNTS); },

    async listMunicipalities() { return clone(MUNICIPALITIES); },
    async listZoneRules(m) { return clone(load().rules.filter(r => r.municipalityId === m)); },
    async saveZoneRule(rule) {
      const db = load();
      const i = db.rules.findIndex(r => r.municipalityId === rule.municipalityId && r.id === rule.id);
      const prev = i >= 0 ? db.rules[i] : null;
      const next: ZoneRuleRecord = {
        ...clone(rule),
        version: prev ? (ruleValuesChanged(prev, rule) ? prev.version + 1 : prev.version) : 1,
        updatedAt: now(),
      };
      if (i >= 0) db.rules[i] = next; else db.rules.push(next);
      save();
      return clone(next);
    },

    async deleteZoneRule(m, code) {
      const db = load();
      db.rules = db.rules.filter(r => !(r.municipalityId === m && r.id === code));
      save();
    },

    async listProjects() {
      return load().projects.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(summary);
    },
    async getProject(id) {
      const p = load().projects.find(x => x.id === id);
      return p ? clone(p) : null;
    },
    async createProject(p: NewProject) {
      const db = load(), t = now();
      const rec: ProjectRecord = { ...clone(p), id: uid(), createdAt: t, updatedAt: t };
      db.projects.push(rec);
      save();
      return clone(rec);
    },
    async updateProject(id, patch: ProjectPatch) {
      const db = load(), i = db.projects.findIndex(x => x.id === id);
      if (i < 0) throw new Error('الدراسة غير موجودة.');
      db.projects[i] = { ...db.projects[i], ...clone(patch), updatedAt: now() };
      save();
    },
    async deleteProject(id) {
      const db = load();
      db.projects = db.projects.filter(p => p.id !== id);
      db.reports = db.reports.filter(r => r.projectId !== id);
      save();
    },
    async uploadDxf(projectId, file) {
      // Files are not kept in local mode; remember the name for the record.
      return `local/${projectId}/${file.name}`;
    },

    async listReports(projectId) {
      return clone(load().reports.filter(r => r.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    async getReport(id) {
      const r = load().reports.find(x => x.id === id);
      return r ? clone(r) : null;
    },
    async createReport(projectId, snapshot) {
      const db = load();
      if (!db.projects.some(p => p.id === projectId)) throw new Error('الدراسة غير موجودة.');
      const rec: ReportRecord = { id: uid(), projectId, createdAt: now(), snapshot: clone(snapshot) };
      db.reports.push(rec);
      save();
      return clone(rec);
    },

    track(name: AnalyticsEvent, props = {}) {
      try {
        const db = load();
        db.events.push({ name, props, at: now() });
        if (db.events.length > 500) db.events.splice(0, db.events.length - 500);
        save();
      } catch { /* analytics never breaks the app */ }
    },
  };
}

function safeLocalStorage(): KV | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
