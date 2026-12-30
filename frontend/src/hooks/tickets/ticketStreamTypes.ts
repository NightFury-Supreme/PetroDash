import type { TicketMessage, TicketStatus } from "@/components/tickets/types";

export interface TicketAssignee {
  id: string;
  username?: string;
  email?: string;
  profilePicture?: string;
}

export interface TicketUpdateData {
  status?: TicketStatus;
  priority?: "low" | "medium" | "high" | "urgent" | string;
  assignee?: TicketAssignee | string | null;
  tags?: string[];
  deletedByUser?: boolean;
  updatedAt?: string;
  deleted?: boolean;
}

export interface TicketStreamEvent {
  type: "CONNECTED" | "TICKET_MESSAGE" | "TICKET_STATUS" | "TICKET_UPDATED";
  ticketId: string;
  message?: TicketMessage;
  status?: TicketStatus;
  priority?: "low" | "medium" | "high" | "urgent" | string;
  assignee?: string | null;
  tags?: string[];
  deletedByUser?: boolean;
  updatedAt?: string;
  deleted?: boolean;
}

export interface UseTicketStreamOptions {
  onMessage?: (message: TicketMessage) => void;
  onStatus?: (status: TicketStatus) => void;
  onUpdate?: (data: TicketUpdateData) => void;
  onReconnect?: () => void;
}
