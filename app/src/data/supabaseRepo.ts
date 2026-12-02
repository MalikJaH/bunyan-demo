import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EdgeRole, Finance, Pt } from '../engine';
import { ruleFromRow, ruleToRow, type ZoneRuleRow } from './rulesMap';
import { MAX_LOGO_BYTES, type Invitation, type Member, type NewProject, type Office, type ProjectPatch, type ProjectRecord, type ProjectSummary, type ReportRecord, type Repo, type ZoneRuleRecord } from './types';

interface OrgRow {
  id: string; name: string; logo_path: string | null; engineer_name: string | null;
  engineer_license: string | null; phone: string | null; finance_defaults: Finance | null;
}
interface ProjectRow {
  id: string; name: string; municipality_id: string; basin: string; parcel: string;
  polygon: Pt[]; street_edges: boolean[]; role_override: (EdgeRole | null)[]; zone_code: string;
  zone_rule_snapshot: ZoneRuleRecord | null; floors: number; apt_size: number | string; finance: Finance;
  dxf_path: string | null; created_at: string; updated_at: string;
}

const officeFromRow = (r: OrgRow): Office => ({
  id: r.id, name: r.name, logo: r.logo_path, engineerName: r.engineer_name ?? '',
  engineerLicense: r.engineer_license ?? '', phone: r.phone ?? '', financeDefaults: r.finance_defaults,
});

const projectFromRow = (r: ProjectRow): ProjectRecord => ({
  id: r.id, name: r.name, municipalityId: r.municipality_id, basin: r.basin, parcel: r.parcel,
  pts: r.polygon, street: r.street_edges, roleOverride: r.role_override, zoneCode: r.zone_code,
  zoneSnapshot: r.zone_rule_snapshot, floors: r.floors, aptSize: Number(r.apt_size), finance: r.finance,
  dxfPath: r.dxf_path, createdAt: r.created_at, updatedAt: r.updated_at,
});

function projectToRow(p: ProjectPatch): Partial<ProjectRow> {
  const r: Partial<ProjectRow> = {};
  if (p.name !== undefined) r.name = p.name;
  if (p.municipalityId !== undefined) r.municipality_id = p.municipalityId;
  if (p.basin !== undefined) r.basin = p.basin;
  if (p.parcel !== undefined) r.parcel = p.parcel;
  if (p.pts !== undefined) r.polygon = p.pts;
  if (p.street !== undefined) r.street_edges = p.street;
  if (p.roleOverride !== undefined) r.role_override = p.roleOverride;
  if (p.zoneCode !== undefined) r.zone_code = p.zoneCode;
  if (p.zoneSnapshot !== undefined) r.zone_rule_snapshot = p.zoneSnapshot;
  if (p.floors !== undefined) r.floors = p.floors;
  if (p.aptSize !== undefined) r.apt_size = p.aptSize;
  if (p.finance !== undefined) r.finance = p.finance;
  if (p.dxfPath !== undefined) r.dxf_path = p.dxfPath;
  return r;
}

/** Throw a readable error for Supabase failures; return the (non-null) data. */
function check<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  if (res.data == null) throw new Error('لم يتم العثور على البيانات.');
  return res.data as NonNullable<T>;
}
/** For writes that return no rows. */
function ok(res: { error: { message: string } | null }): void {
  if (res.error) throw new Error(res.error.message);
}

const safeName = (name: string) => name.replace(/[^\w.-]+/g, '_').slice(-80);

export function createSupabaseRepo(url: string, anonKey: string): Repo {
  const sb: SupabaseClient = createClient(url, anonKey, {
    auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
  });

  let orgId: string | null = null;
  const requireOrg = () => { if (!orgId) throw new Error('غير مسجّل الدخول.'); return orgId; };

  const api: Repo = {
    mode: 'supabase',
    supportsTeams: true,

    async getSession() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) { orgId = null; return null; }
      const profRes = await sb.from('profiles').select('id, org_id, role, full_name, is_admin').eq('id', user.id).maybeSingle();
      if (profRes.error) throw new Error(profRes.error.message);
      let prof = profRes.data;
      if (!prof) {
        // No office (e.g. removed, then invited again): join the inviting office if there is one.
        const inv = await sb.rpc('my_invitation');
        if (inv.error || !inv.data?.length) throw new Error('حسابك غير مرتبط بأي مكتب. اطلب من مالك المكتب دعوتك، ثم سجّل الدخول مجدداً.');
        await api.acceptInvitation();
        prof = check(await sb.from('profiles').select('id, org_id, role, full_name, is_admin').eq('id', user.id).single());
      }
      const org = check(await sb.from('organizations').select('*').eq('id', prof.org_id).single()) as OrgRow;
      orgId = org.id;
      const member: Member = { id: user.id, email: user.email ?? '', fullName: prof.full_name ?? '', role: prof.role, isAdmin: prof.is_admin };
      const inv = await sb.rpc('my_invitation');
      const invitation = !inv.error && inv.data?.[0] ? { orgName: inv.data[0].org_name as string } : null;
      return { member, office: officeFromRow(org), invitation };
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') cb();
      });
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, officeName) {
      ok(await sb.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + window.location.pathname, data: officeName ? { org_name: officeName } : undefined },
      }));
    },
    async signOut() { await sb.auth.signOut(); orgId = null; },

    async updateOffice(patch) {
      const row: Partial<OrgRow> = {};
      if (patch.name !== undefined) row.name = patch.name;
      if (patch.logo !== undefined) row.logo_path = patch.logo;
      if (patch.engineerName !== undefined) row.engineer_name = patch.engineerName;
      if (patch.engineerLicense !== undefined) row.engineer_license = patch.engineerLicense;
      if (patch.phone !== undefined) row.phone = patch.phone;
      if (patch.financeDefaults !== undefined) row.finance_defaults = patch.financeDefaults;
      const oldLogo = patch.logo !== undefined
        ? (check(await sb.from('organizations').select('logo_path').eq('id', requireOrg()).single()) as Pick<OrgRow, 'logo_path'>).logo_path
        : null;
      const org = check(await sb.from('organizations').update(row).eq('id', requireOrg()).select('*').single()) as OrgRow;
      // Reports embed the logo as a data URL, so a replaced logo file is no longer needed.
      if (oldLogo && oldLogo !== org.logo_path) void sb.storage.from('logos').remove([oldLogo]).then(() => {}, () => {});
      return officeFromRow(org);
    },
    async uploadLogo(file) {
      if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) throw new Error('الشعار يجب أن يكون صورة PNG أو JPG أو SVG أو WebP.');
      if (file.size > MAX_LOGO_BYTES) throw new Error('حجم الشعار كبير. الحد الأقصى 300 كيلوبايت.');
      const path = `${requireOrg()}/logo-${Date.now()}-${safeName(file.name)}`;
      ok(await sb.storage.from('logos').upload(path, file, { upsert: true, contentType: file.type }));
      return path;
    },
    async logoUrl(office) {
      if (!office.logo) return null;
      const { data } = await sb.storage.from('logos').createSignedUrl(office.logo, 3600);
      return data?.signedUrl ?? null;
    },

    async listMembers() {
      const rows = check(await sb.from('profiles').select('id, email, full_name, role, is_admin').order('created_at'));
      return rows.map((r): Member => ({ id: r.id, email: r.email ?? '', fullName: r.full_name ?? '', role: r.role, isAdmin: r.is_admin }));
    },
    async listInvitations() {
      const rows = check(await sb.from('invitations').select('id, email, created_at, accepted_at').order('created_at', { ascending: false }));
      return rows.map((r): Invitation => ({ id: r.id, email: r.email, createdAt: r.created_at, acceptedAt: r.accepted_at }));
    },
    async invite(email) {
      const r = check(await sb.from('invitations').insert({ org_id: requireOrg(), email: email.trim().toLowerCase() }).select('id, email, created_at, accepted_at').single());
      return { id: r.id, email: r.email, createdAt: r.created_at, acceptedAt: r.accepted_at };
    },
    async revokeInvitation(id) { ok(await sb.from('invitations').delete().eq('id', id)); },
    async removeMember(userId) { ok(await sb.rpc('remove_member', { member: userId })); },
    async acceptInvitation() {
      const { error } = await sb.rpc('accept_invitation');
      if (!error) return;
      const m = error.message;
      throw new Error(
        /has studies/.test(m) ? 'مكتبك الحالي فيه دراسات. لا يمكن الانضمام إلى مكتب آخر من هذا الحساب حتى لا تضيع؛ استخدم بريداً آخر أو احذف الدراسات أولاً.'
          : /other members/.test(m) ? 'مكتبك الحالي فيه أعضاء آخرون. أزلهم أولاً أو استخدم بريداً آخر للانضمام.'
            : /no open invitation/.test(m) ? 'لا توجد دعوة مفتوحة لهذا البريد.'
              : m);
    },

    async listMunicipalities() {
      const rows = check(await sb.from('municipalities').select('id, name_ar, active').order('active', { ascending: false }));
      return rows.map(r => ({ id: r.id, name: r.name_ar, active: r.active }));
    },
    async listZoneRules(m) {
      const rows = check(await sb.from('zone_rules').select('*').eq('municipality_id', m).order('zone_code')) as ZoneRuleRow[];
      return rows.map(ruleFromRow);
    },
    async saveZoneRule(rule) {
      const row = check(await sb.from('zone_rules').upsert(ruleToRow(rule), { onConflict: 'municipality_id,zone_code' }).select('*').single()) as ZoneRuleRow;
      return ruleFromRow(row);
    },

    async deleteZoneRule(m, code) {
      ok(await sb.from('zone_rules').delete().eq('municipality_id', m).eq('zone_code', code));
    },

    async listProjects() {
      const rows = check(await sb.from('projects').select('id, name, basin, parcel, zone_code, updated_at, created_at').order('updated_at', { ascending: false }));
      return rows.map((r): ProjectSummary => ({ id: r.id, name: r.name, basin: r.basin, parcel: r.parcel, zoneCode: r.zone_code, updatedAt: r.updated_at, createdAt: r.created_at }));
    },
    async getProject(id) {
      const rows = check(await sb.from('projects').select('*').eq('id', id).limit(1)) as ProjectRow[];
      return rows[0] ? projectFromRow(rows[0]) : null;
    },
    async createProject(p: NewProject) {
      const row = check(await sb.from('projects').insert({ ...projectToRow(p), org_id: requireOrg() }).select('*').single()) as ProjectRow;
      return projectFromRow(row);
    },
    async updateProject(id, patch) {
      ok(await sb.from('projects').update(projectToRow(patch)).eq('id', id));
    },
    async deleteProject(id) {
      const deleted = check(await sb.from('projects').delete().eq('id', id).select('id'));
      if (deleted.length === 0) throw new Error('لا يمكن حذف دراسة لها تقارير صادرة إلا من مالك المكتب.');
      // Best effort: remove the study's uploaded DXF files (`<org>/<project>/...`).
      // The study is already gone, so a storage failure only leaves an orphan file.
      try {
        const dir = `${requireOrg()}/${id}`;
        const { data } = await sb.storage.from('dxf').list(dir, { limit: 1000 });
        if (data?.length) await sb.storage.from('dxf').remove(data.map(f => `${dir}/${f.name}`));
      } catch { /* ignore */ }
    },
    async uploadDxf(projectId, file) {
      const path = `${requireOrg()}/${projectId}/${Date.now()}-${safeName(file.name)}`;
      ok(await sb.storage.from('dxf').upload(path, file, { contentType: 'application/dxf' }));
      return path;
    },

    async listReports(projectId) {
      const rows = check(await sb.from('reports').select('id, project_id, created_at, snapshot').eq('project_id', projectId).order('created_at', { ascending: false }));
      return rows.map((r): ReportRecord => ({ id: r.id, projectId: r.project_id, createdAt: r.created_at, snapshot: r.snapshot }));
    },
    async getReport(id) {
      const rows = check(await sb.from('reports').select('id, project_id, created_at, snapshot').eq('id', id).limit(1));
      const r = rows[0];
      return r ? { id: r.id, projectId: r.project_id, createdAt: r.created_at, snapshot: r.snapshot } : null;
    },
    async createReport(projectId, snapshot) {
      const r = check(await sb.from('reports').insert({ project_id: projectId, org_id: requireOrg(), snapshot }).select('id, project_id, created_at, snapshot').single());
      return { id: r.id, projectId: r.project_id, createdAt: r.created_at, snapshot: r.snapshot };
    },

    track(name, props = {}) {
      if (!orgId) return;
      void sb.from('events').insert({ org_id: orgId, name, props }).then(() => {}, () => {});
    },
  };
  return api;
}
