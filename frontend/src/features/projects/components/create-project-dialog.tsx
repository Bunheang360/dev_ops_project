import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type CreateProjectInput } from '@worksync/shared';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { Field } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/features/auth/form-alert';
import { applyApiErrors } from '@/lib/form-errors';
import { useCreateProject } from '../hooks/use-projects';

export function CreateProjectDialog({
  open,
  onOpenChange,
  orgSlug,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgSlug: string;
}) {
  const navigate = useNavigate();
  const createProject = useCreateProject(orgSlug);
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    mode: 'onTouched',
    defaultValues: { status: 'PLANNING' },
  });

  async function onSubmit(values: CreateProjectInput) {
    setFormError('');
    try {
      const project = await createProject.mutateAsync(values);
      reset({ status: 'PLANNING' });
      onOpenChange(false);
      navigate(`/projects/${project.id}`);
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['name', 'key', 'description']));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          reset({ status: 'PLANNING' });
          setFormError('');
        }
      }}
    >
      <DialogContent
        title="New project"
        description="You can add columns and tasks once it's created."
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <FormAlert message={formError} />

          <Field
            label="Project name"
            autoFocus
            required
            placeholder="Website redesign"
            error={errors.name?.message}
            {...register('name')}
          />

          <Field
            label="Task key prefix"
            required
            placeholder="WS"
            hint="Used in task ids, e.g. WS-1. 2-6 letters, cannot change later."
            className="uppercase"
            error={errors.key?.message}
            {...register('key')}
          />

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create project'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
