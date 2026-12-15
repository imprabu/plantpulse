import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Legacy /sites shared links redirect to /groups, preserving search params
 * (view, q, status, page, size, …).
 */
export const Route = createFileRoute("/_console/sites")({
  validateSearch: (search: Record<string, unknown>) => search,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/groups",
      search,
      replace: true,
    });
  },
  component: () => null,
});
