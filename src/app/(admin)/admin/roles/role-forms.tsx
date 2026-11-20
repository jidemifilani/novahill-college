'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/feedback';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Card } from '@/components/ui/surface';
import { toast } from '@/components/ui/toast';
import { api, toErrorMessage } from '@/lib/client/api';
import { PERMISSION_GROUPS, PERMISSIONS, type PermissionKey } from '@/lib/rbac/permissions';

/**
 * Permission matrix, grouped the same way as the catalogue. Permissions the
 * editor does not hold are shown but cannot be ticked; the server enforces the
 * same rule.
 */
export const PermissionMatrix = ({
  value,
  onChange,
  grantable,
  readOnly = false,
}: {
  value: PermissionKey[];
  onChange?: (next: PermissionKey[]) => void;
  grantable: PermissionKey[];
  readOnly?: boolean;
}) => {
  const keys = Object.keys(PERMISSIONS) as PermissionKey[];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {PERMISSION_GROUPS.map((group) => {
        const inGroup = keys.filter((key) => PERMISSIONS[key].group === group);
        return (
          <Card key={group} as="section" aria-label={group} className="flex flex-col gap-3">
            <h3 className="text-fg font-semibold">{group}</h3>
            {inGroup.map((key) => {
              const allowed = !readOnly && grantable.includes(key);
              return (
                <div key={key} className={allowed ? undefined : 'opacity-70'}>
                  <Checkbox
                    id={`perm-${key}`}
                    checked={value.includes(key)}
                    onCheckedChange={(checked) => {
                      if (!allowed || !onChange) return;
                      onChange(checked ? [...value, key] : value.filter((item) => item !== key));
                    }}
                    label={
                      <>
                        {PERMISSIONS[key].description}
                        <span className="text-subtle block font-mono text-xs">{key}</span>
                      </>
                    }
                  />
                </div>
              );
            })}
          </Card>
        );
      })}
    </div>
  );
};

export const RolePermissionsEditor = ({
  roleId,
  current,
  grantable,
}: {
  roleId: string;
  current: PermissionKey[];
  grantable: PermissionKey[];
}) => {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = value.slice().sort().join() !== current.slice().sort().join();

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <InlineAlert tone="danger" title="Permissions not saved">
          {error}
        </InlineAlert>
      ) : null}
      <PermissionMatrix value={value} onChange={setValue} grantable={grantable} />
      <div className="bg-surface border-line-strong shadow-depth sticky bottom-3 flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <p className="text-muted text-sm">
          {value.length} permissions selected{changed ? ' · unsaved changes' : ''}
        </p>
        <Button
          loading={busy}
          disabled={!changed}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.put(`/api/admin/roles/${roleId}/permissions`, { permissions: value });
              toast.success('Permissions saved', {
                description: 'They apply on each person’s next page load.',
              });
              router.refresh();
            } catch (caught) {
              setError(toErrorMessage(caught));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save permissions
        </Button>
      </div>
    </div>
  );
};

export const NewRoleDialog = ({ actorLevel }: { actorLevel: number }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [level, setLevel] = useState(String(Math.max(actorLevel, 1) + 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Create a role"
      description="Start with no permissions, then tick what the role needs on the next screen."
      trigger={
        <Button size="sm">
          <Plus aria-hidden size={16} strokeWidth={1.75} /> New role
        </Button>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const created = await api.post<{ id: string }>('/api/admin/roles', {
              name,
              description,
              level: Number.parseInt(level, 10),
              permissions: [],
            });
            toast.success('Role created');
            setOpen(false);
            router.push(`/admin/roles/${created.id}`);
          } catch (caught) {
            setError(toErrorMessage(caught));
          } finally {
            setBusy(false);
          }
        }}
      >
        {error ? (
          <InlineAlert tone="danger" title="Role not created">
            {error}
          </InlineAlert>
        ) : null}
        <Field id="role-name" label="Name" required>
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field id="role-description" label="What is it for?">
          <Textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field
          id="role-level"
          label="Authority level"
          hint={`Higher numbers mean less authority. You can create roles at level ${Math.max(actorLevel, 1)} or above.`}
        >
          <Input
            type="number"
            min={Math.max(actorLevel, 1)}
            max={999}
            value={level}
            onChange={(event) => setLevel(event.target.value)}
          />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={busy} disabled={name.trim().length < 3}>
            Create role
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
