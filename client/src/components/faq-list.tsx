import { Plus } from 'lucide-react';
import { Accordion } from 'radix-ui';

export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <Accordion.Root type="single" collapsible className="divide-y border-y">
      {items.map((item) => (
        <Accordion.Item key={item.q} value={item.q}>
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-4 text-left font-semibold hover:text-brand">
              {item.q}
              <Plus
                className="size-5 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-45"
                aria-hidden
              />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="max-w-prose overflow-hidden pb-4 leading-relaxed text-muted">
            {item.a}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
