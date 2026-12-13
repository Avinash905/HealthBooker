import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Input, Select } from '@/components/ui/form';
import { useDebounced } from '@/lib/hooks';

/** A search box and filter dropdowns that write into the address bar. */
export function Toolbar({
  search = '',
  searchLabel,
  onSearch,
  filters,
}: {
  search?: string;
  searchLabel?: string;
  onSearch?: (value: string) => void;
  filters?: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
  }[];
}) {
  const [text, setText] = useState(search);
  const debounced = useDebounced(text.trim());
  const [seen, setSeen] = useState(search);
  if (search !== seen) {
    setSeen(search);
    if (search !== text.trim()) setText(search);
  }
  useEffect(() => {
    if (onSearch && debounced !== search) onSearch(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing should push to the URL
  }, [debounced]);
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {onSearch && (
        <div className="relative min-w-0 flex-1 basis-60">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <Input
            type="search"
            className="pl-9"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
      )}
      {filters?.map((f) => (
        <Select
          key={f.label}
          className="w-full sm:w-44"
          aria-label={f.label}
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
        >
          {f.options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      ))}
    </div>
  );
}
