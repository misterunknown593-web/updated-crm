export type Named = { id: string; name: string; color?: string };
export type Member = Named & { email: string; role: string; active: boolean };
export type Contact = {
  id: string;
  name: string;
  phone: string;
  company: string | null;
  email: string | null;
  status: string;
  source: string;
  saved: boolean;
  labels: Named[];
  assignee: Named | null;
  assigneeId: string | null;
  groupId: string | null;
};
