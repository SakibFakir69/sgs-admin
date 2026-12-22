"use client";

import { useCallback, useEffect, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  LoadingCard,
  PageHeader,
  Pagination,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, buildQuery, usePageTitle } from "@/lib/api";
import type { AdminReview, Paginated } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

type Filter = "new" | "landing" | "all" | "hidden";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "new", label: "Not on landing" },
  { key: "landing", label: "On landing page" },
  { key: "all", label: "All" },
  { key: "hidden", label: "Hidden" },
];

function Stars({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= value ? "text-acid-lime" : "text-secondary-text/30"}>
          <Icon name="star" />
        </span>
      ))}
    </span>
  );
}

export function ReviewsClient() {
  usePageTitle("Reviews");
  const { toast } = useToast();

  const [filter, setFilter] = useState<Filter>("new");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<AdminReview> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await apiFetch<Paginated<AdminReview>>(`/admin/reviews${buildQuery({ filter, page })}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reviews.");
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const update = async (
    review: AdminReview,
    patch: { showOnLanding?: boolean; isHidden?: boolean },
    message: string,
  ) => {
    setBusyId(review.id);
    try {
      const saved = await apiFetch<AdminReview>(`/admin/reviews/${review.id}`, {
        method: "PATCH",
        json: patch,
      });
      setResult((current) =>
        current
          ? {
              ...current,
              data: current.data.map((item) => (item.id === review.id ? { ...item, ...saved } : item)),
            }
          : current,
      );
      toast(message);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update the review.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const reviews = result?.data ?? [];

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="Reviews"
        subtitle="Customers review delivered orders. Pick which ones appear on the landing page; it updates within a few minutes."
      />

      <div className="flex flex-wrap items-center gap-xs border-b border-border">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setFilter(item.key);
              setPage(1);
            }}
            className={cn(
              "px-md py-sm font-label text-label-md border-b-2 transition-colors cursor-pointer",
              filter === item.key
                ? "border-voltage-violet text-primary-text"
                : "border-transparent text-secondary-text hover:text-primary-text",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading && !result ? (
        <LoadingCard rows={6} />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon="star"
          title="No reviews here"
          description={
            filter === "landing"
              ? "Nothing is on the landing page yet. Open “Not on landing” and add the reviews you like."
              : "Customers can review an order from My Orders once it is delivered."
          }
        />
      ) : (
        <div className="table-shell">
          <ul className="flex flex-col divide-y divide-border">
            {reviews.map((review) => {
              const busy = busyId === review.id;
              return (
                <li key={review.id} className="flex flex-col gap-sm p-md lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-xs">
                    <div className="flex flex-wrap items-center gap-sm">
                      <Stars value={review.rating} />
                      {review.show_on_landing ? (
                        <span className="rounded-full bg-success-container px-sm py-0.5 font-label text-label-sm text-on-success-container">
                          On landing page
                        </span>
                      ) : null}
                      {review.is_hidden ? (
                        <span className="rounded-full bg-danger-container px-sm py-0.5 font-label text-label-sm text-on-danger-container">
                          Hidden
                        </span>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap break-words font-body text-body-md text-primary-text">
                      “{review.comment}”
                    </p>
                    <p className="font-body text-body-sm text-secondary-text">
                      {review.customer_name ?? "Customer"}
                      {review.customer_email ? ` · ${review.customer_email}` : ""}
                      {review.game_name ? ` · ${review.game_name}` : ""}
                      {review.order_number ? ` · Order #${review.order_number}` : ""}
                      {` · ${formatDateTime(review.created_at)}`}
                    </p>
                    <p className="font-body text-body-sm text-secondary-text">
                      Shown on the landing page as <span className="text-primary-text">{review.public_name}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-xs">
                    {review.is_hidden ? (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void update(review, { isHidden: false }, "Review unhidden.")}
                      >
                        <Icon name="visibility" /> Unhide
                      </button>
                    ) : (
                      <>
                        {review.show_on_landing ? (
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() =>
                              void update(review, { showOnLanding: false }, "Removed from the landing page.")
                            }
                          >
                            <Icon name="close" /> Remove from landing
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-lime btn-sm"
                            disabled={busy}
                            onClick={() =>
                              void update(review, { showOnLanding: true }, "Added to the landing page.")
                            }
                          >
                            <Icon name="check" /> Show on landing
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => void update(review, { isHidden: true }, "Review hidden.")}
                        >
                          <Icon name="visibility_off" /> Hide
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {result ? (
            <Pagination
              page={result.pagination.page}
              limit={result.pagination.limit}
              total={result.pagination.total}
              onPageChange={setPage}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
