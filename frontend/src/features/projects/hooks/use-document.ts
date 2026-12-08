import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateBlockInput, UpdateBlockInput, UpdateDocumentInput } from '@worksync/shared';
import { api } from '@/lib/api';
import type { DocumentBlock, ProjectDocument } from '@/lib/types';

function docKey(orgSlug: string | undefined, projectId: string | undefined) {
  return ['document', orgSlug, projectId] as const;
}

export function useDocument(orgSlug: string | undefined, projectId: string | undefined) {
  return useQuery<ProjectDocument>({
    queryKey: docKey(orgSlug, projectId),
    queryFn: () =>
      api.get<ProjectDocument>(`/organizations/${orgSlug}/projects/${projectId}/document`),
    enabled: Boolean(orgSlug) && Boolean(projectId),
  });
}

export function useUpdateDocument(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateDocumentInput) =>
      api.patch<ProjectDocument>(`/organizations/${orgSlug}/projects/${projectId}/document`, input),
    onSuccess: (doc) =>
      queryClient.setQueryData<ProjectDocument>(docKey(orgSlug, projectId), (current) =>
        current ? { ...current, title: doc.title } : current,
      ),
  });
}

export function useCreateBlock(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBlockInput) =>
      api.post<DocumentBlock>(
        `/organizations/${orgSlug}/projects/${projectId}/document/blocks`,
        input,
      ),
    onSuccess: (block) =>
      queryClient.setQueryData<ProjectDocument>(docKey(orgSlug, projectId), (current) =>
        current ? { ...current, blocks: [...current.blocks, block] } : current,
      ),
  });
}

export function useUpdateBlock(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ blockId, ...input }: UpdateBlockInput & { blockId: string }) =>
      api.patch<DocumentBlock>(
        `/organizations/${orgSlug}/projects/${projectId}/document/blocks/${blockId}`,
        input,
      ),
    onSuccess: (block) =>
      queryClient.setQueryData<ProjectDocument>(docKey(orgSlug, projectId), (current) =>
        current
          ? { ...current, blocks: current.blocks.map((b) => (b.id === block.id ? block : b)) }
          : current,
      ),
  });
}

export function useDeleteBlock(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (blockId: string) =>
      api.delete(`/organizations/${orgSlug}/projects/${projectId}/document/blocks/${blockId}`),
    onSuccess: (_data, blockId) =>
      queryClient.setQueryData<ProjectDocument>(docKey(orgSlug, projectId), (current) =>
        current ? { ...current, blocks: current.blocks.filter((b) => b.id !== blockId) } : current,
      ),
  });
}
