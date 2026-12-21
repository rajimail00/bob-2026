import { apiClient } from "@/lib/apiClient";
import type { AdminApplication, AdminJob, AdminNotification, AdminPeriod, AdminUser, AdminUserJobsPage, AdminUserJobsQuery, AuditEntry, Category, DashboardData, Faq, JobQuery, LocalizedText, ModerationStatus, Page, Ticket, TicketPriority, TicketQuery, TicketStatus, UserQuery, UserStats } from "../types/admin.types";
import type { UserRole } from "@/features/auth/types/auth.types";
import type { Advertisement, AdvertisementInput, AdvertisementQuery, CreateAdvertisementInput } from "@/features/advertisements/types/advertisement.types";

const BULK_USER_BATCH_SIZE = 100;
const BULK_TICKET_BATCH_SIZE = 100;

export const adminApi = {
  async dashboard(period: AdminPeriod) { return (await apiClient.get<DashboardData>("/admin/dashboard", { params: { period } })).data; },
  async users(query: UserQuery) { return (await apiClient.get<Page<AdminUser>>("/admin/users", { params: query })).data; },
  async user(id: string) { return (await apiClient.get<{ user: AdminUser; stats: UserStats }>(`/admin/users/${id}`)).data; },
  async userJobs(id: string, query: AdminUserJobsQuery) { return (await apiClient.get<AdminUserJobsPage>(`/admin/users/${id}/jobs`, { params: query })).data; },
  async setUserStatus(id: string, status: "active" | "banned") { return (await apiClient.patch<{ user: AdminUser }>(`/admin/users/${id}/status`, { status })).data.user; },
  async setUserRole(id: string, role: UserRole) { return (await apiClient.patch<{ user: AdminUser }>(`/admin/users/${id}/role`, { role })).data.user; },
  async bulkUserStatus(userIds: string[], status: "active" | "banned") {
    const users: AdminUser[] = [];
    for (let index = 0; index < userIds.length; index += BULK_USER_BATCH_SIZE) {
      const batch = userIds.slice(index, index + BULK_USER_BATCH_SIZE);
      const response = await apiClient.post<{ users: AdminUser[] }>("/admin/users/bulk-status", { userIds: batch, status });
      users.push(...response.data.users);
    }
    return users;
  },

  async jobs(query: JobQuery) { return (await apiClient.get<Page<AdminJob>>("/admin/jobs", { params: query })).data; },
  async job(id: string) { return (await apiClient.get<{ job: AdminJob; related: { applications: AdminApplication[]; messageCount: number; tickets: Pick<Ticket, "_id" | "reason" | "status" | "priority" | "createdAt">[]; audits: AuditEntry[] } }>(`/admin/jobs/${id}`)).data; },
  async moderateJob(id: string, status: ModerationStatus, reason?: string) { return (await apiClient.patch(`/admin/jobs/${id}/moderation`, { status, reason })).data; },
  async bulkModerateJobs(jobIds: string[], status: ModerationStatus, reason?: string) { return (await apiClient.post("/admin/jobs/bulk-moderation", { jobIds, status, reason })).data; },
  async cancelJob(id: string) { return (await apiClient.post<{ job: AdminJob }>(`/admin/jobs/${id}/cancel`)).data.job; },

  async tickets(query: TicketQuery) { return (await apiClient.get<Page<Ticket>>("/admin/tickets", { params: query })).data; },
  async ticket(id: string) { return (await apiClient.get<{ ticket: Ticket; audits: AuditEntry[] }>(`/admin/tickets/${id}`)).data; },
  async updateTicket(id: string, input: { status?: TicketStatus; priority?: TicketPriority; assignedAdminId?: string | null; resolutionNote?: string }) { return (await apiClient.patch(`/admin/tickets/${id}`, input)).data; },
  async replyTicket(id: string, message: string) { return (await apiClient.post(`/admin/tickets/${id}/replies`, { message })).data; },
  async noteTicket(id: string, note: string) { return (await apiClient.post(`/admin/tickets/${id}/notes`, { note })).data; },
  async bulkUpdateTickets(ticketIds: string[], input: { status?: TicketStatus; priority?: TicketPriority }) {
    const tickets: Ticket[] = [];
    for (let index = 0; index < ticketIds.length; index += BULK_TICKET_BATCH_SIZE) {
      const batch = ticketIds.slice(index, index + BULK_TICKET_BATCH_SIZE);
      const response = await apiClient.post<{ tickets: Ticket[] }>("/admin/tickets/bulk-update", { ticketIds: batch, ...input });
      tickets.push(...response.data.tickets);
    }
    return tickets;
  },

  async categories() { return (await apiClient.get<{ categories: Category[] }>("/admin/categories")).data.categories; },
  async createCategory(input: { slug: string; name: LocalizedText; icon: string; imageUrl?: string | null; order: number; hidden?: boolean }) { return (await apiClient.post<{ category: Category }>("/admin/categories", input)).data.category; },
  async updateCategory(id: string, input: Partial<{ slug: string; name: LocalizedText; icon: string; imageUrl: string | null; order: number; hidden: boolean }>) { return (await apiClient.patch<{ category: Category }>(`/admin/categories/${id}`, input)).data.category; },
  async deleteCategory(id: string) { await apiClient.delete(`/admin/categories/${id}`); },
  async reorderCategories(items: { id: string; order: number }[]) { return (await apiClient.patch<{ categories: Category[] }>("/admin/categories/reorder", { items })).data.categories; },

  async faqs(query: { page?: number; pageSize?: number; search?: string }) { return (await apiClient.get<Page<Faq>>("/admin/faqs", { params: query })).data; },
  async createFaq(input: { question: LocalizedText; answer: LocalizedText; section: string; order: number; published: boolean }) { return (await apiClient.post<{ faq: Faq }>("/admin/faqs", input)).data.faq; },
  async updateFaq(id: string, input: Partial<{ question: LocalizedText; answer: LocalizedText; section: string; order: number; published: boolean }>) { return (await apiClient.patch<{ faq: Faq }>(`/admin/faqs/${id}`, input)).data.faq; },
  async deleteFaq(id: string) { await apiClient.delete(`/admin/faqs/${id}`); },
  async reorderFaqs(items: { id: string; order: number }[]) { await apiClient.patch("/admin/faqs/reorder", { items }); },
  async config() { return (await apiClient.get<{ config: { supportEmail?: string; maintenanceMessage?: string } }>("/admin/configuration")).data.config; },
  async updateConfig(input: { supportEmail?: string; maintenanceMessage?: string }) { return (await apiClient.patch<{ config: { supportEmail?: string; maintenanceMessage?: string } }>("/admin/configuration", input)).data.config; },
  async notifications(page = 1) { return (await apiClient.get<Page<AdminNotification>>("/admin/notifications", { params: { page, pageSize: 30 } })).data; },
  async readNotification(id: string) { return (await apiClient.patch<{ notification: AdminNotification }>(`/admin/notifications/${id}/read`)).data.notification; },
  async readAllNotifications() { return (await apiClient.patch<{ updatedCount: number }>("/admin/notifications/read-all")).data; },

  async advertisements(query: AdvertisementQuery) { return (await apiClient.get<Page<Advertisement>>("/admin/advertisements", { params: query })).data; },
  async advertisement(id: string) { return (await apiClient.get<{ advertisement: Advertisement }>(`/admin/advertisements/${id}`)).data.advertisement; },
  async createAdvertisement(input: CreateAdvertisementInput) { return (await apiClient.post<{ advertisement: Advertisement }>("/admin/advertisements", input)).data.advertisement; },
  async updateAdvertisement(id: string, input: Partial<AdvertisementInput>) { return (await apiClient.patch<{ advertisement: Advertisement }>(`/admin/advertisements/${id}`, input)).data.advertisement; },
  async deleteAdvertisement(id: string) { await apiClient.delete(`/admin/advertisements/${id}`); },
  async publishAdvertisement(id: string) { return (await apiClient.post<{ advertisement: Advertisement }>(`/admin/advertisements/${id}/publish`)).data.advertisement; },
  async pauseAdvertisement(id: string) { return (await apiClient.post<{ advertisement: Advertisement }>(`/admin/advertisements/${id}/pause`)).data.advertisement; },
  async archiveAdvertisement(id: string) { return (await apiClient.post<{ advertisement: Advertisement }>(`/admin/advertisements/${id}/archive`)).data.advertisement; },
};
