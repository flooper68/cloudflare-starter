import {
  AdminHealth,
  AdminHealthSkeleton,
  AdminOverview,
  AdminOverviewSkeleton,
  DataState,
  EmptyState,
} from "@cloudflare-starter/ui";
import { HeartPulse, LayoutDashboard } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { GuideLink, SectionGuide } from "@/components/shared/spa/SectionGuide";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { adminSections } from "../admin-nav";

/** The deployment's readiness, checked live (the same checks as `/health/ready`). */
function HealthSection() {
  const health = useAsync(() => trpc.admin.health.get.query(), "health");
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await health.refetch();
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <DataState
      status={health.status}
      data={health.data}
      error={health.error}
      onRetry={health.refetch}
      loading={<AdminHealthSkeleton />}
      empty={<EmptyState icon={<HeartPulse />} title="No checks ran" />}
    >
      {(value) => (
        <AdminHealth
          health={value}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
        />
      )}
    </DataState>
  );
}

/**
 * `/admin/overview`: the deployment's health (a live check, nothing stored), then users,
 * sign-ups, activity and workspaces, from D1.
 */
export function AdminOverviewPage() {
  const { workspace } = useAuth();
  const data = useAsync(() => trpc.admin.overview.get.query(), "overview");
  return (
    <section className="flex flex-col gap-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          Overview
        </h1>
        <p className="text-base text-fg-muted">
          Monitor service health and manage access across the platform.
        </p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <HealthSection />
          <DataState
            status={data.status}
            data={data.data}
            error={data.error}
            onRetry={data.refetch}
            loading={<AdminOverviewSkeleton />}
            empty={
              <EmptyState icon={<LayoutDashboard />} title="No data yet" />
            }
          >
            {(value) => (
              <AdminOverview
                data={{
                  ...value,
                  workspaces:
                    workspace.mode === "personal" ? null : value.workspaces,
                }}
              />
            )}
          </DataState>
        </div>
        <SectionGuide title="Admin sections">
          {adminSections(workspace.mode)
            .filter((item) => item.group)
            .map((item) => (
              <GuideLink
                key={item.to}
                icon={item.icon}
                to={item.to}
                label={item.label}
                detail={item.detail}
                tone={
                  item.group === "People"
                    ? "info"
                    : item.group === "Insights"
                      ? "accent"
                      : "neutral"
                }
              />
            ))}
        </SectionGuide>
      </div>
    </section>
  );
}
