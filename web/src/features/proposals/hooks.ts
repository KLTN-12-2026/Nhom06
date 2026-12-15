import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  approveProposal,
  explainProposal,
  fetchPlanPreview,
  getProposalDetail,
  getProposals,
  getProposalsSummary,
  type ListProposalsParams,
  rejectProposal,
} from './api';
import { type ProposalActionType } from './types';

export const PROPOSALS_QUERY_KEYS = {
  all: ['proposals'] as const,
  summary: () => ['proposals', 'summary'] as const,
  list: (params: ListProposalsParams) => ['proposals', 'list', params] as const,
  detail: (id: string) => ['proposals', 'detail', id] as const,
};

export function useProposalsSummaryQuery(options?: {
  enabled?: boolean;
  retry?: boolean;
  staleTime?: number;
}) {
  return useQuery({
    queryKey: PROPOSALS_QUERY_KEYS.summary(),
    queryFn: getProposalsSummary,
    enabled: options?.enabled,
    retry: options?.retry,
    staleTime: options?.staleTime,
  });
}

export function useProposalsQuery(params: ListProposalsParams = {}) {
  return useQuery({
    queryKey: PROPOSALS_QUERY_KEYS.list(params),
    queryFn: () => getProposals(params),
  });
}

export function useProposalDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: PROPOSALS_QUERY_KEYS.detail(id ?? ''),
    queryFn: () => getProposalDetail(id!),
    enabled: Boolean(id),
  });
}

export function useExplainProposalMutation(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { simulateFailure?: boolean }) => explainProposal(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.detail(id) });
    },
  });
}

export function useApproveProposalMutation(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { note?: string | null; actionType?: ProposalActionType }) =>
      approveProposal(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.detail(id) }),
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.all }),
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.summary() }),
        queryClient.invalidateQueries({ queryKey: ['executions'] }),
      ]);
    },
  });
}

export function useRejectProposalMutation(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { reason: string }) => rejectProposal(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.detail(id) }),
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.all }),
        queryClient.invalidateQueries({ queryKey: PROPOSALS_QUERY_KEYS.summary() }),
      ]);
    },
  });
}

/** Kế hoạch xem trước khi quản lý chọn phương án khác trước lúc duyệt (D-030) */
export function usePlanPreviewQuery(id: string, actionType: ProposalActionType | null) {
  return useQuery({
    queryKey: ['proposals', 'plan-preview', id, actionType],
    queryFn: () => fetchPlanPreview(id, actionType!),
    enabled: Boolean(id && actionType),
  });
}
