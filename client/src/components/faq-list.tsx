import { Plus } from 'lucide-react';
import { Accordion } from 'radix-ui';

export function FaqList({ items, level = 3 }: { items: { q: string; a: string }[]; level?: 2 | 3 }) {
  const Heading = `h${level}` as const;
  return (
    <Accordion.Root type="single" collapsible className="divide-y border-y">
      {items.map((item) => (
        <Accordion.Item key={item.q} value={item.q}>
          <Accordion.Header asChild>
            <Heading>
              <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-4 text-left font-semibold hover:text-brand">
                {item.q}
                <Plus
                  className="size-5 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-45"
                  aria-hidden
                />
              </Accordion.Trigger>
            </Heading>
          </Accordion.Header>
          <Accordion.Content className="max-w-prose overflow-hidden pb-4 leading-relaxed text-muted">
            {item.a}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
