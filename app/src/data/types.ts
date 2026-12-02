import type { EdgeRole, Finance, Pt, ZoneRule } from '../engine';

/** Logos are embedded in report snapshots, so keep them small. */
export const MAX_LOGO_BYTES = 300_000;

export interface Office {
  id: string;
  name: string;
  /** Storage path (Supabase) or data: URL (local mode). */
  logo: string | null;
  engineerName: string;
  engineerLicense: string;
  phone: string;
  /** Office defaults for new studies; null = app defaults. */
  financeDefaults: Finance | null;
}

export interface Member {
  id: string;
  email: string;
  fullName: string;
  role: 'owner' | 'engineer';
  isAdmin: boolean;
}

export interface Invitation { id: string; email: string; createdAt: string; acceptedAt: string | null }

export interface Session {
  member: Member;
  office: Office;
  /** Another office has invited this account (Supabase mode). */
  invitation?: { orgName: string } | null;
}

export interface Municipality { id: string; name: string; active: boolean }

/** A zoning rule as stored, with versioning. `id` is the zone code. */
export interface ZoneRuleRecord extends ZoneRule {
  municipalityId: string;
  version: number;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  municipalityId: string;
  basin: string;
  parcel: string;
  pts: Pt[];
  street: boolean[];
  roleOverride: (EdgeRole | null)[];
  zoneCode: string;
  /** Rule values when the study was last saved/acknowledged. */
  zoneSnapshot: ZoneRuleRecord | null;
  floors: number;
  aptSize: number;
  finance: Finance;
  dxfPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProjectSummary = Pick<ProjectRecord, 'id' | 'name' | 'basin' | 'parcel' | 'zoneCode' | 'updatedAt' | 'createdAt'>;

export type NewProject = Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt'>;
export type ProjectPatch = Partial<Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt'>>;

export interface ReportRecord<S = unknown> {
  id: string;
  projectId: string;
  createdAt: string;
  snapshot: S;
}

export type AnalyticsEvent = 'study_created' | 'study_duplicated' | 'dxf_imported' | 'report_exported' | 'rule_updated';

/** Everything the UI needs from storage. Two implementations: local (browser) and Supabase. */
export interface Repo {
  readonly mode: 'local' | 'supabase';
  /** Multi-user offices (invitations) need the Supabase backend. */
  readonly supportsTeams: boolean;

  getSession(): Promise<Session | null>;
  /** Subscribe to sign-in / sign-out. Returns an unsubscribe function. */
  onAuthChange(cb: () => void): () => void;
  /** Sends a magic link (Supabase) — no-op locally. */
  signIn(email: string, officeName?: string): Promise<void>;
  signOut(): Promise<void>;
  /** Join the office that invited this account (leaves an empty personal office). */
  acceptInvitation(): Promise<void>;

  updateOffice(patch: Partial<Omit<Office, 'id'>>): Promise<Office>;
  uploadLogo(file: File): Promise<string>;
  /** Displayable URL for the office logo, or null. */
  logoUrl(office: Office): Promise<string | null>;

  listMembers(): Promise<Member[]>;
  /** Owner only. */
  listInvitations(): Promise<Invitation[]>;
  invite(email: string): Promise<Invitation>;
  revokeInvitation(id: string): Promise<void>;
  removeMember(userId: string): Promise<void>;

  listMunicipalities(): Promise<Municipality[]>;
  listZoneRules(municipalityId: string): Promise<ZoneRuleRecord[]>;
  /** Admin only. Returns the saved rule (version bumped if values changed). */
  saveZoneRule(rule: ZoneRuleRecord): Promise<ZoneRuleRecord>;
  /** Admin only. Studies using the zone keep working and are asked to pick another. */
  deleteZoneRule(municipalityId: string, zoneCode: string): Promise<void>;

  listProjects(): Promise<ProjectSummary[]>;
  getProject(id: string): Promise<ProjectRecord | null>;
  createProject(p: NewProject): Promise<ProjectRecord>;
  updateProject(id: string, patch: ProjectPatch): Promise<void>;
  deleteProject(id: string): Promise<void>;
  uploadDxf(projectId: string, file: File): Promise<string>;

  listReports(projectId: string): Promise<ReportRecord[]>;
  getReport(id: string): Promise<ReportRecord | null>;
  createReport(projectId: string, snapshot: unknown): Promise<ReportRecord>;

  /** Fire-and-forget product analytics. Never throws. */
  track(name: AnalyticsEvent, props?: Record<string, unknown>): void;
}
