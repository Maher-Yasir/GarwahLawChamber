import { NextResponse } from 'next/server';
import { clearSession, readSession, setSession } from '@/lib/session';
import { isLiveConfigured } from '@/lib/server-db';
import { Associate, Case, LogEntry, User } from '@/lib/types';
import * as ops from '@/lib/chamber-ops';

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
  return stringFields.every((field) => typeof value[field] === 'string') &&
    (value.bar === 'Layyah' || value.bar === 'Multan') &&
    (value.status === 'active' || value.status === 'decided') &&
    Array.isArray(value.assoc) &&
    value.assoc.every((id) => typeof id === 'string');
}

function isUserPayload(value: unknown): value is User {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    typeof value.email === 'string' &&
    typeof value.name === 'string' &&
    typeof value.createdAt === 'string' &&
    (value.role === 'superadmin' || value.role === 'associate') &&
    (value.associateId === undefined || typeof value.associateId === 'string') &&
    (value.password === undefined || typeof value.password === 'string') &&
    (value.sessionVersion === undefined || typeof value.sessionVersion === 'number');
}

export async function POST(req: Request) {
  try {
    if (!(await isLiveConfigured())) {
      return NextResponse.json({ error: 'Cloudflare D1 is not configured.' }, { status: 503 });
    }
    const session = await readSession();
    if (!session) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
    const actor = await ops.getUserById(session.userId);
    if (!actor) return NextResponse.json({ error: 'Session expired. Sign in again.' }, { status: 401 });
    if ((actor.sessionVersion ?? 1) !== session.sessionVersion) {
      await clearSession();
      return NextResponse.json({ error: 'Password changed. Sign in again.' }, { status: 401 });
    }

    const body: unknown = await req.json();
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const { action, payload } = body as { action?: unknown; payload?: unknown };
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
        return NextResponse.json({ data: savedCase });
      }
      case 'deleteCase':
        if (typeof payload !== 'string') {
          return NextResponse.json({ error: 'Invalid case ID.' }, { status: 400 });
        }
        if (actor.role === 'associate') {
          return NextResponse.json({ error: 'Associates cannot delete cases.' }, { status: 403 });
        }
        await ops.deleteCase(payload);
        return NextResponse.json({ data: true });
      case 'addAssociate':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage associates.' }, { status: 403 });
        }
        if (!isRecord(payload) || typeof payload.name !== 'string' || typeof payload.phone !== 'string') {
          return NextResponse.json({ error: 'Invalid associate details.' }, { status: 400 });
        }
        return NextResponse.json({ data: await ops.addAssociate(payload as Omit<Associate, 'id'>) });
      case 'removeAssociate':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage associates.' }, { status: 403 });
        }
        if (typeof payload !== 'string') {
          return NextResponse.json({ error: 'Invalid associate ID.' }, { status: 400 });
        }
        await ops.removeAssociate(payload);
        return NextResponse.json({ data: true });
      case 'setPhone':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can change the chamber phone number.' }, { status: 403 });
        }
        if (typeof payload !== 'string') {
          return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 });
        }
        await ops.setPhone(payload);
        return NextResponse.json({ data: true });
      case 'addLog':
        if (
          !Array.isArray(payload) ||
          !payload.every((entry) =>
            isRecord(entry) &&
            typeof entry.key === 'string' &&
            typeof entry.to === 'string' &&
            typeof entry.num === 'string' &&
            typeof entry.t === 'string'
          )
        ) {
          return NextResponse.json({ error: 'Invalid reminder log.' }, { status: 400 });
        }
        await ops.addLog(payload as LogEntry[]);
        return NextResponse.json({ data: true });
      case 'saveUser':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage users.' }, { status: 403 });
        }
        if (!isUserPayload(payload)) {
          return NextResponse.json({ error: 'Invalid user details.' }, { status: 400 });
        }
        return NextResponse.json({ data: await ops.saveUser(payload) });
      case 'deleteUser':
        if (actor.role !== 'superadmin') {
          return NextResponse.json({ error: 'Only the super admin can manage users.' }, { status: 403 });
        }
        if (typeof payload !== 'string') {
          return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
        }
        await ops.deleteUser(payload);
        return NextResponse.json({ data: true });
      case 'updatePassword': {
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
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
