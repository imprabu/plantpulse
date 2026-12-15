import { ChevronLeft, ChevronRight } from "lucide-react";
import { NativeSelect } from "@/components/pp";
import { Button } from "@/components/ui/button";

export const PAGE_SIZES = [10, 20, 50] as const;

/** Footer for server-paged tables; {@code page} is zero-based. */
export function PaginationBar({
  page,
  size,
  total,
  onPage,
  onSize,
  sizes = PAGE_SIZES,
}: {
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  sizes?: readonly number[];
}) {
  const totalPages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min(total, (page + 1) * size);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2 text-xs text-muted-foreground"
      data-testid="pagination-bar"
    >
      <span data-testid="pagination-range">
        Showing {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5">
          Rows
          <NativeSelect
            className="h-7 text-xs"
            value={size}
            data-testid="pagination-size"
            onChange={(e) => onSize(Number(e.target.value))}
          >
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </label>
        <span className="font-mono tabular-nums" data-testid="pagination-page">
          {page + 1} / {totalPages}
        </span>
        <Button
          size="icon"
          variant="outline"
          className="size-7"
          aria-label="Previous page"
          data-testid="pagination-prev"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-7"
          aria-label="Next page"
          data-testid="pagination-next"
          disabled={page + 1 >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
