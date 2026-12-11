/** Every UI building block on one page. Only available in development builds. */
import { APPOINTMENT_STATUSES } from '@healthbooker/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Logo, SpecialtyIcon } from '@/components/brand';
import { ThemeToggle } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Pagination,
  Photo,
  Rating,
  StatusPill,
  Stars,
} from '@/components/ui/display';
import { ChoiceChip, Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { ConfirmDialog, Menu, MenuContent, MenuItem, MenuTrigger, Modal } from '@/components/ui/overlay';
import { SPECIALTY_ICONS } from '@healthbooker/shared';

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-6">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </section>
  );
}

export function DevUiPage() {
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [on, setOn] = useState(true);
  return (
    <div className="container-page py-8">
      <div className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </div>
      <h1 className="mt-6 text-3xl font-extrabold">UI kit</h1>
      <Block title="Buttons">
        <Button>Primary</Button>
        <Button variant="accent">Accent</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="soft">Soft</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button variant="link" size="inline">
          Link
        </Button>
        <Button loading>Loading</Button>
        <Button disabled>Disabled</Button>
      </Block>
      <Block title="Status and badges">
        {APPOINTMENT_STATUSES.map((s) => (
          <StatusPill key={s} status={s} />
        ))}
        <Badge tone="brand">Brand</Badge>
        <Badge tone="warn">Demo data</Badge>
        <Stars value={4} />
        <Rating value={4.6} count={128} />
      </Block>
      <Block title="Form controls">
        <div className="grid grid-cols-1 w-full max-w-xl gap-4 sm:grid-cols-2">
          <Field label="Text input" hint="A hint under the field">
            <Input placeholder="Placeholder" />
          </Field>
          <Field label="With an error" error="This field is required">
            <Input defaultValue="oops" />
          </Field>
          <Field label="Select">
            <Select defaultValue="b">
              <option value="a">Option A</option>
              <option value="b">Option B</option>
            </Select>
          </Field>
          <Field label="Disabled">
            <Input disabled defaultValue="Can't edit" />
          </Field>
          <Field label="Textarea" className="sm:col-span-2">
            <Textarea />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <ChoiceChip defaultChecked>Chip on</ChoiceChip>
            <ChoiceChip>Chip off</ChoiceChip>
            <Switch label="Example switch" checked={on} onCheckedChange={setOn} />
          </div>
        </div>
      </Block>
      <Block title="Overlays">
        <Button variant="outline" onClick={() => setModal(true)}>
          Open modal
        </Button>
        <Button variant="danger" onClick={() => setConfirm(true)}>
          Confirm with reason
        </Button>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="outline">Menu</Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem>First</MenuItem>
            <MenuItem>Second</MenuItem>
          </MenuContent>
        </Menu>
        <Button variant="outline" onClick={() => toast.success('Saved')}>
          Success toast
        </Button>
        <Button variant="outline" onClick={() => toast.error('Something went wrong')}>
          Error toast
        </Button>
        <Modal
          open={modal}
          onOpenChange={setModal}
          title="Example modal"
          description="A bottom sheet on phones"
        >
          <p>Content goes here.</p>
        </Modal>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Cancel this appointment?"
          description="They will be told, with your reason."
          confirmLabel="Cancel appointment"
          destructive
          reason={{ label: 'Reason', placeholder: 'Why?' }}
          onConfirm={async () => toast.success('Done')}
        />
      </Block>
      <Block title="People and icons">
        <Photo src="" name="Ananya Rao" className="size-14" />
        <Photo src="/missing.jpg" name="Dr. Vikram Shah" className="size-14" />
        {SPECIALTY_ICONS.map((icon) => (
          <span
            key={icon}
            className="flex size-11 items-center justify-center rounded-card bg-soft text-soft-ink"
            title={icon}
          >
            <SpecialtyIcon name={icon} className="size-6" />
          </span>
        ))}
      </Block>
      <Block title="States">
        <div className="grid grid-cols-1 w-full gap-4 md:grid-cols-2">
          <EmptyState title="Nothing booked yet" action={<Button>Find a doctor</Button>}>
            When you book a visit it will show up here.
          </EmptyState>
          <ErrorState error={new Error('Couldn’t reach the server.')} onRetry={() => undefined} />
          <ListSkeleton rows={2} />
          <Card className="p-4">
            <Pagination page={2} pages={5} onChange={() => undefined} />
          </Card>
        </div>
      </Block>
    </div>
  );
}
