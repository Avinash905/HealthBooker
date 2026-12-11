import { BODY_AREAS, hasUrgentSymptom, suggestSpecialties } from '@healthbooker/shared';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { SpecialtyIcon } from '@/components/brand';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { ChoiceChip, Fieldset } from '@/components/ui/form';
import { useSpecialties } from '@/lib/hooks';
import { cn } from '@/lib/utils';

/** A fixed lookup table that suggests a specialty. It is not AI and not a diagnosis. */
export function SymptomsPage() {
  const [areaId, setAreaId] = useState(BODY_AREAS[0]!.id);
  const [selected, setSelected] = useState<string[]>([]);
  const [forChild, setForChild] = useState(false);
  const specialties = useSpecialties();

  const area = BODY_AREAS.find((a) => a.id === areaId)!;
  const suggestions = suggestSpecialties(selected, forChild);
  const labels = new Map(BODY_AREAS.flatMap((a) => a.symptoms.map((s) => [s.id, s.label] as const)));
  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  return (
    <div className="container-page py-8">
      <Seo
        title="Which doctor do I need?"
        description="Pick your symptoms and see which kind of doctor usually helps."
      />
      <h1 className="text-3xl font-extrabold">Which doctor do I need?</h1>
      <p className="mt-2 max-w-xl text-muted">
        Pick what’s bothering you and we’ll suggest a kind of doctor. This is a simple guide, not a diagnosis.
      </p>

      <div className="mt-7 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="card space-y-5 p-5">
          <Fieldset legend="1. Where is the problem?">
            <div className="flex flex-wrap gap-2">
              {BODY_AREAS.map((a) => {
                const picked = a.symptoms.filter((s) => selected.includes(s.id)).length;
                return (
                  <ChoiceChip
                    key={a.id}
                    type="radio"
                    name="area"
                    checked={a.id === areaId}
                    onChange={() => setAreaId(a.id)}
                  >
                    {a.label}
                    {picked > 0 && (
                      <span className="flex size-5 items-center justify-center rounded-full bg-brand text-xs text-brand-ink">
                        {picked}
                      </span>
                    )}
                  </ChoiceChip>
                );
              })}
            </div>
          </Fieldset>
          <Fieldset legend="2. What are you noticing?">
            <div className="flex flex-wrap gap-2">
              {area.symptoms.map((s) => (
                <ChoiceChip key={s.id} checked={selected.includes(s.id)} onChange={() => toggle(s.id)}>
                  {s.label}
                </ChoiceChip>
              ))}
            </div>
          </Fieldset>
          <label className="flex items-center gap-3 border-t pt-4 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-brand"
              checked={forChild}
              onChange={(e) => setForChild(e.target.checked)}
            />
            This is for a child under 16
          </label>
        </div>

        <section className="lg:sticky lg:top-20" aria-live="polite" aria-label="Suggestions">
          {hasUrgentSymptom(selected) && (
            <div className="mb-3 flex gap-3 rounded-card border border-bad/40 bg-bad-soft p-4" role="alert">
              <TriangleAlert className="size-5 shrink-0 text-bad" aria-hidden />
              <p className="text-sm">
                <strong>Don’t wait for an appointment.</strong> Some of these can be an emergency. Call 112 or
                go to the nearest hospital now.
              </p>
            </div>
          )}
          {selected.length === 0 ? (
            <p className="rounded-card border border-dashed p-6 text-center text-sm text-muted">
              Choose at least one symptom to see suggestions.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">You could see</h2>
                <Button variant="link" size="inline" onClick={() => setSelected([])}>
                  Start over
                </Button>
              </div>
              {suggestions.map((suggestion, i) => {
                const specialty = specialties.data?.find((s) => s.slug === suggestion.specialty);
                if (!specialty) return null;
                return (
                  <article key={suggestion.specialty} className={cn('card p-4', i === 0 && 'border-brand')}>
                    <div className="flex gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink">
                        <SpecialtyIcon name={specialty.icon} className="size-6" />
                      </span>
                      <div>
                        <h3 className="font-bold">{specialty.name}</h3>
                        <p className="text-sm text-muted">
                          {suggestion.matched.length
                            ? `For ${suggestion.matched.map((id) => labels.get(id)?.toLowerCase()).join(', ')}`
                            : 'A good first stop for children'}
                        </p>
                      </div>
                    </div>
                    <Button
                      asChild
                      variant={i === 0 ? 'primary' : 'outline'}
                      size="sm"
                      className="mt-3 w-full"
                    >
                      <Link to={`/doctors?specialty=${specialty.slug}`}>
                        See {specialty.name.toLowerCase()} doctors
                      </Link>
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
