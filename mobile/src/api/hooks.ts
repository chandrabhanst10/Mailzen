import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { apiRequest } from './client';
import * as s from './schemas';

export const keys = {
  quota: ['quota'] as const,
  mailConnection: ['mail-connection'] as const,
  designations: ['designations'] as const,
  templates: ['templates'] as const,
  template: (id: string) => ['templates', id] as const,
  sends: (q: string, status: string) => ['sends', q, status] as const,
  sendsAll: ['sends'] as const,
  loginHistory: ['login-history'] as const,
  me: ['me'] as const,
  resume: ['resume'] as const,
};

// ---------- reads ----------

export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: async () => (await apiRequest('/v1/auth/me', { schema: s.meResponse })).user,
  });

export const useQuota = () =>
  useQuery({
    queryKey: keys.quota,
    queryFn: () => apiRequest('/v1/mail/quota', { schema: s.quota }),
  });

export const useMailConnection = () =>
  useQuery({
    queryKey: keys.mailConnection,
    queryFn: () => apiRequest('/v1/mail-connection', { schema: s.mailConnection }),
  });

export const useDesignations = () =>
  useQuery({
    queryKey: keys.designations,
    queryFn: () => apiRequest('/v1/designations', { schema: s.designations }),
  });

export const useDefaultResume = () =>
  useQuery({
    queryKey: keys.resume,
    queryFn: () => apiRequest('/v1/resume', { schema: s.defaultResume }),
  });

export const useTemplates = () =>
  useQuery({
    queryKey: keys.templates,
    queryFn: () => apiRequest('/v1/templates', { schema: s.templates }),
  });

export const useTemplate = (id: string | null) =>
  useQuery({
    queryKey: keys.template(id ?? 'none'),
    enabled: id !== null,
    queryFn: () => apiRequest(`/v1/templates/${id ?? ''}`, { schema: s.template }),
  });

export function useSends(q: string, status: string) {
  return useInfiniteQuery({
    queryKey: keys.sends(q, status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiRequest('/v1/sends', {
        schema: s.sendsPage,
        query: {
          q: q || undefined,
          status: status || undefined,
          cursor: pageParam ?? undefined,
          limit: 20,
        },
      }),
    getNextPageParam: (last) => last.nextCursor,
    // Poll every 5 s while anything is still queued or processing.
    refetchInterval: (query) =>
      query.state.data?.pages.some((p) =>
        p.items.some((i) => i.status === 'queued' || i.status === 'processing'),
      )
        ? 5_000
        : false,
  });
}

export function useLoginHistory() {
  return useInfiniteQuery({
    queryKey: keys.loginHistory,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiRequest('/v1/security/login-history', {
        schema: s.loginHistoryPage,
        query: { cursor: pageParam ?? undefined },
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

// ---------- writes ----------

function useInvalidate() {
  const qc = useQueryClient();
  return (...queryKeys: QueryKey[]) =>
    Promise.all(queryKeys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useSaveMailConnection() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { scriptUrl: string; secret: string }) =>
      apiRequest('/v1/mail-connection', {
        method: 'PUT',
        body: { json: body },
        schema: s.mailConnection,
      }),
    onSuccess: () => invalidate(keys.mailConnection, keys.quota),
  });
}

export function useDeleteMailConnection() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () => apiRequest('/v1/mail-connection', { method: 'DELETE' }),
    onSuccess: () => invalidate(keys.mailConnection, keys.quota),
  });
}

export function useCreateDesignation() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (name: string) =>
      apiRequest('/v1/designations', {
        method: 'POST',
        body: { json: { name } },
        schema: s.designationSaved,
      }),
    onSuccess: () => invalidate(keys.designations),
  });
}

export function useRenameDesignation() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { id: string; name: string }) =>
      apiRequest(`/v1/designations/${v.id}`, {
        method: 'PATCH',
        body: { json: { name: v.name } },
        schema: s.designationSaved,
      }),
    onSuccess: () => invalidate(keys.designations, keys.templates),
  });
}

export function useDeleteDesignation() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/v1/designations/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(keys.designations),
  });
}

export interface PickedPdf {
  uri: string;
  name: string;
  size: number;
}

export interface TemplateInput {
  designationId?: string;
  subject?: string;
  body?: string;
  resume?: PickedPdf;
}

function templateForm(input: TemplateInput): FormData {
  const form = new FormData();
  if (input.designationId) form.append('designationId', input.designationId);
  if (input.subject !== undefined) form.append('subject', input.subject);
  if (input.body !== undefined) form.append('body', input.body);
  if (input.resume) {
    // React Native's FormData accepts a { uri, name, type } file descriptor.
    const file = { uri: input.resume.uri, name: input.resume.name, type: 'application/pdf' };
    form.append('resume', file as unknown as Blob);
  }
  return form;
}

export function useSaveTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { id: string | null; input: TemplateInput }) =>
      v.id === null
        ? apiRequest('/v1/templates', {
            method: 'POST',
            body: { form: templateForm(v.input) },
            schema: s.template,
          })
        : apiRequest(`/v1/templates/${v.id}`, {
            method: 'PATCH',
            body: { form: templateForm(v.input) },
            schema: s.template,
          }),
    onSuccess: (_data, v) =>
      invalidate(keys.templates, keys.designations, ...(v.id ? [keys.template(v.id)] : [])),
  });
}

export function useUploadDefaultResume() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (file: { uri: string; name: string }) => {
      const form = new FormData();
      // React Native's FormData accepts a { uri, name, type } file descriptor.
      const part = { uri: file.uri, name: file.name, type: 'application/pdf' };
      form.append('resume', part as unknown as Blob);
      return apiRequest('/v1/resume', { method: 'PUT', body: { form }, schema: s.defaultResume });
    },
    onSuccess: () => invalidate(keys.resume),
  });
}

export function useDeleteDefaultResume() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () => apiRequest('/v1/resume', { method: 'DELETE' }),
    onSuccess: () => invalidate(keys.resume),
  });
}

export function useDeleteTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/v1/templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(keys.templates, keys.designations),
  });
}

export function useSendTestMail() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/v1/templates/${id}/test`, { method: 'POST', schema: s.sendQueued }),
    onSuccess: () => invalidate(keys.sendsAll, keys.quota),
  });
}

export interface DraftInput {
  hrEmail: string;
  company: string;
  designationId: string;
}

export function useSend() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: DraftInput & { clientRequestId: string }) =>
      apiRequest('/v1/sends', { method: 'POST', body: { json: v }, schema: s.sendQueued }),
    onSuccess: () => invalidate(keys.sendsAll, keys.quota),
  });
}

export function useRetrySend() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/v1/sends/${id}/retry`, { method: 'POST', schema: s.sendQueued }),
    onSuccess: () => invalidate(keys.sendsAll, keys.quota),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (v: { currentPassword: string; newPassword: string }) =>
      apiRequest('/v1/auth/change-password', { method: 'POST', body: { json: v } }),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string }) =>
      (
        await apiRequest('/v1/auth/me', {
          method: 'PATCH',
          body: { json: v },
          schema: s.meResponse,
        })
      ).user,
    onSuccess: (user) => qc.setQueryData(keys.me, user),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (v: { password: string }) =>
      apiRequest('/v1/auth/me', { method: 'DELETE', body: { json: v } }),
  });
}

/** Signed-out calls: no access token is sent. */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (v: { email: string }) =>
      apiRequest('/v1/auth/forgot-password', { method: 'POST', auth: false, body: { json: v } }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (v: { email: string; code: string; newPassword: string }) =>
      apiRequest('/v1/auth/reset-password', { method: 'POST', auth: false, body: { json: v } }),
  });
}
