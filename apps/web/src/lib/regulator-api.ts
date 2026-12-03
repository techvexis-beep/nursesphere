import { API_BASE_URL } from '@/lib/api-config';

export interface RegulatorSummary {
  id: string;
  name: string;
  country: string;
  region?: string | null;
  isVerified: boolean;
  membershipRole?: string;
}

export interface RegulatorQuestion {
  id: string;
  question: string;
  answer: string | null;
  status: 'PENDING' | 'ANSWERED' | string;
  createdAt: string;
  answeredAt: string | null;
}

export interface RegulatorDashboardData {
  regulator: RegulatorSummary & { slug: string };
  stats: {
    trackedNurses: number;
    newTrackers: number;
    pendingQuestions: number;
    publishedAnnouncements: number;
    activePathways: number;
    publishedFAQs: number;
  };
  analytics: Array<{
    date: string;
    activeNurses: number;
    profileViews: number;
    pathwayViews: number;
    faqViews: number;
  }>;
  questions: Array<Pick<RegulatorQuestion, 'id' | 'question' | 'createdAt'>>;
  activity: Array<{
    id: string;
    type: 'announcement' | 'pathway' | 'faq';
    title: string;
    isPublished: boolean;
    updatedAt: string;
  }>;
}

async function request<T>(token: string, endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/regulators${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message = Array.isArray(payload?.message) ? payload.message.join(' ') : payload?.message;
    throw new Error(message || `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export const regulatorApi = {
  getMine: (token: string) => request<RegulatorSummary[]>(token, '/mine'),
  getDashboard: (token: string, regulatorId: string) => request<RegulatorDashboardData>(token, `/${encodeURIComponent(regulatorId)}/dashboard`),
  getQuestions: (token: string, regulatorId: string) => request<RegulatorQuestion[]>(token, `/${encodeURIComponent(regulatorId)}/questions`),
  getMyQuestions: (token: string, regulatorId: string) => request<RegulatorQuestion[]>(token, `/${encodeURIComponent(regulatorId)}/my-questions`),
  answerQuestion: (token: string, regulatorId: string, questionId: string, answer: string) => request<RegulatorQuestion>(token, `/${encodeURIComponent(regulatorId)}/questions/${encodeURIComponent(questionId)}/answer`, {
    method: 'PUT',
    body: JSON.stringify({ answer }),
  }),
  submitQuestion: (token: string, regulatorId: string, question: string) => request<Pick<RegulatorQuestion, 'id' | 'question' | 'status' | 'createdAt'>>(token, `/${encodeURIComponent(regulatorId)}/questions`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  }),
};
