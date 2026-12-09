import { NextResponse } from 'next/server';
import { setSession } from '@/lib/session';
import { authenticateActor } from '@/lib/server-authorization';
import { Associate, Case, LogEntry, User } from '@/lib/types';
import * as ops from '@/lib/chamber-ops';
import { readJsonBody } from '@/lib/request-validation';

const ID_PATTERN = /^[a-z0-9_-]{1,64}$/i;
const CASE_FIELD_LIMITS: Record<string, number> = {
  id: 64,
  title: 255,
  caseNo: 100,
  court: 255,
  judge: 120,
  clientName: 120,
  clientPhone: 40,
  opposing: 255,
  type: 100,
  typeOther: 100,
  fir: 100,
  station: 100,
  codeStation: 60,
  district: 100,
  tehsil: 100,
  sections: 500,
  stage: 100,
  stageOther: 100,
  next: 10,
  decidedOn: 10,
  outcome: 255,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCasePayload(value: unknown): value is Case {
  if (!isRecord(value)) return false;
  const stringFields = [
    'id', 'title', 'caseNo', 'court', 'judge', 'clientName', 'clientPhone', 'opposing',
    'type', 'typeOther', 'fir', 'station', 'codeStation', 'district', 'tehsil', 'sections',
    'stage', 'stageOther', 'next', 'decidedOn', 'outcome',
  ];
  const validStrings = stringFields.every((field) =>
    typeof value[field] === 'string' &&
    value[field].length <= CASE_FIELD_LIMITS[field] &&
    (field !== 'title' || value[field].trim().length > 0),
  );
  const validDate = (date: string) => {
    if (!date) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  };
  return validStrings &&
    (value.id === '' || (typeof value.id === 'string' && ID_PATTERN.test(value.id))) &&
    (value.bar === 'Layyah' || value.bar === 'Multan') &&
    (value.status === 'active' || value.status === 'decided') &&
    typeof value.next === 'string' && validDate(value.next) &&
    typeof value.decidedOn === 'string' && validDate(value.decidedOn) &&
    Array.isArray(value.assoc) &&
    value.assoc.length <= 50 &&
    value.assoc.every((id) => typeof id === 'string' && ID_PATTERN.test(id)) &&
    new Set(value.assoc).size === value.assoc.length;
}

function isUserPayload(value: unknown): value is User {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' &&
    (value.id === '' || ID_PATTERN.test(value.id)) &&
    typeof value.username === 'string' &&
    /^[a-z0-9_.-]{3,40}$/i.test(value.username) &&
    typeof value.email === 'string' &&
    value.email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    value.name.length <= 120 &&
    typeof value.createdAt === 'string' &&
    value.createdAt.length <= 40 &&
    (value.role === 'superadmin' || value.role === 'associate') &&
    (value.associateId === undefined ||
      (typeof value.associateId === 'string' && ID_PATTERN.test(value.associateId))) &&
    (value.role !== 'associate' || typeof value.associateId === 'string') &&
    (value.password === undefined ||
      (typeof value.password === 'string' && value.password.length >= 8 && value.password.length <= 256)) &&
    (value.sessionVersion === undefined ||
      (typeof value.sessionVersion === 'number' && Number.isInteger(value.sessionVersion)));
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    const actor = auth.actor;

    const parsedBody = await readJsonBody(req, 256 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        {
          error: parsedBody.reason === 'too_large'
            ? 'Request is too large.'
            : parsedBody.reason === 'unreadable'
              ? 'Could not read the request. Please try again.'
              : 'Invalid request.',
        },
        { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
      );
    }
    if (!isRecord(parsedBody.value)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const { action, payload } = parsedBody.value as { action?: unknown; payload?: unknown };
    if (typeof action !== 'string') {
      return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
    }

    switch (action) {
      case 'load':
        return NextResponse.json({ data: await ops.loadChamber(actor) });
      case 'saveCase': {
        if (!isCasePayload(payload)) {
          return NextResponse.json({ error: 'Invalid case details.' }, { status: 400 });
        }
        let caseData = payload;
        const existingCase = caseData.id ? await ops.getCaseById(caseData.id) : null;
        if (caseData.id && !existingCase) {
          return NextResponse.json({ error: 'Case not found.' }, { status: 404 });
        }
        if (actor.role === 'associate') {
          if (!actor.associateId) {
            return NextResponse.json({ error: 'Your account is not linked to an associate profile.' }, { status: 403 });
          }
          if (existingCase) {
            if (!existingCase.assoc.includes(actor.associateId)) {
              return NextResponse.json({ error: 'You are not authorized to edit this case.' }, { status: 403 });
            }
            caseData = { ...caseData, assoc: existingCase.assoc };
          } else {
            caseData = { ...caseData, assoc: [actor.associateId] };
          }
        }
        const savedCase = await ops.saveCase(caseData);
        try {
          await ops.addCaseActivity(
            savedCase.id,
            actor,
            existingCase ? 'case_updated' : 'case_created',
            existingCase ? 'Case details updated' : 'Case created',
          );
        } catch (activityError) {
          console.error('Case saved but its history entry could not be recorded:', activityError);
          return NextResponse.json(
            { error: 'The case was saved, but its history entry could not be recorded.' },
            { status: 500 },
          );
        }
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: existingCase ? 'case.update' : 'case.create',
          targetType: 'case',
          targetId: savedCase.id,
          outcome: 'success',
        });
        return NextResponse.json({ data: savedCase });
      }
      case 'deleteCase':
        if (typeof payload !== 'string' || !ID_PATTERN.test(payload)) {
          return NextResponse.json({ error: 'Invalid case ID.' }, { status: 400 });
        }
        if (actor.role === 'associate') {
          return NextResponse.json({ error: 'Associates cannot delete cases.' }, { status: 403 });
        }
        await ops.deleteCase(payload);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'case.delete',
          targetType: 'case',
          targetId: payload,
          outcome: 'success',
        });
        return NextResponse.json({ data: true });
      case 'addAssociate':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage associates.' }, { status: 403 });
        }
        if (
          !isRecord(payload) ||
          typeof payload.name !== 'string' ||
          !payload.name.trim() ||
          payload.name.length > 120 ||
          typeof payload.phone !== 'string' ||
          payload.phone.length > 40
        ) {
          return NextResponse.json({ error: 'Invalid associate details.' }, { status: 400 });
        }
        const associate = await ops.addAssociate(payload as Omit<Associate, 'id'>);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'associate.create',
          targetType: 'associate',
          targetId: associate.id,
          outcome: 'success',
        });
        return NextResponse.json({ data: associate });
      case 'removeAssociate':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage associates.' }, { status: 403 });
        }
        if (typeof payload !== 'string' || !ID_PATTERN.test(payload)) {
          return NextResponse.json({ error: 'Invalid associate ID.' }, { status: 400 });
        }
        await ops.removeAssociate(payload);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'associate.delete',
          targetType: 'associate',
          targetId: payload,
          outcome: 'success',
        });
        return NextResponse.json({ data: true });
      case 'setPhone':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can change the chamber phone number.' }, { status: 403 });
        }
        if (typeof payload !== 'string' || payload.length > 40) {
          return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 });
        }
        await ops.setPhone(payload);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'settings.phone.update',
          outcome: 'success',
        });
        return NextResponse.json({ data: true });
      case 'addLog':
        if (
          !Array.isArray(payload) ||
          payload.length > 100 ||
          !payload.every((entry) =>
            isRecord(entry) &&
            typeof entry.key === 'string' && entry.key.length <= 64 &&
            typeof entry.to === 'string' && entry.to.length <= 120 &&
            typeof entry.num === 'string' && entry.num.length <= 40 &&
            typeof entry.t === 'string' && entry.t.length <= 100
          )
        ) {
          return NextResponse.json({ error: 'Invalid reminder log.' }, { status: 400 });
        }
        await ops.addLog(payload as LogEntry[]);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'reminder.log.create',
          targetType: 'reminder',
          targetId: String(payload.length),
          outcome: 'success',
        });
        return NextResponse.json({ data: true });
      case 'saveUser':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage users.' }, { status: 403 });
        }
        if (!isUserPayload(payload)) {
          return NextResponse.json({ error: 'Invalid user details.' }, { status: 400 });
        }
        const user = await ops.saveUser(payload);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: payload.id ? 'user.update' : 'user.create',
          targetType: 'user',
          targetId: user.id,
          outcome: 'success',
        });
        return NextResponse.json({ data: user });
      case 'deleteUser':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage users.' }, { status: 403 });
        }
        if (typeof payload !== 'string' || !ID_PATTERN.test(payload)) {
          return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
        }
        await ops.deleteUser(payload);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'user.delete',
          targetType: 'user',
          targetId: payload,
          outcome: 'success',
        });
        return NextResponse.json({ data: true });
      case 'updatePassword': {
        if (
          !isRecord(payload) ||
          typeof payload.userId !== 'string' ||
          !ID_PATTERN.test(payload.userId) ||
          typeof payload.newPass !== 'string' ||
          payload.newPass.trim().length < 8 ||
          payload.newPass.length > 256 ||
          (payload.currentPass !== undefined &&
            (typeof payload.currentPass !== 'string' || payload.currentPass.length > 256))
        ) {
          return NextResponse.json({ error: 'Invalid password details.' }, { status: 400 });
        }
        const { userId, newPass, currentPass } = payload as {
          userId: string;
          newPass: string;
          currentPass?: string;
        };
        if (actor.role !== 'superadmin' && actor.id !== userId) {
          return NextResponse.json({ error: 'You can only change your own password.' }, { status: 403 });
        }
        if (actor.id === userId) {
          if (!currentPass || !(await ops.verifyUserPassword(userId, currentPass))) {
            return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
          }
        }
        await ops.updatePassword(userId, newPass);
        await ops.recordSecurityEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: 'user.password.update',
          targetType: 'user',
          targetId: userId,
          outcome: 'success',
        });
        if (actor.id === userId) {
          const updated = await ops.getUserById(userId);
          if (!updated) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
          await setSession(userId, updated.sessionVersion ?? 1);
        }
        return NextResponse.json({ data: true });
      }
      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof ops.SecurityAuditLogError) {
      return NextResponse.json(
        { error: 'The CRM change was applied, but its security audit record could not be saved.' },
        { status: 500 },
      );
    }
    console.error('Chamber request failed:', error);
    return NextResponse.json({ error: 'Could not complete the chamber request.' }, { status: 500 });
  }
}
