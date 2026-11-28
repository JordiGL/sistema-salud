import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SaveButton({ isSubmitting, label }: { isSubmitting: boolean; label: string }) {
  return (
    <Button
      type="submit"
      disabled={isSubmitting}
      aria-label={label}
      title={label}
      className="h-auto px-6 py-4 rounded-xl font-bold text-lg shadow-lg hover:shadow-xl bg-save text-save-foreground border border-border hover:bg-primary hover:text-primary-foreground transition-all"
    >
      {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
    </Button>
  );
}
