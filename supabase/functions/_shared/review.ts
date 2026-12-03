import type { Category, Draft, Plan, Status } from './model.ts';
export const statusLabels: Record<Status, string> = {
  pending: 'Pendientes', approved: 'Aprobadas', submitted: 'Recibidas', published: 'Publicadas', rejected: 'Rechazadas', archived: 'Archivadas',
};
export type ReviewItem = { id: string; name: string; status: Status; createdAt: string; plan: Plan };
export type Person = {
  id: string; fullName: string; phone: string; email: string | null; facebookUrl: string | null; declaredMember: boolean; verifiedMember: boolean | null;
  consentAt: string; consentVersion: string;
};
export type ReviewDetail = ReviewItem & {
  revision: string; person: Person; matches: Pick<Person, 'id' | 'fullName' | 'phone' | 'verifiedMember'>[];
  draft: Draft; media: Record<string, string>; categories: Category[]; slug: string;
  referenceUrl: string; initialDescription: string; amountCop: number | null; paymentVerifiedAt: string | null;
  receipt: boolean; canDeleteReceipt: boolean; canChangePlan: boolean;
  tokenExpiresAt: string | null; publishedAt: string | null; videoUrl: string | null;
};
