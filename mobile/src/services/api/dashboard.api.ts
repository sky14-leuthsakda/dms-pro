import { apiClient } from './client';
import type { DashboardSummary } from '../../types/document';

export const dashboardApi = {
  async getSummary(): Promise<DashboardSummary> {
    const response = await apiClient.get<DashboardSummary>('/dashboard/summary/');
    return response.data;
  },
};
