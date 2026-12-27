import { Check, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SaveButton({ isSubmitting, saved = false, label }: { isSubmitting: boolean; saved?: boolean; label: string }) {
  return (
    <Button
      type="submit"
      disabled={isSubmitting}
      aria-label={label}
      title={label}
      className="h-auto px-6 py-4 rounded-xl font-bold text-lg shadow-lg hover:shadow-xl bg-save text-save-foreground border border-border hover:bg-save-hover transition-all"
    >
      {isSubmitting ? (
        <Loader2 size={20} className="animate-spin" />
      ) : saved ? (
        <Check size={20} data-testid="saved-check" className="animate-in zoom-in-50 duration-200" />
      ) : (
        <Save size={20} />
      )}
    </Button>
  );
}
