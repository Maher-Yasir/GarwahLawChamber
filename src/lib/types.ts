export type Status = 'active' | 'decided';
export type UserRole = 'superadmin' | 'associate';
export type Bar = 'Layyah' | 'Multan';
export const BARS: Bar[] = ['Layyah', 'Multan'];

export interface Associate {
  id: string;
  name: string;
  phone: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  password?: string;
  name: string;
  role: UserRole;
  associateId?: string; // Links to Associate id if role is associate
  createdAt: string;
  sessionVersion?: number;
}

export interface Case {
  id: string;
  bar: Bar;
  title: string;
  caseNo: string;
  court: string;
  judge: string;
  clientName: string;
  clientPhone: string;
  opposing: string;
  type: string;
  typeOther: string;      // free-text when type === 'Other'
  fir: string;
  station: string;
  codeStation: string;    // police station code
  district: string;       // district
  tehsil: string;         // tehsil
  sections: string;
  stage: string;
  stageOther: string;     // free-text when stage === 'Other'
  status: Status;
  next: string; // YYYY-MM-DD, active cases only
  decidedOn: string; // YYYY-MM-DD, decided cases only
  outcome: string;
  assoc: string[];
}

export interface LogEntry {
  key: string;
  to: string;
  num: string;
  t: string;
}

export interface ChamberData {
  cases: Case[];
  assoc: Associate[];
  users: User[];
  phone: string;
  log: LogEntry[];
}

export const OUTCOMES = [
  'Allowed',
  'Decree granted',
  'Dismissed',
  'Settled',
  'Compromise',
  'Adjourned',
  'Remanded',
  'Acquitted',
  'Bail granted',
  'Convicted',
];
export const CASE_TYPES = [
  'Civil suit',
  'Property dispute',
  'Rent / tenancy',
  'Recovery suit',
  'Family dispute',
  'Guardianship',
  'Succession / inheritance',
  'Constitutional petition',
  'Consumer dispute',
  'Banking matter',
  'Tax matter',
  'Labour / employment',
  'Service matter',
  'Arbitration',
  'Criminal case',
  'Narcotics (CNSA)',
  'Bail application',
  'Criminal appeal',
  'Revision',
  'Other',
];
export const STAGES = [
  'Notices',
  'Written statement',
  'Replication',
  'Framing of issues',
  'Evidence',
  'Cross-examination',
  'Arguments',
  'Final arguments',
  'Mediation',
  'Right closed',
  'Judgment reserved',
  'Bail hearing',
  'Other',
];

export const blankCase = (bar: Bar = 'Layyah'): Case => ({
  id: '', bar, title: '', caseNo: '', court: '', judge: '', clientName: '', clientPhone: '', opposing: '',
  type: CASE_TYPES[0], typeOther: '', fir: '', station: '', codeStation: '', district: '', tehsil: '',
  sections: '', stage: STAGES[0], stageOther: '', status: 'active',
  next: '', decidedOn: '', outcome: '', assoc: [],
});
