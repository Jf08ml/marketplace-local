import { Button } from '@/components/ui/button';
import { MAX_SEARCH_LENGTH } from './search-filters';

/** Va dentro de un formulario hacia `/buscar`. Funciona sin JavaScript. */
export function SearchBox({ value }: { value?: string }) {
  return (
    <div className="flex gap-2">
      <label htmlFor="q" className="sr-only">
        ¿Qué necesitas?
      </label>
      <input
        id="q"
        name="q"
        type="search"
        required
        defaultValue={value}
        maxLength={MAX_SEARCH_LENGTH}
        enterKeyHint="search"
        placeholder="¿Qué necesitas?"
        className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-base placeholder:text-muted"
      />
      <Button type="submit" size="lg">
        Buscar
      </Button>
    </div>
  );
}
